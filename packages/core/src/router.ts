import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import turfDistance from '@turf/distance';
import type { Feature, LineString } from 'geojson';
import { REFUGE_CATEGORIES } from './constants';
import { isWithinCamiguinBounds } from './risk';
import type {
  EvacuationRouteResult,
  FacilityDistance,
  HazardCategory,
  HazardFeatureCollection,
  PoiFeature,
  RoadEdgeFeature,
  RoadEdgeFeatureCollection,
} from './types';

const MAX_ORIGIN_SNAP_KM = 5;
const HAZARD_EDGE_WEIGHT_MULTIPLIER = 4;
const DRIVE_SPEED_KMH = 30;
const WALK_SPEED_KMH = 4.5;

export interface GraphNode {
  id: string;
  lng: number;
  lat: number;
}

export interface GraphEdge {
  edgeId: string;
  from: string;
  to: string;
  lengthM: number;
  hazards: HazardCategory[];
  coordinates: [number, number][];
  feature: RoadEdgeFeature;
}

export interface AdjacencyEntry {
  to: string;
  edgeId: string;
}

export interface RoadGraph {
  nodes: Map<string, GraphNode>;
  edges: Map<string, GraphEdge>;
  adjacency: Map<string, AdjacencyEntry[]>;
}

export interface EvacuationRouteOptions {
  origin: { lat: number; lng: number };
  graph: RoadGraph;
  destinations: PoiFeature[];
  blockedEdgeIds: string[];
  activeHazardCategories?: HazardCategory[];
  preferHazardFree?: boolean;
  hazards?: HazardFeatureCollection;
  /** Optional explicit destination POI ID (allows routing to a chosen shelter, port, or saved place). */
  targetDestinationId?: string | null;
}

interface DijkstraResult {
  cost: Map<string, number>;
  hazardCrossings: Map<string, number>;
  distanceM: Map<string, number>;
  parent: Map<string, { prevNode: string; edgeId: string }>;
}

interface HeapItem {
  nodeId: string;
  cost: number;
  hazardCrossings: number;
  distanceM: number;
}

function compareHeapItems(a: HeapItem, b: HeapItem): number {
  if (a.cost !== b.cost) return a.cost - b.cost;
  if (a.hazardCrossings !== b.hazardCrossings) {
    return a.hazardCrossings - b.hazardCrossings;
  }
  return a.distanceM - b.distanceM;
}

class MinHeap {
  private items: HeapItem[] = [];

  push(item: HeapItem): void {
    const items = this.items;
    items.push(item);
    let index = items.length - 1;
    while (index > 0) {
      const parentIndex = (index - 1) >> 1;
      if (compareHeapItems(items[index], items[parentIndex]) >= 0) break;
      const tmp = items[index];
      items[index] = items[parentIndex];
      items[parentIndex] = tmp;
      index = parentIndex;
    }
  }

  pop(): HeapItem | undefined {
    const items = this.items;
    if (items.length === 0) return undefined;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let index = 0;
      const length = items.length;
      while (true) {
        const left = (index << 1) + 1;
        const right = left + 1;
        let smallest = index;
        if (left < length && compareHeapItems(items[left], items[smallest]) < 0) {
          smallest = left;
        }
        if (right < length && compareHeapItems(items[right], items[smallest]) < 0) {
          smallest = right;
        }
        if (smallest === index) break;
        const tmp = items[index];
        items[index] = items[smallest];
        items[smallest] = tmp;
        index = smallest;
      }
    }
    return top;
  }
}

interface RouteCandidate {
  poi: PoiFeature;
  cost: number;
  hazardCrossings: number;
  distanceMeters: number;
  straightLineKm: number;
  destinationHazards: HazardCategory[];
  nodeId: string;
}

function snapNodeKey(lng: number, lat: number): string {
  return `${lng.toFixed(5)},${lat.toFixed(5)}`;
}

function isActiveHazard(
  category: HazardCategory,
  activeSet: Set<HazardCategory> | null,
): boolean {
  return activeSet === null || activeSet.has(category);
}

function countActiveHazards(
  hazards: readonly HazardCategory[],
  activeSet: Set<HazardCategory> | null,
): number {
  let count = 0;
  for (const category of hazards) {
    if (isActiveHazard(category, activeSet)) {
      count += 1;
    }
  }
  return count;
}

function ensureNode(
  nodes: Map<string, GraphNode>,
  adjacency: Map<string, AdjacencyEntry[]>,
  lng: number,
  lat: number,
): string {
  const id = snapNodeKey(lng, lat);
  if (!nodes.has(id)) {
    nodes.set(id, { id, lng, lat });
    adjacency.set(id, []);
  }
  return id;
}

export function buildRoadGraph(roads: RoadEdgeFeatureCollection): RoadGraph {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const adjacency = new Map<string, AdjacencyEntry[]>();

  for (const feature of roads.features) {
    const edgeId = feature.properties.edge_id;
    if (edges.has(edgeId)) continue;

    const rawCoords = feature.geometry.coordinates;
    if (rawCoords.length < 2) continue;

    const coordinates: [number, number][] = rawCoords.map((coord) => [
      coord[0],
      coord[1],
    ]);
    const start = coordinates[0];
    const end = coordinates[coordinates.length - 1];
    if (
      !Number.isFinite(start[0]) ||
      !Number.isFinite(start[1]) ||
      !Number.isFinite(end[0]) ||
      !Number.isFinite(end[1])
    ) {
      continue;
    }

    const from = ensureNode(nodes, adjacency, start[0], start[1]);
    const to = ensureNode(nodes, adjacency, end[0], end[1]);
    const rawLength = feature.properties.length_m;
    const lengthM = Number.isFinite(rawLength) && rawLength >= 0 ? rawLength : 0;
    const hazards = [...new Set(feature.properties.hazards)].sort();

    edges.set(edgeId, {
      edgeId,
      from,
      to,
      lengthM,
      hazards,
      coordinates,
      feature,
    });

    adjacency.get(from)!.push({ to, edgeId });
    if (from !== to) {
      adjacency.get(to)!.push({ to: from, edgeId });
    }
  }

  return { nodes, edges, adjacency };
}

function findNearestNode(
  graph: RoadGraph,
  lng: number,
  lat: number,
): { node: GraphNode; distanceKm: number } | null {
  let bestNode: GraphNode | null = null;
  let bestDistanceKm = Number.POSITIVE_INFINITY;

  for (const node of graph.nodes.values()) {
    const distanceKm = turfDistance([lng, lat], [node.lng, node.lat], {
      units: 'kilometers',
    });
    if (distanceKm < bestDistanceKm) {
      bestDistanceKm = distanceKm;
      bestNode = node;
    }
  }

  if (!bestNode) return null;
  return { node: bestNode, distanceKm: bestDistanceKm };
}

function runDijkstra(
  graph: RoadGraph,
  startNodeId: string,
  blockedSet: Set<string>,
  activeHazardSet: Set<HazardCategory> | null,
  applyHazardPenalty: boolean,
): DijkstraResult {
  const cost = new Map<string, number>([[startNodeId, 0]]);
  const hazardCrossings = new Map<string, number>([[startNodeId, 0]]);
  const distanceM = new Map<string, number>([[startNodeId, 0]]);
  const parent = new Map<string, { prevNode: string; edgeId: string }>();
  const visited = new Set<string>();
  const heap = new MinHeap();
  heap.push({ nodeId: startNodeId, cost: 0, hazardCrossings: 0, distanceM: 0 });

  while (true) {
    const current = heap.pop();
    if (!current) break;
    if (visited.has(current.nodeId)) continue;
    visited.add(current.nodeId);

    const neighbors = graph.adjacency.get(current.nodeId);
    if (!neighbors) continue;

    for (const neighbor of neighbors) {
      if (blockedSet.has(neighbor.edgeId) || visited.has(neighbor.to)) continue;
      const edge = graph.edges.get(neighbor.edgeId);
      if (!edge) continue;

      const activeHazardCount = applyHazardPenalty
        ? countActiveHazards(edge.hazards, activeHazardSet)
        : 0;
      const edgeCost =
        applyHazardPenalty && activeHazardCount > 0
          ? edge.lengthM * HAZARD_EDGE_WEIGHT_MULTIPLIER
          : edge.lengthM;
      const nextCost = current.cost + edgeCost;
      const nextHazardCrossings = current.hazardCrossings + activeHazardCount;
      const nextDistance = current.distanceM + edge.lengthM;

      const existingCost = cost.get(neighbor.to) ?? Number.POSITIVE_INFINITY;
      const existingHazardCrossings =
        hazardCrossings.get(neighbor.to) ?? Number.POSITIVE_INFINITY;
      const existingDistance =
        distanceM.get(neighbor.to) ?? Number.POSITIVE_INFINITY;

      const isBetter =
        nextCost < existingCost ||
        (nextCost === existingCost &&
          (nextHazardCrossings < existingHazardCrossings ||
            (nextHazardCrossings === existingHazardCrossings &&
              nextDistance < existingDistance)));

      if (isBetter) {
        cost.set(neighbor.to, nextCost);
        hazardCrossings.set(neighbor.to, nextHazardCrossings);
        distanceM.set(neighbor.to, nextDistance);
        parent.set(neighbor.to, { prevNode: current.nodeId, edgeId: neighbor.edgeId });
        heap.push({
          nodeId: neighbor.to,
          cost: nextCost,
          hazardCrossings: nextHazardCrossings,
          distanceM: nextDistance,
        });
      }
    }
  }

  return { cost, hazardCrossings, distanceM, parent };
}

function reconstructRouteGeometry(
  graph: RoadGraph,
  startNodeId: string,
  targetNodeId: string,
  parent: Map<string, { prevNode: string; edgeId: string }>,
  origin: { lat: number; lng: number },
  dest: PoiFeature,
): { edgeIds: string[]; routeGeoJson: Feature<LineString> } {
  const steps: { from: string; to: string; edgeId: string }[] = [];
  let cursor = targetNodeId;

  while (cursor !== startNodeId) {
    const link = parent.get(cursor);
    if (!link) break;
    steps.push({ from: link.prevNode, to: cursor, edgeId: link.edgeId });
    cursor = link.prevNode;
  }
  steps.reverse();

  const edgeIds = steps.map((step) => step.edgeId);
  let coordinates: [number, number][];

  if (steps.length === 0) {
    const [destLng, destLat] = dest.geometry.coordinates;
    coordinates = [
      [origin.lng, origin.lat],
      [destLng, destLat],
    ];
  } else {
    coordinates = [];
    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i];
      const edge = graph.edges.get(step.edgeId)!;
      const oriented =
        step.from === edge.from
          ? edge.coordinates
          : [...edge.coordinates].reverse();
      const slice = i === 0 ? oriented : oriented.slice(1);
      coordinates.push(...slice);
    }
  }

  return {
    edgeIds,
    routeGeoJson: {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates,
      },
    },
  };
}

function computeHazardsCrossed(
  graph: RoadGraph,
  edgeIds: string[],
  activeHazardSet: Set<HazardCategory> | null,
): HazardCategory[] {
  const found = new Set<HazardCategory>();
  for (const edgeId of edgeIds) {
    const edge = graph.edges.get(edgeId);
    if (!edge) continue;
    for (const category of edge.hazards) {
      if (isActiveHazard(category, activeHazardSet)) {
        found.add(category);
      }
    }
  }
  return [...found].sort();
}

function computeDestinationHazards(
  poi: PoiFeature,
  hazards: HazardFeatureCollection | undefined,
  activeHazardSet: Set<HazardCategory> | null,
): HazardCategory[] {
  if (!hazards) return [];
  const found = new Set<HazardCategory>();
  const coords = poi.geometry.coordinates;

  for (const feature of hazards.features) {
    const category = feature.properties.hazard_category;
    if (!isActiveHazard(category, activeHazardSet)) continue;
    if (booleanPointInPolygon(coords, feature)) {
      found.add(category);
    }
  }

  return [...found].sort();
}

function findBlockingEdgeIds(
  graph: RoadGraph,
  reachableNodes: Set<string>,
  blockedSet: Set<string>,
): string[] {
  const blocking: string[] = [];
  for (const edgeId of blockedSet) {
    const edge = graph.edges.get(edgeId);
    if (!edge) continue;
    if (reachableNodes.has(edge.from) !== reachableNodes.has(edge.to)) {
      blocking.push(edgeId);
    }
  }
  return blocking.sort();
}

function buildCandidates(
  origin: { lat: number; lng: number },
  destinations: { poi: PoiFeature; nodeId: string; destinationHazards: HazardCategory[] }[],
  dijkstra: DijkstraResult,
): RouteCandidate[] {
  const candidates: RouteCandidate[] = [];
  for (const entry of destinations) {
    const cost = dijkstra.cost.get(entry.nodeId);
    const hazardCrossings = dijkstra.hazardCrossings.get(entry.nodeId);
    const distanceMeters = dijkstra.distanceM.get(entry.nodeId);
    if (
      cost === undefined ||
      hazardCrossings === undefined ||
      distanceMeters === undefined
    ) {
      continue;
    }

    const [destLng, destLat] = entry.poi.geometry.coordinates;
    const straightLineKm = turfDistance(
      [origin.lng, origin.lat],
      [destLng, destLat],
      { units: 'kilometers' },
    );

    candidates.push({
      poi: entry.poi,
      nodeId: entry.nodeId,
      cost,
      hazardCrossings,
      distanceMeters,
      straightLineKm,
      destinationHazards: entry.destinationHazards,
    });
  }
  return candidates;
}

function compareCandidates(a: RouteCandidate, b: RouteCandidate): number {
  if (a.cost !== b.cost) return a.cost - b.cost;
  if (a.hazardCrossings !== b.hazardCrossings) {
    return a.hazardCrossings - b.hazardCrossings;
  }
  if (a.distanceMeters !== b.distanceMeters) return a.distanceMeters - b.distanceMeters;
  if (a.straightLineKm !== b.straightLineKm) return a.straightLineKm - b.straightLineKm;
  return a.poi.properties.id.localeCompare(b.poi.properties.id);
}

function toFacilityDistance(poi: PoiFeature, distanceKm: number): FacilityDistance {
  const [lng, lat] = poi.geometry.coordinates;
  return {
    id: poi.properties.id,
    name: poi.properties.name,
    category: poi.properties.category,
    municipality: poi.properties.municipality,
    barangay: poi.properties.barangay,
    verification_status: poi.properties.verification_status,
    distanceKm,
    lat,
    lng,
  };
}

function emptyRouteResult(
  status: 'unreachable' | 'out_of_bounds' | 'no_destinations',
  warning: string,
  blockingEdgeIds: string[] = [],
): EvacuationRouteResult {
  return {
    status,
    destination: null,
    distanceMeters: null,
    estimatedDriveMinutes: null,
    estimatedWalkMinutes: null,
    edgeIds: [],
    blockingEdgeIds,
    hazardsCrossed: [],
    destinationHazards: [],
    hazardFreeUnavailable: false,
    warning,
    routeGeoJson: null,
  };
}

/**
 * Computes the shortest passable evacuation route across the undirected road graph.
 * `distanceMeters` is the deterministic sum of traversed road edge `length_m` values
 * (0 when origin and destination snap to the same road node).
 */
export function findEvacuationRoute(
  options: EvacuationRouteOptions,
): EvacuationRouteResult {
  const {
    origin,
    graph,
    destinations,
    blockedEdgeIds,
    activeHazardCategories,
    preferHazardFree = false,
    hazards,
    targetDestinationId = null,
  } = options;

  if (!isWithinCamiguinBounds(origin)) {
    return emptyRouteResult(
      'out_of_bounds',
      'Origin coordinates are outside Camiguin Island coverage bounds.',
    );
  }

  const nearestOrigin = findNearestNode(graph, origin.lng, origin.lat);
  if (!nearestOrigin || nearestOrigin.distanceKm > MAX_ORIGIN_SNAP_KM) {
    return emptyRouteResult(
      'out_of_bounds',
      nearestOrigin
        ? `Origin is offshore or more than ${MAX_ORIGIN_SNAP_KM} km from the nearest mapped road node.`
        : 'No mapped road network nodes are available to compute a route.',
    );
  }

  const eligiblePois = targetDestinationId
    ? destinations.filter((poi) => {
        const [lng, lat] = poi.geometry.coordinates;
        return (
          poi.properties.id === targetDestinationId &&
          isWithinCamiguinBounds({ lat, lng })
        );
      })
    : destinations.filter((poi) => {
        const [lng, lat] = poi.geometry.coordinates;
        return (
          REFUGE_CATEGORIES.includes(poi.properties.category) &&
          isWithinCamiguinBounds({ lat, lng })
        );
      });

  if (eligiblePois.length === 0) {
    return emptyRouteResult(
      'no_destinations',
      'No eligible refuge destinations (evacuation center, hospital, school, or barangay hall) were provided.',
    );
  }

  const activeHazardSet =
    activeHazardCategories === undefined ? null : new Set(activeHazardCategories);
  const blockedSet = new Set(blockedEdgeIds);

  const snappedDestinations = eligiblePois.map((poi) => {
    const [lng, lat] = poi.geometry.coordinates;
    const nearestDest = findNearestNode(graph, lng, lat)!;
    return {
      poi,
      nodeId: nearestDest.node.id,
      destinationHazards: computeDestinationHazards(poi, hazards, activeHazardSet),
    };
  });

  const primaryDijkstra = runDijkstra(
    graph,
    nearestOrigin.node.id,
    blockedSet,
    activeHazardSet,
    preferHazardFree,
  );
  const primaryCandidates = buildCandidates(
    origin,
    snappedDestinations,
    primaryDijkstra,
  );

  if (primaryCandidates.length === 0) {
    const reachableNodes = new Set(primaryDijkstra.cost.keys());
    const blockingEdgeIds = findBlockingEdgeIds(graph, reachableNodes, blockedSet);
    const warning =
      blockingEdgeIds.length > 0
        ? `Access to all eligible refuges is cut off by blocked road segments (${blockingEdgeIds.join(', ')}).`
        : 'No passable road route connects the origin to any eligible refuge.';
    return emptyRouteResult('unreachable', warning, blockingEdgeIds);
  }

  let chosenDijkstra = primaryDijkstra;
  let chosen: RouteCandidate;
  let hazardFreeUnavailable = false;
  let warning: string | null = null;

  if (!preferHazardFree) {
    primaryCandidates.sort(compareCandidates);
    chosen = primaryCandidates[0];
  } else {
    const dryCandidates = primaryCandidates.filter(
      (candidate) => candidate.destinationHazards.length === 0,
    );
    if (dryCandidates.length > 0) {
      dryCandidates.sort(compareCandidates);
      chosen = dryCandidates[0];
    } else {
      chosenDijkstra = runDijkstra(
        graph,
        nearestOrigin.node.id,
        blockedSet,
        activeHazardSet,
        false,
      );
      const fallbackCandidates = buildCandidates(
        origin,
        snappedDestinations,
        chosenDijkstra,
      );
      fallbackCandidates.sort(compareCandidates);
      chosen = fallbackCandidates[0];
      hazardFreeUnavailable = true;
      warning =
        'All reachable refuges intersect active mapped hazard zones. Returning the shortest passable route — verify safety and shelter status with MDRRMO.';
    }
  }

  const { edgeIds, routeGeoJson } = reconstructRouteGeometry(
    graph,
    nearestOrigin.node.id,
    chosen.nodeId,
    chosenDijkstra.parent,
    origin,
    chosen.poi,
  );
  const hazardsCrossed = computeHazardsCrossed(graph, edgeIds, activeHazardSet);

  if (preferHazardFree && !hazardFreeUnavailable && hazardsCrossed.length > 0) {
    hazardFreeUnavailable = true;
    warning =
      'No hazard-free route was selected within the detour preference. This route prioritizes a shelter outside active mapped hazard zones, but the path still crosses mapped hazard zones — verify passability with MDRRMO.';
  }

  const distanceMeters = chosen.distanceMeters;
  const estimatedDriveMinutes =
    distanceMeters === 0
      ? 0
      : Math.max(1, Math.round((distanceMeters / 1000 / DRIVE_SPEED_KMH) * 60));
  const estimatedWalkMinutes =
    distanceMeters === 0
      ? 0
      : Math.max(1, Math.round((distanceMeters / 1000 / WALK_SPEED_KMH) * 60));

  return {
    status: 'ok',
    destination: toFacilityDistance(chosen.poi, chosen.straightLineKm),
    distanceMeters,
    estimatedDriveMinutes,
    estimatedWalkMinutes,
    edgeIds,
    blockingEdgeIds: [],
    hazardsCrossed,
    destinationHazards: chosen.destinationHazards,
    hazardFreeUnavailable,
    warning,
    routeGeoJson,
  };
}

/**
 * Returns up to `limit` top reachable evacuation routes to distinct refuges
 * so residents can compare nearby alternatives side-by-side (e.g. nearest
 * school vs. hospital vs. barangay hall).
 */
export function findTopEvacuationRoutes(
  options: Omit<EvacuationRouteOptions, 'targetDestinationId'>,
  limit: number = 3,
): EvacuationRouteResult[] {
  const maxCount = Math.max(1, Math.min(6, Math.floor(limit)));
  const results: EvacuationRouteResult[] = [];
  const excludedIds = new Set<string>();

  for (let i = 0; i < maxCount; i += 1) {
    const filteredDestinations = options.destinations.filter(
      (poi) => !excludedIds.has(poi.properties.id),
    );
    if (filteredDestinations.length === 0) break;

    const candidate = findEvacuationRoute({
      ...options,
      destinations: filteredDestinations,
    });
    if (candidate.status !== 'ok' || !candidate.destination) {
      break;
    }
    results.push(candidate);
    excludedIds.add(candidate.destination.id);
  }

  return results;
}

import { MESSAGE_KEYS } from './constants';
import type { HazardCategory, HazardSeverityLabel, HazardSeverityLevel } from './types';

export interface HazardTranslation {
  headline: string;
  guidance: string;
}

const CATEGORY_LABELS: Record<HazardCategory, string> = {
  volcanic: 'Volcanic hazard',
  landslide: 'Landslide',
  flood: 'Flood',
  storm_surge: 'Storm surge',
};

export const SEVERITY_LABELS: Record<HazardSeverityLevel, HazardSeverityLabel> = {
  1: 'Low',
  2: 'Moderate',
  3: 'High',
  4: 'Very High',
};

/**
 * Structured English message table keyed by category and severity for v1.
 * Message keys align with `MESSAGE_KEYS` to support future localization.
 */
const PRESENT_COPY: Record<HazardCategory, Record<HazardSeverityLevel, HazardTranslation>> = {
  volcanic: {
    4: {
      headline: 'Very High volcanic hazard zone',
      guidance:
        'Evacuate immediately if an alert is raised; stay clear of pyroclastic flow paths and verify exclusion zones with PHIVOLCS and your MDRRMO.',
    },
    3: {
      headline: 'High volcanic hazard zone',
      guidance:
        'High exposure to lava flow or lahar channels. Know your inland evacuation route and follow DOST-PHIVOLCS advisories.',
    },
    2: {
      headline: 'Moderate volcanic hazard zone',
      guidance:
        'Potential exposure to volcanic flows, ballistic fallout, or heavy ash. Monitor PHIVOLCS bulletins closely.',
    },
    1: {
      headline: 'Low volcanic hazard zone (ashfall)',
      guidance:
        'Primarily exposed to tephra or light ashfall. Keep masks ready, protect water sources, and follow local advisories.',
    },
  },
  landslide: {
    4: {
      headline: 'Very High landslide susceptibility',
      guidance:
        'Extremely steep or unstable ground. Evacuate before heavy or prolonged rain and avoid road cuts and slopes.',
    },
    3: {
      headline: 'High landslide susceptibility',
      guidance:
        'Significant slope failure risk during heavy rain or strong earthquakes. Prepare to move to stable ground early.',
    },
    2: {
      headline: 'Moderate landslide susceptibility',
      guidance:
        'Localized slope movement is possible after sustained rainfall. Watch for cracks, leaning trees, or muddy runoff.',
    },
    1: {
      headline: 'Low landslide susceptibility',
      guidance:
        'Lower mapped slope-failure risk, though localized runoff and debris can still occur during extreme rain.',
    },
  },
  flood: {
    4: {
      headline: 'Very High flood hazard zone',
      guidance:
        'Deep, fast-moving flooding is possible. Move to higher ground promptly during heavy rainfall warnings.',
    },
    3: {
      headline: 'High flood hazard zone',
      guidance:
        'Significant flooding mapped in major rain events (such as 100-year scenarios). Avoid low-lying roads and river crossings.',
    },
    2: {
      headline: 'Moderate flood hazard zone',
      guidance:
        'Moderate inundation possible during intense rainfall (such as 25-year scenarios). Plan alternate routes to higher ground.',
    },
    1: {
      headline: 'Low flood hazard zone',
      guidance:
        'Shallow or localized flooding possible during frequent heavy rain. Keep drainage clear and monitor weather alerts.',
    },
  },
  storm_surge: {
    4: {
      headline: 'Very High storm surge zone',
      guidance:
        'Life-threatening coastal surge possible in strong typhoons. Evacuate well inland before storm warnings escalate.',
    },
    3: {
      headline: 'High storm surge zone',
      guidance:
        'Dangerous coastal inundation expected in major tropical cyclones. Follow pre-emptive coastal evacuation orders.',
    },
    2: {
      headline: 'Moderate storm surge zone',
      guidance:
        'Coastal flooding and strong wave run-up possible during severe storms. Avoid low shoreline roads and move inland.',
    },
    1: {
      headline: 'Low storm surge zone',
      guidance:
        'Minor coastal water rise possible during tropical cyclones. Monitor PAGASA storm surge advisories.',
    },
  },
};

export const STATUS_MESSAGE_KEYS = {
  unavailable: MESSAGE_KEYS.HAZARD_DATASET_UNAVAILABLE,
  clear: 'hazard.not_in_mapped_zone',
  present: 'hazard.mapped_zone_present',
} as const;

export function translateHazardCategory(
  category: HazardCategory,
  severity: HazardSeverityLevel | null,
  status: 'present' | 'clear' | 'unavailable',
): HazardTranslation {
  const label = CATEGORY_LABELS[category];

  if (status === 'unavailable') {
    return {
      headline: `${label} dataset unavailable`,
      guidance: `Official ${label.toLowerCase()} hazard map data is unavailable in this dataset. Do not assume this location is unaffected — verify with MDRRMO/PHIVOLCS.`,
    };
  }

  if (status === 'clear') {
    return {
      headline: 'Not in mapped hazard zone',
      guidance: `Outside available ${label.toLowerCase()} hazard polygons. Continue monitoring local advisories during severe weather or volcanic unrest.`,
    };
  }

  if (severity === null) {
    return {
      headline: `${label} hazard zone mapped`,
      guidance: `This area intersects a mapped ${label.toLowerCase()} hazard zone. Verify severity details with MDRRMO/PHIVOLCS.`,
    };
  }

  return PRESENT_COPY[category][severity];
}

import type { SupportedLanguage } from '@lantaw/core';

export interface UiCopy {
  hud: {
    langToggleLabel: string;
    layersLabel: string;
    statusPrefix: string;
  };
  categories: {
    volcanic: string;
    landslide: string;
    flood: string;
    storm_surge: string;
    volcanicShort: string;
    landslideShort: string;
    floodShort: string;
    stormSurgeShort: string;
  };
  risk: {
    unavailableBadge: string;
    unavailableNotice: string;
    clearBadge: string;
    mappedBadge: string;
    osmDisclaimer: string;
    officialSourceCredits: string;
    datasetLoadError: string;
    loadingDatasets: string;
    outOfBoundsBadge: string;
    offshoreBadge: string;
    pointInspectBadge: string;
    outOfBoundsTitle: string;
    offshoreTitle: string;
    camiguinFallbackTitle: string;
    elevLabel: string;
    slopeLabel: string;
    hibokLabel: string;
    findSafeRoute: string;
    copyShareLink: string;
    copiedLink: string;
    copiedShareLink: string;
    savePng: string;
    savingPng: string;
    savedPng: string;
    printBrief: string;
    exportError: string;
    cardHeading: string;
    cardModePoint: string;
    cardModeArea: string;
    cardGeneratedPrefix: string;
    cardNoRefugeMapped: string;
    cardAreaElevSlope: string;
    cardAreaDistance: string;
    cardHazardsHeading: string;
    cardFacilitiesHeading: string;
    cardCreditsHeading: string;
    outOfBoundsHeading: string;
    outOfBoundsBody: string;
    searchCamiguin: string;
    offshoreHeading: string;
    offshoreBody: string;
    mappedHazardLayers: string;
    nearestFacilitiesHeading: string;
    nearestHospitalLabel: string;
    nearestRefugeLabel: string;
    municipalityOverviewBadge: string;
    barangayOverviewBadge: string;
    municipalityPrefix: string;
    areaOverviewCallout: string;
    fullBoundaryHeading: string;
    emptyTitle: string;
    emptyBody: string;
    openSearchShortcut: string;
  };
  route: {
    preferHazardFreeTitle: string;
    preferHazardFreeSubtitle: string;
    simulateLabel: string;
    simulateHint: string;
    roadNetworkError: string;
    noOriginTitle: string;
    noOriginBody: string;
    openSearch: string;
    loadingRoads: string;
    recommendedRefugePrefix: string;
    osmDisclaimer: string;
    roadDistLabel: string;
    driveLabel: string;
    walkLabel: string;
    hazardFreeFallbackWarning: string;
    hazardsCrossedHeading: string;
    noHazardsCrossed: string;
    destinationHazardHeading: string;
    unreachableTitle: string;
    unreachableFallback: string;
    severedSegmentsHeading: string;
    routeErrorFallback: string;
    blockedSegmentsPrefix: string;
    clearAllBlocks: string;
    noBlockedSegments: string;
    removeBlockAriaPrefix: string;
    focusDestinationAria: string;
  };
  surge: {
    accuracyDisclaimer: string;
    waterLevelHeading: string;
    sliderAriaLabel: string;
    presetsAriaLabel: string;
    baselineLabel: string;
    baselineDetail: string;
    upNoahToggleTitle: string;
    upNoahToggleOn: string;
    upNoahToggleOff: string;
    onLabel: string;
    offLabel: string;
    advisoryReferenceHeading: string;
    ssa1Label: string;
    ssa1Summary: string;
    ssa1Range: string;
    ssa1Detail: string;
    ssa2Label: string;
    ssa2Summary: string;
    ssa2Range: string;
    ssa2Detail: string;
    ssa3Label: string;
    ssa3Summary: string;
    ssa3Range: string;
    ssa3Detail: string;
    ssa4Label: string;
    ssa4Summary: string;
    ssa4Range: string;
    ssa4Detail: string;
  };
  history: {
    selectorAriaLabel: string;
    eraPresent: string;
    era2001: string;
    era1951: string;
    era1871: string;
    illustrativeDisclaimer: string;
    presentBaselineTitle: string;
    presentBaselineBody: string;
    activeOverlayPrefix: string;
    emptyEraPrefix: string;
    eraBadgePrefix: string;
    illustrativeBadge: string;
    impactNotesHeading: string;
    overlay2001Label: string;
    overlay1951Label: string;
    overlay1871Label: string;
  };
  info: {
    missionTitle: string;
    missionAcronym: string;
    missionRoot: string;
    missionBody: string;
    translationNote: string;
    manifestTitle: string;
    officialExtract: string;
    devFixture: string;
    loading: string;
    generatedPrefix: string;
    available: string;
    unavailable: string;
    noAgencySource: string;
    refPrefix: string;
    manifestReadingPrefix: string;
    manifestReadingSuffix: string;
    sourcesTitle: string;
    openLabel: string;
    visitPrefix: string;
    rolePhivolcs: string;
    roleUpNoah: string;
    roleMgb: string;
    roleUsgs: string;
    roleOpenMeteo: string;
    roleNasaFirms: string;
    roleOsm: string;
    roleMapterhorn: string;
    roleProtomaps: string;
    offlineTitle: string;
    onlineBadge: string;
    offlineBadge: string;
    swActiveBadge: string;
    swPendingBadge: string;
    swUnsupportedBadge: string;
    cachedFilesLabel: string;
    precacheButton: string;
    precachingButton: string;
    precacheComplete: string;
    precachePartial: string;
    offlineHint: string;
    tabs: {
      sources: string;
      alertLevels: string;
      emergency: string;
    };
    guide: {
      alertIntro: string;
      alertAttributionPrefix: string;
      alertAttributionLink: string;
      actionStepsHeading: string;
      directoryHeading: string;
      directoryNotice: string;
      scopeNational: string;
      scopeProvincial: string;
      scopeMunicipal: string;
      goBagHeading: string;
      goBagReset: string;
      goBagCategoryEssentials: string;
      goBagCategoryHealth: string;
      goBagCategoryDocuments: string;
      goBagCategoryComms: string;
    };
  };
  savedPlaces: {
    sectionTitle: string;
    saveButton: string;
    savedBadge: string;
    inputPlaceholder: string;
    defaultLabel: string;
    confirmSave: string;
    cancel: string;
    removeAriaPrefix: string;
    limitReachedNote: string;
    nearestQuakePrefix: string;
    noQuakeLabel: string;
    emptyHint: string;
    presetHome: string;
    presetFamily: string;
    presetWork: string;
    localOnlyHint: string;
  };
  lifelines: {
    tabLabel: string;
    heading: string;
    modelNotice: string;
    portsHeading: string;
    waveLabel: string;
    swellLabel: string;
    periodLabel: string;
    dirLabel: string;
    seaStateCalm: string;
    seaStateModerate: string;
    seaStateRough: string;
    seaStateVeryRough: string;
    routeBenoni: string;
    routeBalbagon: string;
    routeGuinsiliban: string;
    airportHeading: string;
    airportName: string;
    airportNote: string;
    linksHeading: string;
    pcgDistrictLabel: string;
    pcgLabel: string;
    camelcoLabel: string;
    caapLabel: string;
    caapAisLabel: string;
    marineDocsLabel: string;
    openLabel: string;
    unavailableBody: string;
    lastUpdatedPrefix: string;
  };
  weatherHud: {
    regionAria: string;
    rainRadarLabel: string;
    playRadar: string;
    pauseRadar: string;
    radarScrubberAria: string;
    radarLoading: string;
    radarOffline: string;
    radarNow: string;
    dryLabel: string;
    rainingLabel: string;
    windFieldLabel: string;
    windCalm: string;
    windBreeze: string;
    windStrong: string;
    windGale: string;
    windUnavailable: string;
    thermalLiveClear: string;
    thermalActiveSingle: string;
    thermalActivePlural: string;
    thermalKeyNotSet: string;
    thermalOpenFirms: string;
    thermalDemoPreview: string;
    thermalDemoBanner: string;
    thermalDemoDismiss: string;
  };
  rain: {
    pillPrefix: string;
    pillUnavailable: string;
    drawerSummary: string;
    modelDerivedBadge: string;
    simulatedBanner: string;
    simulatedExit: string;
    refreshLabel: string;
    radarToggleOn: string;
    radarToggleOff: string;
    levelDryLabel: string;
    levelLightLabel: string;
    levelYellowLabel: string;
    levelOrangeLabel: string;
    levelRedLabel: string;
    levelDryGuidance: string;
    levelLightGuidance: string;
    levelYellowGuidance: string;
    levelOrangeGuidance: string;
    levelRedGuidance: string;
    thresholdLegendHeading: string;
    accumulationHeading: string;
    watchNormal: string;
    watchElevated: string;
    watchHigh: string;
    watchHighNote: string;
    watchElevatedNote: string;
    watchNormalNote: string;
    past1hLabel: string;
    past3hLabel: string;
    past6hLabel: string;
    past24hLabel: string;
    next24hLabel: string;
    timelineHeading: string;
    timelinePastLabel: string;
    timelineNowLabel: string;
    timelineForecastLabel: string;
    peakForecastPrefix: string;
    noForecastPeak: string;
    municipalitiesHeading: string;
    municipalityFlyHint: string;
    previewHeading: string;
    previewLive: string;
    officialLinksHeading: string;
    pagasaMindanaoLabel: string;
    pagasaRainfallLabel: string;
    openLabel: string;
    unavailableTitle: string;
    unavailableBody: string;
    updatedPrefix: string;
  };
  polish: {
    searchTriggerPlaceholder: string;
    searchTriggerAria: string;
    gpsLocateTitle: string;
    gpsLocating: string;
    gpsOutOfCamiguin: string;
    gpsDenied: string;
    presetsHeading: string;
    presetAll: string;
    presetTyphoon: string;
    presetVolcano: string;
    presetClean: string;
    legendToggleLabel: string;
    legendFlood: string;
    legendLandslide: string;
    legendStormSurge: string;
    legendVolcanic: string;
    legendFacilities: string;
    legendRoads: string;
    legendHistory2001: string;
    legendHistory1951: string;
    legendHistory1871: string;
    welcomeTitle: string;
    welcomeBody: string;
    welcomeCheckBarangay: string;
    welcomePlanRoute: string;
    welcomeRainStatus: string;
    welcomeDismiss: string;
    severityBarClear: string;
    severityBarUnavailable: string;
    severityBarLow: string;
    severityBarModerate: string;
    severityBarHigh: string;
    severityBarVeryHigh: string;
  };
  streetView: {
    activeTargetPrefix: string;
    clickMapHint: string;
    embeddedBadge: string;
    hybridBadge: string;
    enter3dButton: string;
    exit3dButton: string;
    openGoogleButton: string;
    headingLabel: string;
    keylessNote: string;
    curatedHeading: string;
    curatedFlyHint: string;
    riskInspectorButton: string;
    facilityStreetLink: string;
  };
  placePhotos: {
    loadingLabel: string;
    placePhotoBadge: string;
    nearbyBadge: string;
    areaReferenceBadge: string;
    expandAria: string;
    prevPhotoAria: string;
    nextPhotoAria: string;
    closeLightboxAria: string;
    openSourceLabel: string;
    noExactPhotoLabel: string;
    openStreetViewShort: string;
  };
  routeExtra: {
    destinationLabel: string;
    autoNearestOption: string;
    savedPlacesGroup: string;
    hospitalsGroup: string;
    portsGroup: string;
    refugesGroup: string;
    alternativesHeading: string;
    roadStepsHeading: string;
    googleMapsButton: string;
  };
  cyclones: {
    tabLabel: string;
    heading: string;
    clearTitle: string;
    clearBody: string;
    inParBadge: string;
    outsideParBadge: string;
    directWatchBadge: string;
    parWatchBadge: string;
    regionalBadge: string;
    flyToStorm: string;
    viewParButton: string;
    pagasaBulletinLabel: string;
    unavailableBody: string;
  };
  measure: {
    hint: string;
    distanceLabel: string;
    bearingLabel: string;
    maxElevLabel: string;
    ascentLabel: string;
    descentLabel: string;
    maxSlopeLabel: string;
    profileHeading: string;
    presetsHeading: string;
    undoLabel: string;
    clearLabel: string;
    emptyTitle: string;
    emptyBody: string;
  };
  pwaInstall: {
    installButton: string;
    installedBadge: string;
    manualHint: string;
  };
}

export const UI_COPY: Record<SupportedLanguage, UiCopy> = {
  en: {
    hud: {
      langToggleLabel: 'Language selector',
      layersLabel: 'LAYERS',
      statusPrefix: 'STATUS:',
    },
    categories: {
      volcanic: 'Volcanic Hazard',
      landslide: 'Landslide Susceptibility',
      flood: 'Flood Hazard',
      storm_surge: 'Storm Surge',
      volcanicShort: 'Volcanic',
      landslideShort: 'Landslide',
      floodShort: 'Flood',
      stormSurgeShort: 'Storm Surge',
    },
    risk: {
      unavailableBadge: 'UNAVAILABLE',
      unavailableNotice: 'Dataset unavailable — verify with MDRRMO/PHIVOLCS',
      clearBadge: 'CLEAR',
      mappedBadge: 'Mapped',
      osmDisclaimer:
        'Public OSM data — verify official evacuation designation with Camiguin PDRRMO/MDRRMO',
      officialSourceCredits: 'OFFICIAL SOURCE CREDITS',
      datasetLoadError: 'DATASET LOAD ERROR',
      loadingDatasets: 'LOADING CAMIGUIN DATASETS…',
      outOfBoundsBadge: 'OUT OF BOUNDS',
      offshoreBadge: 'OFFSHORE',
      pointInspectBadge: 'POINT INSPECT',
      outOfBoundsTitle: 'OUTSIDE CAMIGUIN',
      offshoreTitle: 'OFFSHORE WATER',
      camiguinFallbackTitle: 'CAMIGUIN ISLAND',
      elevLabel: 'ELEV',
      slopeLabel: 'SLOPE',
      hibokLabel: 'HIBOK-HIBOK',
      findSafeRoute: 'Find Safe Route',
      copyShareLink: 'Copy Share Link',
      copiedLink: 'Copied Link',
      copiedShareLink: 'Copied Share Link',
      savePng: 'Save PNG',
      savingPng: 'Saving…',
      savedPng: 'Saved PNG',
      printBrief: 'Print Brief',
      exportError: 'Export failed — try again or use your browser screenshot/print.',
      cardHeading: 'HOUSEHOLD RISK CARD',
      cardModePoint: 'POINT INSPECT',
      cardModeArea: 'AREA OVERVIEW',
      cardGeneratedPrefix: 'Generated',
      cardNoRefugeMapped: 'No refuge mapped — verify with Camiguin PDRRMO/MDRRMO',
      cardAreaElevSlope: 'Varies (click home on map)',
      cardAreaDistance: 'Boundary summary',
      cardHazardsHeading: 'HAZARD ASSESSMENT SUMMARY',
      cardFacilitiesHeading: 'NEAREST REFUGE & HOSPITAL',
      cardCreditsHeading: 'OFFICIAL AGENCY CREDITS & VERIFICATION',
      outOfBoundsHeading: 'Outside Camiguin Island coverage',
      outOfBoundsBody:
        "This coordinate lies outside LANTAW's Camiguin Island bounding box (9.02–9.35°N, 124.55–124.90°E). Hazard status cannot be evaluated here.",
      searchCamiguin: 'SEARCH CAMIGUIN',
      offshoreHeading: 'Offshore water — no land hazard rating',
      offshoreBody:
        'This pin falls outside mapped barangay and municipal land boundaries. Click directly on Camiguin Island land to check local hazard zones and evacuation routing.',
      mappedHazardLayers: 'MAPPED HAZARD LAYERS',
      nearestFacilitiesHeading: 'NEAREST FACILITIES (STRAIGHT-LINE)',
      nearestHospitalLabel: 'NEAREST HOSPITAL',
      nearestRefugeLabel: 'NEAREST REFUGE CANDIDATE',
      municipalityOverviewBadge: 'MUNICIPALITY OVERVIEW',
      barangayOverviewBadge: 'BARANGAY OVERVIEW',
      municipalityPrefix: 'Municipality of',
      areaOverviewCallout:
        'Showing hazards anywhere within this boundary. Click your exact home on the 3D map for elevation and evacuation routing.',
      fullBoundaryHeading: 'FULL BOUNDARY HAZARD INTERSECTIONS',
      emptyTitle: 'NO LOCATION SELECTED',
      emptyBody:
        'Click anywhere on Camiguin Island to inspect local hazards and nearest refuge, or open Spotlight Search to select a barangay boundary.',
      openSearchShortcut: 'OPEN SEARCH (Ctrl+F)',
    },
    route: {
      preferHazardFreeTitle: 'Prefer hazard-free shelters & routes',
      preferHazardFreeSubtitle:
        'Weights active mapped hazard zones higher during routing',
      simulateLabel: 'SIMULATE:',
      simulateHint:
        'Click any road segment on the 3D map to toggle a simulated landslide or flood blockage. Click open terrain to move your origin pin.',
      roadNetworkError: 'ROAD NETWORK LOAD ERROR',
      noOriginTitle: 'NO ORIGIN SELECTED',
      noOriginBody:
        'Click your location on the 3D map (or use Search) to calculate an evacuation route.',
      openSearch: 'OPEN SEARCH',
      loadingRoads: 'LOADING ROAD NETWORK…',
      recommendedRefugePrefix: 'RECOMMENDED REFUGE',
      osmDisclaimer:
        'Public OSM data — verify official evacuation designation with Camiguin PDRRMO/MDRRMO',
      roadDistLabel: 'ROAD DIST',
      driveLabel: 'DRIVE',
      walkLabel: 'WALK',
      hazardFreeFallbackWarning:
        'No completely hazard-free route or refuge is currently reachable. Verify safety with Camiguin PDRRMO/MDRRMO.',
      hazardsCrossedHeading: 'HAZARDS CROSSED ON ROUTE',
      noHazardsCrossed: 'No active mapped hazard zones crossed',
      destinationHazardHeading: 'DESTINATION HAZARD EXPOSURE',
      unreachableTitle: 'ROUTE UNREACHABLE',
      unreachableFallback:
        'The circumferential ring road or spur access is severed by blocked segments.',
      severedSegmentsHeading: 'SEVERED SEGMENTS CUTTING OFF REFUGES',
      routeErrorFallback:
        'Unable to calculate a road route from the selected location.',
      blockedSegmentsPrefix: 'BLOCKED SEGMENTS',
      clearAllBlocks: 'Clear All Blocks',
      noBlockedSegments:
        'No road blocks simulated. Click any road line on the map to sever it.',
      removeBlockAriaPrefix: 'Remove road block',
      focusDestinationAria: 'Focus destination on map',
    },
    surge: {
      accuracyDisclaimer:
        'Approximate 30m-DEM bathtub illustration only — not a real-time hydrodynamic surge forecast. Always cross-check official UP NOAH Storm Surge Advisories (1–4) and Camiguin PDRRMO/MDRRMO instructions.',
      waterLevelHeading: 'WATER LEVEL SCENARIO',
      sliderAriaLabel: 'Storm surge water level in meters',
      presetsAriaLabel: 'Surge level presets',
      baselineLabel: 'BASELINE · NO SURGE',
      baselineDetail:
        'Normal coastal datum. Raise the slider or pick a preset to preview coastal exposure.',
      upNoahToggleTitle: 'UP NOAH Storm Surge (Adv 1–4)',
      upNoahToggleOn: 'Official hazard polygons visible',
      upNoahToggleOff: 'Click to overlay official polygons',
      onLabel: 'ON',
      offLabel: 'OFF',
      advisoryReferenceHeading: 'UP NOAH ADVISORY REFERENCE',
      ssa1Label: 'Low',
      ssa1Summary: 'LOW RANGE · REF. ADV 1',
      ssa1Range: 'Up to 2 m',
      ssa1Detail:
        'Low-lying shorelines and coastal roads may experience wave run-up and minor inundation.',
      ssa2Label: 'Moderate',
      ssa2Summary: 'MODERATE RANGE · REF. ADV 2',
      ssa2Range: '2 – 3 m',
      ssa2Detail:
        'Significant flooding possible along north, east, and west coastal barangays and port aprons.',
      ssa3Label: 'High',
      ssa3Summary: 'HIGH RANGE · REF. ADV 3',
      ssa3Range: '3 – 4 m',
      ssa3Detail:
        'Severe coastal water intrusion expected along exposed stretches of the circumferential road.',
      ssa4Label: 'Very High',
      ssa4Summary: 'EXTREME RANGE · REF. ADV 4',
      ssa4Range: 'Over 4 m',
      ssa4Detail:
        'Catastrophic surge illustration across low-lying coastal settlements. Evacuate inland to high ground.',
    },
    history: {
      selectorAriaLabel: 'Historical era selector',
      eraPresent: 'PRESENT',
      era2001: '2001 HUBANGON',
      era1951: '1951 HIBOK-HIBOK',
      era1871: '1871 OLD VULCAN',
      illustrativeDisclaimer:
        'Illustrative historical zone — verify with PHIVOLCS/PDRRMO',
      presentBaselineTitle: 'PRESENT-DAY BASELINE',
      presentBaselineBody:
        "Compare Camiguin's present coastline and slopes against illustrative reconstructions of the 2001 Hubangon flash flood (TS Nanang), the 1951 Mt. Hibok-Hibok eruption, and the 1871 birth of Old Vulcan.",
      activeOverlayPrefix: 'Active layer rail overlay:',
      emptyEraPrefix: 'No historical reconstruction geometry is loaded for',
      eraBadgePrefix: 'ERA',
      illustrativeBadge: 'Illustrative',
      impactNotesHeading: 'HISTORICAL IMPACT NOTES',
      overlay2001Label: '2001 Hubangon Flood',
      overlay1951Label: '1951 Eruption Zone',
      overlay1871Label: '1871 Old Vulcan',
    },
    info: {
      missionTitle: 'LANTAW · CAMIGUIN 3D HAZARD MAP',
      missionAcronym: 'Local Alert, Navigation, Terrain & Awareness Watch',
      missionRoot: 'Bisaya: "to look out and watch over"',
      missionBody:
        'LANTAW brings public Philippine hazard references, live seismic and weather feeds, and interactive evacuation routing together on a calm 3D hazard map of Camiguin Island so residents and responders can explore local exposure quickly.',
      translationNote:
        'English is the primary reference language. Switch to CEB for community-assisted Cebuano / Bisaya guidance open to local Camiguin MDRRMO and resident review.',
      manifestTitle: 'DATASET MANIFEST',
      officialExtract: 'OFFICIAL EXTRACT',
      devFixture: 'DEV FIXTURE',
      loading: 'LOADING…',
      generatedPrefix: 'Generated:',
      available: 'AVAILABLE',
      unavailable: 'UNAVAILABLE',
      noAgencySource: 'No agency source',
      refPrefix: 'REF',
      manifestReadingPrefix: 'Reading',
      manifestReadingSuffix: 'availability status…',
      sourcesTitle: 'OFFICIAL & OPEN DATA SOURCES',
      openLabel: 'OPEN',
      visitPrefix: 'Visit',
      rolePhivolcs: 'Volcano bulletins & seismic hazards',
      roleUpNoah: 'Flood, landslide & storm surge maps',
      roleMgb: 'Geohazard & landslide assessments',
      roleUsgs: 'Fallback global earthquake feed',
      roleOpenMeteo: 'Live rainfall, wind & weather grid',
      roleNasaFirms: 'Thermal anomaly detections',
      roleOsm: 'Roads, facilities & civic context',
      roleMapterhorn: '3D terrain elevation DEM tiles',
      roleProtomaps: 'PMTiles vector & terrain archive format',
      offlineTitle: 'OFFLINE RESILIENCE / PWA CACHE',
      onlineBadge: 'ONLINE',
      offlineBadge: 'OFFLINE',
      swActiveBadge: 'SW READY',
      swPendingBadge: 'SW STANDBY',
      swUnsupportedBadge: 'NO SW',
      cachedFilesLabel: 'Cached Camiguin Data',
      precacheButton: 'Pre-Cache Island Data',
      precachingButton: 'Caching Island Data…',
      precacheComplete: 'Island hazard & road data cached for offline use.',
      precachePartial: 'Some dataset files could not be cached — check connection and retry.',
      offlineHint:
        'Pre-cache static Camiguin boundaries, hazards, roads, POIs, and history before typhoons or outages.',
      tabs: {
        sources: 'Sources & Offline',
        alertLevels: 'Alert Levels 0–5',
        emergency: 'Emergency & Go-Bag',
      },
      guide: {
        alertIntro:
          'Plain-language reference for volcanic unrest monitoring around Mt. Hibok-Hibok. Active alert declarations come exclusively from official DOST-PHIVOLCS bulletins.',
        alertAttributionPrefix: 'Definitions adapted from',
        alertAttributionLink: 'DOST-PHIVOLCS Volcano Alert Scheme',
        actionStepsHeading: 'RESIDENT ACTION STEPS',
        directoryHeading: 'CAMIGUIN EMERGENCY DIRECTORY',
        directoryNotice:
          'Community reference only — mobile numbers and radio channels can change. Always confirm current municipal MDRRMO hotlines locally, and dial 911 in immediate emergencies.',
        scopeNational: 'NATL',
        scopeProvincial: 'PROV',
        scopeMunicipal: 'MUNI',
        goBagHeading: 'HOUSEHOLD GO-BAG CHECKLIST',
        goBagReset: 'Reset',
        goBagCategoryEssentials: 'ESSENTIALS',
        goBagCategoryHealth: 'HEALTH / ASH',
        goBagCategoryDocuments: 'DOCUMENTS',
        goBagCategoryComms: 'COMMS',
      },
    },
    savedPlaces: {
      sectionTitle: 'MY SAVED PLACES',
      saveButton: 'Save Place',
      savedBadge: 'Saved',
      inputPlaceholder: "Label (e.g. My Home, Mama's House)",
      defaultLabel: 'My Home',
      confirmSave: 'Save',
      cancel: 'Cancel',
      removeAriaPrefix: 'Remove saved place',
      limitReachedNote: 'Saved places limit reached (10/10) — remove one to add another.',
      nearestQuakePrefix: 'Nearest quake',
      noQuakeLabel: 'No recent quake',
      emptyHint: 'Click your home on the map and tap Save Place to bookmark it locally.',
      presetHome: 'My Home',
      presetFamily: "Mama's House",
      presetWork: 'Work / School',
      localOnlyHint: 'Stored only on this device (max 10 places).',
    },
    lifelines: {
      tabLabel: 'LIFELINES',
      heading: 'ISLAND LIFELINES & SEA-STATE',
      modelNotice:
        'Open-Meteo Marine provides wave and swell model guidance only — NOT official PCG trip cancellation status or CAMELCO outage status. Always verify advisories directly with PCG Northern Mindanao and CAMELCO.',
      portsHeading: 'FERRY PORTS · MODEL SEA-STATE',
      waveLabel: 'WAVE',
      swellLabel: 'SWELL',
      periodLabel: 'PERIOD',
      dirLabel: 'DIR',
      seaStateCalm: 'CALM',
      seaStateModerate: 'MODERATE',
      seaStateRough: 'ROUGH',
      seaStateVeryRough: 'VERY ROUGH',
      routeBenoni: 'Benoni–Balingoan gateway',
      routeBalbagon: 'Balbagon–Jagna / Balingoan',
      routeGuinsiliban: 'Guinsiliban–Balingoan',
      airportHeading: 'AVIATION GATEWAY',
      airportName: 'Camiguin Airport (RPMH / CGM)',
      airportNote:
        'Managed by CAAP Area Center X (Mambajao). Verify flight status with your airline and official CAAP notices.',
      linksHeading: 'OFFICIAL ADVISORY CHANNELS',
      pcgDistrictLabel: 'PCG District Northern Mindanao (CGDNM)',
      pcgLabel: 'Philippine Coast Guard (National)',
      camelcoLabel: 'CAMELCO Power Outage Advisories',
      caapLabel: 'CAAP Official Portal',
      caapAisLabel: 'CAAP AIS / eAIP (RPMH)',
      marineDocsLabel: 'Open-Meteo Marine API Docs',
      openLabel: 'OPEN',
      unavailableBody:
        'Sea-state model telemetry is currently unavailable. Verify ferry conditions and trip advisories directly with PCG Northern Mindanao.',
      lastUpdatedPrefix: 'Model updated:',
    },
    weatherHud: {
      regionAria: 'Live weather and thermal controls',
      rainRadarLabel: 'PAGASA RAIN',
      playRadar: 'Play Doppler rain radar loop',
      pauseRadar: 'Pause Doppler rain radar loop',
      radarScrubberAria: 'RainViewer Doppler radar timeline',
      radarLoading: 'SYNCING DOPPLER RADAR…',
      radarOffline: 'RADAR OFFLINE',
      radarNow: 'NOW',
      dryLabel: 'DRY',
      rainingLabel: 'RAINING',
      windFieldLabel: 'PAGASA WIND',
      windCalm: 'LIGHT <20',
      windBreeze: 'MOD 20–38',
      windStrong: 'TCWS #1 39–61',
      windGale: 'GALE 62+ km/h',
      windUnavailable: 'WIND —',
      thermalLiveClear: 'NASA FIRMS VIIRS · 0 ACTIVE HOTSPOTS',
      thermalActiveSingle: '1 ACTIVE HOTSPOT',
      thermalActivePlural: 'ACTIVE HOTSPOTS',
      thermalKeyNotSet: 'NASA FIRMS KEY NOT SET',
      thermalOpenFirms: 'NASA FIRMS',
      thermalDemoPreview: 'DEMO PREVIEW',
      thermalDemoBanner: 'DEMO SIMULATION — NOT LIVE NASA FIRMS DATA',
      thermalDemoDismiss: 'DISMISS',
    },
    rain: {
      pillPrefix: 'RAIN:',
      pillUnavailable: 'UNAV',
      drawerSummary:
        'Live PAGASA-scale rain advisory, 48h past/forecast timeline, and rainfall monitoring for all 5 municipalities plus Mantigue and White Island.',
      modelDerivedBadge: 'MODEL-DERIVED GUIDANCE',
      simulatedBanner: 'SIMULATION PREVIEW — NOT LIVE RAINFALL DATA',
      simulatedExit: 'BACK TO LIVE',
      refreshLabel: 'REFRESH',
      radarToggleOn: 'HIDE RADAR LAYER',
      radarToggleOff: 'SHOW RAIN RADAR',
      levelDryLabel: 'DRY / MINIMAL',
      levelLightLabel: 'LIGHT TO MODERATE',
      levelYellowLabel: 'YELLOW RAIN ADVISORY',
      levelOrangeLabel: 'ORANGE RAIN WARNING',
      levelRedLabel: 'RED RAIN WARNING',
      levelDryGuidance:
        'No significant rainfall detected across the Open-Meteo Camiguin grid. Keep monitoring official PAGASA bulletins during weather disturbances.',
      levelLightGuidance:
        'Light to moderate rain over parts of the island (< 7.5 mm/h). Watch slick mountain roads and localized runoff.',
      levelYellowGuidance:
        'Heavy rain (7.5–15 mm/h) or high slope accumulation. Flooding is possible in low-lying barangays and near river channels.',
      levelOrangeGuidance:
        'Intense rain (15–30 mm/h). Flooding is threatening low-lying areas and mountain drainages—stay alert for possible evacuation.',
      levelRedGuidance:
        'Torrential rain (≥ 30 mm/h). Serious flooding and debris flows expected along steep river basins (e.g., Hubangon) and low-lying coasts. Evacuate immediately if advised.',
      thresholdLegendHeading: 'PAGASA RAINFALL SCALE REFERENCE',
      accumulationHeading: 'ACCUMULATION & FLASH-FLOOD WATCH',
      watchNormal: 'NORMAL',
      watchElevated: 'SLOPE WATCH',
      watchHigh: 'HIGH FLASH-FLOOD WATCH',
      watchHighNote:
        'Sustained heavy totals can saturate volcanic slopes and trigger rapid flash floods or debris flows along steep catchments like Hubangon River.',
      watchElevatedNote:
        'Elevated multi-hour rainfall accumulation—monitor creeks, culverts, and hillside drainage.',
      watchNormalNote:
        'Multi-hour accumulation is within normal range across Camiguin catchments.',
      past1hLabel: '1H',
      past3hLabel: '3H',
      past6hLabel: '6H',
      past24hLabel: '24H',
      next24hLabel: 'NEXT 24H',
      timelineHeading: '48-HOUR RAINFALL TIMELINE (ISLAND PEAK)',
      timelinePastLabel: 'PAST 24H',
      timelineNowLabel: 'NOW',
      timelineForecastLabel: 'NEXT 24H',
      peakForecastPrefix: 'Peak forecast:',
      noForecastPeak: 'Next 24h mostly dry',
      municipalitiesHeading: 'MUNICIPALITIES & OFFSHORE ISLETS',
      municipalityFlyHint: 'Click to frame on 3D map',
      previewHeading: 'PREVIEW ADVISORY TIERS',
      previewLive: 'LIVE',
      officialLinksHeading: 'OFFICIAL DOST-PAGASA BULLETINS',
      pagasaMindanaoLabel: 'PAGASA Mindanao PRSD (Region X)',
      pagasaRainfallLabel: 'PAGASA Heavy Rainfall Warning',
      openLabel: 'OPEN',
      unavailableTitle: 'RAIN TELEMETRY UNAVAILABLE',
      unavailableBody:
        'Live Open-Meteo rainfall telemetry could not be reached. Verify current rainfall advisories directly with DOST-PAGASA Mindanao PRSD and Camiguin PDRRMO.',
      updatedPrefix: 'Grid updated:',
    },
    polish: {
      searchTriggerPlaceholder: 'Search barangay, Mantigue, White Island…',
      searchTriggerAria: 'Search Camiguin locations (Ctrl+F)',
      gpsLocateTitle: 'Check hazard risk at my current GPS location',
      gpsLocating: 'Locating…',
      gpsOutOfCamiguin: 'Your GPS is outside Camiguin Island.',
      gpsDenied: 'Location access unavailable.',
      presetsHeading: 'QUICK FOCUS',
      presetAll: 'ALL',
      presetTyphoon: 'TYPHOON',
      presetVolcano: 'VOLCANO',
      presetClean: 'CLEAN',
      legendToggleLabel: 'LEGEND',
      legendFlood: 'Flood',
      legendLandslide: 'Landslide',
      legendStormSurge: 'Surge',
      legendVolcanic: 'Volcanic',
      legendFacilities: 'Shelters',
      legendRoads: 'Evac Roads',
      legendHistory2001: '2001 Hubangon',
      legendHistory1951: '1951 Eruption',
      legendHistory1871: '1871 Vulcan',
      welcomeTitle: 'Welcome to LANTAW Camiguin',
      welcomeBody:
        'Click anywhere on the island to check flood, landslide, storm surge, and volcanic exposure—or start with one of these:',
      welcomeCheckBarangay: 'Check My Barangay',
      welcomePlanRoute: 'Evacuation Route',
      welcomeRainStatus: 'Rain & Volcano Watch',
      welcomeDismiss: 'Dismiss welcome guide',
      severityBarClear: 'Clear',
      severityBarUnavailable: 'No data',
      severityBarLow: 'Low',
      severityBarModerate: 'Moderate',
      severityBarHigh: 'High',
      severityBarVeryHigh: 'Very High',
    },
    streetView: {
      activeTargetPrefix: 'VIEWPOINT',
      clickMapHint: 'Click any road or barangay on the 3D map, or pick a viewpoint below.',
      embeddedBadge: 'LIVE 360° EMBED',
      hybridBadge: '3D GROUND + GOOGLE 360°',
      enter3dButton: '3D STREET LEVEL',
      exit3dButton: 'ISLAND VIEW',
      openGoogleButton: 'OPEN REAL 360° GOOGLE STREET VIEW',
      headingLabel: 'LOOK DIRECTION',
      keylessNote:
        '3D Street-Level works offline & keyless inside LANTAW. Add optional VITE_GOOGLE_MAPS_API_KEY in apps/web/.env.local to embed live 360° Google photos inline here.',
      curatedHeading: 'CAMIGUIN ROAD VIEWPOINTS',
      curatedFlyHint: 'Fly to road viewpoint',
      riskInspectorButton: 'STREET VIEW',
      facilityStreetLink: 'Street View',
    },
    placePhotos: {
      loadingLabel: 'LOADING PLACE PHOTO…',
      placePhotoBadge: 'PLACE PHOTO',
      nearbyBadge: 'NEARBY',
      areaReferenceBadge: 'AREA REFERENCE',
      expandAria: 'Expand place photo',
      prevPhotoAria: 'Previous photo',
      nextPhotoAria: 'Next photo',
      closeLightboxAria: 'Close photo preview',
      openSourceLabel: 'VIEW ON WIKIMEDIA',
      noExactPhotoLabel: 'No verified photo at this exact spot',
      openStreetViewShort: '360° VIEW',
    },
    routeExtra: {
      destinationLabel: 'TARGET DESTINATION',
      autoNearestOption: 'Auto — Nearest Safe Refuge',
      savedPlacesGroup: 'Saved Places',
      hospitalsGroup: 'Hospitals & Health',
      portsGroup: 'Ports & Airport',
      refugesGroup: 'Schools & Barangay Halls',
      alternativesHeading: 'ALTERNATIVE NEARBY REFUGES',
      roadStepsHeading: 'ROAD CORRIDOR STEPS',
      googleMapsButton: 'NAVIGATE IN GOOGLE MAPS',
    },
    cyclones: {
      tabLabel: 'TYPHOON',
      heading: 'WESTERN PACIFIC & PAR CYCLONE WATCH',
      clearTitle: 'NO ACTIVE TROPICAL CYCLONE NEAR CAMIGUIN',
      clearBody:
        'No active tropical cyclone is currently tracked inside the Philippine Area of Responsibility (PAR) or within 2,500 km of Camiguin Island.',
      inParBadge: 'INSIDE PAR',
      outsideParBadge: 'OUTSIDE PAR',
      directWatchBadge: 'DIRECT WATCH',
      parWatchBadge: 'PAR WATCH',
      regionalBadge: 'REGIONAL',
      flyToStorm: 'FRAME STORM',
      viewParButton: 'VIEW PAR BOUNDARY',
      pagasaBulletinLabel: 'DOST-PAGASA Tropical Cyclone Bulletins',
      unavailableBody:
        'Live tropical cyclone feed is currently unreachable. Verify active storm bulletins directly on DOST-PAGASA.',
    },
    measure: {
      hint: 'Click 2 or more points on the 3D island to measure ground distance and inspect the terrain elevation profile.',
      distanceLabel: 'DISTANCE',
      bearingLabel: 'BEARING',
      maxElevLabel: 'MAX ELEV',
      ascentLabel: 'ASCENT',
      descentLabel: 'DESCENT',
      maxSlopeLabel: 'MAX SLOPE',
      profileHeading: 'TERRAIN ELEVATION PROFILE',
      presetsHeading: 'CAMIGUIN PROFILE PRESETS',
      undoLabel: 'UNDO',
      clearLabel: 'CLEAR',
      emptyTitle: 'CLICK MAP TO START MEASURING',
      emptyBody:
        'Drop point A and point B on Camiguin Island—or load a preset valley/volcano slope below.',
    },
    pwaInstall: {
      installButton: 'INSTALL LANTAW APP',
      installedBadge: 'APP INSTALLED',
      manualHint: 'Tip: Use your browser menu ("Add to Home Screen" / "Install App") to save LANTAW offline.',
    },
  },
  ceb: {
    hud: {
      langToggleLabel: 'Pilii ang pinulongan',
      layersLabel: 'LAYER',
      statusPrefix: 'KAHIMTANG:',
    },
    categories: {
      volcanic: 'Bulkan / Mt. Hibok-Hibok',
      landslide: 'Pagdahili sa Yuta',
      flood: 'Baha',
      storm_surge: 'Dagkong Balod / Storm Surge',
      volcanicShort: 'Bulkan',
      landslideShort: 'Pagdahili',
      floodShort: 'Baha',
      stormSurgeShort: 'Dagkong Balod',
    },
    risk: {
      unavailableBadge: 'WALAY DATOS',
      unavailableNotice:
        'Walay opisyal nga datos nga makita — palihug susiha sa Camiguin MDRRMO/PHIVOLCS',
      clearBadge: 'WALA SA MAPA',
      mappedBadge: 'Namapa',
      osmDisclaimer:
        'Datos gikan sa publikong OSM — palihug susiha ang opisyal nga evacuation center sa Camiguin PDRRMO/MDRRMO',
      officialSourceCredits: 'OPISYAL NGA TINUBDAN SA DATOS',
      datasetLoadError: 'NAPAKYAS PAG-LOAD SA DATOS',
      loadingDatasets: 'GIKUHA PA ANG DATOS SA CAMIGUIN…',
      outOfBoundsBadge: 'GAWAS SA SAKOP',
      offshoreBadge: 'DAGAT',
      pointInspectBadge: 'SUSI SA LUGAR',
      outOfBoundsTitle: 'GAWAS SA CAMIGUIN',
      offshoreTitle: 'DAGAT / OFFSHORE',
      camiguinFallbackTitle: 'ISLA SA CAMIGUIN',
      elevLabel: 'TAAS (ELEV)',
      slopeLabel: 'BAKILID',
      hibokLabel: 'HIBOK-HIBOK',
      findSafeRoute: 'Pangita og Luwas nga Ruta',
      copyShareLink: 'Kopyaha ang Link',
      copiedLink: 'Nakopya na',
      copiedShareLink: 'Nakopya na ang Link',
      savePng: 'I-save ang PNG',
      savingPng: 'Gi-save…',
      savedPng: 'Na-save na PNG',
      printBrief: 'I-print ang Giya',
      exportError: 'Napakyas ang pag-export — sulayi pag-usab o gamita ang screenshot/print sa browser.',
      cardHeading: 'RISK CARD SA PANIMALAY',
      cardModePoint: 'SUSI SA LUGAR',
      cardModeArea: 'SUMADA SA LUGAR',
      cardGeneratedPrefix: 'Gihimo',
      cardNoRefugeMapped: 'Walay namapa nga kasilungan — susiha sa Camiguin PDRRMO/MDRRMO',
      cardAreaElevSlope: 'Nagkalain-lain (pindota ang mapa)',
      cardAreaDistance: 'Sumada sa utlanan',
      cardHazardsHeading: 'SUMADA SA MGA HAZARD',
      cardFacilitiesHeading: 'PINAKADUOL NGA KASILUNGAN UG OSPITAL',
      cardCreditsHeading: 'OPISYAL NGA TINUBDAN UG PAGBERIPIKA',
      outOfBoundsHeading: 'Gawas sa sakop sa Isla sa Camiguin',
      outOfBoundsBody:
        'Kini nga punto naa sa gawas sa sakop sa LANTAW alang sa Isla sa Camiguin (9.02–9.35°N, 124.55–124.90°E). Dili masusi ang hazard status dinhi.',
      searchCamiguin: 'PANGITA SA CAMIGUIN',
      offshoreHeading: 'Dagat (offshore) — walay grado sa hazard sa yuta',
      offshoreBody:
        'Kini nga pin naa sa gawas sa namapa nga utlanan sa barangay ug lungsod. Pindota mismo ang yuta sa Isla sa Camiguin aron makita ang lokal nga hazard ug ruta sa pagbakwit.',
      mappedHazardLayers: 'MGA NAMAPA NGA HAZARD LAYER',
      nearestFacilitiesHeading: 'PINAKADUOL NGA PASILIDAD (TUL-ID NGA DISTANSYA)',
      nearestHospitalLabel: 'PINAKADUOL NGA OSPITAL',
      nearestRefugeLabel: 'POSIBLENG KASILUNGAN',
      municipalityOverviewBadge: 'SUMADA SA LUNGSOD',
      barangayOverviewBadge: 'SUMADA SA BARANGAY',
      municipalityPrefix: 'Lungsod sa',
      areaOverviewCallout:
        'Gipakita dinhi ang mga hazard nga naa sa bisan asang bahin sulod sa utlanan. Pindota ang eksaktong nahimutangan sa inyong balay sa 3D mapa aron makita ang elevation ug ruta sa pagbakwit.',
      fullBoundaryHeading: 'MGA HAZARD SULOD SA TIBUOK UTLANAN',
      emptyTitle: 'WALAY NAPILI NGA LUGAR',
      emptyBody:
        'Pindota bisan asa sa Isla sa Camiguin aron masusi ang lokal nga hazard ug pinakaduol nga kasilungan, o ablihi ang Search aron makapili og barangay.',
      openSearchShortcut: 'ABLIHI ANG SEARCH (Ctrl+F)',
    },
    route: {
      preferHazardFreeTitle: 'Pilii ang ruta ug kasilungan nga layo sa hazard',
      preferHazardFreeSubtitle:
        'Mas gilikayan ang mga aktibo ug namapa nga hazard zone sa paghimo sa ruta',
      simulateLabel: 'SULAYI:',
      simulateHint:
        'Pindota ang bisan unsang bahin sa dalan sa 3D mapa aron mosulay og ali tungod sa baha o pagdahili sa yuta. Pindota ang bakanteng yuta aron ibalhin ang sinugdanan nga pin.',
      roadNetworkError: 'NAPAKYAS PAG-LOAD SA MGA DALAN',
      noOriginTitle: 'WALAY SINUGDANAN NGA NAPILI',
      noOriginBody:
        'Pindota ang inyong lugar sa 3D mapa (o gamita ang Search) aron makalkula ang ruta sa pagbakwit.',
      openSearch: 'ABLIHI ANG SEARCH',
      loadingRoads: 'GIKUHA PA ANG MAPA SA DALAN…',
      recommendedRefugePrefix: 'GIREKOMENDAR NGA KASILUNGAN',
      osmDisclaimer:
        'Datos gikan sa publikong OSM — palihug susiha ang opisyal nga evacuation center sa Camiguin PDRRMO/MDRRMO',
      roadDistLabel: 'LAYO SA DALAN',
      driveLabel: 'SAKAY',
      walkLabel: 'LAKAW',
      hazardFreeFallbackWarning:
        'Walay ruta o kasilungan nga hingpit nga gawas sa namapa nga hazard karon. Palihug susiha ang kahimtang sa Camiguin PDRRMO/MDRRMO.',
      hazardsCrossedHeading: 'MGA HAZARD NGA MAAGIAN SA RUTA',
      noHazardsCrossed: 'Walay namapa nga hazard zone nga maagian',
      destinationHazardHeading: 'HAZARD SA PADULNGAN NGA LUGAR',
      unreachableTitle: 'DILI MAABOT ANG RUTA',
      unreachableFallback:
        'Naputol ang access sa circumferential road o sangang dalan tungod sa mga gi-ali nga bahin.',
      severedSegmentsHeading: 'MGA NAPUTOL NGA DALAN PAINGON SA KASILUNGAN',
      routeErrorFallback:
        'Dili makalkula ang ruta sa dalan gikan sa napili nga lugar.',
      blockedSegmentsPrefix: 'MGA GI-ALI NGA DALAN',
      clearAllBlocks: 'Tangtanga Tanang Ali',
      noBlockedSegments:
        'Walay gi-ali nga dalan karon. Pindota ang bisan unsang dalan sa mapa aron sulayan kini.',
      removeBlockAriaPrefix: 'Tangtanga ang ali sa dalan',
      focusDestinationAria: 'Tan-awa ang padulngan sa mapa',
    },
    surge: {
      accuracyDisclaimer:
        'Gibanabana lang kini nga 30m-DEM bathtub illustration — dili kini tinuod nga storm surge forecast. Palihug susiha kanunay ang opisyal nga UP NOAH Storm Surge Advisories (1–4) ug mando sa Camiguin PDRRMO/MDRRMO.',
      waterLevelHeading: 'GIBANABANA NGA GITAS-ON SA TUBIG',
      sliderAriaLabel: 'Gitas-on sa storm surge sa metro',
      presetsAriaLabel: 'Pilii ang gitas-on sa surge',
      baselineLabel: 'NORMAL · WALAY SURGE',
      baselineDetail:
        'Normal nga lebel sa baybayon. Ipataas ang slider o pagpili og preset aron makita ang epekto sa baybayon.',
      upNoahToggleTitle: 'UP NOAH Storm Surge (Adv 1–4)',
      upNoahToggleOn: 'Makita na ang opisyal nga hazard polygons',
      upNoahToggleOff: 'Pindota aron ipakita ang opisyal nga polygons',
      onLabel: 'ON',
      offLabel: 'OFF',
      advisoryReferenceHeading: 'GIYA SA UP NOAH ADVISORY',
      ssa1Label: 'Ubos',
      ssa1Summary: 'UBOS NGA LEBEL · REF. ADV 1',
      ssa1Range: 'Hangtod 2 m',
      ssa1Detail:
        'Ang mubu nga baybayon ug dalan daplin sa dagat mahimong maigo sa balod ug mabaw nga baha.',
      ssa2Label: 'Kasarangan',
      ssa2Summary: 'KASARANGAN NGA LEBEL · REF. ADV 2',
      ssa2Range: '2 – 3 m',
      ssa2Detail:
        'Posibleng mosaka ang tubig sa amihanan, sidlakan, ug kasadpang baybayon ug palibot sa pantalan.',
      ssa3Label: 'Taas',
      ssa3Summary: 'TAAS NGA LEBEL · REF. ADV 3',
      ssa3Range: '3 – 4 m',
      ssa3Detail:
        'Posibleng mosulod ang dagat sa mga delikado ug mubu nga bahin sa circumferential road.',
      ssa4Label: 'Taas Kaayo',
      ssa4Summary: 'GRABE NGA LEBEL · REF. ADV 4',
      ssa4Range: 'Sobra 4 m',
      ssa4Detail:
        'Bug-at nga pagbaha sa baybayon sumala sa ilustrasyon. Palihug bakwit sa taas nga lugar sa sulod.',
    },
    history: {
      selectorAriaLabel: 'Pilii ang yugto sa kasaysayan',
      eraPresent: 'KARON',
      era2001: '2001 HUBANGON',
      era1951: '1951 HIBOK-HIBOK',
      era1871: '1871 OLD VULCAN',
      illustrativeDisclaimer:
        'Ilustrasyon lang kini sa kasaysayan — palihug susiha sa PHIVOLCS/PDRRMO',
      presentBaselineTitle: 'KAHIMTANG KARON',
      presentBaselineBody:
        'Itandi ang baybayon ug bakilid sa Camiguin karon sa ilustrasyon sa 2001 nga kalit nga baha sa Hubangon (Bagyong Nanang), sa 1951 nga pagbuto sa Mt. Hibok-Hibok, ug sa 1871 nga pagkahimo sa Old Vulcan.',
      activeOverlayPrefix: 'Aktibong overlay sa layer rail:',
      emptyEraPrefix: 'Walay nakarga nga mapa sa kasaysayan alang sa',
      eraBadgePrefix: 'TUIG',
      illustrativeBadge: 'Ilustrasyon',
      impactNotesHeading: 'MGA NOTA SA EPEKTO SA KASAYSAYAN',
      overlay2001Label: '2001 Baha sa Hubangon',
      overlay1951Label: '1951 Eruption Zone',
      overlay1871Label: '1871 Old Vulcan',
    },
    info: {
      missionTitle: 'LANTAW · 3D MAPA SA PELIGRO SA CAMIGUIN',
      missionAcronym: 'Local Alert, Navigation, Terrain & Awareness Watch',
      missionRoot: 'Binisaya: "paglantaw ug pagbantay gikan sa taas"',
      missionBody:
        'Gihiusa sa LANTAW ang publikong mapa sa hazard sa Pilipinas, live nga balita sa linog ug panahon, ug ruta sa pagbakwit sa usa ka kalmado nga 3D mapa sa Isla sa Camiguin aron sayon nga masusi sa mga residente ug responder ang kahimtang sa ilang lugar.',
      translationNote:
        'Pahibalo sa hubad: Ang mga hubad sa Cebuano / Bisaya gitabangan sa komunidad ug abli alang sa pagpaayo o pagsusi sa lokal nga Camiguin MDRRMO ug mga residente.',
      manifestTitle: 'LISTAHAN SA DATOS (MANIFEST)',
      officialExtract: 'OPISYAL NGA EXTRACT',
      devFixture: 'DEV FIXTURE',
      loading: 'GIKUHA PA…',
      generatedPrefix: 'Gihimo:',
      available: 'MAGAMIT',
      unavailable: 'WALAY DATOS',
      noAgencySource: 'Walay opisyal nga ahensya',
      refPrefix: 'REF',
      manifestReadingPrefix: 'Gibasa ang kahimtang sa',
      manifestReadingSuffix: '…',
      sourcesTitle: 'OPISYAL UG BUKAS NGA TINUBDAN',
      openLabel: 'ABLIHI',
      visitPrefix: 'Bisitaha ang',
      rolePhivolcs: 'Mga bulletin sa bulkan ug linog',
      roleUpNoah: 'Mapa sa baha, pagdahili ug storm surge',
      roleMgb: 'Pagsusi sa geohazard ug pagdahili sa yuta',
      roleUsgs: 'Alternatibong balita sa linog sa kalibutan',
      roleOpenMeteo: 'Live nga ulan, hangin ug panahon',
      roleNasaFirms: 'Deteksyon sa kainit o thermal anomalies',
      roleOsm: 'Mga dalan, pasilidad ug mapa sa komunidad',
      roleMapterhorn: '3D elevation terrain tiles (DEM)',
      roleProtomaps: 'Format sa vector ug terrain tiles (PMTiles)',
      offlineTitle: 'OFFLINE NGA PANGANDAM / PWA CACHE',
      onlineBadge: 'ONLINE',
      offlineBadge: 'OFFLINE',
      swActiveBadge: 'ANDAM ANG SW',
      swPendingBadge: 'NAGHULAT ANG SW',
      swUnsupportedBadge: 'WALAY SW',
      cachedFilesLabel: 'Na-cache nga Datos sa Camiguin',
      precacheButton: 'I-cache ang Datos sa Isla',
      precachingButton: 'Gi-cache ang Datos…',
      precacheComplete: 'Na-cache na ang mapa sa hazard ug dalan para sa offline nga paggamit.',
      precachePartial: 'Naay pipila ka file nga wala ma-cache — susiha ang koneksyon ug sulayi pag-usab.',
      offlineHint:
        'I-cache daan ang utlanan, hazard, dalan, pasilidad, ug kasaysayan sa Camiguin sa dili pa ang bagyo o brownout.',
      tabs: {
        sources: 'Tinubdan ug Offline',
        alertLevels: 'Alert Level 0–5',
        emergency: 'Emergency ug Go-Bag',
      },
      guide: {
        alertIntro:
          'Sayon sabton nga giya sa kahimtang sa Mt. Hibok-Hibok. Ang opisyal nga alert level gikan lang gyud sa DOST-PHIVOLCS bulletin.',
        alertAttributionPrefix: 'Ang kahulugan gibase sa',
        alertAttributionLink: 'DOST-PHIVOLCS Volcano Alert Scheme',
        actionStepsHeading: 'MGA BUHATON SA RESIDENTE',
        directoryHeading: 'DIRECTORY SA EMERGENCY SA CAMIGUIN',
        directoryNotice:
          'Giya lang kini gikan sa komunidad — mahimong mausab ang numero ug radyo. Palihug kumpirmaha kanunay ang bag-ong hotline sa lokal nga MDRRMO, ug tawag sa 911 kon dinalian.',
        scopeNational: 'NASY.',
        scopeProvincial: 'PROB.',
        scopeMunicipal: 'LUNG.',
        goBagHeading: 'LISTAHAN SA GO-BAG SA PAMILYA',
        goBagReset: 'I-reset',
        goBagCategoryEssentials: 'NAG-UNA',
        goBagCategoryHealth: 'PANGLAWAS / ABO',
        goBagCategoryDocuments: 'DOKUMENTO',
        goBagCategoryComms: 'KOMUNIKASYON',
      },
    },
    savedPlaces: {
      sectionTitle: 'AKONG GI-SAVE NGA MGA LUGAR',
      saveButton: 'I-save ang Lugar',
      savedBadge: 'Na-save',
      inputPlaceholder: 'Ngalan (pananglitan: Akong Balay, Balay ni Mama)',
      defaultLabel: 'Akong Balay',
      confirmSave: 'I-save',
      cancel: 'Kanselahon',
      removeAriaPrefix: 'Tangtanga ang gi-save nga lugar',
      limitReachedNote: 'Puno na ang lista (10/10) — pagtangtang og usa aron makadugang.',
      nearestQuakePrefix: 'Pinakaduol nga linog',
      noQuakeLabel: 'Walay bag-ong linog',
      emptyHint: 'Pindota ang inyong balay sa mapa ug i-tap ang I-save ang Lugar aron mabutang dinhi.',
      presetHome: 'Akong Balay',
      presetFamily: 'Balay ni Mama',
      presetWork: 'Trabaho / Eskwela',
      localOnlyHint: 'Gi-save lang kini niini nga device (max 10 ka lugar).',
    },
    lifelines: {
      tabLabel: 'LIFELINES',
      heading: 'LIFELINES SA ISLA UG KAHIMTANG SA DAGAT',
      modelNotice:
        'Ang Open-Meteo Marine naghatag lang og model nga giya sa balod ug swell — DILI kini opisyal nga kanselasyon sa biyahe sa PCG o advisory sa brownout sa CAMELCO. Palihug susiha kanunay ang opisyal nga pahibalo sa PCG Northern Mindanao ug CAMELCO.',
      portsHeading: 'MGA PANTALAN · MODEL NGA BALOD',
      waveLabel: 'BALOD',
      swellLabel: 'SWELL',
      periodLabel: 'PERIOD',
      dirLabel: 'DIREK.',
      seaStateCalm: 'LINAW',
      seaStateModerate: 'KASARANGAN',
      seaStateRough: 'BALURON',
      seaStateVeryRough: 'DAGKONG BALOD',
      routeBenoni: 'Benoni–Balingoan nga rota',
      routeBalbagon: 'Balbagon–Jagna / Balingoan',
      routeGuinsiliban: 'Guinsiliban–Balingoan',
      airportHeading: 'TUGPAHANAN (AIRPORT)',
      airportName: 'Camiguin Airport (RPMH / CGM)',
      airportNote:
        'Gidumala sa CAAP Area Center X (Mambajao). Susiha ang kahimtang sa flight sa inyong airline ug opisyal nga pahibalo sa CAAP.',
      linksHeading: 'OPISYAL NGA MGA ADVISORY CHANNEL',
      pcgDistrictLabel: 'PCG District Northern Mindanao (CGDNM)',
      pcgLabel: 'Philippine Coast Guard (Nasyonal)',
      camelcoLabel: 'CAMELCO Advisory sa Kuryente',
      caapLabel: 'Opisyal nga Portal sa CAAP',
      caapAisLabel: 'CAAP AIS / eAIP (RPMH)',
      marineDocsLabel: 'Open-Meteo Marine API Docs',
      openLabel: 'ABLIHI',
      unavailableBody:
        'Walay makuha nga model sa kahimtang sa dagat karon. Palihug susiha ang kahimtang sa biyahe ug pantalan direkta sa PCG Northern Mindanao.',
      lastUpdatedPrefix: 'Katapusang update:',
    },
    weatherHud: {
      regionAria: 'Kontrol sa live nga panahon ug thermal',
      rainRadarLabel: 'PAGASA ULAN',
      playRadar: 'Padagana ang Doppler radar loop',
      pauseRadar: 'Hunonga ang Doppler radar loop',
      radarScrubberAria: 'Timeline sa RainViewer Doppler radar',
      radarLoading: 'GIKUHA ANG RADAR…',
      radarOffline: 'RADAR OFFLINE',
      radarNow: 'KARON',
      dryLabel: 'UGA',
      rainingLabel: 'NAG-ULAN',
      windFieldLabel: 'PAGASA HANGIN',
      windCalm: 'HINAY <20',
      windBreeze: 'KASARANGAN 20–38',
      windStrong: 'TCWS #1 39–61',
      windGale: 'KUSOG 62+ km/h',
      windUnavailable: 'HANGIN —',
      thermalLiveClear: 'NASA FIRMS VIIRS · 0 AKTIBO NGA HOTSPOT',
      thermalActiveSingle: '1 AKTIBO NGA HOTSPOT',
      thermalActivePlural: 'AKTIBO NGA HOTSPOTS',
      thermalKeyNotSet: 'WALAY NASA FIRMS KEY',
      thermalOpenFirms: 'NASA FIRMS',
      thermalDemoPreview: 'DEMO PREVIEW',
      thermalDemoBanner: 'DEMO SIMULATION — DILI TINOOD NGA NASA FIRMS DATOS',
      thermalDemoDismiss: 'ISIRA',
    },
    rain: {
      pillPrefix: 'ULAN:',
      pillUnavailable: 'WALAY DATOS',
      drawerSummary:
        'Live nga rain advisory subay sa PAGASA scale, 48-oras nga timeline sa ulan, ug monitoring sa 5 ka lungsod apil ang Mantigue ug White Island.',
      modelDerivedBadge: 'MODEL NGA GIYA LANG',
      simulatedBanner: 'SIMULATION PREVIEW — DILI TINOOD NGA LIVE NGA ULAN',
      simulatedExit: 'BALIK SA LIVE',
      refreshLabel: 'I-REFRESH',
      radarToggleOn: 'TAGOI ANG RADAR',
      radarToggleOff: 'IPAKITA ANG RAIN RADAR',
      levelDryLabel: 'UGA / GAMAY LANG',
      levelLightLabel: 'HINAY HANGTOD KASARANGAN',
      levelYellowLabel: 'YELLOW RAIN ADVISORY',
      levelOrangeLabel: 'ORANGE RAIN WARNING',
      levelRedLabel: 'RED RAIN WARNING',
      levelDryGuidance:
        'Walay kusog nga ulan nga nakita sa Open-Meteo grid sa Camiguin. Padayon sa pagsusi sa opisyal nga bulletin sa PAGASA kon adunay bagyo o ulan.',
      levelLightGuidance:
        'Hinay hangtod kasarangan nga ulan (< 7.5 mm/h). Mag-amping sa dangog nga dalan ug baha sa mubu nga kanal.',
      levelYellowGuidance:
        'Kusog nga ulan (7.5–15 mm/h) o taas nga natigom nga ulan. Posible ang pagbaha sa mubu nga barangay ug daplin sa sapa.',
      levelOrangeGuidance:
        'Kusog kaayo nga ulan (15–30 mm/h). Peligro ang pagbaha sa mubu nga lugar ug bakilid—pangandam alang sa posibleng pagbakwit.',
      levelRedGuidance:
        'Grabe nga pagbunok sa ulan (≥ 30 mm/h). Grabe nga baha ug pagdahili posible sa mga sapa sama sa Hubangon ug mubu nga baybayon. Bakwit dayon kon gimando sa MDRRMO.',
      thresholdLegendHeading: 'SUNDANAN SA PAGASA RAINFALL SCALE',
      accumulationHeading: 'NATIGOM NGA ULAN UG FLASH-FLOOD WATCH',
      watchNormal: 'NORMAL',
      watchElevated: 'BANTAY SA BAKILID',
      watchHigh: 'TAAS NGA FLASH-FLOOD WATCH',
      watchHighNote:
        'Ang padayon nga kusog nga ulan makapahumok sa yuta ug makahatag og kalit nga baha o debris flow sa mga sapa sama sa Hubangon.',
      watchElevatedNote:
        'Taas ang natigom nga ulan sa miaging mga oras—bantayi ang sapa, kanal, ug mga bakilid.',
      watchNormalNote:
        'Normal lang ang natigom nga ulan sa mga sapa ug bukid sa Camiguin karon.',
      past1hLabel: '1 ORAS',
      past3hLabel: '3 ORAS',
      past6hLabel: '6 ORAS',
      past24hLabel: '24 ORAS',
      next24hLabel: 'SUNOD 24H',
      timelineHeading: '48-ORAS NGA TIMELINE SA ULAN (ISLA)',
      timelinePastLabel: 'MIAGING 24H',
      timelineNowLabel: 'KARON',
      timelineForecastLabel: 'SUNOD 24H',
      peakForecastPrefix: 'Pinakakusog nga forecast:',
      noForecastPeak: 'Halos uga sa sunod 24 oras',
      municipalitiesHeading: 'MGA LUNGSOD UG ISLA SA GAWAS',
      municipalityFlyHint: 'Pindota aron itutok ang 3D mapa',
      previewHeading: 'TAN-AWA ANG MGA LEBEL (PREVIEW)',
      previewLive: 'LIVE',
      officialLinksHeading: 'OPISYAL NGA BULLETIN SA DOST-PAGASA',
      pagasaMindanaoLabel: 'PAGASA Mindanao PRSD (Region X)',
      pagasaRainfallLabel: 'PAGASA Heavy Rainfall Warning',
      openLabel: 'ABLIHI',
      unavailableTitle: 'WALAY MAKUHA NGA DATOS SA ULAN',
      unavailableBody:
        'Wala makuha ang live nga datos sa ulan gikan sa Open-Meteo karon. Palihug susiha direkta ang DOST-PAGASA Mindanao PRSD ug Camiguin PDRRMO.',
      updatedPrefix: 'Katapusang update:',
    },
    polish: {
      searchTriggerPlaceholder: 'Pangitaa ang barangay, Mantigue, White Island…',
      searchTriggerAria: 'Pangitaa ang lugar sa Camiguin (Ctrl+F)',
      gpsLocateTitle: 'Susiha ang peligro sa akong GPS nga lokasyon',
      gpsLocating: 'Gipangita…',
      gpsOutOfCamiguin: 'Ang imong GPS naa sa gawas sa Isla sa Camiguin.',
      gpsDenied: 'Dili makuha ang lokasyon karon.',
      presetsHeading: 'DALI NGA FOCUS',
      presetAll: 'TANAN',
      presetTyphoon: 'BAGYO',
      presetVolcano: 'BULKAN',
      presetClean: 'LIMPYO',
      legendToggleLabel: 'LEYENDA',
      legendFlood: 'Baha',
      legendLandslide: 'Pagdahili',
      legendStormSurge: 'Balod',
      legendVolcanic: 'Bulkan',
      legendFacilities: 'Bakwitanan',
      legendRoads: 'Dalan Bakwit',
      legendHistory2001: '2001 Hubangon',
      legendHistory1951: '1951 Pagbuto',
      legendHistory1871: '1871 Vulcan',
      welcomeTitle: 'Maayong Pag-abot sa LANTAW Camiguin',
      welcomeBody:
        'Pindota bisan asa sa isla aron makita ang peligro sa baha, pagdahili, storm surge, ug bulkan—o sugdi dinhi:',
      welcomeCheckBarangay: 'Susiha Akong Barangay',
      welcomePlanRoute: 'Ruta sa Pagbakwit',
      welcomeRainStatus: 'Ulan ug Bulkan',
      welcomeDismiss: 'Isira ang giya',
      severityBarClear: 'Luwas',
      severityBarUnavailable: 'Walay datos',
      severityBarLow: 'Ubos',
      severityBarModerate: 'Kasarangan',
      severityBarHigh: 'Taas',
      severityBarVeryHigh: 'Grabe',
    },
    streetView: {
      activeTargetPrefix: 'LOKASYON',
      clickMapHint: 'Pindota ang bisan unsang dalan o barangay sa 3D mapa, o pilia sa ubos.',
      embeddedBadge: 'LIVE 360° EMBED',
      hybridBadge: '3D GROUND + GOOGLE 360°',
      enter3dButton: '3D STREET LEVEL',
      exit3dButton: 'BALIK SA ISLA',
      openGoogleButton: 'ABLIHI ANG TINOOD NGA 360° GOOGLE STREET VIEW',
      headingLabel: 'DIREKSYON SA TAN-AW',
      keylessNote:
        'Ang 3D Street-Level mogana direkta dinhi nga walay API key. Puwede magdugang og VITE_GOOGLE_MAPS_API_KEY sa apps/web/.env.local aron makita ang live 360° litrato direkta sa panel.',
      curatedHeading: 'MGA DALAN UG LUGAR SA CAMIGUIN',
      curatedFlyHint: 'Adto sa dalan nga lokasyon',
      riskInspectorButton: 'STREET VIEW',
      facilityStreetLink: 'Street View',
    },
    placePhotos: {
      loadingLabel: 'GIKUHA ANG LITRATO…',
      placePhotoBadge: 'LITRATO SA LUGAR',
      nearbyBadge: 'DUOL NGA LITRATO',
      areaReferenceBadge: 'REPERENSYA SA LUNGSOD',
      expandAria: 'Padak-a ang litrato',
      prevPhotoAria: 'Miaging litrato',
      nextPhotoAria: 'Sunod nga litrato',
      closeLightboxAria: 'Isira ang litrato',
      openSourceLabel: 'TAN-AWA SA WIKIMEDIA',
      noExactPhotoLabel: 'Walay beripikado nga litrato dinhi',
      openStreetViewShort: '360° TAN-AW',
    },
    routeExtra: {
      destinationLabel: 'DESTINASYON SA PAGBAKWIT',
      autoNearestOption: 'Auto — Pinakaduol nga Bakwitanan',
      savedPlacesGroup: 'Gi-save nga Lugar',
      hospitalsGroup: 'Ospital ug Health Center',
      portsGroup: 'Pantalan ug Airport',
      refugesGroup: 'Eskwelahan ug Barangay Hall',
      alternativesHeading: 'UBAN PANG DUOL NGA BAKWITANAN',
      roadStepsHeading: 'MGA DALAN NGA AGIAN',
      googleMapsButton: 'ABLIHI SA GOOGLE MAPS',
    },
    cyclones: {
      tabLabel: 'BAGYO',
      heading: 'BANTAY SA BAGYO UG PAR (WESTERN PACIFIC)',
      clearTitle: 'WALAY AKTIBO NGA BAGYO DUOL SA CAMIGUIN',
      clearBody:
        'Walay nakita nga aktibong bagyo sulod sa Philippine Area of Responsibility (PAR) o sulod sa 2,500 km gikan sa Isla sa Camiguin karon.',
      inParBadge: 'SULOD SA PAR',
      outsideParBadge: 'GAWAS SA PAR',
      directWatchBadge: 'DIREKTA NGA BANTAY',
      parWatchBadge: 'PAR WATCH',
      regionalBadge: 'REHIYONAL',
      flyToStorm: 'TAN-AWA ANG BAGYO',
      viewParButton: 'TAN-AWA ANG PAR',
      pagasaBulletinLabel: 'Opisyal nga DOST-PAGASA Bulletin sa Bagyo',
      unavailableBody:
        'Wala makuha ang live nga datos sa bagyo karon. Palihug susiha direkta ang opisyal nga DOST-PAGASA.',
    },
    measure: {
      hint: 'Pindota ang 2 o labaw pa ka punto sa 3D isla aron sukdon ang gilay-on ug makita ang taas sa yuta (elevation profile).',
      distanceLabel: 'GILAY-ON',
      bearingLabel: 'DIREKSYON',
      maxElevLabel: 'TAAS',
      ascentLabel: 'SAKA',
      descentLabel: 'LUGSONG',
      maxSlopeLabel: 'BAKILID',
      profileHeading: 'ELEVATION PROFILE SA YUTA',
      presetsHeading: 'ANDAM NGA PROFILE SA CAMIGUIN',
      undoLabel: 'IBALIK',
      clearLabel: 'LIMPYOHI',
      emptyTitle: 'PINDOTA ANG MAPA ARON MAGSUKOD',
      emptyBody:
        'Ibutang ang punto A ug punto B sa Camiguin—o pilia ang usa ka preset sa ubos.',
    },
    pwaInstall: {
      installButton: 'I-INSTALL ANG LANTAW APP',
      installedBadge: 'NA-INSTALL NA',
      manualHint: 'Tip: Gamita ang menu sa browser ("Add to Home Screen" / "Install App") aron ma-save ang LANTAW.',
    },
  },
};

export function getUiCopy(lang: SupportedLanguage = 'en'): UiCopy {
  return lang === 'ceb' ? UI_COPY.ceb : UI_COPY.en;
}

import { DEFAULT_DISCLAIMER, MESSAGE_KEYS } from './constants';
import type {
  HazardCategory,
  HazardCategoryAssessment,
  HazardSeverityLabel,
  HazardSeverityLevel,
  SupportedLanguage,
} from './types';

export interface HazardTranslation {
  headline: string;
  guidance: string;
}

export type SlopeSteepnessBand =
  | 'unknown'
  | 'gentle'
  | 'moderate'
  | 'steep'
  | 'very_steep';

export interface SlopeSteepnessTranslation {
  band: SlopeSteepnessBand;
  label: string;
}

export const CEBUANO_DISCLAIMER =
  'Alang lamang kini sa kasayuran ug pagpangandam. Palihug susiha kanunay ang mga mando sa pagbakwit, utlanan sa hazard, ug kahimtang sa evacuation center sa Camiguin PDRRMO, inyong lokal nga MDRRMO, ug DOST-PHIVOLCS.';

const CATEGORY_LABELS: Record<HazardCategory, string> = {
  volcanic: 'Volcanic hazard',
  landslide: 'Landslide',
  flood: 'Flood',
  storm_surge: 'Storm surge',
};

const CATEGORY_LABELS_CEB: Record<HazardCategory, string> = {
  volcanic: 'Bulkan / Mt. Hibok-Hibok',
  landslide: 'Pagdahili sa Yuta',
  flood: 'Baha',
  storm_surge: 'Dagkong Balod / Storm Surge',
};

export const SEVERITY_LABELS: Record<HazardSeverityLevel, HazardSeverityLabel> = {
  1: 'Low',
  2: 'Moderate',
  3: 'High',
  4: 'Very High',
};

const SEVERITY_LABELS_CEB: Record<HazardSeverityLevel, string> = {
  1: 'Ubos',
  2: 'Kasarangan',
  3: 'Taas',
  4: 'Taas Kaayo',
};

/**
 * Structured English message table keyed by category and severity.
 * Message keys align with `MESSAGE_KEYS` to support localization.
 */
const PRESENT_COPY_EN: Record<HazardCategory, Record<HazardSeverityLevel, HazardTranslation>> = {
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

const PRESENT_COPY_CEB: Record<HazardCategory, Record<HazardSeverityLevel, HazardTranslation>> = {
  volcanic: {
    4: {
      headline: 'Taas Kaayo nga peligro sa Bulkan / Mt. Hibok-Hibok',
      guidance:
        'Palihug bakwit dayon kon adunay alerto; likayi ang agianan sa pyroclastic flow ug susiha ang exclusion zone sa PHIVOLCS ug inyong MDRRMO.',
    },
    3: {
      headline: 'Taas nga peligro sa Bulkan / Mt. Hibok-Hibok',
      guidance:
        'Posibleng maagian kini sa lava o lahar. Hibaloi ang inyong ruta paingon sa luwas nga lugar sa sulod ug sunda ang pahimangno sa DOST-PHIVOLCS.',
    },
    2: {
      headline: 'Kasarangan nga peligro sa Bulkan / Mt. Hibok-Hibok',
      guidance:
        'Posibleng maabot sa abo, gagmay nga bato, o agos gikan sa bulkan. Bantayi kanunay ang mga bulletin gikan sa PHIVOLCS.',
    },
    1: {
      headline: 'Ubos nga peligro sa Bulkan / Mt. Hibok-Hibok (ashfall)',
      guidance:
        'Mas lagmit kini maabot sa hinay nga abo (ashfall). Andama ang mask, taboni ang tinubdan sa tubig, ug sunda ang pahimangno sa barangay.',
    },
  },
  landslide: {
    4: {
      headline: 'Taas Kaayo nga risgo sa Pagdahili sa Yuta',
      guidance:
        'Grabe ka bakilid o humok ang yuta. Palihug bakwit sa dili pa mobundak o magdugay ang ulan ug likayi ang mga gipangputol nga bakilid daplin sa dalan.',
    },
    3: {
      headline: 'Taas nga risgo sa Pagdahili sa Yuta',
      guidance:
        'Dako ang posibilidad nga modahili ang yuta kon kusog ang ulan o linog. Pangandam na sa pagbalhin og mas lig-on ug patag nga lugar.',
    },
    2: {
      headline: 'Kasarangan nga risgo sa Pagdahili sa Yuta',
      guidance:
        'Mahimong adunay gagmay nga pagdahili human sa taas nga pag-ulan. Bantayi ang mga liki sa yuta, nagkiling nga kahoy, o lapokon nga tubig.',
    },
    1: {
      headline: 'Ubos nga risgo sa Pagdahili sa Yuta',
      guidance:
        'Mas ubos ang namapa nga risgo, apan mahimo gihapong adunay ginagmay nga agos sa lapok ug bato panahon sa kusog kaayo nga ulan.',
    },
  },
  flood: {
    4: {
      headline: 'Taas Kaayo nga peligro sa Baha',
      guidance:
        'Posibleng molalom ug mokusog ang sulog sa tubig. Palihug balhin dayon sa taas nga lugar kon adunay pasidaan sa kusog nga ulan.',
    },
    3: {
      headline: 'Taas nga peligro sa Baha',
      guidance:
        'Dako ang posibleng pagbaha panahon sa kusog kaayo nga ulan (sama sa 100-year nga mapa). Likayi ang mubu nga dalan ug tabokanan sa sapa.',
    },
    2: {
      headline: 'Kasarangan nga peligro sa Baha',
      guidance:
        'Posibleng mosaka ang tubig panahon sa kusog nga ulan (sama sa 25-year nga mapa). Plano na og laing agianan paingon sa taas nga lugar.',
    },
    1: {
      headline: 'Ubos nga peligro sa Baha',
      guidance:
        'Mahimong adunay mabaw nga pagtigom sa tubig panahon sa kanunay nga ulan. Hinloi ang mga kanal ug bantayi ang pahimangno sa panahon.',
    },
  },
  storm_surge: {
    4: {
      headline: 'Taas Kaayo nga peligro sa Dagkong Balod / Storm Surge',
      guidance:
        'Peligruso kaayo ang pagtaas sa dagat kon kusog ang bagyo. Palihug bakwit og layo sa baybayon ug paingon sa taas nga lugar sa dili pa mokusog ang pasidaan.',
    },
    3: {
      headline: 'Taas nga peligro sa Dagkong Balod / Storm Surge',
      guidance:
        'Posibleng mobaha ang baybayon tungod sa kusog nga bagyo. Sunda ang sayo nga mando sa pagbakwit gikan sa baybayon.',
    },
    2: {
      headline: 'Kasarangan nga peligro sa Dagkong Balod / Storm Surge',
      guidance:
        'Mahimong mosaka ang tubig-dagat ug kusog ang balod panahon sa bagyo. Likayi ang mubu nga dalan daplin sa dagat ug balhin sa sulod.',
    },
    1: {
      headline: 'Ubos nga peligro sa Dagkong Balod / Storm Surge',
      guidance:
        'Posibleng adunay ginagmay nga pagsaka sa tubig sa baybayon kon adunay bagyo. Bantayi ang storm surge advisory sa PAGASA.',
    },
  },
};

export const STATUS_MESSAGE_KEYS = {
  unavailable: MESSAGE_KEYS.HAZARD_DATASET_UNAVAILABLE,
  clear: 'hazard.not_in_mapped_zone',
  present: 'hazard.mapped_zone_present',
} as const;

export function getDisclaimer(lang: SupportedLanguage = 'en'): string {
  return lang === 'ceb' ? CEBUANO_DISCLAIMER : DEFAULT_DISCLAIMER;
}

export function getCategoryLabel(
  category: HazardCategory,
  lang: SupportedLanguage = 'en',
): string {
  return lang === 'ceb' ? CATEGORY_LABELS_CEB[category] : CATEGORY_LABELS[category];
}

export function getSeverityLabel(
  severity: HazardSeverityLevel,
  lang: SupportedLanguage = 'en',
): string {
  return lang === 'ceb' ? SEVERITY_LABELS_CEB[severity] : SEVERITY_LABELS[severity];
}

export function translateSlopeSteepness(
  slopeDeg: number | null,
  lang: SupportedLanguage = 'en',
): SlopeSteepnessTranslation {
  if (slopeDeg === null || !Number.isFinite(slopeDeg)) {
    return { band: 'unknown', label: lang === 'ceb' ? 'Walay datos' : 'N/A' };
  }
  if (slopeDeg < 8) {
    return {
      band: 'gentle',
      label: lang === 'ceb' ? 'Patag o Hinay nga Bakilid' : 'Gentle',
    };
  }
  if (slopeDeg < 18) {
    return {
      band: 'moderate',
      label: lang === 'ceb' ? 'Kasarangan nga Bakilid' : 'Moderate',
    };
  }
  if (slopeDeg < 30) {
    return { band: 'steep', label: lang === 'ceb' ? 'Bakilid' : 'Steep' };
  }
  return {
    band: 'very_steep',
    label: lang === 'ceb' ? 'Grabe ka Bakilid' : 'Very Steep',
  };
}

export function translateLocationHeadline(
  status: 'offshore' | 'out_of_bounds',
  lang: SupportedLanguage = 'en',
): string {
  if (status === 'out_of_bounds') {
    return lang === 'ceb'
      ? 'Gawas sa sakop sa Isla sa Camiguin'
      : 'Outside Camiguin Island coverage';
  }
  return lang === 'ceb'
    ? 'Dagat (offshore) — gawas sa namapa nga utlanan sa yuta'
    : 'Offshore water — outside mapped land boundaries';
}

export function translateOverallHeadline(
  categories: readonly Pick<HazardCategoryAssessment, 'status' | 'highestSeverityLevel'>[],
  lang: SupportedLanguage = 'en',
): string {
  const present = categories.filter((c) => c.status === 'present');
  const unavailableCount = categories.filter((c) => c.status === 'unavailable').length;

  if (present.length > 0) {
    let highest: HazardSeverityLevel = 1;
    for (const item of present) {
      if (item.highestSeverityLevel !== null && item.highestSeverityLevel > highest) {
        highest = item.highestSeverityLevel;
      }
    }
    if (lang === 'ceb') {
      const unavailableSuffix =
        unavailableCount > 0 ? ` (${unavailableCount} walay datos)` : '';
      return `${SEVERITY_LABELS_CEB[highest]} nga namapa nga hazard sa ${present.length} ka kategorya${unavailableSuffix}`;
    }
    const categoryWord = present.length === 1 ? 'category' : 'categories';
    const unavailableSuffix =
      unavailableCount > 0 ? ` (${unavailableCount} unavailable)` : '';
    return `${SEVERITY_LABELS[highest]} hazard exposure in ${present.length} mapped ${categoryWord}${unavailableSuffix}`;
  }

  if (unavailableCount > 0) {
    if (lang === 'ceb') {
      return `Walay nakita sa magamit nga mapa — ${unavailableCount} ka kategorya walay datos`;
    }
    const categoryWord = unavailableCount === 1 ? 'category' : 'categories';
    return `No hazards in available layers — ${unavailableCount} ${categoryWord} unavailable`;
  }

  return lang === 'ceb'
    ? 'Wala sa namapa nga hazard zone'
    : 'Not in mapped hazard zones';
}

export function translateHazardCategory(
  category: HazardCategory,
  severity: HazardSeverityLevel | null,
  status: 'present' | 'clear' | 'unavailable',
  lang: SupportedLanguage = 'en',
): HazardTranslation {
  if (lang === 'ceb') {
    const label = CATEGORY_LABELS_CEB[category];

    if (status === 'unavailable') {
      return {
        headline: `Walay datos sa ${label}`,
        guidance:
          'Walay opisyal nga datos nga makita — palihug susiha sa Camiguin MDRRMO/PHIVOLCS. Ayaw dayon isipa nga luwas kini nga lugar.',
      };
    }

    if (status === 'clear') {
      return {
        headline: 'Wala sa namapa nga hazard zone',
        guidance: `Gawas sa namapa nga lugar sa ${label}. Hinumdumi nga ang opisyal nga mapa basin dili makapakita sa tanang gagmay nga kanal o bakilid — padayon sa pagbantay sa mga pahimangno sa inyong lugar.`,
      };
    }

    if (severity === null) {
      return {
        headline: `Adunay namapa nga ${label}`,
        guidance: `Kini nga lugar nasulod sa namapa nga hazard zone alang sa ${label}. Palihug susiha ang detalye sa MDRRMO/PHIVOLCS.`,
      };
    }

    return PRESENT_COPY_CEB[category][severity];
  }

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

  return PRESENT_COPY_EN[category][severity];
}

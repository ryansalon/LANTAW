import { AGENCY_LINKS, type SupportedLanguage } from '@lantaw/core';

export const PHIVOLCS_ATTRIBUTION_URL = AGENCY_LINKS.PHIVOLCS;

export interface AlertLevelEntry {
  level: 0 | 1 | 2 | 3 | 4 | 5;
  badge: string;
  color: string;
  title: Record<SupportedLanguage, string>;
  meaning: Record<SupportedLanguage, string>;
  actions: Record<SupportedLanguage, readonly string[]>;
}

/**
 * DOST-PHIVOLCS Volcano Alert Level Scheme (0–5), adapted as plain-language
 * resident reference for Mt. Hibok-Hibok and Camiguin Island awareness.
 * Source: DOST-PHIVOLCS (https://www.phivolcs.dost.gov.ph/).
 */
export const PHIVOLCS_ALERT_LEVELS: readonly AlertLevelEntry[] = [
  {
    level: 0,
    badge: 'LEVEL 0',
    color: '#00e676',
    title: {
      en: 'Normal (Quiet / No Alert)',
      ceb: 'Normal (Hilom / Walay Alert)',
    },
    meaning: {
      en: 'Background quiet state. Earthquakes, gas, and ground deformation are at normal baseline levels. No magmatic eruption is expected.',
      ceb: 'Normal ug hilom ang kahimtang sa bulkan. Ang linog, gas, ug paghubag sa yuta naa sa normal nga lebel. Walay gilauman nga pagbuto sa magma.',
    },
    actions: {
      en: [
        'Stay aware through official DOST-PHIVOLCS bulletins.',
        'Avoid entering the permanent danger zone (PDZ) near the crater due to sudden steam bursts, rockfalls, or landslides.',
        'Save your household location and know your nearest evacuation center ahead of time.',
      ],
      ceb: [
        'Magpadayon sa pagbantay sa opisyal nga bulletin sa DOST-PHIVOLCS.',
        'Likayi ang pagsulod sa permanent danger zone (PDZ) duol sa baba sa bulkan tungod sa kalit nga alisngaw, pagkahulog sa bato, o pagdahili sa yuta.',
        'I-save ang nahimutangan sa inyong balay ug ilha daan ang pinakaduol nga evacuation center.',
      ],
    },
  },
  {
    level: 1,
    badge: 'LEVEL 1',
    color: '#f0d060',
    title: {
      en: 'Abnormal (Low-Level Unrest)',
      ceb: 'Abnormal (Ubos nga Kalihokan)',
    },
    meaning: {
      en: 'Slight unrest above baseline, such as minor volcanic earthquakes, weak steam/gas emissions, or slight ground swelling. Eruption is unlikely soon, but sudden steam-driven blasts can happen.',
      ceb: 'Adunay gamay nga paglihok labaw sa normal, sama sa hinay nga linog sa bulkan, gamay nga aso o gas, o gamay nga paghubag sa yuta. Dili pa hapit ang pagbuto, apan posible ang kalit nga steam explosion.',
    },
    actions: {
      en: [
        'Do not enter the 4 km Permanent Danger Zone (PDZ) or any zone restricted by DOST-PHIVOLCS.',
        'Check your family go-bag, dust masks, flashlights, and important documents.',
        'Monitor updates from DOST-PHIVOLCS, Camiguin PDRRMO, and your local MDRRMO.',
      ],
      ceb: [
        'Ayaw pagsulod sa 4 km Permanent Danger Zone (PDZ) o bisan unsang gidili nga lugar sumala sa DOST-PHIVOLCS.',
        'Susiha ang go-bag sa pamilya, dust masks, flashlight, ug importante nga mga dokumento.',
        'Sunda ang mga pahibalo gikan sa DOST-PHIVOLCS, Camiguin PDRRMO, ug inyong lokal nga MDRRMO.',
      ],
    },
  },
  {
    level: 2,
    badge: 'LEVEL 2',
    color: '#ff9500',
    title: {
      en: 'Increasing Unrest (Moderate Unrest)',
      ceb: 'Nagkataas nga Kalihokan (Kasarangan)',
    },
    meaning: {
      en: 'Clearly elevated earthquakes, ground deformation, and gas emissions — possible magma intrusion underground. Activity may or may not lead to an eruption.',
      ceb: 'Klaro ang pagsaka sa mga linog, paghubag sa yuta, ug pagbuga sa gas — posibleng may magma nga nagsaka sa ilawom. Mahimo kining moresulta sa pagbuto o mohinay ra usab.',
    },
    actions: {
      en: [
        'Strictly stay out of the PDZ and be vigilant in adjacent communities identified by PHIVOLCS.',
        'Prepare your household go-bag and keep phones, radios, and power banks charged.',
        'Review primary and backup evacuation routes with your barangay DRRMO.',
      ],
      ceb: [
        'Likayi gyud ang PDZ ug magmatngon sa mga kasikbit nga barangay nga gipahibalo sa PHIVOLCS.',
        'Andama na ang go-bag sa pamilya ug i-charge kanunay ang cellphone, radyo, ug power bank.',
        'Sabuta uban sa barangay DRRMO ang nag-unang ug alternatibong ruta sa pagbakwit.',
      ],
    },
  },
  {
    level: 3,
    badge: 'LEVEL 3',
    color: '#ff6d00',
    title: {
      en: 'Magmatic Unrest (High Unrest)',
      ceb: 'Magmatic nga Kalihokan (Taas nga Alerto)',
    },
    meaning: {
      en: 'Magma is close to or at the surface. If unrest continues to climb, a hazardous explosive eruption could occur within weeks or days.',
      ceb: 'Duol na o naa na sa ibabaw ang magma. Kon magpadayon ang pagsaka sa kalihokan, posibleng mahitabo ang delikado nga pagbuto sulod sa pipila ka semana o adlaw.',
    },
    actions: {
      en: [
        'Evacuate immediately from the PDZ and all expanded danger zones announced by authorities.',
        'Move vulnerable family members (elderly, children, pregnant, medical needs) early to designated safe centers.',
        'Prepare N95/dust masks and goggles for ashfall and keep water covered.',
      ],
      ceb: [
        'Bakwit dayon gikan sa PDZ ug sa tanang gipalapdan nga danger zone nga gipahibalo sa otoridad.',
        'Ibalhin og sayo ang mga huyang nga sakop sa pamilya (tiguwang, bata, mabdos, may sakit) ngadto sa luwas nga evacuation center.',
        'Pag-andam og N95/dust masks ug goggles para sa abo ug taboni ang tubig mainom.',
      ],
    },
  },
  {
    level: 4,
    badge: 'LEVEL 4',
    color: '#ff3d3d',
    title: {
      en: 'Hazardous Eruption Imminent',
      ceb: 'Hapit Na ang Delikado nga Pagbuto',
    },
    meaning: {
      en: 'Critical unrest — a hazardous explosive eruption is possible within days or hours, or small-scale eruptive activity has begun. Deadly pyroclastic flows, ashfall, and gases are high risk.',
      ceb: 'Kritikal na ang kahimtang — posibleng mahitabo ang kusog ug delikado nga pagbuto sulod sa pipila ka adlaw o oras, o nagsugod na ang gagmay nga pagbuto. Taas ang risgo sa pyroclastic flows, baga nga abo, ug makahilong gas.',
    },
    actions: {
      en: [
        'Complete mandatory evacuation of all high-risk and extended danger zones immediately.',
        'Stay inside official shelters or sturdy buildings away from river valleys and slopes prone to mudflows (lahars).',
        'Follow emergency radio and Camiguin PDRRMO/MDRRMO orders strictly — never return until cleared.',
      ],
      ceb: [
        'Tumana dayon ang mandatory nga pagbakwit gikan sa tanang high-risk ug extended danger zones.',
        'Pabilin sulod sa opisyal nga evacuation center o lig-on nga balay layo sa mga suba ug bakilid nga agianan sa lahar.',
        'Sunda ang radyo ug opisyal nga mando sa Camiguin PDRRMO/MDRRMO — ayaw pagbalik hangtod walay abiso nga luwas na.',
      ],
    },
  },
  {
    level: 5,
    badge: 'LEVEL 5',
    color: '#ff1744',
    title: {
      en: 'Hazardous Eruption in Progress',
      ceb: 'Nagapadayon ang Delikado nga Pagbuto',
    },
    meaning: {
      en: 'A major hazardous eruption is actively underway. Life-threatening pyroclastic density currents, heavy prolonged ashfall, lava flows, and rain-triggered lahars can affect wide sectors.',
      ceb: 'Nagapadayon karon ang kusog ug delikado nga pagbuto sa bulkan. Delikado kaayo ang pyroclastic currents, baga ug dugay nga pag-ulan sa abo, agos sa lava, ug lahar kon mag-ulan.',
    },
    actions: {
      en: [
        'Enforce total evacuation of all designated danger sectors and keep clear of coastal/river lahar paths.',
        'Stay indoors away from windows during ashfall; seal gaps with damp cloths and wear dust masks/goggles.',
        'Call 911 or Camiguin PDRRMO only for life-threatening emergencies; reserve phone batteries for alerts.',
      ],
      ceb: [
        'Hingpit nga bakwit gikan sa tanang danger sector ug palayo sa mga agianan sa lahar o suba.',
        'Pabilin sa sulod layo sa bintana panahon sa ashfall; tak-opi ang mga gintang gamit ang basa nga panapton ug sul-ob og mask ug goggles.',
        'Tawagi ang 911 o Camiguin PDRRMO kon grabe ang emerhensya; tipigi ang battery sa cellphone alang sa mga pahibalo.',
      ],
    },
  },
];

export interface GoBagItem {
  id: string;
  category: 'essentials' | 'health' | 'documents' | 'comms';
  label: Record<SupportedLanguage, string>;
  detail: Record<SupportedLanguage, string>;
}

export const GO_BAG_CHECKLIST: readonly GoBagItem[] = [
  {
    id: 'water',
    category: 'essentials',
    label: { en: 'Drinking Water (3-day supply)', ceb: 'Tubig Mainom (3 ka adlaw)' },
    detail: {
      en: 'At least 3 liters per person per day in sealed containers.',
      ceb: 'Labing menos 3 ka litro kada tawo matag adlaw sa selyado nga sudlanan.',
    },
  },
  {
    id: 'food',
    category: 'essentials',
    label: { en: 'Ready-to-Eat Food', ceb: 'Pagkaon nga Dili Madunot' },
    detail: {
      en: 'Canned goods, biscuits, easy-open tabs, and infant food if needed.',
      ceb: 'De-lata, biskwit, easy-open nga lata, ug pagkaon sa bata kon gikinahanglan.',
    },
  },
  {
    id: 'ash-protection',
    category: 'health',
    label: { en: 'N95 / Dust Masks & Goggles', ceb: 'N95 / Dust Masks ug Goggles' },
    detail: {
      en: 'Essential protection during Mt. Hibok-Hibok volcanic ashfall.',
      ceb: 'Importante nga panalipod panahon sa pag-ulan sa abo gikan sa bulkan.',
    },
  },
  {
    id: 'first-aid',
    category: 'health',
    label: { en: 'First Aid Kit & Medicines', ceb: 'First Aid Kit ug Tambal' },
    detail: {
      en: 'Bandages, antiseptic, fever/diarrhea meds, plus 7-day maintenance meds.',
      ceb: 'Bendahe, antiseptic, tambal sa hilanat/kalibanga, ug maintenance meds.',
    },
  },
  {
    id: 'documents',
    category: 'documents',
    label: { en: 'Waterproof Document Pouch', ceb: 'Waterproof nga Sudlanan sa Dokumento' },
    detail: {
      en: 'IDs, birth certificates, land/boat titles, medical records, and small cash.',
      ceb: 'Mga ID, birth certificate, titulo sa yuta, medical records, ug cash.',
    },
  },
  {
    id: 'light-radio',
    category: 'comms',
    label: { en: 'Flashlight & Battery Radio', ceb: 'Flashlight ug Radyo nga de-baterya' },
    detail: {
      en: 'Extra batteries or hand-crank radio for brownouts and cell outages.',
      ceb: 'Dugang nga baterya aron makadungog og balita panahon sa brownout.',
    },
  },
  {
    id: 'power-whistle',
    category: 'comms',
    label: { en: 'Power Bank & Rescue Whistle', ceb: 'Power Bank ug Pito (Whistle)' },
    detail: {
      en: 'Keep phones charged for alerts and carry a whistle to signal rescuers.',
      ceb: 'Pabiling charged ang cellphone ug pagdala og pito aron makatawag og tabang.',
    },
  },
  {
    id: 'clothing',
    category: 'essentials',
    label: { en: 'Sturdy Shoes, Raincoat & Clothes', ceb: 'Lig-on nga Sapatos, Kapote ug Sinina' },
    detail: {
      en: 'Closed-toe footwear, poncho/rain jacket, spare dry clothes, and blanket.',
      ceb: 'Sapatos nga sirado, kapote, uga nga ilisan, ug habol.',
    },
  },
  {
    id: 'family-plan',
    category: 'documents',
    label: { en: 'Family Meetup & Contact Card', ceb: 'Plano sa Pamilya ug Listahan sa Numero' },
    detail: {
      en: 'Written phone numbers of relatives, barangay hall, and chosen refuge.',
      ceb: 'Nakasulat nga numero sa mga paryente, barangay hall, ug piniling kasilungan.',
    },
  },
];

export interface EmergencyDirectoryEntry {
  id: string;
  scope: 'national' | 'provincial' | 'municipal';
  name: string;
  municipality?: string;
  role: Record<SupportedLanguage, string>;
  referenceContact: string;
  referenceNote?: Record<SupportedLanguage, string>;
  sourceUrl?: string;
  isCommunityReference: true;
}

/**
 * Community reference directory. Only publicly published official numbers are
 * listed; municipalities without a verified standalone .gov.ph hotline direct
 * residents to confirm locally or route via 911 / Camiguin PDRRMO.
 */
export const EMERGENCY_DIRECTORY: readonly EmergencyDirectoryEntry[] = [
  {
    id: 'national-911',
    scope: 'national',
    name: 'National Emergency Hotline',
    role: {
      en: 'Immediate police, fire, rescue & medical dispatch',
      ceb: 'Dinaliang tabang sa pulis, bombero, rescue ug medikal',
    },
    referenceContact: '911',
    referenceNote: {
      en: 'Free national emergency line — confirm local routing.',
      ceb: 'Libre nga national emergency line — kumpirmaha ang lokal nga linya.',
    },
    isCommunityReference: true,
  },
  {
    id: 'philippine-red-cross',
    scope: 'national',
    name: 'Philippine Red Cross',
    role: {
      en: 'Emergency medical response, blood & humanitarian relief',
      ceb: 'Tabang medikal, dugo ug humanitarian relief',
    },
    referenceContact: '143',
    sourceUrl: 'https://redcross.org.ph/',
    isCommunityReference: true,
  },
  {
    id: 'camiguin-pdrrmo',
    scope: 'provincial',
    name: 'Camiguin PDRRMO',
    role: {
      en: 'Provincial disaster coordination & operations center',
      ceb: 'Pangprobinsya nga koordinasyon ug operations center sa kalamidad',
    },
    referenceContact: '0917-703-3619 · 0917-176-5702',
    referenceNote: {
      en: 'Email: pdrrmo@camiguin.gov.ph · Confirm updates on camiguin.gov.ph.',
      ceb: 'Email: pdrrmo@camiguin.gov.ph · Susiha ang updates sa camiguin.gov.ph.',
    },
    sourceUrl: 'https://camiguin.gov.ph/',
    isCommunityReference: true,
  },
  {
    id: 'mdrrmo-mambajao',
    scope: 'municipal',
    name: 'MDRRMO Mambajao',
    municipality: 'Mambajao',
    role: {
      en: 'Municipal DRRM operations (Provincial capital)',
      ceb: 'Lokal nga DRRM operations (Kapitolyo sa Camiguin)',
    },
    referenceContact: '911 (Globe/TM: press 1) · Backup: 0956-165-7930',
    referenceNote: {
      en: 'Published via PIA — verify current backup numbers with Mambajao Hall.',
      ceb: 'Gikan sa PIA — kumpirmaha ang bag-ong backup number sa Munisipyo sa Mambajao.',
    },
    sourceUrl: 'https://pia.gov.ph/',
    isCommunityReference: true,
  },
  {
    id: 'mdrrmo-catarman',
    scope: 'municipal',
    name: 'MDRRMO Catarman',
    municipality: 'Catarman',
    role: {
      en: 'Municipal DRRM operations (West coast)',
      ceb: 'Lokal nga DRRM operations (Kasadpang baybayon)',
    },
    referenceContact: '0975-109-4941 · Radio: 147.740 MHz',
    referenceNote: {
      en: 'Listed on catarmancamiguin.gov.ph — confirm current status locally.',
      ceb: 'Nakalista sa catarmancamiguin.gov.ph — kumpirmaha gihapon sa lokal.',
    },
    sourceUrl: 'https://catarmancamiguin.gov.ph/',
    isCommunityReference: true,
  },
  {
    id: 'mdrrmo-mahinog',
    scope: 'municipal',
    name: 'MDRRMO Mahinog',
    municipality: 'Mahinog',
    role: {
      en: 'Municipal DRRM operations (East coast · Benoni gateway)',
      ceb: 'Lokal nga DRRM operations (Sidlakang baybayon · Benoni)',
    },
    referenceContact: 'Confirm locally · Dial 911 or PDRRMO 0917-703-3619',
    referenceNote: {
      en: 'Verify direct MDRRMO mobile/landline at Mahinog Municipal Hall.',
      ceb: 'Kumpirmaha ang direktang numero sa Munisipyo sa Mahinog o barangay hall.',
    },
    isCommunityReference: true,
  },
  {
    id: 'mdrrmo-guinsiliban',
    scope: 'municipal',
    name: 'MDRRMO Guinsiliban',
    municipality: 'Guinsiliban',
    role: {
      en: 'Municipal DRRM operations (Southeast coast)',
      ceb: 'Lokal nga DRRM operations (Habagatan-sidlakan)',
    },
    referenceContact: 'Confirm locally · Dial 911 or PDRRMO 0917-703-3619',
    referenceNote: {
      en: 'Verify direct MDRRMO mobile/landline at Guinsiliban Municipal Hall.',
      ceb: 'Kumpirmaha ang direktang numero sa Munisipyo sa Guinsiliban o barangay hall.',
    },
    isCommunityReference: true,
  },
  {
    id: 'mdrrmo-sagay',
    scope: 'municipal',
    name: 'MDRRMO Sagay',
    municipality: 'Sagay',
    role: {
      en: 'Municipal DRRM operations (South coast)',
      ceb: 'Lokal nga DRRM operations (Habagatang baybayon)',
    },
    referenceContact: 'Confirm locally · Dial 911 or PDRRMO 0917-703-3619',
    referenceNote: {
      en: 'Verify direct MDRRMO mobile/landline at Sagay Municipal Hall.',
      ceb: 'Kumpirmaha ang direktang numero sa Munisipyo sa Sagay o barangay hall.',
    },
    isCommunityReference: true,
  },
];

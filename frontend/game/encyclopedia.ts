import type { LevelRecord } from './types';

export type CodexCategory = 'fauna' | 'vents' | 'artifacts';

export type CodexDiagramKind =
  | 'angler'
  | 'medusa'
  | 'tubeworm'
  | 'nautilus'
  | 'squid'
  | 'black_smoker'
  | 'brine_chimney'
  | 'fumarole'
  | 'pillow_vent'
  | 'methane_seep'
  | 'bathysphere'
  | 'cipher_beacon'
  | 'acoustic_relay'
  | 'sextant'
  | 'blackbox';

export type CodexDiscoveryTrigger =
  | 'starter'
  | 'sonar_scan'
  | 'vent_encounter'
  | 'cache_salvage'
  | 'beacon_decrypt'
  | 'buoy_salvage'
  | 'depth_25m'
  | 'depth_45m'
  | 'depth_65m'
  | 'clear_1'
  | 'clear_3'
  | 'clear_5'
  | 'clear_8';

export interface CodexEntry {
  id: string;
  indexCode: string;
  category: CodexCategory;
  name: string;
  scientificName: string;
  depthRangeLabel: string;
  minDepthM: number;
  maxDepthM: number;
  pressureAtmRange: string;
  tempRangeC: string;
  sonarSignature: 'Wide Omni' | '0.6 kHz Low' | '4.2 kHz High';
  discoveryTrigger: CodexDiscoveryTrigger;
  unlockHint: string;
  imageUrl?: string;
  imageCropZoom?: boolean;
  diagramKind: CodexDiagramKind;
  traits: [string, string, string];
  habitatOrOrigin: string;
  hazardNote: string;
}

export interface ProceduralLoreDossier {
  logId: string;
  variantIndex: number;
  vesselName: string;
  researcher: string;
  loggedDate: string;
  sampledDepthM: number;
  sampledPressureAtm: number;
  acousticReturnDb: string;
  fieldObservation: string;
  acousticAndPressureNotes: string;
  expeditionExcerpt: string;
}

export interface CodexDiscoveryState {
  discoveredIds: string[];
  discoverySource: Record<string, string>;
  variantIndices: Record<string, number>;
}

export interface CodexCategoryStats {
  total: number;
  discovered: number;
  byCategory: Record<CodexCategory, { total: number; discovered: number }>;
}

const CODEX_STORAGE_KEY = 'buoyancy_quest_codex_v1';

export const CODEX_CATEGORY_LABELS: Record<CodexCategory, string> = {
  fauna: 'Deep-Sea Fauna',
  vents: 'Hydrothermal Vents',
  artifacts: 'Salvaged Artifacts',
};

export const CODEX_ENTRIES: CodexEntry[] = [
  // ── DEEP-SEA FAUNA (5) ─────────────────────────────────────────────────────
  {
    id: 'fauna-lantern-angler',
    indexCode: '01',
    category: 'fauna',
    name: 'Abyssal Lantern Angler',
    scientificName: 'Melanocetus bathyphilus',
    depthRangeLabel: '1,100m – 2,650m',
    minDepthM: 1100,
    maxDepthM: 2650,
    pressureAtmRange: '111 – 266 ATM',
    tempRangeC: '1.8°C – 3.4°C',
    sonarSignature: 'Wide Omni',
    discoveryTrigger: 'starter',
    unlockHint: 'Cataloged during initial surface vessel reconnaissance.',
    imageUrl: './frontend/assets/images/codex_lantern_angler_1796991322888.jpg',
    diagramKind: 'angler',
    traits: [
      'symbiotic amber photophore lure suspended from an articulated dorsal illicium',
      'translucent needle-like dentition angled inward to prevent prey escape',
      'neutral-density gelatinous musculature adapted for zero-effort ambush hovering',
    ],
    habitatOrOrigin: 'aphotic silt canyons and mid-water thermal boundaries',
    hazardNote: 'Photophore pulses occasionally mimic salvage buoy flares on optical cams.',
  },
  {
    id: 'fauna-glass-medusa',
    indexCode: '02',
    category: 'fauna',
    name: 'Hadal Crown Glass Medusa',
    scientificName: 'Atolla vitrea',
    depthRangeLabel: '950m – 3,400m',
    minDepthM: 950,
    maxDepthM: 3400,
    pressureAtmRange: '96 – 341 ATM',
    tempRangeC: '1.4°C – 4.1°C',
    sonarSignature: '4.2 kHz High',
    discoveryTrigger: 'starter',
    unlockHint: 'Cataloged during initial surface vessel reconnaissance.',
    imageUrl: './frontend/assets/images/codex_glass_medusa_1796991325447.jpg',
    imageCropZoom: true,
    diagramKind: 'medusa',
    traits: [
      'optically clear mesoglea bell interlaced with emerald-cyan radial canals',
      'trailing golden oral filaments that sense micro-turbulence from ballast venting',
      'burglar-alarm bioluminescent strobe ring triggered by sudden pressure shear',
    ],
    habitatOrOrigin: 'calm abyssal thermoclines and sheltered trench eddies',
    hazardNote: 'Harmless to titanium hulls; bioluminescent flashes briefly scatter optical tracking.',
  },
  {
    id: 'fauna-rift-tubeworms',
    indexCode: '03',
    category: 'fauna',
    name: 'Crimson Rift Tube-Worms',
    scientificName: 'Riftia sulphurophila',
    depthRangeLabel: '2,100m – 3,850m',
    minDepthM: 2100,
    maxDepthM: 3850,
    pressureAtmRange: '211 – 386 ATM',
    tempRangeC: '8.0°C – 32.0°C',
    sonarSignature: '0.6 kHz Low',
    discoveryTrigger: 'vent_encounter',
    unlockHint: 'Scan or encounter a hydrothermal vent plume during any dive.',
    diagramKind: 'tubeworm',
    traits: [
      'chitinous ivory stalks anchored directly into iron-sulfide chimney aprons',
      'crimson hemoglobin plumes absorbing dissolved hydrogen sulfide without a digestive tract',
      'chemosynthetic bacterial colonies thriving on superheated vent mineral runoff',
    ],
    habitatOrOrigin: 'basaltic hydrothermal vent perimeters and warm sulfide ledges',
    hazardNote: 'Dense colonies reliably mark active thermal jet boundaries below silt shrouds.',
  },
  {
    id: 'fauna-trench-nautilus',
    indexCode: '04',
    category: 'fauna',
    name: 'Phantom Trench Nautilus',
    scientificName: 'Allonautilus abyssi',
    depthRangeLabel: '620m – 1,480m',
    minDepthM: 620,
    maxDepthM: 1480,
    pressureAtmRange: '63 – 149 ATM',
    tempRangeC: '3.2°C – 6.8°C',
    sonarSignature: 'Wide Omni',
    discoveryTrigger: 'depth_25m',
    unlockHint: 'Descend past 25m depth during an active dive.',
    diagramKind: 'nautilus',
    traits: [
      'chambered aragonite phragmocone regulating natural osmotic buoyancy across strata',
      'pale ribbed shell lined with pressure-resistant mother-of-pearl septa',
      'slow siphon-jet propulsion gliding effortlessly along deep halocline currents',
    ],
    habitatOrOrigin: 'steep continental drop-offs and layered brine conduits',
    hazardNote: 'Historical inspiration for variable-density capsule ballast engineering.',
  },
  {
    id: 'fauna-brine-squid',
    indexCode: '05',
    category: 'fauna',
    name: 'Abyssal Velvet Vampire-Squid',
    scientificName: 'Vampyroteuthis tenebris',
    depthRangeLabel: '1,800m – 4,100m',
    minDepthM: 1800,
    maxDepthM: 4100,
    pressureAtmRange: '181 – 411 ATM',
    tempRangeC: '1.1°C – 2.6°C',
    sonarSignature: '4.2 kHz High',
    discoveryTrigger: 'depth_45m',
    unlockHint: 'Descend into extreme pressure below 45m depth.',
    diagramKind: 'squid',
    traits: [
      'webbed mantle cape studded with pinprick photophores that extinguish on sonar lock',
      'two retractile sensory filaments gathering sinking marine snow detritus',
      'ultra-low metabolic oxygen consumption suited to anoxic trench pockets',
    ],
    habitatOrOrigin: 'oxygen-minimum trench floors and low-visibility silt basins',
    hazardNote: 'Ejects clouds of luminescent mucus particles when startled by high-band sonar.',
  },

  // ── HYDROTHERMAL VENTS (5) ─────────────────────────────────────────────────
  {
    id: 'vent-black-smoker',
    indexCode: '06',
    category: 'vents',
    name: 'Pyrite Black Smoker Chimney',
    scientificName: 'Sulfide-Basalt Conduit · Class IV',
    depthRangeLabel: '2,200m – 3,900m',
    minDepthM: 2200,
    maxDepthM: 3900,
    pressureAtmRange: '221 – 391 ATM',
    tempRangeC: '340°C – 405°C',
    sonarSignature: '0.6 kHz Low',
    discoveryTrigger: 'starter',
    unlockHint: 'Cataloged during initial surface vessel reconnaissance.',
    imageUrl: './frontend/assets/images/codex_black_smoker_1796991325657.jpg',
    diagramKind: 'black_smoker',
    traits: [
      'precipitated chalcopyrite and iron-sulfide towers rising up to twelve meters',
      'cyclic superheated mineral jets blasting turbulent buoyant updrafts overhead',
      'dense suspended magnetite plumes blinding optical sensors along trench corridors',
    ],
    habitatOrOrigin: 'divergent oceanic rift axes and fractured basaltic floors',
    hazardNote: 'Active jet eruptions severely scorch unshielded hulls and destabilize neutral hover.',
  },
  {
    id: 'vent-brine-chimney',
    indexCode: '07',
    category: 'vents',
    name: 'Aragonite Halocline Brine Seep',
    scientificName: 'Carbonate-Evaporite Vent · Class II',
    depthRangeLabel: '1,450m – 3,100m',
    minDepthM: 1450,
    maxDepthM: 3100,
    pressureAtmRange: '146 – 311 ATM',
    tempRangeC: '12°C – 68°C',
    sonarSignature: 'Wide Omni',
    discoveryTrigger: 'starter',
    unlockHint: 'Cataloged during initial surface vessel reconnaissance.',
    imageUrl: './frontend/assets/images/codex_brine_geyser_1796991326676.jpg',
    diagramKind: 'brine_chimney',
    traits: [
      'porous pale carbonate spires overflowing with shimmering hypersaline brine',
      'sharp density discontinuity forming distinct submarine lakes along trench basins',
      'elevated fluid density (1.28 g/cm³) capable of floating heavily flooded hulls',
    ],
    habitatOrOrigin: 'salt-diapir escarpments and deep tectonic basins',
    hazardNote: 'Entering a brine stratum abruptly multiplies upward buoyancy—flood ballast early.',
  },
  {
    id: 'vent-sulfur-fumarole',
    indexCode: '08',
    category: 'vents',
    name: 'Crystalline Sulfur Fumarole',
    scientificName: 'Volcanic Solfatara · Class III',
    depthRangeLabel: '1,680m – 2,950m',
    minDepthM: 1680,
    maxDepthM: 2950,
    pressureAtmRange: '169 – 296 ATM',
    tempRangeC: '185°C – 260°C',
    sonarSignature: '0.6 kHz Low',
    discoveryTrigger: 'sonar_scan',
    unlockHint: 'Trigger an active sonar frequency pulse during any dive.',
    diagramKind: 'fumarole',
    traits: [
      'citrine elemental sulfur crusts condensing around pressurized seafloor fissures',
      'rhythmic acoustic rumbling audible on low-frequency hydrophone arrays',
      'acidic gas bubble curtains that temporarily drop local water density',
    ],
    habitatOrOrigin: 'submerged caldera walls and back-arc volcanic ridges',
    hazardNote: 'Dense gas-bubble columns reduce local buoyancy; maintain positive trim margin.',
  },
  {
    id: 'vent-pillow-basalt',
    indexCode: '09',
    category: 'vents',
    name: 'Thermal Pillow-Basalt Fracture',
    scientificName: 'Magmatic Effusion Seam · Class V',
    depthRangeLabel: '2,800m – 4,600m',
    minDepthM: 2800,
    maxDepthM: 4600,
    pressureAtmRange: '281 – 461 ATM',
    tempRangeC: '290°C – 370°C',
    sonarSignature: '0.6 kHz Low',
    discoveryTrigger: 'clear_3',
    unlockHint: 'Clear 3 campaign stages to map deeper rift fractures.',
    diagramKind: 'pillow_vent',
    traits: [
      'quenched obsidian-skinned lava lobes cracked by continuous thermal contraction',
      'intermittent convection chimneys venting translucent shimmering heat ribbons',
      'magnetized basalt ledges capable of distorting legacy compass headings',
    ],
    habitatOrOrigin: 'deepest spreading-center trenches and abyssal fault scarps',
    hazardNote: 'Telegraph shimmer precedes full eruption by roughly 1.2 seconds.',
  },
  {
    id: 'vent-methane-seep',
    indexCode: '10',
    category: 'vents',
    name: 'Clathrate Methane Cold Seep',
    scientificName: 'Hydrate Mound · Class I',
    depthRangeLabel: '1,200m – 2,400m',
    minDepthM: 1200,
    maxDepthM: 2400,
    pressureAtmRange: '121 – 241 ATM',
    tempRangeC: '2.1°C – 4.5°C',
    sonarSignature: '4.2 kHz High',
    discoveryTrigger: 'clear_5',
    unlockHint: 'Clear 5 campaign stages to chart cold-seep hydrate fields.',
    diagramKind: 'methane_seep',
    traits: [
      'frozen amber-tinted methane hydrate shelves stabilized by extreme hydrostatic load',
      'steady streams of silver micro-bubbles ringing like glass chimes on high-band sonar',
      'bacterial mat carpets spreading outward across dark anoxic sediment',
    ],
    habitatOrOrigin: 'continental slope slump terraces and sedimented trench flanks',
    hazardNote: 'High-frequency 4.2 kHz sonar yields exceptionally bright holographic echoes here.',
  },

  // ── SALVAGED ARTIFACTS (5) ─────────────────────────────────────────────────
  {
    id: 'artifact-brass-bathysphere',
    indexCode: '11',
    category: 'artifacts',
    name: 'Chrono-Bathysphere Core',
    scientificName: 'Series IV Pressure Sphere · 1964',
    depthRangeLabel: '800m – 2,100m',
    minDepthM: 800,
    maxDepthM: 2100,
    pressureAtmRange: '81 – 211 ATM',
    tempRangeC: '2.4°C – 5.2°C',
    sonarSignature: 'Wide Omni',
    discoveryTrigger: 'starter',
    unlockHint: 'Cataloged during initial surface vessel reconnaissance.',
    imageUrl: './frontend/assets/images/codex_brass_bathysphere_1796991327472.jpg',
    diagramKind: 'bathysphere',
    traits: [
      'riveted marine-bronze shell encrusted with verdigris patina and calcareous worm tubes',
      'hairline-fractured fused-quartz viewport preserving intact analog barometers inside',
      'mechanical dive-clockwork halted precisely at 184 atmospheres of crush load',
    ],
    habitatOrOrigin: '1964 Pelagic Deep-Survey Fleet lost off the northern conduit',
    hazardNote: 'High-value archival recovery; heavy bronze ballast requires steady lift trim.',
  },
  {
    id: 'artifact-cipher-beacon',
    indexCode: '12',
    category: 'artifacts',
    name: '0.6 kHz Hydro-Cipher Beacon',
    scientificName: 'Transponder Mod. IX-L · Encrypted',
    depthRangeLabel: '1,350m – 3,600m',
    minDepthM: 1350,
    maxDepthM: 3600,
    pressureAtmRange: '136 – 361 ATM',
    tempRangeC: '1.6°C – 3.9°C',
    sonarSignature: '0.6 kHz Low',
    discoveryTrigger: 'starter',
    unlockHint: 'Cataloged during initial surface vessel reconnaissance.',
    imageUrl: './frontend/assets/images/codex_encrypted_beacon_1796991328286.jpg',
    diagramKind: 'cipher_beacon',
    traits: [
      'hexagonal anodized-titanium housing wrapped in corroded copper induction coils',
      'dual amber-and-cyan optical resonance rings locked until swept at 0.6 kHz',
      'braided marine tether still carrying micro-volt acoustic telemetry pulses',
    ],
    habitatOrOrigin: 'decommissioned abyssal acoustic array scattered across silt zones',
    hazardNote: 'Wrong sonar frequency returns static hints only; match directional band to unlock.',
  },
  {
    id: 'artifact-acoustic-relay',
    indexCode: '13',
    category: 'artifacts',
    name: '4.2 kHz Harmonic Relay Node',
    scientificName: 'Transponder Mod. XII-H · High-Band',
    depthRangeLabel: '1,900m – 4,200m',
    minDepthM: 1900,
    maxDepthM: 4200,
    pressureAtmRange: '191 – 421 ATM',
    tempRangeC: '1.2°C – 3.1°C',
    sonarSignature: '4.2 kHz High',
    discoveryTrigger: 'beacon_decrypt',
    unlockHint: 'Decrypt an encrypted salvage beacon with a matching directional sonar beam.',
    diagramKind: 'acoustic_relay',
    traits: [
      'piezoelectric quartz crystal array tuned to narrow-cone 4.2 kHz carrier sweeps',
      'sealed pressurized nitrogen core protecting magnetic tape bathymetries',
      'collapsible hydrophone fins folded flush against deep trench cross-currents',
    ],
    habitatOrOrigin: 'deep-trench oceanographic relay chain abandoned after 1978 storm',
    hazardNote: 'Awards substantial salvage credits and auxiliary compressed air on recovery.',
  },
  {
    id: 'artifact-barometric-sextant',
    indexCode: '14',
    category: 'artifacts',
    name: 'Submerged Barometric Sextant',
    scientificName: 'Navigational Instrument · Mk. II',
    depthRangeLabel: '540m – 1,750m',
    minDepthM: 540,
    maxDepthM: 1750,
    pressureAtmRange: '55 – 176 ATM',
    tempRangeC: '3.5°C – 7.4°C',
    sonarSignature: 'Wide Omni',
    discoveryTrigger: 'cache_salvage',
    unlockHint: 'Reveal and collect a hidden secret salvage cache.',
    diagramKind: 'sextant',
    traits: [
      'silvered vernier arc engraved with depth-corrected refractive horizon tables',
      'oil-filled inclinometer vial compensating for steep current pitch angles',
      'stamped naval shipyard crest partially obscured by manganese crust',
    ],
    habitatOrOrigin: 'sealed emergency salvage lockers cached inside low-visibility trenches',
    hazardNote: 'Contained inside pressurized caches that only materialize after sonar illumination.',
  },
  {
    id: 'artifact-ballast-blackbox',
    indexCode: '15',
    category: 'artifacts',
    name: 'Titanium Ballast Flight Recorder',
    scientificName: 'Telemetry Vault · Series VII',
    depthRangeLabel: '2,600m – 5,100m',
    minDepthM: 2600,
    maxDepthM: 5100,
    pressureAtmRange: '261 – 511 ATM',
    tempRangeC: '0.9°C – 2.2°C',
    sonarSignature: '4.2 kHz High',
    discoveryTrigger: 'clear_8',
    unlockHint: 'Clear 8 campaign stages or complete deep-trench salvage operations.',
    diagramKind: 'blackbox',
    traits: [
      'machined Grade-5 titanium cylinder rated to survive 600 atmospheres of crush load',
      'etched gold-foil pressure drum storing complete ballast-density dive curves',
      'automated emergency purge log detailing an aborted hadal canyon ascent',
    ],
    habitatOrOrigin: 'deep-basin experimental submersible lost during Project Hadal',
    hazardNote: 'Extreme depth archive; drydock engineers pay top salvage value for intact drums.',
  },
];

const VESSELS = [
  'R/V Bathymeter III',
  'Bathyscaphe Meridian',
  'R/V Hadal Horizon',
  'Submersible Pelagos',
  'R/V Trenchline',
  'Survey Craft Calypso IX',
];

const RESEARCHERS = [
  'Dr. M. Lindholm',
  'Capt. H. Takahashi',
  'Dr. E. Okafor',
  'Prof. S. Marchetti',
  'Dr. A. Navarro',
  'Chief Diver R. Solberg',
  'Dr. K. Varma',
  'Eng. C. Delacroix',
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FAUNA_OPENERS = [
  'Visual contact was established while drifting silently through',
  'Low-light optical telemetry tracked a solitary specimen gliding across',
  'Neutral-buoyancy station keeping permitted extended observation within',
  'During a slow ballast descent, floodlamps briefly revealed this organism suspended along',
];

const VENT_OPENERS = [
  'Thermal probe arrays registered steep convection gradients radiating from',
  'Hydrographic mapping confirmed active mineral precipitation throughout',
  'Acoustic Doppler sweeps outlined turbulent upward plumes surging out of',
  'Direct viewport reconnaissance documented fresh mineral crusting along',
];

const ARTIFACT_OPENERS = [
  'Grapple-arm recovery retrieved this intact specimen from',
  'Directional sonar echoes pinpointed a metallic silhouette resting amid',
  'Archival cross-checks traced this weathered hardware directly to',
  'Salvage inspection verified pressure-sealed instrumentation recovered from',
];

const ACOUSTIC_NOTES_BY_BAND: Record<CodexEntry['sonarSignature'], string[]> = {
  'Wide Omni': [
    'Produces a broad, evenly scattered acoustic reflection on 360° wide-band pulses, allowing rapid bearing confirmation without narrow-beam tuning.',
    'Wide omni pings register a crisp symmetrical holographic return even through moderate particulate silt suspension.',
    'Balanced acoustic impedance yields clean range telemetry on standard omni sweeps across medium basin distances.',
  ],
  '0.6 kHz Low': [
    'Low-frequency 0.6 kHz directional waves penetrate surrounding thermal turbulence and mineral silt with minimal phase distortion.',
    'Resonates strongly under long-wavelength 0.6 kHz sweeps, returning deep harmonic echoes well before visual contact is possible.',
    'Tuned 0.6 kHz pulses lock onto its dense mineral or metallic profile while filtering out ambient mid-water bubble clutter.',
  ],
  '4.2 kHz High': [
    'High-frequency 4.2 kHz directional beams resolve fine contour geometry and delicate acoustic scatter invisible to broader scans.',
    'Short-wavelength 4.2 kHz sweeps produce razor-sharp holographic wireframes, though attenuation increases inside heavy silt plumes.',
    'Optimal signal-to-noise ratio occurs under focused 4.2 kHz illumination, revealing crisp structural stratification.',
  ],
};

const EXCERPT_TEMPLATES: Record<CodexCategory, string[]> = {
  fauna: [
    '"Held ballast strictly neutral at {depth}m so our vents would not spook it. For forty seconds it hovered just off the quartz bow, watching our gauges glow."',
    '"Hydrophone gain picked up nothing until the sonar wave grazed its flank—then the entire dark column lit up like stained glass."',
    '"Even at {atm} atmospheres, its movements were unhurried and exact. Every time we think the trench is empty, it proves us wrong."',
  ],
  vents: [
    '"External hull thermometers jumped twelve degrees in half a second. We vented air immediately and rode the updraft clear of the spire."',
    '"You can hear the chimney roaring through the titanium bulkhead long before the plume enters lamp range—like a distant freight train underwater."',
    '"The boundary layer at {depth}m feels almost solid beneath the keel. Trim carefully or the thermal shear will spin the pod end over end."',
  ],
  artifacts: [
    '"Cleaned three centimeters of silt off the serial plate in drydock. Whatever drove the crew to drop this at {depth}m, they sealed the vault before surfacing."',
    '"Our 0.6 kHz transducer rang back a clean metallic chime from the darkness. Remarkable how much precision clockwork still survives at {atm} ATM."',
    '"Logged the serial stamp and stowed the core in the wet-bay locker. Drydock archivists are going to spend months decoding what is still inside."',
  ],
};

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}

/**
 * Deterministically synthesizes a rich oceanographic field dossier for a codex specimen.
 * Changing `variantIndex` produces a distinct archival expedition log while remaining
 * 100% reproducible for any `(entry.id, variantIndex)` pair.
 */
export function generateProceduralLore(
  entry: CodexEntry,
  variantIndex = 0
): ProceduralLoreDossier {
  const safeVariant = Math.max(0, Math.floor(variantIndex));
  const seed = hashString(`${entry.id}::log-v${safeVariant}`);
  const rand = mulberry32(seed);

  const vesselName = pick(VESSELS, rand);
  const researcher = pick(RESEARCHERS, rand);
  const day = 1 + Math.floor(rand() * 28);
  const month = pick(MONTHS, rand);
  const year = 1966 + Math.floor(rand() * 29);
  const loggedDate = `${String(day).padStart(2, '0')} ${month} ${year}`;

  const span = Math.max(20, entry.maxDepthM - entry.minDepthM);
  const sampledDepthM = Math.round((entry.minDepthM + rand() * span) / 10) * 10;
  const sampledPressureAtm = Math.round((1 + sampledDepthM / 10) * 10) / 10;

  const dbBase = entry.category === 'artifacts' ? -4 : entry.category === 'vents' ? -8 : -16;
  const dbVal = (dbBase + (rand() * 9 - 4.5)).toFixed(1);
  const acousticReturnDb = `${Number(dbVal) >= 0 ? '+' : ''}${dbVal} dB`;

  const codeHex = ((seed >>> 8) & 0xfff).toString(16).toUpperCase().padStart(3, '0');
  const logId = `ARC-${entry.indexCode}-${codeHex}`;

  const openerPool =
    entry.category === 'fauna'
      ? FAUNA_OPENERS
      : entry.category === 'vents'
        ? VENT_OPENERS
        : ARTIFACT_OPENERS;
  const opener = pick(openerPool, rand);

  // Rotate traits deterministically by variant so each generated field note highlights different anatomy/details
  const t0 = entry.traits[safeVariant % 3];
  const t1 = entry.traits[(safeVariant + 1) % 3];
  const t2 = entry.traits[(safeVariant + 2) % 3];

  const fieldObservation =
    entry.category === 'fauna'
      ? `${opener} ${entry.habitatOrOrigin} near ${sampledDepthM.toLocaleString()}m. Close inspection confirmed ${t0}, paired with ${t1}. Specimens also display ${t2}.`
      : entry.category === 'vents'
        ? `${opener} ${entry.habitatOrOrigin} at ${sampledDepthM.toLocaleString()}m. Geological cores document ${t0}, while active plumes exhibit ${t1}. Surrounding strata show ${t2}.`
        : `${opener} ${entry.habitatOrOrigin} at ${sampledDepthM.toLocaleString()}m. Bench examination revealed ${t0}, alongside ${t1}. Forensic analysis also logged ${t2}.`;

  const acousticNote = pick(ACOUSTIC_NOTES_BY_BAND[entry.sonarSignature], rand);
  const acousticAndPressureNotes = `${acousticNote} At ${sampledPressureAtm.toFixed(1)} ATM (${entry.tempRangeC}), pilot guidance notes: ${entry.hazardNote}`;

  const excerptRaw = pick(EXCERPT_TEMPLATES[entry.category], rand);
  const expeditionExcerpt = excerptRaw
    .replace('{depth}', sampledDepthM.toLocaleString())
    .replace('{atm}', sampledPressureAtm.toFixed(0));

  return {
    logId,
    variantIndex: safeVariant,
    vesselName,
    researcher,
    loggedDate,
    sampledDepthM,
    sampledPressureAtm,
    acousticReturnDb,
    fieldObservation,
    acousticAndPressureNotes,
    expeditionExcerpt,
  };
}

export function createInitialCodexState(): CodexDiscoveryState {
  const starterIds = CODEX_ENTRIES.filter((e) => e.discoveryTrigger === 'starter').map((e) => e.id);
  const discoverySource: Record<string, string> = {};
  for (const id of starterIds) {
    discoverySource[id] = 'Initial Survey';
  }
  return {
    discoveredIds: starterIds,
    discoverySource,
    variantIndices: {},
  };
}

export function sanitizeCodexState(raw: Partial<CodexDiscoveryState> | null | undefined): CodexDiscoveryState {
  const base = createInitialCodexState();
  if (!raw || typeof raw !== 'object') return base;

  const validIds = new Set(CODEX_ENTRIES.map((e) => e.id));
  const merged = new Set<string>(base.discoveredIds);
  if (Array.isArray(raw.discoveredIds)) {
    for (const id of raw.discoveredIds) {
      if (typeof id === 'string' && validIds.has(id)) {
        merged.add(id);
      }
    }
  }

  const discoverySource: Record<string, string> = { ...base.discoverySource };
  if (raw.discoverySource && typeof raw.discoverySource === 'object') {
    for (const [k, v] of Object.entries(raw.discoverySource)) {
      if (validIds.has(k) && typeof v === 'string' && v.trim().length > 0) {
        discoverySource[k] = v.slice(0, 32);
      }
    }
  }

  const variantIndices: Record<string, number> = {};
  if (raw.variantIndices && typeof raw.variantIndices === 'object') {
    for (const [k, v] of Object.entries(raw.variantIndices)) {
      if (validIds.has(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        variantIndices[k] = Math.floor(v);
      }
    }
  }

  return {
    discoveredIds: Array.from(merged),
    discoverySource,
    variantIndices,
  };
}

export function unlockCodexByTrigger(
  state: CodexDiscoveryState,
  trigger: CodexDiscoveryTrigger,
  sourceLabel = 'Field Expedition'
): { nextState: CodexDiscoveryState; newlyUnlockedIds: string[] } {
  const matching = CODEX_ENTRIES.filter((e) => e.discoveryTrigger === trigger);
  const existing = new Set(state.discoveredIds);
  const newlyUnlockedIds: string[] = [];

  for (const entry of matching) {
    if (!existing.has(entry.id)) {
      existing.add(entry.id);
      newlyUnlockedIds.push(entry.id);
    }
  }

  if (newlyUnlockedIds.length === 0) {
    return { nextState: state, newlyUnlockedIds: [] };
  }

  const nextSource = { ...state.discoverySource };
  for (const id of newlyUnlockedIds) {
    nextSource[id] = sourceLabel;
  }

  return {
    nextState: {
      discoveredIds: Array.from(existing),
      discoverySource: nextSource,
      variantIndices: { ...state.variantIndices },
    },
    newlyUnlockedIds,
  };
}

export function syncCodexWithRecords(
  state: CodexDiscoveryState,
  records: Record<number, LevelRecord>
): CodexDiscoveryState {
  const clearedCount = Object.values(records).filter((r) => (r?.clears ?? 0) > 0).length;
  let current = state;
  if (clearedCount >= 1) {
    current = unlockCodexByTrigger(current, 'clear_1', 'Campaign Clear').nextState;
  }
  if (clearedCount >= 3) {
    current = unlockCodexByTrigger(current, 'clear_3', '3 Stages Cleared').nextState;
  }
  if (clearedCount >= 5) {
    current = unlockCodexByTrigger(current, 'clear_5', '5 Stages Cleared').nextState;
  }
  if (clearedCount >= 8) {
    current = unlockCodexByTrigger(current, 'clear_8', '8 Stages Cleared').nextState;
  }
  return current;
}

export function filterCodexEntries(
  entries: CodexEntry[],
  discoveredIds: string[],
  category: CodexCategory | 'all',
  searchQuery: string,
  onlyDiscovered: boolean
): CodexEntry[] {
  const discoveredSet = new Set(discoveredIds);
  const q = searchQuery.trim().toLowerCase();

  return entries.filter((entry) => {
    if (category !== 'all' && entry.category !== category) return false;
    const isDiscovered = discoveredSet.has(entry.id);
    if (onlyDiscovered && !isDiscovered) return false;
    if (q.length > 0) {
      const haystack = isDiscovered
        ? `${entry.name} ${entry.scientificName} ${entry.depthRangeLabel} ${entry.sonarSignature} ${entry.habitatOrOrigin}`.toLowerCase()
        : `${entry.indexCode} ${entry.depthRangeLabel} ${entry.sonarSignature} uncharted`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function getCodexStats(
  entries: CodexEntry[],
  discoveredIds: string[]
): CodexCategoryStats {
  const discoveredSet = new Set(discoveredIds);
  const byCategory: CodexCategoryStats['byCategory'] = {
    fauna: { total: 0, discovered: 0 },
    vents: { total: 0, discovered: 0 },
    artifacts: { total: 0, discovered: 0 },
  };
  let discovered = 0;

  for (const e of entries) {
    byCategory[e.category].total += 1;
    if (discoveredSet.has(e.id)) {
      byCategory[e.category].discovered += 1;
      discovered += 1;
    }
  }

  return {
    total: entries.length,
    discovered,
    byCategory,
  };
}

export function loadCodexStateFromStorage(): CodexDiscoveryState {
  if (typeof window === 'undefined') return createInitialCodexState();
  try {
    const raw = window.localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return createInitialCodexState();
    const parsed = JSON.parse(raw) as Partial<CodexDiscoveryState>;
    return sanitizeCodexState(parsed);
  } catch {
    return createInitialCodexState();
  }
}

export function saveCodexStateToStorage(state: CodexDiscoveryState): CodexDiscoveryState {
  const clean = sanitizeCodexState(state);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore quota errors in sandboxed iframes
    }
  }
  return clean;
}

export type PartType =
  | 'capsule'
  | 'probe'
  | 'tank_micro'
  | 'tank_sm'
  | 'tank_lg'
  | 'tank_xl'
  | 'engine_heavy'
  | 'engine_liq'
  | 'engine_vac'
  | 'engine_micro'
  | 'srb'
  | 'srb_lg'
  | 'rcs'
  | 'decoupler'
  | 'decoupler_lg'
  | 'decoupler_rad'
  | 'adapter'
  | 'solar'
  | 'docking'
  | 'nosecone'
  | 'nosecone_sm'
  | 'fin'
  | 'parachute'
  | 'heatshield'
  | 'landing_leg';

export type PartCategory = 'command' | 'fuel' | 'propulsion' | 'structural' | 'aero';

export interface AttachNode {
  x: number; // local offset from part center (px)
  y: number; // local offset from part center (px, +Y is up)
  dir: 'top' | 'bottom' | 'left' | 'right';
}

export interface PartDef {
  type: PartType;
  name: string;
  shortName: string;
  category: PartCategory;
  width: number;  // px (10 px = 1 m)
  height: number; // px (10 px = 1 m)
  dryMass: number; // kg
  fuelCapacity: number; // kg
  thrust: number; // N
  isp: number; // s
  gimbalMaxRad: number; // radians
  reactionTorque: number; // N*m
  stageable: boolean;
  defaultStage: number;
  isEngine?: boolean;
  isSolid?: boolean;
  isDecoupler?: boolean;
  isRadialDecoupler?: boolean;
  isCommand?: boolean;
  isFuelTank?: boolean;
  isParachute?: boolean;
  isLandingLeg?: boolean;
  isHeatshield?: boolean;
  isAeroNose?: boolean;
  isFin?: boolean;
  isRcs?: boolean;
  dragFactor?: number;
  nodes: AttachNode[];
  description: string;
}

export interface PlacedPart {
  id: string;
  type: PartType;
  /** Local X in pixels (+X right) */
  x: number;
  /** Local Y in pixels (+Y up) */
  y: number;
  /** 1-indexed stage number (1 = first to fire) */
  stage: number;
  /** Current fuel in kg */
  fuel: number;
  /** Engine ignited, decoupler fired, parachute deployed, or leg deployed */
  active: boolean;
  /** Parachute/leg deployment progress 0..1 */
  deployProgress?: number;
  /** Whether part has been separated */
  decoupled: boolean;
}

export const PX_PER_METER = 10;
export const VAB_GRID_PX = 20;

export const CATEGORY_LABELS: Record<PartCategory, string> = {
  command: 'Command',
  fuel: 'Fuel',
  propulsion: 'Engines',
  structural: 'Struct',
  aero: 'Aero & Land'
};

export const CATEGORY_ORDER: PartCategory[] = [
  'command',
  'fuel',
  'propulsion',
  'structural',
  'aero'
];

export const PARTS_CATALOG: Record<PartType, PartDef> = {
  // === COMMAND ===
  capsule: {
    type: 'capsule',
    name: 'Command Capsule',
    shortName: 'Capsule',
    category: 'command',
    width: 40,
    height: 40,
    dryMass: 800,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 16000,
    stageable: false,
    defaultStage: 0,
    isCommand: true,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: 'Crewed command pod with built-in reaction wheels (16 kN·m).'
  },
  probe: {
    type: 'probe',
    name: 'Satellite Probe Core',
    shortName: 'Probe',
    category: 'command',
    width: 20,
    height: 20,
    dryMass: 180,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 5000,
    stageable: false,
    defaultStage: 0,
    isCommand: true,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Ultralight autonomous flight computer for probes and satellites.'
  },

  // === FUEL ===
  tank_micro: {
    type: 'tank_micro',
    name: 'Micro Fuel Tank',
    shortName: 'Micro Tank',
    category: 'fuel',
    width: 20,
    height: 40,
    dryMass: 150,
    fuelCapacity: 900,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '900 kg compact tank for probes and micro landers.'
  },
  tank_sm: {
    type: 'tank_sm',
    name: 'Small Fuel Tank',
    shortName: 'Sm Tank',
    category: 'fuel',
    width: 40,
    height: 40,
    dryMass: 400,
    fuelCapacity: 2200,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: '2,200 kg standard liquid propellant tank.'
  },
  tank_lg: {
    type: 'tank_lg',
    name: 'Large Fuel Tank',
    shortName: 'Lg Tank',
    category: 'fuel',
    width: 40,
    height: 80,
    dryMass: 800,
    fuelCapacity: 5600,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    nodes: [
      { x: 0, y: 40, dir: 'top' },
      { x: 0, y: -40, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: '5,600 kg core booster fuel tank.'
  },
  tank_xl: {
    type: 'tank_xl',
    name: 'Jumbo Heavy Tank',
    shortName: 'Jumbo Tank',
    category: 'fuel',
    width: 60,
    height: 100,
    dryMass: 1800,
    fuelCapacity: 14000,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    nodes: [
      { x: 0, y: 50, dir: 'top' },
      { x: 0, y: -50, dir: 'bottom' },
      { x: -30, y: 0, dir: 'left' },
      { x: 30, y: 0, dir: 'right' }
    ],
    description: '14,000 kg heavy-lift cryogenic tank (60px wide).'
  },

  // === PROPULSION ===
  engine_heavy: {
    type: 'engine_heavy',
    name: 'Titan Heavy Lifter',
    shortName: 'Titan Eng',
    category: 'propulsion',
    width: 60,
    height: 40,
    dryMass: 1500,
    fuelCapacity: 0,
    thrust: 420000,
    isp: 165,
    gimbalMaxRad: (5 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '420 kN twin-bell heavy booster engine (Isp 165s).'
  },
  engine_liq: {
    type: 'engine_liq',
    name: 'Valiant Sustainer',
    shortName: 'Valiant Eng',
    category: 'propulsion',
    width: 40,
    height: 40,
    dryMass: 600,
    fuelCapacity: 0,
    thrust: 155000,
    isp: 155,
    gimbalMaxRad: (7 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '155 kN reliable throttleable & gimballed engine (Isp 155s).'
  },
  engine_vac: {
    type: 'engine_vac',
    name: 'Apollo Vacuum Engine',
    shortName: 'Vacuum Eng',
    category: 'propulsion',
    width: 40,
    height: 40,
    dryMass: 450,
    fuelCapacity: 0,
    thrust: 78000,
    isp: 230,
    gimbalMaxRad: (5 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '78 kN ultra-efficient orbital & lunar transfer engine (Isp 230s).'
  },
  engine_micro: {
    type: 'engine_micro',
    name: 'Spark Micro Thruster',
    shortName: 'Spark Eng',
    category: 'propulsion',
    width: 20,
    height: 20,
    dryMass: 120,
    fuelCapacity: 0,
    thrust: 28000,
    isp: 210,
    gimbalMaxRad: (8 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: '28 kN featherweight thruster for probes and tiny landers (Isp 210s).'
  },
  srb: {
    type: 'srb',
    name: 'Solid Rocket Booster',
    shortName: 'SRB',
    category: 'propulsion',
    width: 20,
    height: 60,
    dryMass: 450,
    fuelCapacity: 2200,
    thrust: 120000,
    isp: 125,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    isSolid: true,
    nodes: [
      { x: 0, y: 30, dir: 'top' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '120 kN solid side booster. Non-throttleable once lit.'
  },
  srb_lg: {
    type: 'srb_lg',
    name: 'Heavy SRB Booster',
    shortName: 'Heavy SRB',
    category: 'propulsion',
    width: 20,
    height: 100,
    dryMass: 850,
    fuelCapacity: 4600,
    thrust: 230000,
    isp: 130,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    isSolid: true,
    nodes: [
      { x: 0, y: 50, dir: 'top' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '230 kN heavy solid booster for massive liftoff punch.'
  },
  rcs: {
    type: 'rcs',
    name: 'RCS Thruster Block',
    shortName: 'RCS',
    category: 'propulsion',
    width: 20,
    height: 20,
    dryMass: 100,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 22000,
    stageable: false,
    defaultStage: 0,
    isRcs: true,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' },
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Cold-gas attitude jets adding +22 kN·m steering authority.'
  },

  // === STRUCTURAL ===
  decoupler: {
    type: 'decoupler',
    name: 'Stack Decoupler (M)',
    shortName: 'Decoupler',
    category: 'structural',
    width: 40,
    height: 20,
    dryMass: 180,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isDecoupler: true,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Separates 40px vertical stages cleanly.'
  },
  decoupler_lg: {
    type: 'decoupler_lg',
    name: 'Heavy Decoupler (L)',
    shortName: 'Hvy Decoup',
    category: 'structural',
    width: 60,
    height: 20,
    dryMass: 300,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isDecoupler: true,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Separates 60px Jumbo stages cleanly.'
  },
  decoupler_rad: {
    type: 'decoupler_rad',
    name: 'Radial Decoupler',
    shortName: 'Rad Decoup',
    category: 'structural',
    width: 20,
    height: 20,
    dryMass: 100,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isDecoupler: true,
    isRadialDecoupler: true,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Jettisons side SRBs or strap-on tanks laterally.'
  },
  adapter: {
    type: 'adapter',
    name: 'Tank Adapter (60→40)',
    shortName: 'Adapter',
    category: 'structural',
    width: 60,
    height: 20,
    dryMass: 220,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Aerodynamic tapered transition between Jumbo and Medium tanks.'
  },
  solar: {
    type: 'solar',
    name: 'Solar Array Panel',
    shortName: 'Solar',
    category: 'structural',
    width: 40,
    height: 20,
    dryMass: 120,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    nodes: [
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: 'Photovoltaic wings for deep-space satellites and stations.'
  },
  docking: {
    type: 'docking',
    name: 'Docking Port',
    shortName: 'Docking',
    category: 'structural',
    width: 40,
    height: 20,
    dryMass: 150,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Universal orbital docking ring.'
  },

  // === AERO & LANDING ===
  nosecone: {
    type: 'nosecone',
    name: 'Aero Nosecone (M)',
    shortName: 'Nosecone',
    category: 'aero',
    width: 40,
    height: 40,
    dryMass: 150,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isAeroNose: true,
    dragFactor: 0.72,
    nodes: [{ x: 0, y: -20, dir: 'bottom' }],
    description: 'Streamlined nosecone that cuts atmospheric drag by 28%.'
  },
  nosecone_sm: {
    type: 'nosecone_sm',
    name: 'Booster Nosecone (S)',
    shortName: 'Sm Nose',
    category: 'aero',
    width: 20,
    height: 20,
    dryMass: 70,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isAeroNose: true,
    dragFactor: 0.88,
    nodes: [{ x: 0, y: -10, dir: 'bottom' }],
    description: 'Aerodynamic cap for SRBs and micro stacks.'
  },
  fin: {
    type: 'fin',
    name: 'Aero Stabilizer Fin',
    shortName: 'Aero Fin',
    category: 'aero',
    width: 20,
    height: 40,
    dryMass: 80,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFin: true,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Adds passive aerodynamic stabilization during ascent.'
  },
  parachute: {
    type: 'parachute',
    name: 'Recovery Parachute',
    shortName: 'Parachute',
    category: 'aero',
    width: 40,
    height: 20,
    dryMass: 140,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 3,
    isParachute: true,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Deploys below 3.5 km (Stage or P key) for safe ~6 m/s touchdown.'
  },
  heatshield: {
    type: 'heatshield',
    name: 'Ablative Heatshield',
    shortName: 'Heatshield',
    category: 'aero',
    width: 40,
    height: 20,
    dryMass: 240,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isHeatshield: true,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Absorbs extreme reentry plasma heat during atmospheric return.'
  },
  landing_leg: {
    type: 'landing_leg',
    name: 'Landing Leg',
    shortName: 'Land Leg',
    category: 'aero',
    width: 20,
    height: 40,
    dryMass: 120,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isLandingLeg: true,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Deploy (G key or button) for cushioned 20 m/s Earth/Moon landings.'
  }
};

export const PART_ORDER: PartType[] = [
  'capsule',
  'probe',
  'tank_micro',
  'tank_sm',
  'tank_lg',
  'tank_xl',
  'engine_heavy',
  'engine_liq',
  'engine_vac',
  'engine_micro',
  'srb',
  'srb_lg',
  'rcs',
  'decoupler',
  'decoupler_lg',
  'decoupler_rad',
  'adapter',
  'solar',
  'docking',
  'nosecone',
  'nosecone_sm',
  'fin',
  'parachute',
  'heatshield',
  'landing_leg'
];

let nextPartUid = 1;
export function generatePartId(): string {
  return `p_${nextPartUid++}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createPartInstance(
  type: PartType,
  x: number,
  y: number,
  stage?: number
): PlacedPart {
  const def = PARTS_CATALOG[type];
  return {
    id: generatePartId(),
    type,
    x,
    y,
    stage: stage ?? def.defaultStage,
    fuel: def.fuelCapacity,
    active: false,
    deployProgress: 0,
    decoupled: false
  };
}

export interface PresetDef {
  id: string;
  name: string;
  subtitle: string;
  build: () => PlacedPart[];
}

export function createPresetTwoStageRocket(): PlacedPart[] {
  return [
    createPartInstance('capsule', 0, 120, 0),
    createPartInstance('tank_sm', 0, 80, 0),
    createPartInstance('engine_liq', 0, 40, 2),
    createPartInstance('decoupler', 0, 10, 2),
    createPartInstance('tank_lg', 0, -40, 0),
    createPartInstance('engine_liq', 0, -100, 1)
  ];
}

export const PRESET_FLEET: PresetDef[] = [
  {
    id: 'two_stage',
    name: 'Two-Stage Orbit Rocket',
    subtitle: 'Reliable starter orbiter (TWR 1.39 · ~2,270 m/s Δv)',
    build: createPresetTwoStageRocket
  },
  {
    id: 'heavy_srb',
    name: 'Heavy Booster (Twin SRBs)',
    subtitle: 'Strap-on Heavy SRBs + Vacuum upper stage (~3,100 m/s Δv)',
    build: () => [
      createPartInstance('capsule', 0, 140, 0),
      createPartInstance('tank_sm', 0, 100, 0),
      createPartInstance('engine_vac', 0, 60, 3),
      createPartInstance('decoupler', 0, 30, 3),
      createPartInstance('tank_lg', 0, -20, 0),
      createPartInstance('tank_sm', 0, -80, 0),
      createPartInstance('engine_liq', 0, -120, 1),
      createPartInstance('decoupler_rad', -30, -20, 2),
      createPartInstance('decoupler_rad', 30, -20, 2),
      createPartInstance('srb_lg', -50, -20, 1),
      createPartInstance('srb_lg', 50, -20, 1),
      createPartInstance('nosecone_sm', -50, 40, 0),
      createPartInstance('nosecone_sm', 50, 40, 0)
    ]
  },
  {
    id: 'reusable_lander',
    name: 'Reusable Lander',
    subtitle: 'Heatshield, recovery parachute & deployable landing legs',
    build: () => [
      createPartInstance('parachute', 0, 150, 3),
      createPartInstance('capsule', 0, 120, 0),
      createPartInstance('heatshield', 0, 90, 0),
      createPartInstance('tank_sm', 0, 60, 0),
      createPartInstance('landing_leg', -30, 50, 0),
      createPartInstance('landing_leg', 30, 50, 0),
      createPartInstance('engine_vac', 0, 20, 2),
      createPartInstance('decoupler', 0, -10, 2),
      createPartInstance('tank_lg', 0, -60, 0),
      createPartInstance('engine_liq', 0, -120, 1),
      createPartInstance('fin', -30, -80, 0),
      createPartInstance('fin', 30, -80, 0)
    ]
  },
  {
    id: 'moon_mission',
    name: 'Moon Mission Rocket',
    subtitle: '3-stage Titan Heavy -> Lunar Transfer -> Moon Lander (~3,900 m/s Δv)',
    build: () => [
      createPartInstance('parachute', 0, 230, 4),
      createPartInstance('capsule', 0, 200, 0),
      createPartInstance('heatshield', 0, 170, 0),
      createPartInstance('tank_sm', 0, 140, 0),
      createPartInstance('rcs', -30, 140, 0),
      createPartInstance('rcs', 30, 140, 0),
      createPartInstance('landing_leg', -30, 110, 0),
      createPartInstance('landing_leg', 30, 110, 0),
      createPartInstance('engine_vac', 0, 100, 3),
      createPartInstance('decoupler', 0, 70, 3),
      createPartInstance('tank_lg', 0, 20, 0),
      createPartInstance('engine_vac', 0, -40, 2),
      createPartInstance('adapter', 0, -70, 0),
      createPartInstance('decoupler_lg', 0, -90, 2),
      createPartInstance('tank_xl', 0, -150, 0),
      createPartInstance('engine_heavy', 0, -220, 1),
      createPartInstance('fin', -40, -180, 0),
      createPartInstance('fin', 40, -180, 0)
    ]
  },
  {
    id: 'probe_launcher',
    name: 'Satellite Probe Launcher',
    subtitle: 'Ultralight solar probe with high-speed orbital delivery',
    build: () => [
      createPartInstance('probe', 0, 120, 0),
      createPartInstance('solar', -30, 120, 0),
      createPartInstance('solar', 30, 120, 0),
      createPartInstance('tank_micro', 0, 90, 0),
      createPartInstance('engine_micro', 0, 60, 2),
      createPartInstance('decoupler', 0, 40, 2),
      createPartInstance('tank_sm', 0, 10, 0),
      createPartInstance('engine_liq', 0, -30, 1),
      createPartInstance('fin', -30, -10, 0),
      createPartInstance('fin', 30, -10, 0)
    ]
  },
  {
    id: 'ssto',
    name: 'SSTO Orbiter',
    subtitle: 'Single-Stage-to-Orbit Jumbo rocket with legs & fins',
    build: () => [
      createPartInstance('nosecone', 0, 140, 0),
      createPartInstance('capsule', 0, 100, 0),
      createPartInstance('adapter', 0, 70, 0),
      createPartInstance('tank_xl', 0, 10, 0),
      createPartInstance('fin', -40, 20, 0),
      createPartInstance('fin', 40, 20, 0),
      createPartInstance('landing_leg', -40, -20, 0),
      createPartInstance('landing_leg', 40, -20, 0),
      createPartInstance('engine_heavy', 0, -60, 1)
    ]
  }
];

export interface DrawPartOptions {
  throttle?: number;
  gimbalAngle?: number;
  isFiring?: boolean;
  fuelRatio?: number;
  selected?: boolean;
  hovered?: boolean;
  ghost?: boolean;
  time?: number;
  partX?: number; // used to mirror fins/legs/solar based on side
  deployProgress?: number; // 0..1 for parachutes and landing legs
  rcsInput?: number; // -1..1
  heatRatio?: number; // 0..1 reentry glow
}

function drawPlume(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  width: number,
  length: number,
  colorMode: 'kerolox' | 'vacuum' | 'solid'
): void {
  const grad = ctx.createLinearGradient(0, yStart, 0, yStart + length);
  if (colorMode === 'vacuum') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.25, 'rgba(125, 211, 252, 0.85)');
    grad.addColorStop(0.65, 'rgba(139, 92, 246, 0.5)');
    grad.addColorStop(1, 'rgba(99, 102, 241, 0)');
  } else if (colorMode === 'solid') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.25, 'rgba(253, 224, 71, 0.95)');
    grad.addColorStop(0.7, 'rgba(249, 115, 22, 0.72)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.22, 'rgba(251, 191, 36, 0.9)');
    grad.addColorStop(0.62, 'rgba(249, 115, 22, 0.65)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  }

  ctx.beginPath();
  ctx.moveTo(-width, yStart);
  ctx.quadraticCurveTo(0, yStart + length * 1.15, width, yStart);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-width * 0.42, yStart);
  ctx.lineTo(0, yStart + length * 0.48);
  ctx.lineTo(width * 0.42, yStart);
  ctx.closePath();
  ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
  ctx.fill();
}

export function drawPart(
  ctx: CanvasRenderingContext2D,
  def: PartDef,
  opts: DrawPartOptions = {}
): void {
  const w = def.width;
  const h = def.height;
  const hw = w / 2;
  const hh = h / 2;
  const time = opts.time ?? 0;
  const side = (opts.partX ?? 0) < 0 ? -1 : 1;

  ctx.save();
  if (opts.ghost) ctx.globalAlpha = 0.58;

  switch (def.type) {
    case 'capsule': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw, hh - 5, w, 5);

      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.35, '#e2e8f0');
      grad.addColorStop(0.7, '#cbd5e1');
      grad.addColorStop(1, '#64748b');

      ctx.beginPath();
      ctx.moveTo(-hw, hh - 5);
      ctx.lineTo(-hw * 0.42, -hh + 6);
      ctx.quadraticCurveTo(0, -hh - 2, hw * 0.42, -hh + 6);
      ctx.lineTo(hw, hh - 5);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -hh + 7, 5, Math.PI, 0);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 2, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#475569';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-1.8, 0.4, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      break;
    }

    case 'probe': {
      // Gold foil octagonal probe body
      const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(0.5, '#fde047');
      grad.addColorStop(1, '#b45309');
      ctx.fillStyle = grad;
      ctx.fillRect(-hw + 1, -hh + 1, w - 2, h - 2);
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 1, -hh + 1, w - 2, h - 2);

      // Sensor eye
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      break;
    }

    case 'tank_micro':
    case 'tank_sm':
    case 'tank_lg':
    case 'tank_xl': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      if (def.type === 'tank_xl') {
        // NASA SLS / Shuttle orange cryo tank look
        grad.addColorStop(0, '#c2410c');
        grad.addColorStop(0.35, '#fb923c');
        grad.addColorStop(0.7, '#ea580c');
        grad.addColorStop(1, '#9a3412');
      } else {
        grad.addColorStop(0, '#94a3b8');
        grad.addColorStop(0.3, '#f1f5f9');
        grad.addColorStop(0.7, '#cbd5e1');
        grad.addColorStop(1, '#64748b');
      }

      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, w, h);

      // Accent bands
      ctx.fillStyle = def.type === 'tank_xl' ? '#f8fafc' : '#ea580c';
      ctx.fillRect(-hw, -hh + 5, w, 5);
      if (def.type === 'tank_lg' || def.type === 'tank_xl') {
        ctx.fillRect(-hw, hh - 10, w, 5);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.45, -hh);
      ctx.lineTo(-hw * 0.45, hh);
      ctx.moveTo(hw * 0.45, -hh);
      ctx.lineTo(hw * 0.45, hh);
      ctx.stroke();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw, -hh, w, h);

      if (opts.fuelRatio !== undefined) {
        const barH = (h - 8) * Math.max(0, Math.min(1, opts.fuelRatio));
        ctx.fillStyle = def.type === 'tank_xl' ? 'rgba(255, 255, 255, 0.38)' : 'rgba(56, 189, 248, 0.38)';
        ctx.fillRect(-3, hh - 4 - barH, 6, barH);
      }
      break;
    }

    case 'engine_heavy': {
      // Wide mounting frame
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw + 2, -hh, w - 4, 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 2, -hh, w - 4, 10);

      for (const nx of [-14, 14]) {
        ctx.save();
        ctx.translate(nx, -hh + 10);
        if (opts.gimbalAngle) ctx.rotate(opts.gimbalAngle);

        if (opts.isFiring && (opts.throttle ?? 0) > 0.02) {
          const t = opts.throttle ?? 1;
          const flicker = 0.88 + 0.24 * Math.sin(time * 70 + nx);
          drawPlume(ctx, 27, 9 + 6 * t, (44 + 74 * t) * flicker, 'kerolox');
        }

        const bellGrad = ctx.createLinearGradient(-12, 0, 12, 0);
        bellGrad.addColorStop(0, '#1e293b');
        bellGrad.addColorStop(0.4, '#94a3b8');
        bellGrad.addColorStop(1, '#0f172a');
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(7, 0);
        ctx.quadraticCurveTo(11, 14, 13, 27);
        ctx.lineTo(-13, 27);
        ctx.quadraticCurveTo(-11, 14, -7, 0);
        ctx.closePath();
        ctx.fillStyle = bellGrad;
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'engine_liq':
    case 'engine_vac':
    case 'engine_micro': {
      const isVac = def.type === 'engine_vac';
      const isMicro = def.type === 'engine_micro';
      const collarH = isMicro ? 5 : 8;
      ctx.fillStyle = isVac ? '#1e293b' : '#475569';
      ctx.fillRect(-hw * 0.85, -hh, w * 0.85, collarH);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-hw * 0.85, -hh, w * 0.85, collarH);

      ctx.save();
      ctx.translate(0, -hh + collarH);
      if (opts.gimbalAngle) ctx.rotate(opts.gimbalAngle);

      const bellH = h - collarH - 2;
      const topW = isMicro ? 4 : isVac ? 6 : 8;
      const botW = isMicro ? 8 : isVac ? 18 : 15;

      if (opts.isFiring && (opts.throttle ?? 0) > 0.02) {
        const t = opts.throttle ?? 1;
        const flicker = 0.88 + 0.22 * Math.sin(time * 65 + Math.cos(time * 31));
        const baseLen = isMicro ? 20 : isVac ? 38 : 34;
        const maxAdd = isMicro ? 28 : isVac ? 48 : 56;
        drawPlume(
          ctx,
          bellH,
          (isMicro ? 5 : 9) + (isMicro ? 3 : 7) * t,
          (baseLen + maxAdd * t) * flicker,
          isVac ? 'vacuum' : 'kerolox'
        );
      }

      const bellGrad = ctx.createLinearGradient(-botW, 0, botW, 0);
      if (isVac) {
        bellGrad.addColorStop(0, '#312e81');
        bellGrad.addColorStop(0.4, '#94a3b8');
        bellGrad.addColorStop(1, '#1e1b4b');
      } else {
        bellGrad.addColorStop(0, '#334155');
        bellGrad.addColorStop(0.4, '#94a3b8');
        bellGrad.addColorStop(1, '#1e293b');
      }

      ctx.beginPath();
      ctx.moveTo(-topW, 0);
      ctx.lineTo(topW, 0);
      ctx.quadraticCurveTo(botW * 0.88, bellH * 0.5, botW, bellH);
      ctx.lineTo(-botW, bellH);
      ctx.quadraticCurveTo(-botW * 0.88, bellH * 0.5, -topW, 0);
      ctx.closePath();
      ctx.fillStyle = bellGrad;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      if (!isMicro) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 1;
        for (const ry of [bellH * 0.35, bellH * 0.65, bellH * 0.85]) {
          ctx.beginPath();
          ctx.moveTo(-botW * 0.72, ry);
          ctx.lineTo(botW * 0.72, ry);
          ctx.stroke();
        }
      }

      ctx.restore();
      break;
    }

    case 'srb':
    case 'srb_lg': {
      const noseH = 14;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh + noseH);
      ctx.lineTo(0, -hh);
      ctx.lineTo(hw, -hh + noseH);
      ctx.closePath();
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.4, '#f8fafc');
      grad.addColorStop(1, '#64748b');
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh + noseH, w, h - noseH - 8);

      ctx.fillStyle = def.type === 'srb_lg' ? '#b91c1c' : '#dc2626';
      ctx.fillRect(-hw, -hh + noseH + 2, w, 5);
      if (def.type === 'srb_lg') {
        ctx.fillRect(-hw, 0, w, 4);
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-hw, hh - 14, w, 4);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw, -hh + noseH, w, h - noseH - 8);

      if (opts.isFiring) {
        const flicker = 0.88 + 0.24 * Math.sin(time * 78);
        const len = (def.type === 'srb_lg' ? 92 : 68) * flicker;
        drawPlume(ctx, hh, def.type === 'srb_lg' ? 11 : 9, len, 'solid');
      }

      ctx.beginPath();
      ctx.moveTo(-6, hh - 8);
      ctx.lineTo(6, hh - 8);
      ctx.lineTo(9, hh);
      ctx.lineTo(-9, hh);
      ctx.closePath();
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      break;
    }

    case 'rcs': {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-6, -6, 12, 12);

      // 4 mini nozzles
      ctx.fillStyle = '#334155';
      ctx.fillRect(-2, -10, 4, 4);
      ctx.fillRect(-2, 6, 4, 4);
      ctx.fillRect(side > 0 ? 6 : -10, -2, 4, 4);

      // Visual cold-gas puff when steering
      if (opts.rcsInput && Math.abs(opts.rcsInput) > 0.1) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
        const dir = opts.rcsInput * side > 0 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(0, dir * 10);
        ctx.lineTo(-5, dir * 26);
        ctx.lineTo(5, dir * 26);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'decoupler':
    case 'decoupler_lg': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw, -hh, w, h);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-hw + 2, -hh + 4, w - 4, h - 8);
      ctx.fillStyle = '#1e293b';
      for (let sx = -hw + 4; sx < hw - 4; sx += 10) {
        ctx.beginPath();
        ctx.moveTo(sx, -hh + 4);
        ctx.lineTo(sx + 5, -hh + 4);
        ctx.lineTo(sx + 2, hh - 4);
        ctx.lineTo(sx - 3, hh - 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw, -hh, w, h);
      break;
    }

    case 'decoupler_rad': {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-hw, -hh + 3, w, h - 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-3, -hh + 2, 6, h - 4);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw, -hh + 3, w, h - 6);
      break;
    }

    case 'adapter': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.4, '#e2e8f0');
      grad.addColorStop(1, '#64748b');
      ctx.beginPath();
      ctx.moveTo(-20, -hh);
      ctx.lineTo(20, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }

    case 'solar': {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-hw, -hh + 3, w, h - 6);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      for (let gx = -hw + 8; gx < hw; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, -hh + 3);
        ctx.lineTo(gx, hh - 3);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-hw, -hh + 3, w, h - 6);
      break;
    }

    case 'docking': {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-hw + 4, -hh + 4, w - 8, h - 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-hw + 8, -hh, w - 16, 6);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-hw + 4, -hh + 4, w - 8, h - 4);
      break;
    }

    case 'nosecone':
    case 'nosecone_sm': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.4, '#f8fafc');
      grad.addColorStop(1, '#64748b');
      ctx.beginPath();
      ctx.moveTo(-hw, hh);
      ctx.quadraticCurveTo(-hw * 0.65, -hh * 0.3, 0, -hh);
      ctx.quadraticCurveTo(hw * 0.65, -hh * 0.3, hw, hh);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }

    case 'fin': {
      ctx.beginPath();
      if (side < 0) {
        ctx.moveTo(hw, -hh + 4);
        ctx.lineTo(-hw - 6, hh);
        ctx.lineTo(hw, hh);
      } else {
        ctx.moveTo(-hw, -hh + 4);
        ctx.lineTo(hw + 6, hh);
        ctx.lineTo(-hw, hh);
      }
      ctx.closePath();
      ctx.fillStyle = '#475569';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Accent edge
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (side < 0) {
        ctx.moveTo(hw, -hh + 6);
        ctx.lineTo(-hw - 5, hh - 1);
      } else {
        ctx.moveTo(-hw, -hh + 6);
        ctx.lineTo(hw + 5, hh - 1);
      }
      ctx.stroke();
      break;
    }

    case 'parachute': {
      const deploy = opts.deployProgress ?? 0;
      // Deployed canopy above part
      if (deploy > 0.05) {
        const canopyW = 22 + 54 * deploy;
        const cordLen = 18 + 62 * deploy;
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-4, -hh);
        ctx.lineTo(-canopyW, -hh - cordLen);
        ctx.moveTo(0, -hh);
        ctx.lineTo(0, -hh - cordLen - 8);
        ctx.moveTo(4, -hh);
        ctx.lineTo(canopyW, -hh - cordLen);
        ctx.stroke();

        // Striped orange/white dome
        ctx.beginPath();
        ctx.arc(0, -hh - cordLen, canopyW, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = '#f97316';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -hh - cordLen, canopyW * 0.55, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -hh - cordLen, canopyW, Math.PI, 0);
        ctx.stroke();
      }

      // Parachute canister
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.75, hh);
      ctx.lineTo(-hw * 0.55, -hh + 2);
      ctx.lineTo(hw * 0.55, -hh + 2);
      ctx.lineTo(hw * 0.75, hh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-hw * 0.52, -hh + 5, w * 0.52, 5);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }

    case 'heatshield': {
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.moveTo(-hw - 2, -hh);
      ctx.lineTo(hw + 2, -hh);
      ctx.lineTo(hw + 2, hh - 4);
      ctx.quadraticCurveTo(0, hh + 6, -hw - 2, hh - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if ((opts.heatRatio ?? 0) > 0.15) {
        ctx.strokeStyle = `rgba(251, 146, 60, ${Math.min(1, opts.heatRatio!)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-hw - 4, hh - 2);
        ctx.quadraticCurveTo(0, hh + 10, hw + 4, hh - 2);
        ctx.stroke();
      }
      break;
    }

    case 'landing_leg': {
      const deploy = opts.deployProgress ?? 0;
      // Housing pod
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-6, -hh + 4, 12, h - 8);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-6, -hh + 4, 12, h - 8);

      // Deploying telescopic strut
      const outX = side * (6 + 24 * deploy);
      const outY = hh - 4 + 26 * deploy;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(outX, outY);
      ctx.stroke();

      // Footpad
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(outX - 6, outY);
      ctx.lineTo(outX + 6, outY);
      ctx.stroke();
      break;
    }
  }

  if (opts.selected || opts.hovered) {
    ctx.strokeStyle = opts.selected ? '#38bdf8' : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = opts.selected ? 2 : 1.5;
    ctx.setLineDash(opts.selected ? [] : [4, 3]);
    ctx.strokeRect(-hw - 2, -hh - 2, w + 4, h + 4);
  }

  ctx.restore();
}

export type PartType =
  | 'capsule'
  | 'probe'
  | 'science_lab'
  | 'tank_micro'
  | 'tank_sm'
  | 'tank_lg'
  | 'tank_xl'
  | 'tank_super'
  | 'tank_adapter_sm'
  | 'tank_adapter_lg'
  | 'tank_adapter_xl'
  | 'tank_rad'
  | 'tank_xenon'
  | 'battery'
  | 'engine_superheavy'
  | 'engine_heavy'
  | 'engine_raptor'
  | 'engine_aerospike'
  | 'engine_liq'
  | 'engine_vac'
  | 'engine_lander'
  | 'engine_nuke'
  | 'engine_plasma'
  | 'engine_ion'
  | 'engine_micro'
  | 'srb'
  | 'srb_lg'
  | 'srb_mega'
  | 'rcs'
  | 'decoupler'
  | 'decoupler_lg'
  | 'decoupler_xl'
  | 'decoupler_rad'
  | 'fuel_pipe'
  | 'adapter'
  | 'solar'
  | 'docking'
  | 'fairing'
  | 'nosecone'
  | 'nosecone_sm'
  | 'fin'
  | 'airbrake'
  | 'parachute'
  | 'heatshield'
  | 'landing_leg'
  | 'rover_wheel';

export type PartCategory = 'command' | 'fuel' | 'propulsion' | 'structural' | 'aero';

export interface AttachNode {
  x: number;
  y: number;
  dir: 'top' | 'bottom' | 'left' | 'right';
}

export interface PartDef {
  type: PartType;
  name: string;
  shortName: string;
  category: PartCategory;
  width: number;
  height: number;
  dryMass: number; // kg
  fuelCapacity: number; // kg (liquid/solid)
  xenonCapacity?: number; // kg
  electricCapacity?: number; // EC
  solarChargeRate?: number; // EC/s at 1 AU
  electricDrain?: number; // EC/s when running
  thrust: number; // N
  isp: number; // s
  gimbalMaxRad: number;
  reactionTorque: number; // N*m
  stageable: boolean;
  defaultStage: number;
  isEngine?: boolean;
  isSolid?: boolean;
  isIon?: boolean;
  isNuclear?: boolean;
  isDecoupler?: boolean;
  isRadialDecoupler?: boolean;
  isFuelPipe?: boolean;
  isCommand?: boolean;
  isFuelTank?: boolean;
  isXenonTank?: boolean;
  isParachute?: boolean;
  isLandingLeg?: boolean;
  isHeatshield?: boolean;
  isAeroNose?: boolean;
  isFairing?: boolean;
  isFin?: boolean;
  isAirbrake?: boolean;
  isRcs?: boolean;
  isDockingPort?: boolean;
  isRoverWheel?: boolean;
  isScienceLab?: boolean;
  dragFactor?: number;
  cost: number; // $ in Contracts mode
  nodes: AttachNode[];
  description: string;
}

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number;
  y: number;
  stage: number;
  fuel: number;
  xenon?: number;
  /** 0, 90, 180, 270 degrees */
  rotation?: number;
  /** VAB fuel load % (0..100) */
  fuelPercent?: number;
  /** Engine thrust limiter % (10..100) */
  thrustLimit?: number;
  active: boolean;
  deployProgress?: number;
  decoupled: boolean;
}

export const PX_PER_METER = 10;
export const VAB_GRID_PX = 20;

export const CATEGORY_LABELS: Record<PartCategory, string> = {
  command: 'Cmd',
  fuel: 'Fuel',
  propulsion: 'Engines',
  structural: 'Struct',
  aero: 'Aero/Land'
};

export const CATEGORY_ORDER: PartCategory[] = [
  'command',
  'fuel',
  'propulsion',
  'structural',
  'aero'
];

export const PARTS_CATALOG: Record<PartType, PartDef> = {
  // === COMMAND & SCIENCE ===
  capsule: {
    type: 'capsule',
    name: 'Command Capsule',
    shortName: 'Capsule',
    category: 'command',
    width: 40,
    height: 40,
    dryMass: 800,
    fuelCapacity: 0,
    electricCapacity: 250,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 16000,
    stageable: false,
    defaultStage: 0,
    isCommand: true,
    cost: 1200,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: 'Crewed command pod with 16 kN·m reaction wheels & 250 EC.'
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
    electricCapacity: 150,
    electricDrain: 0.4,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 6000,
    stageable: false,
    defaultStage: 0,
    isCommand: true,
    cost: 800,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Autonomous probe core. Needs Solar/Battery for long voyages.'
  },
  science_lab: {
    type: 'science_lab',
    name: 'Orbital Science Lab',
    shortName: 'Sci Lab',
    category: 'command',
    width: 40,
    height: 40,
    dryMass: 650,
    fuelCapacity: 0,
    electricCapacity: 300,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 4000,
    stageable: false,
    defaultStage: 0,
    isScienceLab: true,
    cost: 2400,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: 'Run orbital & surface experiments to earn Science & Contract bonuses.'
  },

  // === FUEL & POWER ===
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
    cost: 350,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '900 kg compact tank for probes and rovers.'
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
    cost: 600,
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
    cost: 1200,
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
    cost: 2800,
    nodes: [
      { x: 0, y: 50, dir: 'top' },
      { x: 0, y: -50, dir: 'bottom' },
      { x: -30, y: 0, dir: 'left' },
      { x: 30, y: 0, dir: 'right' }
    ],
    description: '14,000 kg heavy-lift cryogenic tank (60px wide).'
  },
  tank_rad: {
    type: 'tank_rad',
    name: 'Radial Drop Tank',
    shortName: 'Rad Tank',
    category: 'fuel',
    width: 20,
    height: 60,
    dryMass: 260,
    fuelCapacity: 1800,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    cost: 550,
    nodes: [
      { x: 0, y: 30, dir: 'top' },
      { x: 0, y: -30, dir: 'bottom' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '1,800 kg strap-on liquid tank great for asparagus staging.'
  },
  tank_super: {
    type: 'tank_super',
    name: 'Super-Heavy Tank (80px)',
    shortName: 'Super Tank',
    category: 'fuel',
    width: 80,
    height: 120,
    dryMass: 3200,
    fuelCapacity: 26000,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    cost: 5200,
    nodes: [
      { x: 0, y: 60, dir: 'top' },
      { x: 0, y: -60, dir: 'bottom' },
      { x: -40, y: 0, dir: 'left' },
      { x: 40, y: 0, dir: 'right' }
    ],
    description: '26,000 kg stainless-steel Super-Heavy interplanetary core tank.'
  },
  tank_adapter_sm: {
    type: 'tank_adapter_sm',
    name: 'Adapter Fuel Tank (40→20)',
    shortName: 'Adp Tank S',
    category: 'fuel',
    width: 40,
    height: 40,
    dryMass: 240,
    fuelCapacity: 1300,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    cost: 480,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '1,300 kg tapered fuel tank smoothly connecting 20px probes to 40px stacks.'
  },
  tank_adapter_lg: {
    type: 'tank_adapter_lg',
    name: 'Adapter Fuel Tank (60→40)',
    shortName: 'Adp Tank M',
    category: 'fuel',
    width: 60,
    height: 40,
    dryMass: 520,
    fuelCapacity: 3400,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    cost: 950,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '3,400 kg tapered fuel tank bridging 40px upper stages to 60px Jumbo cores.'
  },
  tank_adapter_xl: {
    type: 'tank_adapter_xl',
    name: 'Adapter Fuel Tank (80→60)',
    shortName: 'Adp Tank L',
    category: 'fuel',
    width: 80,
    height: 40,
    dryMass: 900,
    fuelCapacity: 6400,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelTank: true,
    cost: 1650,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '6,400 kg tapered fuel tank bridging 60px Jumbo stages to 80px Super-Heavy boosters.'
  },
  tank_xenon: {
    type: 'tank_xenon',
    name: 'Xenon Gas Tank',
    shortName: 'Xenon',
    category: 'fuel',
    width: 20,
    height: 20,
    dryMass: 100,
    fuelCapacity: 0,
    xenonCapacity: 500,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isXenonTank: true,
    cost: 1600,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '500 kg pressurized Xenon propellant for Ion Thrusters.'
  },
  battery: {
    type: 'battery',
    name: 'Battery Bank',
    shortName: 'Battery',
    category: 'fuel',
    width: 40,
    height: 20,
    dryMass: 160,
    fuelCapacity: 0,
    electricCapacity: 1000,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    cost: 700,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: 'Stores 1,000 EC for Ion drives, probes, and night-side flight.'
  },

  // === PROPULSION ===
  engine_superheavy: {
    type: 'engine_superheavy',
    name: 'Super-Heavy Cluster (80px)',
    shortName: 'Super Eng',
    category: 'propulsion',
    width: 80,
    height: 40,
    dryMass: 2900,
    fuelCapacity: 0,
    thrust: 940000,
    isp: 178,
    gimbalMaxRad: (6 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    cost: 6800,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '940 kN triple-bell Super-Heavy methalox cluster (Isp 178s).'
  },
  engine_heavy: {
    type: 'engine_heavy',
    name: 'Titan Heavy Lifter',
    shortName: 'Titan Eng',
    category: 'propulsion',
    width: 60,
    height: 40,
    dryMass: 1500,
    fuelCapacity: 0,
    thrust: 440000,
    isp: 168,
    gimbalMaxRad: (5 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    cost: 3600,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '440 kN twin-bell heavy booster engine (Isp 168s).'
  },
  engine_raptor: {
    type: 'engine_raptor',
    name: 'Raptor Methalox Engine',
    shortName: 'Raptor Eng',
    category: 'propulsion',
    width: 40,
    height: 40,
    dryMass: 640,
    fuelCapacity: 0,
    thrust: 225000,
    isp: 188,
    gimbalMaxRad: (8 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    cost: 2400,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '225 kN high-thrust full-flow methalox engine (Isp 188s, 8° gimbal).'
  },
  engine_aerospike: {
    type: 'engine_aerospike',
    name: 'Linear Aerospike',
    shortName: 'Aerospike',
    category: 'propulsion',
    width: 40,
    height: 40,
    dryMass: 680,
    fuelCapacity: 0,
    thrust: 195000,
    isp: 210,
    gimbalMaxRad: (6 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    cost: 2900,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '195 kN altitude-compensating SSTO aerospike (Isp 210s).'
  },
  engine_lander: {
    type: 'engine_lander',
    name: 'Descent Lander Engine',
    shortName: 'Lander Eng',
    category: 'propulsion',
    width: 40,
    height: 20,
    dryMass: 320,
    fuelCapacity: 0,
    thrust: 54000,
    isp: 232,
    gimbalMaxRad: (10 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    cost: 1500,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: '54 kN low-profile planetary lander engine with wide 10° gimbal!'
  },
  engine_plasma: {
    type: 'engine_plasma',
    name: 'Hall-Effect Plasma Drive',
    shortName: 'Plasma Eng',
    category: 'propulsion',
    width: 40,
    height: 20,
    dryMass: 360,
    fuelCapacity: 0,
    electricDrain: 24,
    thrust: 38000,
    isp: 1650,
    gimbalMaxRad: (5 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    isIon: true,
    cost: 5800,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: '38 kN interplanetary Xenon + Electric plasma thruster (Isp 1,650s!).'
  },
  srb_mega: {
    type: 'srb_mega',
    name: 'Mega Solid Booster',
    shortName: 'Mega SRB',
    category: 'propulsion',
    width: 40,
    height: 120,
    dryMass: 1700,
    fuelCapacity: 9500,
    thrust: 460000,
    isp: 135,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    isEngine: true,
    isSolid: true,
    cost: 2900,
    nodes: [
      { x: 0, y: 60, dir: 'top' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: '460 kN giant solid booster for Super-Heavy launches.'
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
    cost: 1400,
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
    isp: 235,
    gimbalMaxRad: (5 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    cost: 1800,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '78 kN efficient orbital & lunar transfer engine (Isp 235s).'
  },
  engine_nuke: {
    type: 'engine_nuke',
    name: 'NERVA Nuclear Engine',
    shortName: 'Nuclear Eng',
    category: 'propulsion',
    width: 40,
    height: 60,
    dryMass: 1200,
    fuelCapacity: 0,
    thrust: 90000,
    isp: 440,
    gimbalMaxRad: (4 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    isNuclear: true,
    cost: 5200,
    nodes: [
      { x: 0, y: 30, dir: 'top' },
      { x: 0, y: -30, dir: 'bottom' }
    ],
    description: '90 kN interplanetary thermal nuclear engine (Isp 440s!).'
  },
  engine_ion: {
    type: 'engine_ion',
    name: 'Dawn Ion Thruster',
    shortName: 'Ion Drive',
    category: 'propulsion',
    width: 20,
    height: 20,
    dryMass: 160,
    fuelCapacity: 0,
    electricDrain: 14,
    thrust: 14000,
    isp: 1200,
    gimbalMaxRad: (4 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    isIon: true,
    cost: 3400,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: '14 kN ultra-efficient Xenon + Electric deep-space thruster (Isp 1,200s!).'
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
    isp: 215,
    gimbalMaxRad: (8 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isEngine: true,
    cost: 700,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: '28 kN featherweight thruster for probes and rovers (Isp 215s).'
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
    cost: 800,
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
    cost: 1500,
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
    reactionTorque: 24000,
    stageable: false,
    defaultStage: 0,
    isRcs: true,
    cost: 450,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' },
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Cold-gas attitude jets adding +24 kN·m steering authority.'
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
    cost: 350,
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
    cost: 600,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Separates 60px Jumbo stages cleanly.'
  },
  decoupler_xl: {
    type: 'decoupler_xl',
    name: 'Super-Heavy Decoupler (80px)',
    shortName: 'XL Decoup',
    category: 'structural',
    width: 80,
    height: 20,
    dryMass: 460,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isDecoupler: true,
    cost: 950,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Separates 80px Super-Heavy booster stages cleanly.'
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
    cost: 300,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Jettisons side boosters or strap-on tanks laterally.'
  },
  fuel_pipe: {
    type: 'fuel_pipe',
    name: 'Fuel Crossfeed Pipe',
    shortName: 'Fuel Pipe',
    category: 'structural',
    width: 20,
    height: 20,
    dryMass: 40,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isFuelPipe: true,
    cost: 250,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' },
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Bridges fuel flow across decouplers for asparagus staging!'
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
    cost: 300,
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
    solarChargeRate: 18,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    cost: 650,
    nodes: [
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: 'Generates +18 EC/s in sunlight to power probes & Ion engines.'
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
    isDockingPort: true,
    cost: 900,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Dock with ISS or other spacecraft in orbit to share fuel & power.'
  },

  // === AERO & LANDING ===
  fairing: {
    type: 'fairing',
    name: 'Payload Fairing',
    shortName: 'Fairing',
    category: 'aero',
    width: 60,
    height: 60,
    dryMass: 240,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    isAeroNose: true,
    isFairing: true,
    dragFactor: 0.65,
    cost: 700,
    nodes: [{ x: 0, y: -30, dir: 'bottom' }],
    description: 'Streamlined 60px nose fairing (-35% drag). Stage in space to jettison.'
  },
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
    cost: 300,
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
    cost: 150,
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
    cost: 200,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Adds passive aerodynamic stabilization during ascent.'
  },
  airbrake: {
    type: 'airbrake',
    name: 'Grid Fin / Airbrake',
    shortName: 'Airbrake',
    category: 'aero',
    width: 20,
    height: 20,
    dryMass: 90,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isAirbrake: true,
    cost: 450,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Deploy (B key or HUD) for Falcon-9 style booster aerobraking.'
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
    cost: 400,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Deploys below 3.5 km (Stage or P) for safe ~6 m/s touchdown.'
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
    cost: 550,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Protects against lethal reentry plasma heating on Earth, Venus & Mars.'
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
    cost: 400,
    nodes: [
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Deploy (G key or HUD) for cushioned 22 m/s planetary landings.'
  },
  rover_wheel: {
    type: 'rover_wheel',
    name: 'Motorized Rover Wheel',
    shortName: 'Wheel',
    category: 'aero',
    width: 20,
    height: 20,
    dryMass: 85,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    isRoverWheel: true,
    cost: 500,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: 'Drive across Earth, Luna, Mars, or Ceres using A/D when landed!'
  }
};

export const PART_ORDER: PartType[] = [
  'capsule',
  'probe',
  'science_lab',
  'tank_micro',
  'tank_sm',
  'tank_lg',
  'tank_xl',
  'tank_super',
  'tank_adapter_sm',
  'tank_adapter_lg',
  'tank_adapter_xl',
  'tank_rad',
  'tank_xenon',
  'battery',
  'engine_superheavy',
  'engine_heavy',
  'engine_raptor',
  'engine_aerospike',
  'engine_liq',
  'engine_vac',
  'engine_lander',
  'engine_nuke',
  'engine_plasma',
  'engine_ion',
  'engine_micro',
  'srb',
  'srb_lg',
  'srb_mega',
  'rcs',
  'decoupler',
  'decoupler_lg',
  'decoupler_xl',
  'decoupler_rad',
  'fuel_pipe',
  'adapter',
  'solar',
  'docking',
  'fairing',
  'nosecone',
  'nosecone_sm',
  'fin',
  'airbrake',
  'parachute',
  'heatshield',
  'landing_leg',
  'rover_wheel'
];

let nextPartUid = 1;
export function generatePartId(): string {
  return `p_${nextPartUid++}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createPartInstance(
  type: PartType,
  x: number,
  y: number,
  stage?: number,
  rotation = 0
): PlacedPart {
  const def = PARTS_CATALOG[type];
  return {
    id: generatePartId(),
    type,
    x,
    y,
    stage: stage ?? def.defaultStage,
    fuel: def.fuelCapacity,
    xenon: def.xenonCapacity ?? 0,
    rotation,
    fuelPercent: 100,
    thrustLimit: 100,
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

export function createIssStationParts(): PlacedPart[] {
  return [
    createPartInstance('docking', 0, 50, 0),
    createPartInstance('science_lab', 0, 20, 0),
    createPartInstance('solar', -40, 20, 0),
    createPartInstance('solar', 40, 20, 0),
    createPartInstance('battery', 0, -10, 0),
    createPartInstance('tank_sm', 0, -40, 0),
    createPartInstance('solar', -40, -40, 0),
    createPartInstance('solar', 40, -40, 0),
    createPartInstance('docking', 0, -70, 0)
  ];
}

export const PRESET_FLEET: PresetDef[] = [
  {
    id: 'two_stage',
    name: 'Two-Stage Orbit Rocket',
    subtitle: 'Starter orbiter (TWR 1.41 · ~2,270 m/s Δv)',
    build: createPresetTwoStageRocket
  },
  {
    id: 'heavy_srb',
    name: 'Heavy Booster (Twin SRBs)',
    subtitle: 'Strap-on Heavy SRBs + Vacuum upper stage (~3,100 m/s)',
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
    subtitle: 'Heatshield, parachute & landing legs for Earth/Moon',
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
    subtitle: '3-stage Titan Heavy -> Lunar Transfer -> Moon Lander (~3,950 m/s)',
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
    id: 'mars_mission',
    name: 'Mars Nuclear Mission',
    subtitle: 'Titan + SRBs -> NERVA Nuclear Transfer -> Mars Lander (~5,600 m/s!)',
    build: () => [
      createPartInstance('parachute', 0, 260, 4),
      createPartInstance('capsule', 0, 230, 0),
      createPartInstance('science_lab', 0, 190, 0),
      createPartInstance('solar', -40, 190, 0),
      createPartInstance('solar', 40, 190, 0),
      createPartInstance('heatshield', 0, 160, 0),
      createPartInstance('tank_sm', 0, 130, 0),
      createPartInstance('landing_leg', -30, 110, 0),
      createPartInstance('landing_leg', 30, 110, 0),
      createPartInstance('engine_vac', 0, 90, 3),
      createPartInstance('decoupler', 0, 60, 3),
      createPartInstance('tank_lg', 0, 10, 0),
      createPartInstance('engine_nuke', 0, -60, 2),
      createPartInstance('adapter', 0, -100, 0),
      createPartInstance('decoupler_lg', 0, -120, 2),
      createPartInstance('tank_xl', 0, -180, 0),
      createPartInstance('engine_heavy', 0, -250, 1),
      createPartInstance('decoupler_rad', -40, -180, 2),
      createPartInstance('decoupler_rad', 40, -180, 2),
      createPartInstance('srb_lg', -60, -180, 1),
      createPartInstance('srb_lg', 60, -180, 1),
      createPartInstance('nosecone_sm', -60, -120, 0),
      createPartInstance('nosecone_sm', 60, -120, 0)
    ]
  },
  {
    id: 'falcon9',
    name: 'Falcon-9 Reusable Booster',
    subtitle: 'Grid fins/airbrakes, landing legs & orbital upper stage',
    build: () => [
      createPartInstance('docking', 0, 180, 0),
      createPartInstance('capsule', 0, 150, 0),
      createPartInstance('tank_sm', 0, 110, 0),
      createPartInstance('engine_vac', 0, 70, 2),
      createPartInstance('decoupler', 0, 40, 2),
      createPartInstance('adapter', 0, 20, 0),
      createPartInstance('airbrake', -40, 0, 0),
      createPartInstance('airbrake', 40, 0, 0),
      createPartInstance('tank_xl', 0, -40, 0),
      createPartInstance('landing_leg', -40, -70, 0),
      createPartInstance('landing_leg', 40, -70, 0),
      createPartInstance('engine_heavy', 0, -110, 1)
    ]
  },
  {
    id: 'station_core',
    name: 'Space Station Launcher',
    subtitle: 'Docking ports, Science Lab, Solar & Battery to LEO',
    build: () => [
      createPartInstance('docking', 0, 200, 0),
      createPartInstance('science_lab', 0, 170, 0),
      createPartInstance('solar', -40, 170, 0),
      createPartInstance('solar', 40, 170, 0),
      createPartInstance('battery', 0, 140, 0),
      createPartInstance('rcs', -30, 140, 0),
      createPartInstance('rcs', 30, 140, 0),
      createPartInstance('tank_sm', 0, 110, 0),
      createPartInstance('engine_vac', 0, 70, 2),
      createPartInstance('decoupler', 0, 40, 2),
      createPartInstance('adapter', 0, 20, 0),
      createPartInstance('tank_xl', 0, -40, 0),
      createPartInstance('engine_heavy', 0, -110, 1),
      createPartInstance('fin', -40, -80, 0),
      createPartInstance('fin', 40, -80, 0)
    ]
  },
  {
    id: 'lunar_rover',
    name: 'Lunar Rover Lander',
    subtitle: 'Motorized surface rover (drive with A/D on Luna or Mars!)',
    build: () => [
      createPartInstance('probe', 0, 170, 0),
      createPartInstance('solar', -30, 170, 0),
      createPartInstance('solar', 30, 170, 0),
      createPartInstance('tank_sm', 0, 140, 0),
      createPartInstance('rover_wheel', -30, 130, 0),
      createPartInstance('rover_wheel', 30, 130, 0),
      createPartInstance('engine_vac', 0, 100, 2),
      createPartInstance('decoupler', 0, 70, 2),
      createPartInstance('adapter', 0, 50, 0),
      createPartInstance('tank_xl', 0, -10, 0),
      createPartInstance('engine_heavy', 0, -80, 1),
      createPartInstance('fin', -40, -50, 0),
      createPartInstance('fin', 40, -50, 0)
    ]
  },
  {
    id: 'probe_launcher',
    name: 'Deep-Space Ion Probe',
    subtitle: 'Solar + Battery + Dawn Ion Drive (Isp 1,200s!) for outer planets',
    build: () => [
      createPartInstance('probe', 0, 150, 0),
      createPartInstance('solar', -30, 150, 0),
      createPartInstance('solar', 30, 150, 0),
      createPartInstance('battery', 0, 130, 0),
      createPartInstance('tank_xenon', 0, 110, 0),
      createPartInstance('engine_ion', 0, 90, 2),
      createPartInstance('decoupler', 0, 70, 2),
      createPartInstance('tank_lg', 0, 20, 0),
      createPartInstance('engine_liq', 0, -40, 1),
      createPartInstance('fin', -30, -10, 0),
      createPartInstance('fin', 30, -10, 0)
    ]
  },
  {
    id: 'ssto',
    name: 'SSTO Orbiter',
    subtitle: 'Single-Stage-to-Orbit Jumbo rocket with legs, airbrakes & fins',
    build: () => [
      createPartInstance('nosecone', 0, 140, 0),
      createPartInstance('capsule', 0, 100, 0),
      createPartInstance('adapter', 0, 70, 0),
      createPartInstance('airbrake', -40, 50, 0),
      createPartInstance('airbrake', 40, 50, 0),
      createPartInstance('tank_xl', 0, 10, 0),
      createPartInstance('fin', -40, 20, 0),
      createPartInstance('fin', 40, 20, 0),
      createPartInstance('landing_leg', -40, -20, 0),
      createPartInstance('landing_leg', 40, -20, 0),
      createPartInstance('engine_heavy', 0, -60, 1)
    ]
  },
  {
    id: 'super_heavy',
    name: 'Super-Heavy Interplanetary',
    subtitle: '80px Super-Heavy + Adapter Fuel Tanks + Raptor & Lander (~6,100 m/s!)',
    build: () => [
      createPartInstance('parachute', 0, 270, 4),
      createPartInstance('capsule', 0, 240, 0),
      createPartInstance('heatshield', 0, 210, 0),
      createPartInstance('tank_sm', 0, 180, 0),
      createPartInstance('landing_leg', -30, 160, 0),
      createPartInstance('landing_leg', 30, 160, 0),
      createPartInstance('engine_lander', 0, 150, 3),
      createPartInstance('decoupler', 0, 130, 3),
      createPartInstance('tank_adapter_lg', 0, 100, 0),
      createPartInstance('tank_xl', 0, 30, 0),
      createPartInstance('engine_nuke', 0, -50, 2),
      createPartInstance('decoupler_lg', 0, -90, 2),
      createPartInstance('tank_adapter_xl', 0, -120, 0),
      createPartInstance('tank_super', 0, -200, 0),
      createPartInstance('airbrake', -50, -150, 0),
      createPartInstance('airbrake', 50, -150, 0),
      createPartInstance('fin', -50, -240, 0),
      createPartInstance('fin', 50, -240, 0),
      createPartInstance('engine_superheavy', 0, -280, 1)
    ]
  },
  {
    id: 'plasma_cruiser',
    name: 'Outer-System Plasma Cruiser',
    subtitle: 'Raptor Booster + Adapter Tank + Hall-Effect Plasma Drive (Isp 1,650s)',
    build: () => [
      createPartInstance('probe', 0, 190, 0),
      createPartInstance('solar', -30, 190, 0),
      createPartInstance('solar', 30, 190, 0),
      createPartInstance('science_lab', 0, 160, 0),
      createPartInstance('battery', 0, 130, 0),
      createPartInstance('tank_xenon', -10, 110, 0),
      createPartInstance('tank_xenon', 10, 110, 0),
      createPartInstance('engine_plasma', 0, 90, 2),
      createPartInstance('decoupler', 0, 70, 2),
      createPartInstance('tank_adapter_lg', 0, 40, 0),
      createPartInstance('tank_xl', 0, -30, 0),
      createPartInstance('engine_heavy', 0, -100, 1),
      createPartInstance('fin', -40, -60, 0),
      createPartInstance('fin', 40, -60, 0)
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
  partX?: number;
  rotation?: number;
  deployProgress?: number;
  rcsInput?: number;
  heatRatio?: number;
  airDensityRatio?: number; // 0 = vacuum (wider glowing plume!), 1 = sea level
}

function drawPlume(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  width: number,
  length: number,
  colorMode: 'kerolox' | 'vacuum' | 'solid' | 'nuclear' | 'ion',
  airDensityRatio = 1
): void {
  // Realistic vacuum plume expansion!
  const vacExpand = 1 + (1 - Math.min(1, airDensityRatio)) * 0.65;
  const w = width * vacExpand;
  const grad = ctx.createLinearGradient(0, yStart, 0, yStart + length);

  if (colorMode === 'ion') {
    grad.addColorStop(0, 'rgba(224, 242, 254, 0.98)');
    grad.addColorStop(0.3, 'rgba(56, 189, 248, 0.92)');
    grad.addColorStop(0.75, 'rgba(59, 130, 246, 0.45)');
    grad.addColorStop(1, 'rgba(59, 130, 246, 0)');
  } else if (colorMode === 'nuclear') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.25, 'rgba(167, 243, 208, 0.85)');
    grad.addColorStop(0.65, 'rgba(52, 211, 153, 0.5)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
  } else if (colorMode === 'vacuum') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    grad.addColorStop(0.25, 'rgba(125, 211, 252, 0.82)');
    grad.addColorStop(0.65, 'rgba(139, 92, 246, 0.48)');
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
  ctx.moveTo(-w * 0.75, yStart);
  ctx.quadraticCurveTo(0, yStart + length * 1.15, w * 0.75, yStart);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-width * 0.42, yStart);
  ctx.lineTo(0, yStart + length * 0.48);
  ctx.lineTo(width * 0.42, yStart);
  ctx.closePath();
  ctx.fillStyle = colorMode === 'ion' ? 'rgba(186, 230, 253, 0.95)' : 'rgba(224, 242, 254, 0.9)';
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
  const air = opts.airDensityRatio ?? 1;

  ctx.save();
  if (opts.rotation) ctx.rotate((opts.rotation * Math.PI) / 180);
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
      const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(0.5, '#fde047');
      grad.addColorStop(1, '#b45309');
      ctx.fillStyle = grad;
      ctx.fillRect(-hw + 1, -hh + 1, w - 2, h - 2);
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 1, -hh + 1, w - 2, h - 2);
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

    case 'science_lab': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.4, '#f8fafc');
      grad.addColorStop(1, '#64748b');
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, w, h);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-hw, -hh + 4, w, 5);
      ctx.fillRect(-hw, hh - 9, w, 5);
      // Lab observation windows
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-12, -5, 9, 10);
      ctx.fillRect(3, -5, 9, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-10, -3, 5, 6);
      ctx.fillRect(5, -3, 5, 6);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw, -hh, w, h);
      break;
    }

    case 'tank_micro':
    case 'tank_sm':
    case 'tank_lg':
    case 'tank_xl':
    case 'tank_super':
    case 'tank_rad': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      if (def.type === 'tank_xl') {
        grad.addColorStop(0, '#c2410c');
        grad.addColorStop(0.35, '#fb923c');
        grad.addColorStop(0.7, '#ea580c');
        grad.addColorStop(1, '#9a3412');
      } else if (def.type === 'tank_super') {
        // Stainless Starship chrome sheen!
        grad.addColorStop(0, '#64748b');
        grad.addColorStop(0.28, '#f8fafc');
        grad.addColorStop(0.55, '#cbd5e1');
        grad.addColorStop(0.85, '#94a3b8');
        grad.addColorStop(1, '#475569');
      } else if (def.type === 'tank_rad') {
        grad.addColorStop(0, '#475569');
        grad.addColorStop(0.4, '#e2e8f0');
        grad.addColorStop(1, '#334155');
      } else {
        grad.addColorStop(0, '#94a3b8');
        grad.addColorStop(0.3, '#f1f5f9');
        grad.addColorStop(0.7, '#cbd5e1');
        grad.addColorStop(1, '#64748b');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, w, h);

      ctx.fillStyle =
        def.type === 'tank_xl'
          ? '#f8fafc'
          : def.type === 'tank_super'
            ? '#0284c7'
            : def.type === 'tank_rad'
              ? '#0ea5e9'
              : '#ea580c';
      ctx.fillRect(-hw, -hh + 5, w, 5);
      if (def.type === 'tank_lg' || def.type === 'tank_xl' || def.type === 'tank_super') {
        ctx.fillRect(-hw, hh - 10, w, 5);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw, -hh, w, h);

      if (opts.fuelRatio !== undefined) {
        const barH = (h - 8) * Math.max(0, Math.min(1, opts.fuelRatio));
        ctx.fillStyle =
          def.type === 'tank_xl' ? 'rgba(255, 255, 255, 0.38)' : 'rgba(56, 189, 248, 0.4)';
        ctx.fillRect(-3, hh - 4 - barH, 6, barH);
      }
      break;
    }

    case 'tank_adapter_sm':
    case 'tank_adapter_lg':
    case 'tank_adapter_xl': {
      const topHw = def.type === 'tank_adapter_sm' ? 10 : def.type === 'tank_adapter_lg' ? 20 : 30;
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      if (def.type === 'tank_adapter_xl') {
        grad.addColorStop(0, '#64748b');
        grad.addColorStop(0.35, '#f8fafc');
        grad.addColorStop(0.7, '#cbd5e1');
        grad.addColorStop(1, '#475569');
      } else {
        grad.addColorStop(0, '#94a3b8');
        grad.addColorStop(0.32, '#f1f5f9');
        grad.addColorStop(0.7, '#cbd5e1');
        grad.addColorStop(1, '#64748b');
      }

      ctx.beginPath();
      ctx.moveTo(-topHw, -hh);
      ctx.lineTo(topHw, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Aerospace stripe along lower bevel
      ctx.save();
      ctx.clip();
      ctx.fillStyle = def.type === 'tank_adapter_xl' ? '#0284c7' : '#ea580c';
      ctx.fillRect(-hw, hh - 9, w, 5);
      if (opts.fuelRatio !== undefined) {
        const barH = (h - 8) * Math.max(0, Math.min(1, opts.fuelRatio));
        ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.fillRect(-3, hh - 4 - barH, 6, barH);
      }
      ctx.restore();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-topHw, -hh);
      ctx.lineTo(topHw, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'tank_xenon': {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-hw + 1, -hh + 1, w - 2, h - 2);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 1, -hh + 1, w - 2, h - 2);
      break;
    }

    case 'battery': {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-hw, -hh, w, h);
      ctx.fillStyle = '#22c55e';
      for (let bx = -13; bx <= 9; bx += 7) {
        ctx.fillRect(bx, -5, 4, 10);
      }
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw, -hh, w, h);
      break;
    }

    case 'engine_superheavy':
    case 'engine_heavy': {
      const isSuper = def.type === 'engine_superheavy';
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw + 2, -hh, w - 4, 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 2, -hh, w - 4, 10);

      const offsets = isSuper ? [-24, 0, 24] : [-14, 14];
      for (const nx of offsets) {
        ctx.save();
        ctx.translate(nx, -hh + 10);
        if (opts.gimbalAngle) ctx.rotate(opts.gimbalAngle);
        if (opts.isFiring && (opts.throttle ?? 0) > 0.02) {
          const t = opts.throttle ?? 1;
          const flicker = 0.88 + 0.24 * Math.sin(time * 70 + nx);
          drawPlume(
            ctx,
            27,
            9 + 6 * t,
            (isSuper ? 56 + 86 * t : 44 + 74 * t) * flicker,
            isSuper ? 'vacuum' : 'kerolox',
            air
          );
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

    case 'engine_aerospike': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw + 2, -hh, w - 4, 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw + 2, -hh, w - 4, 10);

      ctx.save();
      ctx.translate(0, -hh + 10);
      if (opts.gimbalAngle) ctx.rotate(opts.gimbalAngle);

      if (opts.isFiring && (opts.throttle ?? 0) > 0.02) {
        const t = opts.throttle ?? 1;
        const flicker = 0.9 + 0.2 * Math.sin(time * 72);
        drawPlume(ctx, 24, 12 + 6 * t, (38 + 64 * t) * flicker, 'vacuum', air);
      }

      // Linear wedge spike
      const spikeGrad = ctx.createLinearGradient(-16, 0, 16, 0);
      spikeGrad.addColorStop(0, '#1e293b');
      spikeGrad.addColorStop(0.5, '#cbd5e1');
      spikeGrad.addColorStop(1, '#0f172a');
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(16, 0);
      ctx.lineTo(2, 28);
      ctx.lineTo(-2, 28);
      ctx.closePath();
      ctx.fillStyle = spikeGrad;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'engine_raptor':
    case 'engine_lander':
    case 'engine_plasma':
    case 'engine_liq':
    case 'engine_vac':
    case 'engine_nuke':
    case 'engine_ion':
    case 'engine_micro': {
      const isVac = def.type === 'engine_vac';
      const isRaptor = def.type === 'engine_raptor';
      const isLander = def.type === 'engine_lander';
      const isPlasma = def.type === 'engine_plasma';
      const isNuke = def.type === 'engine_nuke';
      const isIon = def.type === 'engine_ion' || isPlasma;
      const isMicro = def.type === 'engine_micro';
      const collarH = isMicro || isIon || isLander ? 6 : isNuke ? 22 : 8;

      ctx.fillStyle = isNuke
        ? '#eab308'
        : isIon
          ? '#1e3a8a'
          : isRaptor
            ? '#0f172a'
            : isLander
              ? '#b45309'
              : isVac
                ? '#1e293b'
                : '#475569';
      ctx.fillRect(-hw * 0.85, -hh, w * 0.85, collarH);
      if (isNuke) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-hw * 0.85, -hh + 6, w * 0.85, 5);
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(0, -hh + 15, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-hw * 0.85, -hh, w * 0.85, collarH);

      ctx.save();
      ctx.translate(0, -hh + collarH);
      if (opts.gimbalAngle) ctx.rotate(opts.gimbalAngle);

      const bellH = h - collarH - 2;
      const topW = isMicro || def.type === 'engine_ion' ? 4 : isPlasma ? 10 : isVac || isLander ? 6 : 8;
      const botW = isMicro || def.type === 'engine_ion' ? 8 : isPlasma ? 15 : isVac ? 18 : isLander ? 13 : 15;

      if (opts.isFiring && (opts.throttle ?? 0) > 0.02) {
        const t = opts.throttle ?? 1;
        const flicker = 0.9 + 0.2 * Math.sin(time * 68);
        const mode = isIon
          ? 'ion'
          : isNuke
            ? 'nuclear'
            : isVac || isRaptor
              ? 'vacuum'
              : 'kerolox';
        const baseLen = isPlasma ? 42 : isIon ? 34 : isMicro || isLander ? 22 : isNuke ? 46 : 36;
        const maxAdd = isIon ? 28 : isMicro || isLander ? 30 : 58;
        drawPlume(
          ctx,
          bellH,
          (isMicro || def.type === 'engine_ion' ? 5 : 9) + 6 * t,
          (baseLen + maxAdd * t) * flicker,
          mode,
          air
        );
      }

      const bellGrad = ctx.createLinearGradient(-botW, 0, botW, 0);
      if (isIon) {
        bellGrad.addColorStop(0, '#0284c7');
        bellGrad.addColorStop(0.5, '#7dd3fc');
        bellGrad.addColorStop(1, '#0369a1');
      } else if (isNuke) {
        bellGrad.addColorStop(0, '#065f46');
        bellGrad.addColorStop(0.45, '#94a3b8');
        bellGrad.addColorStop(1, '#064e3b');
      } else if (isRaptor) {
        bellGrad.addColorStop(0, '#1e293b');
        bellGrad.addColorStop(0.45, '#e2e8f0');
        bellGrad.addColorStop(1, '#0f172a');
      } else if (isVac) {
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
      ctx.restore();
      break;
    }

    case 'srb':
    case 'srb_lg':
    case 'srb_mega': {
      const noseH = def.type === 'srb_mega' ? 22 : 14;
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
      ctx.fillStyle = def.type === 'srb_mega' ? '#991b1b' : def.type === 'srb_lg' ? '#b91c1c' : '#dc2626';
      ctx.fillRect(-hw, -hh + noseH + 2, w, 6);
      if (def.type !== 'srb') ctx.fillRect(-hw, 0, w, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-hw, hh - 14, w, 4);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw, -hh + noseH, w, h - noseH - 8);

      if (opts.isFiring) {
        const flicker = 0.88 + 0.24 * Math.sin(time * 78);
        const len = (def.type === 'srb_mega' ? 124 : def.type === 'srb_lg' ? 92 : 68) * flicker;
        const pw = def.type === 'srb_mega' ? 16 : def.type === 'srb_lg' ? 11 : 9;
        drawPlume(ctx, hh, pw, len, 'solid', air);
      }

      const nw = def.type === 'srb_mega' ? 13 : 9;
      ctx.beginPath();
      ctx.moveTo(-nw * 0.68, hh - 8);
      ctx.lineTo(nw * 0.68, hh - 8);
      ctx.lineTo(nw, hh);
      ctx.lineTo(-nw, hh);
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
      ctx.fillStyle = '#334155';
      ctx.fillRect(-2, -10, 4, 4);
      ctx.fillRect(-2, 6, 4, 4);
      ctx.fillRect(side > 0 ? 6 : -10, -2, 4, 4);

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
    case 'decoupler_lg':
    case 'decoupler_xl': {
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

    case 'fuel_pipe': {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-hw + 8, -hh, w - 16, 5);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-hw + 4, -hh + 4, w - 8, h - 4);
      break;
    }

    case 'fairing': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.4, '#ffffff');
      grad.addColorStop(1, '#94a3b8');
      ctx.beginPath();
      ctx.moveTo(-hw, hh);
      ctx.lineTo(-hw, -hh * 0.1);
      ctx.quadraticCurveTo(-hw * 0.7, -hh * 0.8, 0, -hh);
      ctx.quadraticCurveTo(hw * 0.7, -hh * 0.8, hw, -hh * 0.1);
      ctx.lineTo(hw, hh);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Center seam
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(0, hh);
      ctx.stroke();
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

    case 'airbrake': {
      const deploy = opts.deployProgress ?? 0;
      ctx.fillStyle = '#334155';
      ctx.fillRect(-4, -8, 8, 16);
      // Grid fin flips out perpendicular when deployed!
      const finW = 6 + 22 * deploy;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(side > 0 ? 4 : -4 - finW, -5, finW, 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(side > 0 ? 4 : -4 - finW, -5, finW, 10);
      break;
    }

    case 'parachute': {
      const deploy = opts.deployProgress ?? 0;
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
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-6, -hh + 4, 12, h - 8);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-6, -hh + 4, 12, h - 8);
      const outX = side * (6 + 24 * deploy);
      const outY = hh - 4 + 26 * deploy;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(outX, outY);
      ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(outX - 6, outY);
      ctx.lineTo(outX + 6, outY);
      ctx.stroke();
      break;
    }

    case 'rover_wheel': {
      // Strut
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(0, 2);
      ctx.stroke();
      // Tire
      ctx.beginPath();
      ctx.arc(0, 3, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 3, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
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

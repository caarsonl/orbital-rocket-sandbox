export type BodyId =
  | 'SUN'
  | 'MERCURY'
  | 'VENUS'
  | 'EARTH'
  | 'LUNA'
  | 'MARS'
  | 'CERES'
  | 'JUPITER'
  | 'EUROPA'
  | 'SATURN'
  | 'TITAN'
  | 'URANUS'
  | 'NEPTUNE';

export interface BiomeZone {
  name: string;
  startAngle: number; // -PI..PI (0 = +Y north/launchpad)
  endAngle: number;
  isOcean?: boolean;
  color: string;
}

export interface CelestialBodyDef {
  id: BodyId;
  name: string;
  parentId: BodyId | null;
  radius: number; // m
  surfaceG: number; // m/s^2
  mu: number; // m^3/s^2
  orbitRadius: number; // m from parent
  orbitPhase0: number; // rad at t = 0
  orbitOmega: number; // rad/s (CCW positive)
  soiRadius: number; // m (Infinity for Sun)
  atmoHeight: number; // m (0 = vacuum)
  scaleHeight: number; // m
  rho0: number; // kg/m^3
  colorBody: string;
  colorCrust: string;
  colorAtmo: string;
  hasRings?: boolean;
  ringColor?: string;
  hasClouds?: boolean;
  isStar?: boolean;
  biomes: BiomeZone[];
}

export interface BodyState {
  id: BodyId;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export const G0 = 9.81;
export const R_PLANET = 60000;
export const ATMO_HEIGHT = 7000;

const MU_SUN = 9.2e12;
const MU_EARTH = G0 * R_PLANET * R_PLANET; // 3.5316e10
const MU_JUPITER = 22.0 * 145000 * 145000; // 4.6255e11
const MU_SATURN = 11.5 * 125000 * 125000; // 1.7969e11

function makeBody(
  cfg: Omit<CelestialBodyDef, 'mu' | 'orbitOmega'> & {
    muOverride?: number;
    parentMu?: number;
  }
): CelestialBodyDef {
  const mu = cfg.muOverride ?? cfg.surfaceG * cfg.radius * cfg.radius;
  const orbitOmega =
    cfg.parentId && cfg.orbitRadius > 0 && cfg.parentMu
      ? Math.sqrt(cfg.parentMu / (cfg.orbitRadius * cfg.orbitRadius * cfg.orbitRadius))
      : 0;
  return {
    ...cfg,
    mu,
    orbitOmega
  };
}

export const SOLAR_SYSTEM: Record<BodyId, CelestialBodyDef> = {
  SUN: makeBody({
    id: 'SUN',
    name: 'Sol',
    parentId: null,
    radius: 240000,
    surfaceG: 159.7,
    muOverride: MU_SUN,
    orbitRadius: 0,
    orbitPhase0: 0,
    soiRadius: Infinity,
    atmoHeight: 0,
    scaleHeight: 1,
    rho0: 0,
    colorBody: '#fde047',
    colorCrust: '#f59e0b',
    colorAtmo: 'rgba(251, 191, 36, 0.45)',
    isStar: true,
    biomes: [{ name: 'Solar Photosphere', startAngle: -Math.PI, endAngle: Math.PI, color: '#f59e0b' }]
  }),

  MERCURY: makeBody({
    id: 'MERCURY',
    name: 'Mercury',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 16000,
    surfaceG: 3.7,
    orbitRadius: 780000,
    orbitPhase0: 1.1,
    soiRadius: 120000,
    atmoHeight: 0,
    scaleHeight: 1,
    rho0: 0,
    colorBody: '#78716c',
    colorCrust: '#a8a29e',
    colorAtmo: 'rgba(0,0,0,0)',
    biomes: [{ name: 'Caloris Basin', startAngle: -Math.PI, endAngle: Math.PI, color: '#a8a29e' }]
  }),

  VENUS: makeBody({
    id: 'VENUS',
    name: 'Venus',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 54000,
    surfaceG: 8.9,
    orbitRadius: 1280000,
    orbitPhase0: 2.4,
    soiRadius: 210000,
    atmoHeight: 11000,
    scaleHeight: 1800,
    rho0: 2.8,
    colorBody: '#b45309',
    colorCrust: '#d97706',
    colorAtmo: 'rgba(251, 191, 36, 0.45)',
    hasClouds: true,
    biomes: [{ name: 'Volcanic Plains', startAngle: -Math.PI, endAngle: Math.PI, color: '#d97706' }]
  }),

  EARTH: makeBody({
    id: 'EARTH',
    name: 'Earth',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: R_PLANET,
    surfaceG: G0,
    muOverride: MU_EARTH,
    orbitRadius: 1900000,
    orbitPhase0: Math.PI / 2, // Starts at +Y above Sun
    soiRadius: 360000,
    atmoHeight: ATMO_HEIGHT,
    scaleHeight: 1200,
    rho0: 1.225,
    colorBody: '#0f2942',
    colorCrust: '#10b981',
    colorAtmo: 'rgba(56, 189, 248, 0.38)',
    hasClouds: true,
    biomes: [
      { name: 'Space Center Coast', startAngle: -0.35, endAngle: 0.35, color: '#10b981' },
      { name: 'Eastern Ocean', startAngle: 0.35, endAngle: 1.35, isOcean: true, color: '#0284c7' },
      { name: 'Golden Desert', startAngle: 1.35, endAngle: 2.25, color: '#ca8a04' },
      { name: 'Polar Ice Cap', startAngle: 2.25, endAngle: Math.PI, color: '#cbd5e1' },
      { name: 'Polar Ice Cap', startAngle: -Math.PI, endAngle: -2.25, color: '#cbd5e1' },
      { name: 'Western Ocean', startAngle: -2.25, endAngle: -1.15, isOcean: true, color: '#0284c7' },
      { name: 'Highland Mountains', startAngle: -1.15, endAngle: -0.35, color: '#059669' }
    ]
  }),

  LUNA: makeBody({
    id: 'LUNA',
    name: 'Luna',
    parentId: 'EARTH',
    parentMu: MU_EARTH,
    radius: 14000,
    surfaceG: 2.2,
    orbitRadius: 220000,
    orbitPhase0: 0.55,
    soiRadius: 48000,
    atmoHeight: 0,
    scaleHeight: 1,
    rho0: 0,
    colorBody: '#64748b',
    colorCrust: '#cbd5e1',
    colorAtmo: 'rgba(0,0,0,0)',
    biomes: [
      { name: 'Sea of Tranquility', startAngle: -1.0, endAngle: 1.0, color: '#94a3b8' },
      { name: 'Tycho Highlands', startAngle: 1.0, endAngle: Math.PI, color: '#cbd5e1' },
      { name: 'Lunar Far Side', startAngle: -Math.PI, endAngle: -1.0, color: '#cbd5e1' }
    ]
  }),

  MARS: makeBody({
    id: 'MARS',
    name: 'Mars',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 34000,
    surfaceG: 3.8,
    orbitRadius: 2800000,
    orbitPhase0: 1.15, // Nice transfer phase ahead of Earth!
    soiRadius: 220000,
    atmoHeight: 4800,
    scaleHeight: 950,
    rho0: 0.16,
    colorBody: '#7c2d12',
    colorCrust: '#ea580c',
    colorAtmo: 'rgba(251, 146, 60, 0.28)',
    biomes: [
      { name: 'Jezero Crater', startAngle: -0.9, endAngle: 0.9, color: '#ea580c' },
      { name: 'Valles Marineris', startAngle: 0.9, endAngle: Math.PI, color: '#c2410c' },
      { name: 'Olympus Highlands', startAngle: -Math.PI, endAngle: -0.9, color: '#f97316' }
    ]
  }),

  CERES: makeBody({
    id: 'CERES',
    name: 'Ceres Asteroid',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 7000,
    surfaceG: 0.75,
    orbitRadius: 3650000,
    orbitPhase0: 0.25,
    soiRadius: 95000,
    atmoHeight: 0,
    scaleHeight: 1,
    rho0: 0,
    colorBody: '#52525b',
    colorCrust: '#a1a1aa',
    colorAtmo: 'rgba(0,0,0,0)',
    biomes: [{ name: 'Occator Crater', startAngle: -Math.PI, endAngle: Math.PI, color: '#a1a1aa' }]
  }),

  JUPITER: makeBody({
    id: 'JUPITER',
    name: 'Jupiter',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 145000,
    surfaceG: 22.0,
    muOverride: MU_JUPITER,
    orbitRadius: 5100000,
    orbitPhase0: 2.0,
    soiRadius: 680000,
    atmoHeight: 18000,
    scaleHeight: 2800,
    rho0: 2.2,
    colorBody: '#9a3412',
    colorCrust: '#fdba74',
    colorAtmo: 'rgba(253, 186, 116, 0.34)',
    hasClouds: true,
    biomes: [{ name: 'Great Red Band', startAngle: -Math.PI, endAngle: Math.PI, color: '#fdba74' }]
  }),

  EUROPA: makeBody({
    id: 'EUROPA',
    name: 'Europa',
    parentId: 'JUPITER',
    parentMu: MU_JUPITER,
    radius: 13000,
    surfaceG: 1.5,
    orbitRadius: 340000,
    orbitPhase0: 0.7,
    soiRadius: 56000,
    atmoHeight: 0,
    scaleHeight: 1,
    rho0: 0,
    colorBody: '#bae6fd',
    colorCrust: '#e0f2fe',
    colorAtmo: 'rgba(0,0,0,0)',
    biomes: [{ name: 'Icy Crust', startAngle: -Math.PI, endAngle: Math.PI, color: '#e0f2fe' }]
  }),

  SATURN: makeBody({
    id: 'SATURN',
    name: 'Saturn',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 125000,
    surfaceG: 11.5,
    muOverride: MU_SATURN,
    orbitRadius: 7100000,
    orbitPhase0: 4.1,
    soiRadius: 620000,
    atmoHeight: 16000,
    scaleHeight: 2600,
    rho0: 1.6,
    colorBody: '#a16207',
    colorCrust: '#fde047',
    colorAtmo: 'rgba(253, 224, 71, 0.3)',
    hasRings: true,
    ringColor: 'rgba(254, 240, 138, 0.48)',
    biomes: [{ name: 'Ringed Cloud Deck', startAngle: -Math.PI, endAngle: Math.PI, color: '#fde047' }]
  }),

  TITAN: makeBody({
    id: 'TITAN',
    name: 'Titan',
    parentId: 'SATURN',
    parentMu: MU_SATURN,
    radius: 18000,
    surfaceG: 1.7,
    orbitRadius: 340000,
    orbitPhase0: 1.8,
    soiRadius: 65000,
    atmoHeight: 5500,
    scaleHeight: 1400,
    rho0: 1.4,
    colorBody: '#b45309',
    colorCrust: '#f59e0b',
    colorAtmo: 'rgba(245, 158, 11, 0.42)',
    biomes: [{ name: 'Kraken Mare', startAngle: -Math.PI, endAngle: Math.PI, isOcean: true, color: '#d97706' }]
  }),

  URANUS: makeBody({
    id: 'URANUS',
    name: 'Uranus',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 85000,
    surfaceG: 8.7,
    orbitRadius: 9200000,
    orbitPhase0: 5.3,
    soiRadius: 460000,
    atmoHeight: 12000,
    scaleHeight: 2200,
    rho0: 1.4,
    colorBody: '#0e7490',
    colorCrust: '#67e8f9',
    colorAtmo: 'rgba(103, 232, 249, 0.32)',
    hasRings: true,
    ringColor: 'rgba(165, 243, 252, 0.25)',
    biomes: [{ name: 'Cyan Haze', startAngle: -Math.PI, endAngle: Math.PI, color: '#67e8f9' }]
  }),

  NEPTUNE: makeBody({
    id: 'NEPTUNE',
    name: 'Neptune',
    parentId: 'SUN',
    parentMu: MU_SUN,
    radius: 82000,
    surfaceG: 11.0,
    orbitRadius: 11400000,
    orbitPhase0: 3.1,
    soiRadius: 480000,
    atmoHeight: 12000,
    scaleHeight: 2100,
    rho0: 1.5,
    colorBody: '#1d4ed8',
    colorCrust: '#60a5fa',
    colorAtmo: 'rgba(96, 165, 250, 0.34)',
    biomes: [{ name: 'Deep Azure Storms', startAngle: -Math.PI, endAngle: Math.PI, color: '#60a5fa' }]
  })
};

export const BODY_ORDER: BodyId[] = [
  'SUN',
  'MERCURY',
  'VENUS',
  'EARTH',
  'LUNA',
  'MARS',
  'CERES',
  'JUPITER',
  'EUROPA',
  'SATURN',
  'TITAN',
  'URANUS',
  'NEPTUNE'
];

export const TARGETABLE_BODIES: BodyId[] = [
  'LUNA',
  'MARS',
  'VENUS',
  'MERCURY',
  'CERES',
  'JUPITER',
  'EUROPA',
  'SATURN',
  'TITAN',
  'URANUS',
  'NEPTUNE',
  'EARTH'
];

export function getBodyState(id: BodyId, worldTime: number): BodyState {
  const def = SOLAR_SYSTEM[id];
  if (!def.parentId) {
    return { id, x: 0, y: 0, vx: 0, vy: 0 };
  }
  const parent = getBodyState(def.parentId, worldTime);
  const theta = def.orbitPhase0 + def.orbitOmega * worldTime;
  const speed = def.orbitOmega * def.orbitRadius;
  return {
    id,
    x: parent.x + Math.cos(theta) * def.orbitRadius,
    y: parent.y + Math.sin(theta) * def.orbitRadius,
    vx: parent.vx - Math.sin(theta) * speed,
    vy: parent.vy + Math.cos(theta) * speed
  };
}

export function getAllBodyStates(worldTime: number): Record<BodyId, BodyState> {
  const states = {} as Record<BodyId, BodyState>;
  for (const id of BODY_ORDER) {
    states[id] = getBodyState(id, worldTime);
  }
  return states;
}

/**
 * Returns the dominant SOI body for a world position (x, y) at worldTime.
 * Checks moons first, then planets, then falls back to SUN.
 */
export function getDominantSoi(
  x: number,
  y: number,
  worldTime: number,
  cachedStates?: Record<BodyId, BodyState>
): { id: BodyId; def: CelestialBodyDef; state: BodyState; dist: number } {
  const states = cachedStates ?? getAllBodyStates(worldTime);

  // Check moons first (smallest SOI)
  const moons: BodyId[] = ['LUNA', 'EUROPA', 'TITAN'];
  for (const id of moons) {
    const def = SOLAR_SYSTEM[id];
    const st = states[id];
    const d = Math.hypot(x - st.x, y - st.y);
    if (d <= def.soiRadius) {
      return { id, def, state: st, dist: d };
    }
  }

  // Check planets & asteroid
  const planets: BodyId[] = [
    'MERCURY',
    'VENUS',
    'EARTH',
    'MARS',
    'CERES',
    'JUPITER',
    'SATURN',
    'URANUS',
    'NEPTUNE'
  ];
  for (const id of planets) {
    const def = SOLAR_SYSTEM[id];
    const st = states[id];
    const d = Math.hypot(x - st.x, y - st.y);
    if (d <= def.soiRadius) {
      return { id, def, state: st, dist: d };
    }
  }

  const sun = states.SUN;
  return {
    id: 'SUN',
    def: SOLAR_SYSTEM.SUN,
    state: sun,
    dist: Math.hypot(x - sun.x, y - sun.y)
  };
}

export function getBodyAirDensity(def: CelestialBodyDef, altitude: number): number {
  if (def.atmoHeight <= 0 || altitude >= def.atmoHeight) return 0;
  return def.rho0 * Math.exp(-Math.max(0, altitude) / def.scaleHeight);
}

export function getBiomeAtAngle(def: CelestialBodyDef, surfaceAngle: number): BiomeZone {
  let a = surfaceAngle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  for (const b of def.biomes) {
    if (a >= b.startAngle && a <= b.endAngle) return b;
  }
  return def.biomes[0];
}

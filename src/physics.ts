import {
  BodyId,
  BodyState,
  G0,
  R_PLANET,
  SOLAR_SYSTEM,
  getBiomeAtAngle,
  getBodyAirDensity,
  getBodyState
} from './celestial';
import {
  PARTS_CATALOG,
  PX_PER_METER,
  PlacedPart,
  createIssStationParts
} from './parts';

export const CD_DEFAULT = 0.25;

export type FlightState = 'PRE_LAUNCH' | 'IN_FLIGHT' | 'LANDED' | 'SPLASHED' | 'CRASHED';
export type SasMode = 'OFF' | 'HOLD' | 'PROGRADE' | 'RETROGRADE' | 'RADIAL_UP' | 'LAND' | 'NODE';

export interface SandboxConfig {
  infiniteFuel: boolean;
  unbreakable: boolean;
  noHeatDamage: boolean;
  noDrag: boolean;
}

export interface ManeuverNode {
  soi: BodyId;
  /** World simulation time at which burn occurs */
  ut: number;
  progradeDv: number;
  radialDv: number;
  /** Cached world-relative position & velocity at node ut */
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface FlightRecorderStats {
  maxAlt: number;
  maxSpeed: number;
  peakG: number;
  deltaVSpent: number;
  gForce: number;
  dynamicPressureQ: number;
  biomesVisited: string[];
  bodiesVisited: BodyId[];
  machBroken: boolean;
}

export interface Vessel {
  id: string;
  name: string;
  isPlayer: boolean;
  isStation?: boolean;
  soi: BodyId;
  parts: PlacedPart[];
  /** Position RELATIVE to current SOI body center (m) */
  x: number;
  y: number;
  /** Velocity RELATIVE to current SOI body (m/s) */
  vx: number;
  vy: number;
  /** Heading in radians (0 = +Y, + = CW/East) */
  angle: number;
  omega: number;
  throttle: number;
  gimbalInput: number;
  gimbalAngle: number;
  comPxX: number;
  comPxY: number;
  mass: number;
  inertia: number;
  nextStage: number;
  maxStage: number;
  state: FlightState;
  landedAngle: number;
  landedRadius: number;
  hasControl: boolean;
  sasMode: SasMode;
  sasTargetAngle: number;
  legsDeployed: boolean;
  airbrakesDeployed: boolean;
  chutesArmed: boolean;
  electricCharge: number;
  electricMax: number;
  ablator: number; // 0..100%
  activeThrust: number;
  thrustFx: number;
  thrustFy: number;
  reentryHeat: number; // 0..1
  overheatTimer: number; // explodes at 1.0 if unprotected
  burningParts: Set<string>;
  stats: FlightRecorderStats;
}

export interface OrbitalTelemetry {
  soi: BodyId;
  bodyName: string;
  biomeName: string;
  altitude: number;
  speed: number;
  verticalSpeed: number; // + climbing, - descending
  horizontalSpeed: number; // + East/right, - West/left along surface
  suicideBurnDist: number | null; // meters needed to stop vertical descent at full thrust
  safeLandingSpeed: number; // m/s safe touchdown limit
  landingApproach: boolean; // true when near surface & descending/ready for landing
  apoapsis: number;
  periapsis: number;
  eccentricity: number;
  isEscaping: boolean;
  progradeAngle: number;
  retrogradeAngle: number;
  radialUpAngle: number;
  ascentTargetAngle: number | null;
  nodeBurnAngle: number | null;
  nodeBurnDv: number;
  nodeBurnTime: number;
  nodeTimeTo: number;
  airDensity: number;
  machApprox: number;
  twr: number;
  gForce: number;
  dynamicPressureQ: number;
  stageFuel: number;
  stageFuelMax: number;
  totalFuel: number;
  totalFuelMax: number;
  xenon: number;
  xenonMax: number;
  electricCharge: number;
  electricMax: number;
  circApDeltaV: number | null;
  circPeDeltaV: number | null;
  timeToAp: number | null;
  timeToPe: number | null;
  reentryHeat: number;
  ablator: number;
  hasChutes: boolean;
  chutesActive: boolean;
  hasLegs: boolean;
  legsDeployed: boolean;
  hasAirbrakes: boolean;
  airbrakesDeployed: boolean;
  hasScienceLab: boolean;
  hasRoverWheels: boolean;
  hasDockingPort: boolean;
  stageEmptyWarning: boolean;
}

export function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export function getVesselHelioPos(
  vessel: Vessel,
  worldTime: number,
  bodyStates?: Record<BodyId, BodyState>
): { hx: number; hy: number } {
  const b = bodyStates ? bodyStates[vessel.soi] : getBodyState(vessel.soi, worldTime);
  return { hx: b.x + vessel.x, hy: b.y + vessel.y };
}

export function localToWorldDelta(
  lx: number,
  ly: number,
  angle: number
): { wx: number; wy: number } {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    wx: lx * c + ly * s,
    wy: -lx * s + ly * c
  };
}

export function computeMassProperties(parts: PlacedPart[]): {
  mass: number;
  comPxX: number;
  comPxY: number;
  inertia: number;
} {
  let totalMass = 0;
  let sumX = 0;
  let sumY = 0;

  for (const p of parts) {
    const def = PARTS_CATALOG[p.type];
    const m = def.dryMass + p.fuel + (p.xenon ?? 0);
    totalMass += m;
    sumX += m * p.x;
    sumY += m * p.y;
  }

  if (totalMass <= 0) {
    return { mass: 1, comPxX: 0, comPxY: 0, inertia: 100 };
  }

  const comPxX = sumX / totalMass;
  const comPxY = sumY / totalMass;

  let inertia = 0;
  for (const p of parts) {
    const def = PARTS_CATALOG[p.type];
    const m = def.dryMass + p.fuel + (p.xenon ?? 0);
    const wm = def.width / PX_PER_METER;
    const hm = def.height / PX_PER_METER;
    const dx = (p.x - comPxX) / PX_PER_METER;
    const dy = (p.y - comPxY) / PX_PER_METER;
    const iBox = (1 / 12) * m * (wm * wm + hm * hm);
    inertia += iBox + m * (dx * dx + dy * dy);
  }

  return {
    mass: totalMass,
    comPxX,
    comPxY,
    inertia: Math.max(inertia, 50)
  };
}

function partsAreAdjacent(
  a: PlacedPart,
  b: PlacedPart,
  allowDecoupler: boolean,
  hasFuelCrossfeed = false
): boolean {
  const da = PARTS_CATALOG[a.type];
  const db = PARTS_CATALOG[b.type];
  if (!allowDecoupler && !hasFuelCrossfeed && (da.isDecoupler || db.isDecoupler)) {
    return false;
  }
  const rotA = ((a.rotation ?? 0) % 180) !== 0;
  const rotB = ((b.rotation ?? 0) % 180) !== 0;
  const wA = rotA ? da.height : da.width;
  const hA = rotA ? da.width : da.height;
  const wB = rotB ? db.height : db.width;
  const hB = rotB ? db.width : db.height;

  const tol = 5;
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const halfW = (wA + wB) / 2;
  const halfH = (hA + hB) / 2;
  const touchX = Math.abs(dx - halfW) <= tol && dy < halfH - tol + 2;
  const touchY = Math.abs(dy - halfH) <= tol && dx < halfW - tol + 2;
  return touchX || touchY;
}

export function getConnectedParts(
  parts: PlacedPart[],
  startPart: PlacedPart,
  allowCrossDecoupler = false
): PlacedPart[] {
  const hasFuelPipe = parts.some((p) => PARTS_CATALOG[p.type].isFuelPipe);
  const visited = new Set<string>([startPart.id]);
  const queue: PlacedPart[] = [startPart];
  const result: PlacedPart[] = [startPart];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const other of parts) {
      if (visited.has(other.id)) continue;
      // Allow fuel flow across radial decouplers if a fuel_pipe is present on the rocket
      const pipeCross =
        hasFuelPipe &&
        (PARTS_CATALOG[curr.type].isRadialDecoupler ||
          PARTS_CATALOG[other.type].isRadialDecoupler ||
          PARTS_CATALOG[curr.type].isFuelPipe ||
          PARTS_CATALOG[other.type].isFuelPipe);
      if (partsAreAdjacent(curr, other, allowCrossDecoupler, pipeCross)) {
        visited.add(other.id);
        queue.push(other);
        result.push(other);
      }
    }
  }
  return result;
}

/**
 * Returns only the parts physically connected to the root Command Pod (or first part).
 */
export function getAttachedRocketParts(parts: PlacedPart[]): {
  attached: PlacedPart[];
  detached: PlacedPart[];
} {
  if (parts.length === 0) return { attached: [], detached: [] };
  const root = parts.find((p) => PARTS_CATALOG[p.type].isCommand) ?? parts[0];
  const attached = getConnectedParts(parts, root, true);
  const attachedIds = new Set(attached.map((p) => p.id));
  const detached = parts.filter((p) => !attachedIds.has(p.id));
  return { attached, detached };
}

export function createVesselFromParts(rawParts: PlacedPart[], name = 'Orbital Craft'): Vessel {
  const { attached } = getAttachedRocketParts(rawParts);
  const sourceParts = attached.length > 0 ? attached : rawParts;
  const parts: PlacedPart[] = sourceParts.map((p) => {
    const def = PARTS_CATALOG[p.type];
    const pct = (p.fuelPercent ?? 100) / 100;
    return {
      ...p,
      fuel: def.fuelCapacity * pct,
      xenon: (def.xenonCapacity ?? 0) * pct,
      active: false,
      deployProgress: 0,
      decoupled: false
    };
  });

  const props = computeMassProperties(parts);

  let minY = Infinity;
  let ecMax = 0;
  for (const p of parts) {
    const def = PARTS_CATALOG[p.type];
    minY = Math.min(minY, p.y - def.height / 2);
    ecMax += def.electricCapacity ?? 0;
  }
  if (!Number.isFinite(minY)) minY = 0;
  if (ecMax <= 0) ecMax = 100;

  const comToBottomM = (props.comPxY - minY) / PX_PER_METER;
  const maxStage = parts.reduce((acc, p) => Math.max(acc, p.stage), 0);
  const hasControl = parts.some((p) => PARTS_CATALOG[p.type].isCommand);

  return {
    id: `vessel_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name,
    isPlayer: true,
    soi: 'EARTH',
    parts,
    x: 0,
    y: R_PLANET + comToBottomM,
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 0,
    throttle: 0,
    gimbalInput: 0,
    gimbalAngle: 0,
    comPxX: props.comPxX,
    comPxY: props.comPxY,
    mass: props.mass,
    inertia: props.inertia,
    nextStage: 1,
    maxStage,
    state: 'PRE_LAUNCH',
    landedAngle: 0,
    landedRadius: R_PLANET + comToBottomM,
    hasControl,
    sasMode: 'HOLD',
    sasTargetAngle: 0,
    legsDeployed: false,
    airbrakesDeployed: false,
    chutesArmed: false,
    electricCharge: ecMax,
    electricMax: ecMax,
    ablator: 100,
    activeThrust: 0,
    thrustFx: 0,
    thrustFy: 0,
    reentryHeat: 0,
    overheatTimer: 0,
    burningParts: new Set(),
    stats: {
      maxAlt: 0,
      maxSpeed: 0,
      peakG: 0,
      deltaVSpent: 0,
      gForce: 1,
      dynamicPressureQ: 0,
      biomesVisited: ['Space Center Coast'],
      bodiesVisited: ['EARTH'],
      machBroken: false
    }
  };
}

/**
 * Spawns the persistent Orbital Space Station (ISS) in circular Low Earth Orbit (18 km alt).
 */
export function createIssStationVessel(): Vessel {
  const v = createVesselFromParts(createIssStationParts(), 'ISS Space Station');
  v.id = 'iss_station';
  v.isPlayer = false;
  v.isStation = true;
  v.soi = 'EARTH';
  const r = R_PLANET + 18000;
  const vCirc = Math.sqrt(SOLAR_SYSTEM.EARTH.mu / r);
  const theta = 0.25; // slightly East of launchpad for fun rendezvous
  v.x = Math.sin(theta) * r;
  v.y = Math.cos(theta) * r;
  v.vx = Math.cos(theta) * vCirc;
  v.vy = -Math.sin(theta) * vCirc;
  v.angle = theta + Math.PI / 2;
  v.state = 'IN_FLIGHT';
  v.hasControl = true;
  v.sasMode = 'HOLD';
  v.sasTargetAngle = v.angle;
  return v;
}

export function teleportVesselToOrbit(vessel: Vessel, bodyId: BodyId, altitudeM: number): void {
  const def = SOLAR_SYSTEM[bodyId];
  const r = def.radius + Math.max(def.atmoHeight + 4000, altitudeM);
  const vCirc = Math.sqrt(def.mu / r);
  vessel.soi = bodyId;
  vessel.x = 0;
  vessel.y = r;
  vessel.vx = vCirc;
  vessel.vy = 0;
  vessel.angle = Math.PI / 2;
  vessel.omega = 0;
  vessel.throttle = 0;
  vessel.sasMode = 'PROGRADE';
  vessel.sasTargetAngle = Math.PI / 2;
  vessel.state = 'IN_FLIGHT';
  vessel.reentryHeat = 0;
  vessel.overheatTimer = 0;
  if (!vessel.stats.bodiesVisited.includes(bodyId)) {
    vessel.stats.bodiesVisited.push(bodyId);
  }
}

export function toggleLandingLegs(vessel: Vessel): boolean {
  const hasLegs = vessel.parts.some((p) => PARTS_CATALOG[p.type].isLandingLeg);
  if (!hasLegs) return false;
  vessel.legsDeployed = !vessel.legsDeployed;
  for (const p of vessel.parts) {
    if (PARTS_CATALOG[p.type].isLandingLeg) p.active = vessel.legsDeployed;
  }
  return vessel.legsDeployed;
}

export function toggleAirbrakes(vessel: Vessel): boolean {
  const has = vessel.parts.some((p) => PARTS_CATALOG[p.type].isAirbrake);
  if (!has) return false;
  vessel.airbrakesDeployed = !vessel.airbrakesDeployed;
  for (const p of vessel.parts) {
    if (PARTS_CATALOG[p.type].isAirbrake) p.active = vessel.airbrakesDeployed;
  }
  return vessel.airbrakesDeployed;
}

export function triggerParachutes(vessel: Vessel): boolean {
  const chutes = vessel.parts.filter((p) => PARTS_CATALOG[p.type].isParachute);
  if (chutes.length === 0) return false;
  vessel.chutesArmed = !vessel.chutesArmed;
  for (const c of chutes) c.active = vessel.chutesArmed;
  return vessel.chutesArmed;
}

export interface StageResult {
  debris: Vessel[];
  decoupled: boolean;
  ignitedEngine: boolean;
  chuteArmed: boolean;
  fairingEjected: boolean;
}

export function activateNextStage(vessel: Vessel): StageResult {
  if (vessel.state === 'CRASHED' || vessel.nextStage > vessel.maxStage) {
    return {
      debris: [],
      decoupled: false,
      ignitedEngine: false,
      chuteArmed: false,
      fairingEjected: false
    };
  }

  const stageNum = vessel.nextStage;
  vessel.nextStage += 1;

  const decouplersToFire: PlacedPart[] = [];
  const fairingsToEject: PlacedPart[] = [];
  let ignitedEngine = false;
  let chuteArmed = false;

  for (const p of vessel.parts) {
    if (p.stage === stageNum) {
      const def = PARTS_CATALOG[p.type];
      if (def.isEngine) {
        p.active = true;
        ignitedEngine = true;
      } else if (def.isDecoupler) {
        p.active = true;
        decouplersToFire.push(p);
      } else if (def.isParachute) {
        p.active = true;
        vessel.chutesArmed = true;
        chuteArmed = true;
      } else if (def.isFairing) {
        p.active = true;
        fairingsToEject.push(p);
      }
    }
  }

  const debrisList: Vessel[] = [];

  // Fairing ejection
  if (fairingsToEject.length > 0) {
    const fIds = new Set(fairingsToEject.map((f) => f.id));
    vessel.parts = vessel.parts.filter((p) => !fIds.has(p.id));
  }

  if (decouplersToFire.length === 0) {
    return {
      debris: debrisList,
      decoupled: false,
      ignitedEngine,
      chuteArmed,
      fairingEjected: fairingsToEject.length > 0
    };
  }

  const firedIds = new Set(decouplersToFire.map((d) => d.id));
  const remaining = vessel.parts.filter((p) => !firedIds.has(p.id));

  const components: PlacedPart[][] = [];
  const visited = new Set<string>();
  for (const p of remaining) {
    if (visited.has(p.id)) continue;
    const comp = getConnectedParts(remaining, p, true);
    for (const c of comp) visited.add(c.id);
    components.push(comp);
  }

  if (components.length === 0) {
    return {
      debris: debrisList,
      decoupled: true,
      ignitedEngine,
      chuteArmed,
      fairingEjected: fairingsToEject.length > 0
    };
  }

  let mainIdx = components.findIndex((c) => c.some((p) => PARTS_CATALOG[p.type].isCommand));
  if (mainIdx === -1) mainIdx = 0;

  const oldComX = vessel.comPxX;
  const oldComY = vessel.comPxY;
  const hasRadial = decouplersToFire.some((d) => PARTS_CATALOG[d.type].isRadialDecoupler);

  for (let i = 0; i < components.length; i++) {
    const comp = components[i];
    const props = computeMassProperties(comp);
    const dLocalX = (props.comPxX - oldComX) / PX_PER_METER;
    const dLocalY = (props.comPxY - oldComY) / PX_PER_METER;
    const worldDelta = localToWorldDelta(dLocalX, dLocalY, vessel.angle);

    if (i === mainIdx) {
      vessel.parts = comp;
      vessel.comPxX = props.comPxX;
      vessel.comPxY = props.comPxY;
      vessel.mass = props.mass;
      vessel.inertia = props.inertia;
      vessel.x += worldDelta.wx;
      vessel.y += worldDelta.wy;
      vessel.hasControl = comp.some((p) => PARTS_CATALOG[p.type].isCommand);
    } else {
      const sepLocalX = hasRadial && Math.abs(dLocalX) > 1.2 ? Math.sign(dLocalX) * 5.0 : 0;
      const sepLocalY = sepLocalX !== 0 ? -1.5 : -4.2;
      const sepDir = localToWorldDelta(sepLocalX, sepLocalY, vessel.angle);
      const hasCmd = comp.some((p) => PARTS_CATALOG[p.type].isCommand);
      const debris: Vessel = {
        id: `craft_${Date.now()}_${i}`,
        name: hasCmd ? `${vessel.name} Pod` : 'Spent Stage',
        isPlayer: false,
        soi: vessel.soi,
        parts: comp,
        x: vessel.x + worldDelta.wx,
        y: vessel.y + worldDelta.wy,
        vx: vessel.vx + sepDir.wx,
        vy: vessel.vy + sepDir.wy,
        angle: vessel.angle,
        omega:
          vessel.omega +
          (sepLocalX !== 0 ? Math.sign(sepLocalX) * 0.25 : (Math.random() - 0.5) * 0.12),
        throttle: 0,
        gimbalInput: 0,
        gimbalAngle: 0,
        comPxX: props.comPxX,
        comPxY: props.comPxY,
        mass: props.mass,
        inertia: props.inertia,
        nextStage: vessel.nextStage,
        maxStage: comp.reduce((m, p) => Math.max(m, p.stage), 0),
        state: 'IN_FLIGHT',
        landedAngle: 0,
        landedRadius: 0,
        hasControl: hasCmd,
        sasMode: hasCmd ? 'HOLD' : 'OFF',
        sasTargetAngle: vessel.angle,
        legsDeployed: false,
        airbrakesDeployed: false,
        chutesArmed: false,
        electricCharge: 100,
        electricMax: 100,
        ablator: 100,
        activeThrust: 0,
        thrustFx: 0,
        thrustFy: 0,
        reentryHeat: 0,
        overheatTimer: 0,
        burningParts: new Set(),
        stats: {
          maxAlt: 0,
          maxSpeed: 0,
          peakG: 0,
          deltaVSpent: 0,
          gForce: 0,
          dynamicPressureQ: 0,
          biomesVisited: [],
          bodiesVisited: [vessel.soi],
          machBroken: false
        }
      };
      debrisList.push(debris);
    }
  }

  return {
    debris: debrisList,
    decoupled: true,
    ignitedEngine,
    chuteArmed,
    fairingEjected: fairingsToEject.length > 0
  };
}

/**
 * Checks if player vessel can dock with another persistent vessel.
 */
export function findDockableVessel(player: Vessel, others: Vessel[]): Vessel | null {
  const playerHasPort = player.parts.some((p) => PARTS_CATALOG[p.type].isDockingPort);
  if (!playerHasPort) return null;

  for (const o of others) {
    if (o.id === player.id || o.soi !== player.soi || o.state !== 'IN_FLIGHT') continue;
    if (!o.parts.some((p) => PARTS_CATALOG[p.type].isDockingPort)) continue;
    const dist = Math.hypot(player.x - o.x, player.y - o.y);
    const relV = Math.hypot(player.vx - o.vx, player.vy - o.vy);
    if (dist < 28 && relV < 12) return o;
  }
  return null;
}

/**
 * Docks target vessel into player vessel, refilling fuel & power from the docked craft!
 */
export function dockVessels(player: Vessel, target: Vessel): void {
  // Refill fuel tanks from target & transfer EC, plus attach target's fuel/power capacity cleanly
  let fuelPool = 0;
  for (const p of target.parts) {
    fuelPool += p.fuel;
  }
  for (const p of player.parts) {
    const cap = PARTS_CATALOG[p.type].fuelCapacity;
    if (cap > p.fuel && fuelPool > 0) {
      const add = Math.min(cap - p.fuel, fuelPool);
      p.fuel += add;
      fuelPool -= add;
    }
  }
  player.electricCharge = player.electricMax;
  // Match target velocity smoothly
  player.vx = (player.vx * player.mass + target.vx * target.mass) / (player.mass + target.mass);
  player.vy = (player.vy * player.mass + target.vy * target.mass) / (player.mass + target.mass);
}

export interface StepResult {
  crashed: boolean;
  overheated: boolean;
  landedBody: BodyId | null;
  splashed: boolean;
  soiChangedTo: BodyId | null;
  machBoom: boolean;
}

function handleSoiTransitions(
  vessel: Vessel,
  worldTime: number,
  bodyStates: Record<BodyId, BodyState>
): BodyId | null {
  const curDef = SOLAR_SYSTEM[vessel.soi];
  const curState = bodyStates[vessel.soi];
  const r = Math.hypot(vessel.x, vessel.y);

  // 1. Check escape to parent SOI
  if (curDef.parentId && r > curDef.soiRadius) {
    const parentState = bodyStates[curDef.parentId];
    vessel.x = vessel.x + (curState.x - parentState.x);
    vessel.y = vessel.y + (curState.y - parentState.y);
    vessel.vx = vessel.vx + (curState.vx - parentState.vx);
    vessel.vy = vessel.vy + (curState.vy - parentState.vy);
    vessel.soi = curDef.parentId;
    return curDef.parentId;
  }

  // 2. Check entering a child body's SOI
  for (const id of Object.keys(SOLAR_SYSTEM) as BodyId[]) {
    const childDef = SOLAR_SYSTEM[id];
    if (childDef.parentId !== vessel.soi) continue;
    const childState = bodyStates[id];
    const relChildX = childState.x - curState.x;
    const relChildY = childState.y - curState.y;
    const dx = vessel.x - relChildX;
    const dy = vessel.y - relChildY;
    const dist = Math.hypot(dx, dy);
    if (dist < childDef.soiRadius * 0.985) {
      const relChildVx = childState.vx - curState.vx;
      const relChildVy = childState.vy - curState.vy;
      vessel.x = dx;
      vessel.y = dy;
      vessel.vx -= relChildVx;
      vessel.vy -= relChildVy;
      vessel.soi = id;
      if (!vessel.stats.bodiesVisited.includes(id)) {
        vessel.stats.bodiesVisited.push(id);
      }
      return id;
    }
  }

  void worldTime;
  return null;
}

export function stepVesselPhysics(
  vessel: Vessel,
  dt: number,
  worldTime: number,
  bodyStates: Record<BodyId, BodyState>,
  sandbox: SandboxConfig,
  maneuverNode?: ManeuverNode | null
): StepResult {
  const emptyRes: StepResult = {
    crashed: false,
    overheated: false,
    landedBody: null,
    splashed: false,
    soiChangedTo: null,
    machBoom: false
  };

  if (vessel.state === 'CRASHED') {
    vessel.activeThrust = 0;
    vessel.thrustFx = 0;
    vessel.thrustFy = 0;
    vessel.burningParts.clear();
    return emptyRes;
  }

  const bodyDef = SOLAR_SYSTEM[vessel.soi];
  const rNow = Math.hypot(vessel.x, vessel.y) || bodyDef.radius;
  const altNow = rNow - bodyDef.radius;

  // Animate deployable parts (legs, airbrakes, parachutes)
  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (def.isLandingLeg) {
      const target = vessel.legsDeployed ? 1 : 0;
      const cur = p.deployProgress ?? 0;
      p.deployProgress = cur + (target - cur) * Math.min(1, dt * 4.5);
    } else if (def.isAirbrake) {
      const target = vessel.airbrakesDeployed ? 1 : 0;
      const cur = p.deployProgress ?? 0;
      p.deployProgress = cur + (target - cur) * Math.min(1, dt * 5.0);
    } else if (def.isParachute) {
      const hasAtmo = bodyDef.atmoHeight > 0;
      const shouldOpen =
        hasAtmo &&
        (p.active || vessel.chutesArmed) &&
        altNow < Math.min(3600, bodyDef.atmoHeight * 0.85) &&
        altNow > 3 &&
        vessel.state === 'IN_FLIGHT';
      const target = shouldOpen ? 1 : 0;
      const cur = p.deployProgress ?? 0;
      p.deployProgress = cur + (target - cur) * Math.min(1, dt * 2.5);
    }
  }

  // Electricity generation (Solar Panels) & Probe drain
  let solarRate = 0;
  let passiveDrain = 0;
  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (def.solarChargeRate) solarRate += def.solarChargeRate;
    if (def.isCommand && def.electricDrain) passiveDrain += def.electricDrain;
  }
  const helio = getVesselHelioPos(vessel, worldTime, bodyStates);
  const sunDistAu = Math.max(0.4, Math.hypot(helio.hx, helio.hy) / 1900000);
  const netSolar = solarRate / (sunDistAu * sunDistAu);
  if (sandbox.infiniteFuel) {
    vessel.electricCharge = vessel.electricMax;
  } else {
    vessel.electricCharge = Math.max(
      0,
      Math.min(vessel.electricMax, vessel.electricCharge + (netSolar - passiveDrain) * dt)
    );
  }

  // Recompute dynamic CoM & inertia
  const prevComX = vessel.comPxX;
  const prevComY = vessel.comPxY;
  const props = computeMassProperties(vessel.parts);
  if (Math.abs(props.comPxX - prevComX) > 1e-5 || Math.abs(props.comPxY - prevComY) > 1e-5) {
    const dLocalX = (props.comPxX - prevComX) / PX_PER_METER;
    const dLocalY = (props.comPxY - prevComY) / PX_PER_METER;
    const wd = localToWorldDelta(dLocalX, dLocalY, vessel.angle);
    vessel.x += wd.wx;
    vessel.y += wd.wy;
  }
  vessel.comPxX = props.comPxX;
  vessel.comPxY = props.comPxY;
  vessel.mass = props.mass;
  vessel.inertia = props.inertia;

  // Patched-conic inverse-square gravity toward dominant SOI body
  const r2 = vessel.x * vessel.x + vessel.y * vessel.y;
  const r = Math.sqrt(r2) || 1;
  const invR3 = -bodyDef.mu / (r2 * r);
  let fx = vessel.x * invR3 * vessel.mass;
  let fy = vessel.y * invR3 * vessel.mass;
  let torque = 0;

  vessel.activeThrust = 0;
  vessel.thrustFx = 0;
  vessel.thrustFy = 0;
  vessel.burningParts.clear();

  // Compute Smart SAS / Pilot steering command
  const hasPower = vessel.electricCharge > 0.5 || sandbox.infiniteFuel;
  let steerCmd = 0;
  if (vessel.hasControl && hasPower) {
    if (Math.abs(vessel.gimbalInput) > 0.01) {
      steerCmd = vessel.gimbalInput;
      vessel.sasTargetAngle = vessel.angle;
    } else if (vessel.sasMode !== 'OFF') {
      const speed = Math.hypot(vessel.vx, vessel.vy);
      const radialUp = Math.atan2(vessel.x, vessel.y);
      let targetAngle = vessel.sasTargetAngle;

      if (vessel.sasMode === 'PROGRADE' && speed > 2) {
        targetAngle = Math.atan2(vessel.vx, vessel.vy);
      } else if (vessel.sasMode === 'RETROGRADE' && speed > 2) {
        targetAngle = Math.atan2(vessel.vx, vessel.vy) + Math.PI;
      } else if (vessel.sasMode === 'RADIAL_UP') {
        targetAngle = radialUp;
      } else if (vessel.sasMode === 'LAND') {
        // Smart Planetary Landing Assist:
        // Aim retrograde to kill horizontal & vertical velocity, then smoothly level upright when slow!
        if (speed > 8) {
          const retro = normalizeAngle(Math.atan2(vessel.vx, vessel.vy) + Math.PI);
          // Clamp tilt relative to upright so we never point nose down into the ground
          const relRetro = normalizeAngle(retro - radialUp);
          const clampedTilt = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, relRetro));
          targetAngle = normalizeAngle(radialUp + clampedTilt);
        } else {
          targetAngle = radialUp;
        }
      } else if (vessel.sasMode === 'NODE' && maneuverNode && maneuverNode.soi === vessel.soi) {
        const nSpd = Math.hypot(maneuverNode.vx, maneuverNode.vy) || 1;
        const px = maneuverNode.vx / nSpd;
        const py = maneuverNode.vy / nSpd;
        const nr = Math.hypot(maneuverNode.x, maneuverNode.y) || 1;
        const rx = maneuverNode.x / nr;
        const ry = maneuverNode.y / nr;
        const bvx = px * maneuverNode.progradeDv + rx * maneuverNode.radialDv;
        const bvy = py * maneuverNode.progradeDv + ry * maneuverNode.radialDv;
        if (Math.hypot(bvx, bvy) > 0.5) {
          targetAngle = Math.atan2(bvx, bvy);
        }
      }

      const err = normalizeAngle(targetAngle - vessel.angle);
      steerCmd = Math.max(-1, Math.min(1, err * 3.8 - vessel.omega * 2.6));
    }
  }

  const targetGimbal = steerCmd * ((7 * Math.PI) / 180);
  vessel.gimbalAngle += (targetGimbal - vessel.gimbalAngle) * Math.min(1, dt * 16);

  // Propulsion
  for (const p of vessel.parts) {
    if (!p.active) continue;
    const def = PARTS_CATALOG[p.type];
    if (!def.isEngine) continue;
    const limiter = (p.thrustLimit ?? 100) / 100;

    if (def.isSolid) {
      if (p.fuel > 0 || sandbox.infiniteFuel) {
        const thrust = def.thrust * limiter;
        const mdot = thrust / (def.isp * G0);
        const burned = sandbox.infiniteFuel ? mdot * dt : Math.min(p.fuel, mdot * dt);
        if (!sandbox.infiniteFuel) p.fuel -= burned;
        if (burned > 0) {
          vessel.burningParts.add(p.id);
          vessel.activeThrust += thrust;
          const rotRad = ((p.rotation ?? 0) * Math.PI) / 180;
          const dir = localToWorldDelta(Math.sin(rotRad), Math.cos(rotRad), vessel.angle);
          const tfx = dir.wx * thrust;
          const tfy = dir.wy * thrust;
          fx += tfx;
          fy += tfy;
          vessel.thrustFx += tfx;
          vessel.thrustFy += tfy;
          const rx = (p.x - vessel.comPxX) / PX_PER_METER;
          torque += -rx * thrust;
        }
      }
    } else if (def.isIon) {
      const t = vessel.isPlayer ? vessel.throttle : 0;
      const ecNeeded = (def.electricDrain ?? 12) * t * dt;
      if (t > 0.005 && (vessel.electricCharge >= ecNeeded || sandbox.infiniteFuel)) {
        const connected = getConnectedParts(vessel.parts, p, false);
        const tanks = connected.filter(
          (c) => PARTS_CATALOG[c.type].isXenonTank && (c.xenon ?? 0) > 0
        );
        const totalAvail = tanks.reduce((s, tk) => s + (tk.xenon ?? 0), 0);

        if (totalAvail > 0 || sandbox.infiniteFuel) {
          const thrust = def.thrust * t * limiter;
          const mdot = thrust / (def.isp * G0);
          if (!sandbox.infiniteFuel) {
            const needed = Math.min(totalAvail, mdot * dt);
            for (const tk of tanks) {
              tk.xenon = Math.max(0, (tk.xenon ?? 0) - needed * ((tk.xenon ?? 0) / totalAvail));
            }
            vessel.electricCharge = Math.max(0, vessel.electricCharge - ecNeeded);
          }
          vessel.burningParts.add(p.id);
          vessel.activeThrust += thrust;
          const gAng = Math.max(-def.gimbalMaxRad, Math.min(def.gimbalMaxRad, vessel.gimbalAngle));
          const localFx = -Math.sin(gAng) * thrust;
          const localFy = Math.cos(gAng) * thrust;
          const worldF = localToWorldDelta(localFx, localFy, vessel.angle);
          fx += worldF.wx;
          fy += worldF.wy;
          vessel.thrustFx += worldF.wx;
          vessel.thrustFy += worldF.wy;
          const rx = (p.x - vessel.comPxX) / PX_PER_METER;
          const ry = (p.y - vessel.comPxY) / PX_PER_METER;
          torque += ry * localFx - rx * localFy;
        }
      }
    } else {
      const t = vessel.isPlayer ? vessel.throttle : 0;
      if (t > 0.005) {
        const connected = getConnectedParts(vessel.parts, p, false);
        const tanks = connected.filter(
          (c) => PARTS_CATALOG[c.type].isFuelTank && c.fuel > 0
        );
        const totalAvail = tanks.reduce((s, tk) => s + tk.fuel, 0);

        if (totalAvail > 0 || sandbox.infiniteFuel) {
          const thrust = def.thrust * t * limiter;
          const mdot = thrust / (def.isp * G0);
          if (!sandbox.infiniteFuel) {
            const needed = Math.min(totalAvail, mdot * dt);
            for (const tk of tanks) {
              tk.fuel -= needed * (tk.fuel / totalAvail);
              if (tk.fuel < 1e-4) tk.fuel = 0;
            }
          }
          vessel.burningParts.add(p.id);
          vessel.activeThrust += thrust;

          const maxG = def.gimbalMaxRad || 0;
          const gAng = Math.max(-maxG, Math.min(maxG, vessel.gimbalAngle));
          const localFx = -Math.sin(gAng) * thrust;
          const localFy = Math.cos(gAng) * thrust;
          const worldF = localToWorldDelta(localFx, localFy, vessel.angle);
          fx += worldF.wx;
          fy += worldF.wy;
          vessel.thrustFx += worldF.wx;
          vessel.thrustFy += worldF.wy;

          const rx = (p.x - vessel.comPxX) / PX_PER_METER;
          const ry = (p.y - vessel.comPxY) / PX_PER_METER;
          torque += ry * localFx - rx * localFy;
        }
      }
    }
  }

  if (vessel.activeThrust > 0 && vessel.mass > 0) {
    vessel.stats.deltaVSpent += (vessel.activeThrust / vessel.mass) * dt;
  }

  // Reaction Wheels + RCS
  if (vessel.hasControl && hasPower) {
    let maxReactionTorque = 0;
    for (const p of vessel.parts) maxReactionTorque += PARTS_CATALOG[p.type].reactionTorque;
    if (Math.abs(steerCmd) > 0.005) torque += steerCmd * maxReactionTorque;
  }

  // PRE_LAUNCH / LANDED / SPLASHED rest, rover driving & re-takeoff!
  if (vessel.state === 'PRE_LAUNCH' || vessel.state === 'LANDED' || vessel.state === 'SPLASHED') {
    const weight = vessel.mass * bodyDef.surfaceG;
    if (vessel.activeThrust > weight * 1.01) {
      vessel.state = 'IN_FLIGHT';
    } else {
      // Rover wheel surface driving!
      const hasWheels = vessel.parts.some((p) => PARTS_CATALOG[p.type].isRoverWheel);
      if (vessel.state === 'LANDED' && hasWheels && Math.abs(vessel.gimbalInput) > 0.05) {
        const driveSpeed = 16; // m/s surface rover speed
        const dAng = (vessel.gimbalInput * driveSpeed * dt) / Math.max(1000, vessel.landedRadius);
        vessel.landedAngle = normalizeAngle(vessel.landedAngle + dAng);
        vessel.x = Math.sin(vessel.landedAngle) * vessel.landedRadius;
        vessel.y = Math.cos(vessel.landedAngle) * vessel.landedRadius;
        vessel.angle = vessel.landedAngle;
        vessel.sasTargetAngle = vessel.angle;
      } else if (vessel.state === 'SPLASHED') {
        // Gentle ocean bobbing buoyancy!
        const bob = Math.sin(worldTime * 2.6) * 0.6;
        vessel.x = Math.sin(vessel.landedAngle) * (vessel.landedRadius + bob);
        vessel.y = Math.cos(vessel.landedAngle) * (vessel.landedRadius + bob);
        vessel.angle = vessel.landedAngle + Math.sin(worldTime * 1.7) * 0.05;
      }

      vessel.vx = 0;
      vessel.vy = 0;
      vessel.omega = 0;
      vessel.stats.gForce = bodyDef.surfaceG / G0;
      vessel.stats.dynamicPressureQ = 0;
      vessel.reentryHeat = Math.max(0, vessel.reentryHeat - dt * 0.5);
      return emptyRes;
    }
  }

  // Atmospheric Drag, Aero Stability, Airbrakes, Parachutes & Reentry Heat
  const alt = r - bodyDef.radius;
  const rho = sandbox.noDrag ? 0 : getBodyAirDensity(bodyDef, alt);
  let dragMagTotal = 0;
  let machBoom = false;

  if (rho > 0) {
    const speed2 = vessel.vx * vessel.vx + vessel.vy * vessel.vy;
    const speed = Math.sqrt(speed2);
    vessel.stats.dynamicPressureQ = 0.5 * rho * speed2;

    if (!vessel.stats.machBroken && speed >= 340 && vessel.soi === 'EARTH') {
      vessel.stats.machBroken = true;
      machBoom = true;
    }

    let noseFactor = 1.0;
    let finCount = 0;
    let airbrakeTotal = 0;
    let chuteDeployTotal = 0;
    let hasHeatshield = false;

    for (const p of vessel.parts) {
      const def = PARTS_CATALOG[p.type];
      if (def.isAeroNose && def.dragFactor) noseFactor = Math.min(noseFactor, def.dragFactor);
      if (def.isFin) finCount += 1;
      if (def.isAirbrake) airbrakeTotal += p.deployProgress ?? 0;
      if (def.isParachute) chuteDeployTotal += p.deployProgress ?? 0;
      if (def.isHeatshield) hasHeatshield = true;
    }

    if (speed > 0.05) {
      const baseArea = 3.8 * noseFactor;
      const brakeArea = airbrakeTotal * 16.0;
      const chuteArea = chuteDeployTotal * 120.0;
      dragMagTotal = 0.5 * rho * speed2 * CD_DEFAULT * (baseArea + brakeArea + chuteArea);
      fx -= (vessel.vx / speed) * dragMagTotal;
      fy -= (vessel.vy / speed) * dragMagTotal;

      if (finCount > 0 && speed > 15) {
        const proAng = Math.atan2(vessel.vx, vessel.vy);
        const aoa = normalizeAngle(proAng - vessel.angle);
        const finTorque = aoa * finCount * rho * speed * 14.0;
        torque += Math.max(-18000, Math.min(18000, finTorque));
      }

      if (chuteDeployTotal > 0.1) {
        const upAng = Math.atan2(vessel.x, vessel.y);
        const err = normalizeAngle(upAng - vessel.angle);
        torque += err * chuteDeployTotal * vessel.inertia * 5.0 - vessel.omega * vessel.inertia * 2.5;
      }
    }

    // Reentry Heating & Ablator Burn
    const heatFlux = (rho / 1.225) * Math.pow(Math.max(0, speed - 260) / 480, 2);
    const shieldActive = hasHeatshield && vessel.ablator > 0;
    const targetHeat = Math.min(1.2, heatFlux * (shieldActive ? 0.52 : 1.0));
    vessel.reentryHeat += (Math.min(1, targetHeat) - vessel.reentryHeat) * Math.min(1, dt * 3);

    if (heatFlux > 0.35 && shieldActive) {
      vessel.ablator = Math.max(0, vessel.ablator - heatFlux * dt * 2.2);
    }

    if (!sandbox.noHeatDamage && !sandbox.unbreakable && heatFlux > 0.92 && !shieldActive) {
      vessel.overheatTimer += (heatFlux - 0.85) * dt * 0.45;
      if (vessel.overheatTimer >= 1.0) {
        vessel.state = 'CRASHED';
        vessel.vx = 0;
        vessel.vy = 0;
        return { ...emptyRes, crashed: true, overheated: true };
      }
    } else {
      vessel.overheatTimer = Math.max(0, vessel.overheatTimer - dt * 0.4);
    }
  } else {
    vessel.stats.dynamicPressureQ = 0;
    vessel.reentryHeat = Math.max(0, vessel.reentryHeat - dt * 0.6);
    vessel.overheatTimer = Math.max(0, vessel.overheatTimer - dt * 0.5);
  }

  // Record non-gravitational felt G-force (Thrust + Drag)
  const feltG = (vessel.activeThrust + dragMagTotal) / (vessel.mass * G0);
  vessel.stats.gForce = feltG;
  if (feltG > vessel.stats.peakG) vessel.stats.peakG = feltG;

  // Semi-implicit Euler
  const ax = fx / vessel.mass;
  const ay = fy / vessel.mass;
  const alpha = torque / vessel.inertia;

  vessel.vx += ax * dt;
  vessel.vy += ay * dt;
  vessel.x += vessel.vx * dt;
  vessel.y += vessel.vy * dt;
  vessel.omega += alpha * dt;
  vessel.angle = normalizeAngle(vessel.angle + vessel.omega * dt);

  const curAlt = Math.hypot(vessel.x, vessel.y) - bodyDef.radius;
  const curSpd = Math.hypot(vessel.vx, vessel.vy);
  if (curAlt > vessel.stats.maxAlt) vessel.stats.maxAlt = curAlt;
  if (curSpd > vessel.stats.maxSpeed) vessel.stats.maxSpeed = curSpd;

  // Check SOI Transition
  const newSoi = handleSoiTransitions(vessel, worldTime, bodyStates);
  if (newSoi) {
    return { ...emptyRes, soiChangedTo: newSoi, machBoom };
  }

  // Surface Collision Check against current SOI body
  let minDist = Infinity;
  let legsExtended = false;
  let hasWheels = false;
  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    const hw = def.width / 2;
    const hh = def.height / 2;
    const legExtra = def.isLandingLeg ? (p.deployProgress ?? 0) * 24 : 0;
    if (def.isLandingLeg && (p.deployProgress ?? 0) > 0.6) legsExtended = true;
    if (def.isRoverWheel) hasWheels = true;

    const corners = [
      { lx: (p.x - hw - vessel.comPxX) / PX_PER_METER, ly: (p.y - hh - legExtra - vessel.comPxY) / PX_PER_METER },
      { lx: (p.x + hw - vessel.comPxX) / PX_PER_METER, ly: (p.y - hh - legExtra - vessel.comPxY) / PX_PER_METER },
      { lx: (p.x - hw - vessel.comPxX) / PX_PER_METER, ly: (p.y + hh - vessel.comPxY) / PX_PER_METER },
      { lx: (p.x + hw - vessel.comPxX) / PX_PER_METER, ly: (p.y + hh - vessel.comPxY) / PX_PER_METER }
    ];
    for (const c of corners) {
      const wd = localToWorldDelta(c.lx, c.ly, vessel.angle);
      const d = Math.hypot(vessel.x + wd.wx, vessel.y + wd.wy);
      if (d < minDist) minDist = d;
    }
  }

  if (minDist < bodyDef.radius) {
    const penetration = bodyDef.radius - minDist;
    const dist = Math.hypot(vessel.x, vessel.y) || 1;
    vessel.x += (vessel.x / dist) * penetration;
    vessel.y += (vessel.y / dist) * penetration;

    const surfaceAngle = Math.atan2(vessel.x, vessel.y);
    const biome = getBiomeAtAngle(bodyDef, surfaceAngle);
    if (!vessel.stats.biomesVisited.includes(biome.name)) {
      vessel.stats.biomesVisited.push(biome.name);
    }

    const impactSpeed = Math.hypot(vessel.vx, vessel.vy);
    const safeLimit = sandbox.unbreakable
      ? 999999
      : biome.isOcean
        ? 24
        : legsExtended || hasWheels
          ? 24
          : 14;

    if (impactSpeed < safeLimit && !bodyDef.isStar) {
      vessel.vx = 0;
      vessel.vy = 0;
      vessel.omega = 0;
      vessel.landedAngle = surfaceAngle;
      vessel.landedRadius = Math.hypot(vessel.x, vessel.y);
      vessel.angle = surfaceAngle;
      vessel.sasTargetAngle = vessel.angle;
      vessel.chutesArmed = false;
      for (const p of vessel.parts) {
        if (PARTS_CATALOG[p.type].isParachute) {
          p.active = false;
          p.deployProgress = 0;
        }
      }
      vessel.state = biome.isOcean ? 'SPLASHED' : 'LANDED';
      return {
        ...emptyRes,
        landedBody: vessel.soi,
        splashed: Boolean(biome.isOcean),
        machBoom
      };
    } else {
      vessel.vx = 0;
      vessel.vy = 0;
      vessel.omega = 0;
      vessel.state = 'CRASHED';
      return { ...emptyRes, crashed: true, machBoom };
    }
  }

  return { ...emptyRes, machBoom };
}

export function computeTelemetry(
  vessel: Vessel,
  worldTime: number,
  maneuverNode?: ManeuverNode | null
): OrbitalTelemetry {
  const bodyDef = SOLAR_SYSTEM[vessel.soi];
  const muBody = bodyDef.mu;
  const rBody = bodyDef.radius;

  const r = Math.hypot(vessel.x, vessel.y) || rBody;
  const altitude = Math.max(0, r - rBody);
  const v2 = vessel.vx * vessel.vx + vessel.vy * vessel.vy;
  const speed = Math.sqrt(v2);

  const radialUpAngle = Math.atan2(vessel.x, vessel.y);
  const biome = getBiomeAtAngle(bodyDef, radialUpAngle);

  const energy = 0.5 * v2 - muBody / r;
  const isEscaping = energy >= 0;

  const rDotV = vessel.x * vessel.vx + vessel.y * vessel.vy;
  const factor = v2 - muBody / r;
  const ex = (factor * vessel.x - rDotV * vessel.vx) / muBody;
  const ey = (factor * vessel.y - rDotV * vessel.vy) / muBody;
  const eccentricity = Math.hypot(ex, ey);

  let apoapsis = Infinity;
  let periapsis = altitude;
  let circApDeltaV: number | null = null;
  let circPeDeltaV: number | null = null;
  let timeToAp: number | null = null;
  let timeToPe: number | null = null;

  if (!isEscaping) {
    const a = -muBody / (2 * energy);
    const rAp = a * (1 + eccentricity);
    const rPe = a * (1 - eccentricity);
    apoapsis = rAp - rBody;
    periapsis = rPe - rBody;

    if (apoapsis > Math.max(1000, bodyDef.atmoHeight) && rAp > rBody) {
      const vAtAp = Math.sqrt(Math.max(0, muBody * (2 / rAp - 1 / a)));
      const vCircAp = Math.sqrt(muBody / rAp);
      circApDeltaV = vCircAp - vAtAp;
    }
    if (periapsis > Math.max(1000, bodyDef.atmoHeight) && rPe > rBody) {
      const vAtPe = Math.sqrt(Math.max(0, muBody * (2 / rPe - 1 / a)));
      const vCircPe = Math.sqrt(muBody / rPe);
      circPeDeltaV = vCircPe - vAtPe;
    }

    // Approximate time to Ap & Pe via eccentric anomaly
    if (eccentricity > 0.001 && a > 0) {
      const period = 2 * Math.PI * Math.sqrt((a * a * a) / muBody);
      const cosE = Math.max(-1, Math.min(1, (1 - r / a) / eccentricity));
      let E = Math.acos(cosE);
      if (rDotV < 0) E = Math.PI * 2 - E;
      const M = E - eccentricity * Math.sin(E);
      const tSincePe = (M / (Math.PI * 2)) * period;
      timeToPe = period - tSincePe;
      timeToAp = tSincePe <= period / 2 ? period / 2 - tSincePe : period * 1.5 - tSincePe;
    }
  } else {
    const h = vessel.x * vessel.vy - vessel.y * vessel.vx;
    const p = (h * h) / muBody;
    const rPe = p / (1 + eccentricity);
    periapsis = rPe - rBody;
    if (periapsis > 500 && rPe > rBody) {
      const vAtPe = Math.sqrt(Math.max(0, 2 * (energy + muBody / rPe)));
      const vCircPe = Math.sqrt(muBody / rPe);
      circPeDeltaV = vCircPe - vAtPe;
    }
  }

  const progradeAngle = speed > 0.4 ? Math.atan2(vessel.vx, vessel.vy) : vessel.angle;
  const retrogradeAngle = normalizeAngle(progradeAngle + Math.PI);

  // Guided Gravity-Turn Ascent Target Angle on Earth!
  let ascentTargetAngle: number | null = null;
  if (
    vessel.soi === 'EARTH' &&
    altitude < 12500 &&
    periapsis < 7000 &&
    rDotV >= -5
  ) {
    // Smooth curve: 0 deg at 0-300m, 45 deg at 3,200m, 82 deg at 8,500m, 90 deg at 11,500m
    const hFrac = Math.max(0, Math.min(1, (altitude - 250) / 9500));
    const pitchEast = Math.pow(hFrac, 0.72) * (Math.PI / 2);
    ascentTargetAngle = normalizeAngle(radialUpAngle + pitchEast);
  }

  // Maneuver node telemetry
  let nodeBurnAngle: number | null = null;
  let nodeBurnDv = 0;
  let nodeBurnTime = 0;
  let nodeTimeTo = 0;
  if (maneuverNode && maneuverNode.soi === vessel.soi) {
    nodeBurnDv = Math.hypot(maneuverNode.progradeDv, maneuverNode.radialDv);
    nodeTimeTo = maneuverNode.ut - worldTime;
    const nSpd = Math.hypot(maneuverNode.vx, maneuverNode.vy) || 1;
    const px = maneuverNode.vx / nSpd;
    const py = maneuverNode.vy / nSpd;
    const nr = Math.hypot(maneuverNode.x, maneuverNode.y) || 1;
    const rx = maneuverNode.x / nr;
    const ry = maneuverNode.y / nr;
    const bvx = px * maneuverNode.progradeDv + rx * maneuverNode.radialDv;
    const bvy = py * maneuverNode.progradeDv + ry * maneuverNode.radialDv;
    if (nodeBurnDv > 0.5) {
      nodeBurnAngle = Math.atan2(bvx, bvy);
    }
    let availThrust = 0;
    for (const p of vessel.parts) {
      const def = PARTS_CATALOG[p.type];
      if (p.active && def.isEngine) availThrust += def.thrust;
    }
    if (availThrust <= 0) {
      for (const p of vessel.parts) {
        const def = PARTS_CATALOG[p.type];
        if (def.isEngine) availThrust = Math.max(availThrust, def.thrust);
      }
    }
    const acc = availThrust > 0 && vessel.mass > 0 ? availThrust / vessel.mass : 10;
    nodeBurnTime = nodeBurnDv / acc;
  }

  const airDensity = getBodyAirDensity(bodyDef, altitude);
  const localG = muBody / (r * r);
  const twr = vessel.mass > 0 ? vessel.activeThrust / (vessel.mass * localG) : 0;

  let stageFuel = 0;
  let stageFuelMax = 0;
  let totalFuel = 0;
  let totalFuelMax = 0;
  let xenon = 0;
  let xenonMax = 0;
  let hasActiveEngine = false;
  let hasChutes = false;
  let chutesActive = false;
  let hasLegs = false;
  let hasAirbrakes = false;
  let hasScienceLab = false;
  let hasRoverWheels = false;
  let hasDockingPort = false;

  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (def.fuelCapacity > 0) {
      totalFuel += p.fuel;
      totalFuelMax += def.fuelCapacity;
    }
    if (def.xenonCapacity) {
      xenon += p.xenon ?? 0;
      xenonMax += def.xenonCapacity;
    }
    if (def.isParachute) {
      hasChutes = true;
      if (p.active || vessel.chutesArmed) chutesActive = true;
    }
    if (def.isLandingLeg) hasLegs = true;
    if (def.isAirbrake) hasAirbrakes = true;
    if (def.isScienceLab) hasScienceLab = true;
    if (def.isRoverWheel) hasRoverWheels = true;
    if (def.isDockingPort) hasDockingPort = true;
  }

  const countedIds = new Set<string>();
  for (const p of vessel.parts) {
    if (!p.active) continue;
    const def = PARTS_CATALOG[p.type];
    if (!def.isEngine) continue;
    hasActiveEngine = true;

    if (def.isSolid) {
      if (!countedIds.has(p.id)) {
        countedIds.add(p.id);
        stageFuel += p.fuel;
        stageFuelMax += def.fuelCapacity;
      }
    } else if (def.isIon) {
      const connected = getConnectedParts(vessel.parts, p, false);
      for (const c of connected) {
        if (PARTS_CATALOG[c.type].isXenonTank && !countedIds.has(c.id)) {
          countedIds.add(c.id);
          stageFuel += c.xenon ?? 0;
          stageFuelMax += PARTS_CATALOG[c.type].xenonCapacity ?? 0;
        }
      }
    } else {
      const connected = getConnectedParts(vessel.parts, p, false);
      for (const c of connected) {
        if (PARTS_CATALOG[c.type].isFuelTank && !countedIds.has(c.id)) {
          countedIds.add(c.id);
          stageFuel += c.fuel;
          stageFuelMax += PARTS_CATALOG[c.type].fuelCapacity;
        }
      }
    }
  }

  const stageEmptyWarning =
    hasActiveEngine &&
    stageFuelMax > 0 &&
    stageFuel <= 1 &&
    vessel.nextStage <= vessel.maxStage;

  if (stageFuelMax === 0) {
    stageFuel = totalFuel;
    stageFuelMax = totalFuelMax;
  }

  // Surface-relative vertical (+ up, - down) and horizontal (+ East/CW, - West/CCW) speeds
  const ux = vessel.x / r;
  const uy = vessel.y / r;
  // East tangent unit vector (clockwise 90 deg from radial up): (uy, -ux)
  const tx = uy;
  const ty = -ux;
  const verticalSpeed = vessel.vx * ux + vessel.vy * uy;
  const horizontalSpeed = vessel.vx * tx + vessel.vy * ty;

  // Estimate max available upward deceleration for suicide-burn stop distance
  let maxThrustAvail = 0;
  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (p.active && def.isEngine) {
      maxThrustAvail += def.thrust * ((p.thrustLimit ?? 100) / 100);
    }
  }
  if (maxThrustAvail <= 0) {
    for (const p of vessel.parts) {
      const def = PARTS_CATALOG[p.type];
      if (def.isEngine) {
        maxThrustAvail = Math.max(maxThrustAvail, def.thrust * ((p.thrustLimit ?? 100) / 100));
      }
    }
  }
  const maxAccel = vessel.mass > 0 ? maxThrustAvail / vessel.mass : 0;
  const netDecel = maxAccel - localG;
  const suicideBurnDist =
    verticalSpeed < -2 && netDecel > 0.5
      ? (verticalSpeed * verticalSpeed) / (2 * netDecel)
      : null;

  const safeLandingSpeed = vessel.legsDeployed || hasRoverWheels ? 24 : 14;
  const approachAltLimit = Math.max(12000, bodyDef.atmoHeight * 1.6);
  const landingApproach =
    vessel.soi !== 'SUN' &&
    vessel.state === 'IN_FLIGHT' &&
    altitude < approachAltLimit &&
    (verticalSpeed < 5 || periapsis < Math.max(1500, bodyDef.atmoHeight));

  return {
    soi: vessel.soi,
    bodyName: bodyDef.name,
    biomeName: biome.name,
    altitude,
    speed,
    verticalSpeed,
    horizontalSpeed,
    suicideBurnDist,
    safeLandingSpeed,
    landingApproach,
    apoapsis,
    periapsis,
    eccentricity,
    isEscaping,
    progradeAngle,
    retrogradeAngle,
    radialUpAngle,
    ascentTargetAngle,
    nodeBurnAngle,
    nodeBurnDv,
    nodeBurnTime,
    nodeTimeTo,
    airDensity,
    machApprox: speed / 340,
    twr,
    gForce: vessel.stats.gForce,
    dynamicPressureQ: vessel.stats.dynamicPressureQ,
    stageFuel,
    stageFuelMax,
    totalFuel,
    totalFuelMax,
    xenon,
    xenonMax,
    electricCharge: vessel.electricCharge,
    electricMax: vessel.electricMax,
    circApDeltaV,
    circPeDeltaV,
    timeToAp,
    timeToPe,
    reentryHeat: vessel.reentryHeat,
    ablator: vessel.ablator,
    hasChutes,
    chutesActive,
    hasLegs,
    legsDeployed: vessel.legsDeployed,
    hasAirbrakes,
    airbrakesDeployed: vessel.airbrakesDeployed,
    hasScienceLab,
    hasRoverWheels,
    hasDockingPort,
    stageEmptyWarning
  };
}

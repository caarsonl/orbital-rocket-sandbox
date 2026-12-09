import { PARTS_CATALOG, PX_PER_METER, PlacedPart } from './parts';

export const R_PLANET = 60000; // m (Earth)
export const G0 = 9.81; // m/s^2
export const MU = G0 * R_PLANET * R_PLANET; // 3.5316e10 m^3/s^2
export const ATMO_HEIGHT = 7000; // m
export const SCALE_HEIGHT = 1200; // m
export const RHO_0 = 1.225; // kg/m^3
export const CD_DEFAULT = 0.25;

// Orbiting Moon (Luna)
export const R_MOON = 14000; // m
export const G_MOON = 2.2; // m/s^2
export const MU_MOON = G_MOON * R_MOON * R_MOON; // 4.312e8 m^3/s^2
export const MOON_ORBIT_R = 220000; // m from Earth center
export const MOON_OMEGA = Math.sqrt(MU / (MOON_ORBIT_R * MOON_ORBIT_R * MOON_ORBIT_R)); // rad/s
export const MOON_START_ANGLE = 0.52; // ~30 deg ahead of launchpad (+X/+Y quadrant)
export const SOI_MOON = 46000; // m

export type FlightState = 'PRE_LAUNCH' | 'IN_FLIGHT' | 'LANDED' | 'CRASHED';
export type SasMode = 'OFF' | 'HOLD' | 'PROGRADE' | 'RETROGRADE' | 'RADIAL_UP';
export type BodyId = 'EARTH' | 'MOON';

export interface MoonState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

export function getMoonState(worldTime: number): MoonState {
  const theta = MOON_START_ANGLE + MOON_OMEGA * worldTime;
  const x = Math.cos(theta) * MOON_ORBIT_R;
  const y = Math.sin(theta) * MOON_ORBIT_R;
  const speed = MOON_OMEGA * MOON_ORBIT_R;
  const vx = -Math.sin(theta) * speed;
  const vy = Math.cos(theta) * speed;
  return { x, y, vx, vy, angle: theta };
}

export interface Vessel {
  id: string;
  isPlayer: boolean;
  parts: PlacedPart[];
  x: number;
  y: number;
  vx: number;
  vy: number;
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
  landedBody: BodyId | null;
  landedOffsetAngle: number;
  landedRadius: number;
  hasControl: boolean;
  sasMode: SasMode;
  sasTargetAngle: number;
  legsDeployed: boolean;
  chutesArmed: boolean;
  activeThrust: number;
  thrustFx: number;
  thrustFy: number;
  reentryHeat: number; // 0..1
  burningParts: Set<string>;
}

export interface OrbitalTelemetry {
  soi: BodyId;
  altitude: number;
  speed: number;
  surfaceSpeed: number;
  apoapsis: number;
  periapsis: number;
  eccentricity: number;
  isEscaping: boolean;
  progradeAngle: number;
  retrogradeAngle: number;
  radialUpAngle: number;
  airDensity: number;
  machApprox: number;
  twr: number;
  stageFuel: number;
  stageFuelMax: number;
  totalFuel: number;
  totalFuelMax: number;
  circApDeltaV: number | null;
  circPeDeltaV: number | null;
  reentryHeat: number;
  hasChutes: boolean;
  chutesActive: boolean;
  hasLegs: boolean;
  legsDeployed: boolean;
  stageEmptyWarning: boolean;
}

export function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export function getAirDensity(altitude: number): number {
  if (altitude >= ATMO_HEIGHT) return 0;
  const h = Math.max(0, altitude);
  return RHO_0 * Math.exp(-h / SCALE_HEIGHT);
}

export function getGravityAccel(
  x: number,
  y: number,
  worldTime: number
): { gx: number; gy: number; rEarth: number; rMoon: number; moon: MoonState } {
  // Earth gravity
  const r2 = x * x + y * y;
  const rEarth = Math.sqrt(r2) || 1;
  const invR3 = -MU / (r2 * rEarth || 1);
  let gx = x * invR3;
  let gy = y * invR3;

  // Moon gravity
  const moon = getMoonState(worldTime);
  const dxm = x - moon.x;
  const dym = y - moon.y;
  const rm2 = dxm * dxm + dym * dym;
  const rMoon = Math.sqrt(rm2) || 1;
  if (rMoon > 100) {
    const invRm3 = -MU_MOON / (rm2 * rMoon);
    gx += dxm * invRm3;
    gy += dym * invRm3;
  }

  return { gx, gy, rEarth, rMoon, moon };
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
    const m = def.dryMass + p.fuel;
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
    const m = def.dryMass + p.fuel;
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

function partsAreAdjacent(a: PlacedPart, b: PlacedPart, allowDecoupler: boolean): boolean {
  const da = PARTS_CATALOG[a.type];
  const db = PARTS_CATALOG[b.type];
  if (!allowDecoupler && (da.isDecoupler || db.isDecoupler)) {
    return false;
  }
  const tol = 4; // px tolerance
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const halfW = (da.width + db.width) / 2;
  const halfH = (da.height + db.height) / 2;

  const touchX = Math.abs(dx - halfW) <= tol && dy < halfH - tol;
  const touchY = Math.abs(dy - halfH) <= tol && dx < halfW - tol;
  return touchX || touchY;
}

export function getConnectedParts(
  parts: PlacedPart[],
  startPart: PlacedPart,
  allowCrossDecoupler = false
): PlacedPart[] {
  const visited = new Set<string>([startPart.id]);
  const queue: PlacedPart[] = [startPart];
  const result: PlacedPart[] = [startPart];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const other of parts) {
      if (visited.has(other.id)) continue;
      if (partsAreAdjacent(curr, other, allowCrossDecoupler)) {
        visited.add(other.id);
        queue.push(other);
        result.push(other);
      }
    }
  }
  return result;
}

export function createVesselFromParts(rawParts: PlacedPart[]): Vessel {
  const parts: PlacedPart[] = rawParts.map((p) => ({
    ...p,
    fuel: PARTS_CATALOG[p.type].fuelCapacity,
    active: false,
    deployProgress: 0,
    decoupled: false
  }));

  const props = computeMassProperties(parts);

  let minY = Infinity;
  for (const p of parts) {
    const def = PARTS_CATALOG[p.type];
    minY = Math.min(minY, p.y - def.height / 2);
  }
  if (!Number.isFinite(minY)) minY = 0;

  const comToBottomM = (props.comPxY - minY) / PX_PER_METER;
  const maxStage = parts.reduce((acc, p) => Math.max(acc, p.stage), 0);
  const hasControl = parts.some((p) => PARTS_CATALOG[p.type].isCommand);

  return {
    id: `vessel_${Date.now()}`,
    isPlayer: true,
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
    landedBody: 'EARTH',
    landedOffsetAngle: 0,
    landedRadius: R_PLANET + comToBottomM,
    hasControl,
    sasMode: 'HOLD',
    sasTargetAngle: 0,
    legsDeployed: false,
    chutesArmed: false,
    activeThrust: 0,
    thrustFx: 0,
    thrustFy: 0,
    reentryHeat: 0,
    burningParts: new Set()
  };
}

export function toggleLandingLegs(vessel: Vessel): boolean {
  const hasLegs = vessel.parts.some((p) => PARTS_CATALOG[p.type].isLandingLeg);
  if (!hasLegs) return false;
  vessel.legsDeployed = !vessel.legsDeployed;
  for (const p of vessel.parts) {
    if (PARTS_CATALOG[p.type].isLandingLeg) {
      p.active = vessel.legsDeployed;
    }
  }
  return vessel.legsDeployed;
}

export function triggerParachutes(vessel: Vessel): boolean {
  const chutes = vessel.parts.filter((p) => PARTS_CATALOG[p.type].isParachute);
  if (chutes.length === 0) return false;
  vessel.chutesArmed = !vessel.chutesArmed;
  for (const c of chutes) {
    c.active = vessel.chutesArmed;
  }
  return vessel.chutesArmed;
}

export interface StageResult {
  debris: Vessel[];
  decoupled: boolean;
  ignitedEngine: boolean;
  chuteArmed: boolean;
}

export function activateNextStage(vessel: Vessel): StageResult {
  if (vessel.state === 'CRASHED') {
    return { debris: [], decoupled: false, ignitedEngine: false, chuteArmed: false };
  }
  if (vessel.nextStage > vessel.maxStage) {
    return { debris: [], decoupled: false, ignitedEngine: false, chuteArmed: false };
  }

  const stageNum = vessel.nextStage;
  vessel.nextStage += 1;

  const decouplersToFire: PlacedPart[] = [];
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
      }
    }
  }

  if (decouplersToFire.length === 0) {
    return { debris: [], decoupled: false, ignitedEngine, chuteArmed };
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
    return { debris: [], decoupled: true, ignitedEngine, chuteArmed };
  }

  let mainIdx = components.findIndex((c) => c.some((p) => PARTS_CATALOG[p.type].isCommand));
  if (mainIdx === -1) mainIdx = 0;

  const oldComX = vessel.comPxX;
  const oldComY = vessel.comPxY;
  const hasRadial = decouplersToFire.some((d) => PARTS_CATALOG[d.type].isRadialDecoupler);

  const debrisList: Vessel[] = [];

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
      // Lateral push if radial decoupler, else downward push
      const sepLocalX = hasRadial && Math.abs(dLocalX) > 1.2 ? Math.sign(dLocalX) * 5.0 : 0;
      const sepLocalY = sepLocalX !== 0 ? -1.5 : -4.2;
      const sepDir = localToWorldDelta(sepLocalX, sepLocalY, vessel.angle);
      const debris: Vessel = {
        id: `debris_${Date.now()}_${i}`,
        isPlayer: false,
        parts: comp,
        x: vessel.x + worldDelta.wx,
        y: vessel.y + worldDelta.wy,
        vx: vessel.vx + sepDir.wx,
        vy: vessel.vy + sepDir.wy,
        angle: vessel.angle,
        omega: vessel.omega + (sepLocalX !== 0 ? Math.sign(sepLocalX) * 0.25 : (Math.random() - 0.5) * 0.12),
        throttle: 0,
        gimbalInput: 0,
        gimbalAngle: 0,
        comPxX: props.comPxX,
        comPxY: props.comPxY,
        mass: props.mass,
        inertia: props.inertia,
        nextStage: 99,
        maxStage: 0,
        state: 'IN_FLIGHT',
        landedBody: null,
        landedOffsetAngle: 0,
        landedRadius: 0,
        hasControl: false,
        sasMode: 'OFF',
        sasTargetAngle: 0,
        legsDeployed: false,
        chutesArmed: false,
        activeThrust: 0,
        thrustFx: 0,
        thrustFy: 0,
        reentryHeat: 0,
        burningParts: new Set()
      };
      debrisList.push(debris);
    }
  }

  return { debris: debrisList, decoupled: true, ignitedEngine, chuteArmed };
}

export interface StepResult {
  crashed: boolean;
  landedBody: BodyId | null;
}

export function stepVesselPhysics(vessel: Vessel, dt: number, worldTime: number): StepResult {
  if (vessel.state === 'CRASHED') {
    vessel.activeThrust = 0;
    vessel.thrustFx = 0;
    vessel.thrustFy = 0;
    vessel.burningParts.clear();
    return { crashed: false, landedBody: null };
  }

  // Animate landing legs & parachutes
  const moonNow = getMoonState(worldTime);
  const rEarthNow = Math.hypot(vessel.x, vessel.y);
  const altEarthNow = rEarthNow - R_PLANET;

  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (def.isLandingLeg) {
      const target = vessel.legsDeployed ? 1 : 0;
      const cur = p.deployProgress ?? 0;
      p.deployProgress = cur + (target - cur) * Math.min(1, dt * 4.5);
    } else if (def.isParachute) {
      const shouldOpen =
        (p.active || vessel.chutesArmed) &&
        altEarthNow < 3600 &&
        altEarthNow > 3 &&
        vessel.state === 'IN_FLIGHT';
      const target = shouldOpen ? 1 : 0;
      const cur = p.deployProgress ?? 0;
      p.deployProgress = cur + (target - cur) * Math.min(1, dt * 2.4);
    }
  }

  // Recompute CoM and inertia, keeping world part positions steady when fuel drains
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

  const { gx, gy, rEarth, rMoon, moon } = getGravityAccel(vessel.x, vessel.y, worldTime);
  const inMoonSoi = rMoon < SOI_MOON;
  const altitudeEarth = rEarth - R_PLANET;

  let fx = gx * vessel.mass;
  let fy = gy * vessel.mass;
  let torque = 0;

  vessel.activeThrust = 0;
  vessel.thrustFx = 0;
  vessel.thrustFy = 0;
  vessel.burningParts.clear();

  // Compute Smart SAS / Pilot steering command (-1..1)
  let steerCmd = 0;
  if (vessel.hasControl) {
    if (Math.abs(vessel.gimbalInput) > 0.01) {
      steerCmd = vessel.gimbalInput;
      vessel.sasTargetAngle = vessel.angle;
    } else if (vessel.sasMode !== 'OFF') {
      const relX = inMoonSoi ? vessel.x - moon.x : vessel.x;
      const relY = inMoonSoi ? vessel.y - moon.y : vessel.y;
      const relVx = inMoonSoi ? vessel.vx - moon.vx : vessel.vx;
      const relVy = inMoonSoi ? vessel.vy - moon.vy : vessel.vy;
      const relSpeed = Math.hypot(relVx, relVy);
      const radialUp = Math.atan2(relX, relY);

      let targetAngle = vessel.sasTargetAngle;
      if (vessel.sasMode === 'PROGRADE' && relSpeed > 2) {
        targetAngle = Math.atan2(relVx, relVy);
      } else if (vessel.sasMode === 'RETROGRADE' && relSpeed > 2) {
        targetAngle = Math.atan2(relVx, relVy) + Math.PI;
      } else if (vessel.sasMode === 'RADIAL_UP') {
        targetAngle = radialUp;
      }

      const err = normalizeAngle(targetAngle - vessel.angle);
      // Clean PD controller mapped to -1..1
      const desiredCmd = err * 3.8 - vessel.omega * 2.6;
      steerCmd = Math.max(-1, Math.min(1, desiredCmd));
    }
  }

  // Smooth gimbal angle
  const targetGimbal = steerCmd * ((7 * Math.PI) / 180);
  vessel.gimbalAngle += (targetGimbal - vessel.gimbalAngle) * Math.min(1, dt * 16);

  // Propulsion
  for (const p of vessel.parts) {
    if (!p.active) continue;
    const def = PARTS_CATALOG[p.type];
    if (!def.isEngine) continue;

    if (def.isSolid) {
      if (p.fuel > 0) {
        const thrust = def.thrust;
        const mdot = thrust / (def.isp * G0);
        const burned = Math.min(p.fuel, mdot * dt);
        p.fuel -= burned;
        if (burned > 0) {
          vessel.burningParts.add(p.id);
          vessel.activeThrust += thrust;
          const dir = localToWorldDelta(0, 1, vessel.angle);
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
    } else {
      const t = vessel.isPlayer ? vessel.throttle : 0;
      if (t > 0.005) {
        const connected = getConnectedParts(vessel.parts, p, false);
        const tanks = connected.filter(
          (c) => PARTS_CATALOG[c.type].isFuelTank && c.fuel > 0
        );
        const totalAvail = tanks.reduce((s, tk) => s + tk.fuel, 0);

        if (totalAvail > 0) {
          const thrust = def.thrust * t;
          const mdot = thrust / (def.isp * G0);
          const needed = Math.min(totalAvail, mdot * dt);

          for (const tk of tanks) {
            tk.fuel -= needed * (tk.fuel / totalAvail);
            if (tk.fuel < 1e-4) tk.fuel = 0;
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

  // Reaction Wheels + RCS Torque
  if (vessel.hasControl) {
    let maxReactionTorque = 0;
    for (const p of vessel.parts) {
      maxReactionTorque += PARTS_CATALOG[p.type].reactionTorque;
    }
    if (Math.abs(steerCmd) > 0.005) {
      torque += steerCmd * maxReactionTorque;
    }
  }

  // PRE_LAUNCH or LANDED rest & re-takeoff check!
  if (vessel.state === 'PRE_LAUNCH' || vessel.state === 'LANDED') {
    const body = vessel.landedBody ?? 'EARTH';
    const localG = body === 'MOON' ? G_MOON : G0;
    const weight = vessel.mass * localG;

    if (vessel.activeThrust > weight * 1.01) {
      // Lift off!
      vessel.state = 'IN_FLIGHT';
      vessel.landedBody = null;
      if (body === 'MOON') {
        vessel.vx = moonNow.vx;
        vessel.vy = moonNow.vy;
      }
    } else {
      // Stay anchored to the planet or moving Moon surface
      if (body === 'MOON') {
        const surfaceAngle = vessel.landedOffsetAngle;
        vessel.x = moonNow.x + Math.sin(surfaceAngle) * vessel.landedRadius;
        vessel.y = moonNow.y + Math.cos(surfaceAngle) * vessel.landedRadius;
        vessel.vx = moonNow.vx;
        vessel.vy = moonNow.vy;
      } else {
        vessel.vx = 0;
        vessel.vy = 0;
      }
      vessel.omega = 0;
      vessel.reentryHeat = Math.max(0, vessel.reentryHeat - dt * 0.5);
      return { crashed: false, landedBody: null };
    }
  }

  // Atmospheric Drag, Aero Stability, Parachutes & Reentry Heat (Earth only)
  const rho = getAirDensity(altitudeEarth);
  if (rho > 0 && !inMoonSoi) {
    const speed2 = vessel.vx * vessel.vx + vessel.vy * vessel.vy;
    const speed = Math.sqrt(speed2);

    // Nosecone drag reduction
    let noseFactor = 1.0;
    let finCount = 0;
    let chuteDeployTotal = 0;
    let hasHeatshield = false;

    for (const p of vessel.parts) {
      const def = PARTS_CATALOG[p.type];
      if (def.isAeroNose && def.dragFactor) {
        noseFactor = Math.min(noseFactor, def.dragFactor);
      }
      if (def.isFin) finCount += 1;
      if (def.isParachute) chuteDeployTotal += p.deployProgress ?? 0;
      if (def.isHeatshield) hasHeatshield = true;
    }

    if (speed > 0.05) {
      // Base rocket drag + strong parachute drag
      const baseArea = 3.8 * noseFactor;
      const chuteDragArea = chuteDeployTotal * 115.0; // slows ~2.5t capsule to ~6 m/s!
      const dragMag = 0.5 * rho * speed2 * CD_DEFAULT * (baseArea + chuteDragArea);
      fx -= (vessel.vx / speed) * dragMag;
      fy -= (vessel.vy / speed) * dragMag;

      // Gentle aero fin stabilization toward prograde
      if (finCount > 0 && speed > 15) {
        const proAng = Math.atan2(vessel.vx, vessel.vy);
        const aoa = normalizeAngle(proAng - vessel.angle);
        const finTorque = aoa * finCount * rho * speed * 14.0;
        torque += Math.max(-18000, Math.min(18000, finTorque));
      }

      // Parachute pendular righting torque (points nose up against velocity)
      if (chuteDeployTotal > 0.1) {
        const upAng = Math.atan2(vessel.x, vessel.y);
        const err = normalizeAngle(upAng - vessel.angle);
        torque += err * chuteDeployTotal * vessel.inertia * 5.0 - vessel.omega * vessel.inertia * 2.5;
      }
    }

    // Reentry heating visual glow (high speed in atmosphere)
    const heatFlux = (rho / RHO_0) * Math.pow(Math.max(0, speed - 220) / 480, 2);
    const shieldScale = hasHeatshield ? 0.45 : 1.0;
    const targetHeat = Math.min(1, heatFlux * shieldScale);
    vessel.reentryHeat += (targetHeat - vessel.reentryHeat) * Math.min(1, dt * 3);
  } else {
    vessel.reentryHeat = Math.max(0, vessel.reentryHeat - dt * 0.6);
  }

  // Semi-implicit Euler integration
  const ax = fx / vessel.mass;
  const ay = fy / vessel.mass;
  const alpha = torque / vessel.inertia;

  vessel.vx += ax * dt;
  vessel.vy += ay * dt;
  vessel.x += vessel.vx * dt;
  vessel.y += vessel.vy * dt;

  vessel.omega += alpha * dt;
  vessel.angle = normalizeAngle(vessel.angle + vessel.omega * dt);

  // Surface Collision Check against Earth & Moon
  const checkBodyCollision = (
    bodyId: BodyId,
    bx: number,
    by: number,
    bvx: number,
    bvy: number,
    bRadius: number
  ): StepResult | null => {
    let minDist = Infinity;
    let legsExtended = false;

    for (const p of vessel.parts) {
      const def = PARTS_CATALOG[p.type];
      const hw = def.width / 2;
      const hh = def.height / 2;
      const legExtra = def.isLandingLeg ? (p.deployProgress ?? 0) * 24 : 0;
      if (def.isLandingLeg && (p.deployProgress ?? 0) > 0.6) legsExtended = true;

      const corners = [
        { lx: (p.x - hw - vessel.comPxX) / PX_PER_METER, ly: (p.y - hh - legExtra - vessel.comPxY) / PX_PER_METER },
        { lx: (p.x + hw - vessel.comPxX) / PX_PER_METER, ly: (p.y - hh - legExtra - vessel.comPxY) / PX_PER_METER },
        { lx: (p.x - hw - vessel.comPxX) / PX_PER_METER, ly: (p.y + hh - vessel.comPxY) / PX_PER_METER },
        { lx: (p.x + hw - vessel.comPxX) / PX_PER_METER, ly: (p.y + hh - vessel.comPxY) / PX_PER_METER }
      ];
      for (const c of corners) {
        const wd = localToWorldDelta(c.lx, c.ly, vessel.angle);
        const d = Math.hypot(vessel.x + wd.wx - bx, vessel.y + wd.wy - by);
        if (d < minDist) minDist = d;
      }
    }

    if (minDist < bRadius) {
      const penetration = bRadius - minDist;
      const dx = vessel.x - bx;
      const dy = vessel.y - by;
      const dist = Math.hypot(dx, dy) || 1;
      vessel.x += (dx / dist) * penetration;
      vessel.y += (dy / dist) * penetration;

      const relSpeed = Math.hypot(vessel.vx - bvx, vessel.vy - bvy);
      const safeLimit = legsExtended ? 22 : 13;

      if (relSpeed < safeLimit) {
        vessel.vx = bvx;
        vessel.vy = bvy;
        vessel.omega = 0;
        vessel.state = 'LANDED';
        vessel.landedBody = bodyId;
        vessel.landedOffsetAngle = Math.atan2(vessel.x - bx, vessel.y - by);
        vessel.landedRadius = Math.hypot(vessel.x - bx, vessel.y - by);
        // Gently align upright on landing
        vessel.angle = vessel.landedOffsetAngle;
        vessel.sasTargetAngle = vessel.angle;
        vessel.chutesArmed = false;
        for (const p of vessel.parts) {
          if (PARTS_CATALOG[p.type].isParachute) {
            p.active = false;
            p.deployProgress = 0;
          }
        }
        return { crashed: false, landedBody: bodyId };
      } else {
        vessel.vx = bvx;
        vessel.vy = bvy;
        vessel.omega = 0;
        vessel.state = 'CRASHED';
        return { crashed: true, landedBody: null };
      }
    }
    return null;
  };

  const earthHit = checkBodyCollision('EARTH', 0, 0, 0, 0, R_PLANET);
  if (earthHit) return earthHit;

  const moonHit = checkBodyCollision('MOON', moon.x, moon.y, moon.vx, moon.vy, R_MOON);
  if (moonHit) return moonHit;

  return { crashed: false, landedBody: null };
}

export function computeTelemetry(vessel: Vessel, worldTime: number): OrbitalTelemetry {
  const moon = getMoonState(worldTime);
  const dxm = vessel.x - moon.x;
  const dym = vessel.y - moon.y;
  const rMoon = Math.hypot(dxm, dym);

  const soi: BodyId = rMoon < SOI_MOON ? 'MOON' : 'EARTH';
  const rx = soi === 'MOON' ? dxm : vessel.x;
  const ry = soi === 'MOON' ? dym : vessel.y;
  const rvx = soi === 'MOON' ? vessel.vx - moon.vx : vessel.vx;
  const rvy = soi === 'MOON' ? vessel.vy - moon.vy : vessel.vy;
  const muBody = soi === 'MOON' ? MU_MOON : MU;
  const rBody = soi === 'MOON' ? R_MOON : R_PLANET;

  const r = Math.hypot(rx, ry) || rBody;
  const altitude = Math.max(0, r - rBody);
  const v2 = rvx * rvx + rvy * rvy;
  const speed = Math.sqrt(v2);

  const energy = 0.5 * v2 - muBody / r;
  const isEscaping = energy >= 0;

  const rDotV = rx * rvx + ry * rvy;
  const factor = v2 - muBody / r;
  const ex = (factor * rx - rDotV * rvx) / muBody;
  const ey = (factor * ry - rDotV * rvy) / muBody;
  const eccentricity = Math.hypot(ex, ey);

  let apoapsis = Infinity;
  let periapsis = altitude;
  let circApDeltaV: number | null = null;
  let circPeDeltaV: number | null = null;

  if (!isEscaping) {
    const a = -muBody / (2 * energy);
    const rAp = a * (1 + eccentricity);
    const rPe = a * (1 - eccentricity);
    apoapsis = rAp - rBody;
    periapsis = rPe - rBody;

    // Circularization burn helper at Ap and Pe
    if (apoapsis > (soi === 'EARTH' ? ATMO_HEIGHT : 1000) && rAp > rBody) {
      const vAtAp = Math.sqrt(Math.max(0, muBody * (2 / rAp - 1 / a)));
      const vCircAp = Math.sqrt(muBody / rAp);
      circApDeltaV = vCircAp - vAtAp;
    }
    if (periapsis > (soi === 'EARTH' ? ATMO_HEIGHT : 1000) && rPe > rBody) {
      const vAtPe = Math.sqrt(Math.max(0, muBody * (2 / rPe - 1 / a)));
      const vCircPe = Math.sqrt(muBody / rPe);
      circPeDeltaV = vCircPe - vAtPe;
    }
  } else {
    const h = rx * rvy - ry * rvx;
    const p = (h * h) / muBody;
    const rPe = p / (1 + eccentricity);
    periapsis = rPe - rBody;
    if (periapsis > 500 && rPe > rBody) {
      const vAtPe = Math.sqrt(Math.max(0, 2 * (energy + muBody / rPe)));
      const vCircPe = Math.sqrt(muBody / rPe);
      circPeDeltaV = vCircPe - vAtPe;
    }
  }

  const radialUpAngle = Math.atan2(rx, ry);
  const progradeAngle = speed > 0.4 ? Math.atan2(rvx, rvy) : vessel.angle;
  const retrogradeAngle = normalizeAngle(progradeAngle + Math.PI);

  const airDensity = soi === 'EARTH' ? getAirDensity(altitude) : 0;
  const localG = muBody / (r * r);
  const twr = vessel.mass > 0 ? vessel.activeThrust / (vessel.mass * localG) : 0;

  let stageFuel = 0;
  let stageFuelMax = 0;
  let totalFuel = 0;
  let totalFuelMax = 0;
  let hasActiveEngine = false;
  let hasChutes = false;
  let chutesActive = false;
  let hasLegs = false;

  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (def.fuelCapacity > 0) {
      totalFuel += p.fuel;
      totalFuelMax += def.fuelCapacity;
    }
    if (def.isParachute) {
      hasChutes = true;
      if (p.active || vessel.chutesArmed) chutesActive = true;
    }
    if (def.isLandingLeg) {
      hasLegs = true;
    }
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

  return {
    soi,
    altitude,
    speed,
    surfaceSpeed: speed,
    apoapsis,
    periapsis,
    eccentricity,
    isEscaping,
    progradeAngle,
    retrogradeAngle,
    radialUpAngle,
    airDensity,
    machApprox: speed / 340,
    twr,
    stageFuel,
    stageFuelMax,
    totalFuel,
    totalFuelMax,
    circApDeltaV,
    circPeDeltaV,
    reentryHeat: vessel.reentryHeat,
    hasChutes,
    chutesActive,
    hasLegs,
    legsDeployed: vessel.legsDeployed,
    stageEmptyWarning
  };
}

import { PARTS_CATALOG, PX_PER_METER, PlacedPart } from './parts';

export const R_PLANET = 60000; // m
export const G0 = 9.81; // m/s^2
export const MU = G0 * R_PLANET * R_PLANET; // 3.5316e10 m^3/s^2
export const ATMO_HEIGHT = 7000; // m
export const SCALE_HEIGHT = 1200; // m
export const RHO_0 = 1.225; // kg/m^3
export const CD_DEFAULT = 0.25;

export type FlightState = 'PRE_LAUNCH' | 'IN_FLIGHT' | 'LANDED' | 'CRASHED';

export interface Vessel {
  id: string;
  isPlayer: boolean;
  parts: PlacedPart[];
  /** World X of CoM (m) */
  x: number;
  /** World Y of CoM (m) */
  y: number;
  /** World velocity X (m/s) */
  vx: number;
  /** World velocity Y (m/s) */
  vy: number;
  /** Heading angle in radians (0 = +Y up, + = clockwise/East) */
  angle: number;
  /** Angular velocity in rad/s (+ = clockwise) */
  omega: number;
  /** Throttle 0..1 */
  throttle: number;
  /** Pilot rotation input -1..1 (A = -1, D = +1) */
  gimbalInput: number;
  /** Current gimbal deflection in radians */
  gimbalAngle: number;
  /** Center of Mass in VAB local px */
  comPxX: number;
  comPxY: number;
  /** Total mass in kg */
  mass: number;
  /** Moment of inertia around CoM in kg*m^2 */
  inertia: number;
  /** Next stage number to fire (1-indexed) */
  nextStage: number;
  maxStage: number;
  state: FlightState;
  hasControl: boolean;
  sasEnabled: boolean;
  activeThrust: number;
  burningParts: Set<string>;
}

export interface OrbitalTelemetry {
  altitude: number;
  speed: number;
  surfaceSpeed: number;
  apoapsis: number;
  periapsis: number;
  eccentricity: number;
  isEscaping: boolean;
  progradeAngle: number; // world angle in our convention (0 = +Y, + = CW)
  retrogradeAngle: number;
  airDensity: number;
  machApprox: number;
  twr: number;
  stageFuel: number;
  stageFuelMax: number;
  totalFuel: number;
  totalFuelMax: number;
}

export function getAirDensity(altitude: number): number {
  if (altitude >= ATMO_HEIGHT) return 0;
  const h = Math.max(0, altitude);
  return RHO_0 * Math.exp(-h / SCALE_HEIGHT);
}

export function getGravityAccel(x: number, y: number): { gx: number; gy: number; r: number } {
  const r2 = x * x + y * y;
  const r = Math.sqrt(r2);
  if (r < 1) return { gx: 0, gy: 0, r: 1 };
  const invR3 = -MU / (r2 * r);
  return { gx: x * invR3, gy: y * invR3, r };
}

/**
 * Local-to-world rotation for our angle convention:
 * angle = 0 => local +Y maps to world +Y, local +X maps to world +X.
 * angle > 0 => clockwise rotation.
 */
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
  if (!allowDecoupler && (a.type === 'decoupler' || b.type === 'decoupler')) {
    return false;
  }
  const da = PARTS_CATALOG[a.type];
  const db = PARTS_CATALOG[b.type];
  const tol = 3; // px tolerance
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const halfW = (da.width + db.width) / 2;
  const halfH = (da.height + db.height) / 2;

  const touchX = Math.abs(dx - halfW) <= tol && dy < halfH - tol;
  const touchY = Math.abs(dy - halfH) <= tol && dx < halfW - tol;
  return touchX || touchY;
}

/**
 * Finds all parts reachable from `startPart` without crossing a decoupler
 * (unless allowCrossDecoupler is true).
 */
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
    decoupled: false
  }));

  const props = computeMassProperties(parts);

  // Find lowest part edge in local px
  let minY = Infinity;
  for (const p of parts) {
    const def = PARTS_CATALOG[p.type];
    minY = Math.min(minY, p.y - def.height / 2);
  }
  if (!Number.isFinite(minY)) minY = 0;

  // Distance from CoM to bottom of rocket in meters
  const comToBottomM = (props.comPxY - minY) / PX_PER_METER;
  const maxStage = parts.reduce((acc, p) => Math.max(acc, p.stage), 0);
  const hasControl = parts.some((p) => p.type === 'capsule');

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
    hasControl,
    sasEnabled: true,
    activeThrust: 0,
    burningParts: new Set()
  };
}

/**
 * Triggers the next stage on the vessel.
 * Returns any newly spawned debris vessels from decouplers.
 */
export function activateNextStage(vessel: Vessel): Vessel[] {
  if (vessel.state === 'CRASHED') return [];
  if (vessel.nextStage > vessel.maxStage) return [];

  const stageNum = vessel.nextStage;
  vessel.nextStage += 1;

  const decouplersToFire: PlacedPart[] = [];

  for (const p of vessel.parts) {
    if (p.stage === stageNum) {
      if (p.type === 'engine_liq' || p.type === 'srb') {
        p.active = true;
      } else if (p.type === 'decoupler') {
        p.active = true;
        decouplersToFire.push(p);
      }
    }
  }

  if (decouplersToFire.length === 0) {
    return [];
  }

  // Remove fired decouplers and split into connected components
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

  if (components.length === 0) return [];

  // Component with capsule (or largest component) remains the main vessel
  let mainIdx = components.findIndex((c) => c.some((p) => p.type === 'capsule'));
  if (mainIdx === -1) mainIdx = 0;

  const oldComX = vessel.comPxX;
  const oldComY = vessel.comPxY;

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
      vessel.hasControl = comp.some((p) => p.type === 'capsule');
    } else {
      // Small separation impulse away from main vessel
      const sepDir = localToWorldDelta(0, -1, vessel.angle);
      const debris: Vessel = {
        id: `debris_${Date.now()}_${i}`,
        isPlayer: false,
        parts: comp,
        x: vessel.x + worldDelta.wx,
        y: vessel.y + worldDelta.wy,
        vx: vessel.vx + sepDir.wx * 3.5,
        vy: vessel.vy + sepDir.wy * 3.5,
        angle: vessel.angle,
        omega: vessel.omega + (Math.random() - 0.5) * 0.15,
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
        hasControl: false,
        sasEnabled: false,
        activeThrust: 0,
        burningParts: new Set()
      };
      debrisList.push(debris);
    }
  }

  return debrisList;
}

export function stepVesselPhysics(vessel: Vessel, dt: number): void {
  if (vessel.state === 'CRASHED' || vessel.state === 'LANDED') {
    vessel.activeThrust = 0;
    vessel.burningParts.clear();
    return;
  }

  // Recompute CoM and inertia before step, keeping world parts stationary if CoM shifted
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

  const { gx, gy, r } = getGravityAccel(vessel.x, vessel.y);
  const altitude = r - R_PLANET;

  let fx = gx * vessel.mass;
  let fy = gy * vessel.mass;
  let torque = 0;

  vessel.activeThrust = 0;
  vessel.burningParts.clear();

  // Smooth gimbal angle
  const targetGimbal = vessel.hasControl ? vessel.gimbalInput * ((6 * Math.PI) / 180) : 0;
  vessel.gimbalAngle += (targetGimbal - vessel.gimbalAngle) * Math.min(1, dt * 15);

  // Propulsion
  for (const p of vessel.parts) {
    if (!p.active) continue;
    const def = PARTS_CATALOG[p.type];

    if (p.type === 'srb') {
      if (p.fuel > 0) {
        const thrust = def.thrust;
        const mdot = thrust / (def.isp * G0);
        const burned = Math.min(p.fuel, mdot * dt);
        p.fuel -= burned;
        if (burned > 0) {
          vessel.burningParts.add(p.id);
          vessel.activeThrust += thrust;
          const dir = localToWorldDelta(0, 1, vessel.angle);
          fx += dir.wx * thrust;
          fy += dir.wy * thrust;

          const rx = (p.x - vessel.comPxX) / PX_PER_METER;
          const ry = (p.y - vessel.comPxY) / PX_PER_METER;
          // Torque in clockwise-positive convention: tau = rx * Fy_local - ry * Fx_local
          // Thrust is along +Y_local, so tau = -rx * thrust (if right booster fires, pushes nose left/CCW)
          torque += -rx * thrust;
          void ry;
        }
      }
    } else if (p.type === 'engine_liq') {
      const t = vessel.isPlayer ? vessel.throttle : 0;
      if (t > 0.005) {
        // Find connected fuel tanks in same stage
        const connected = getConnectedParts(vessel.parts, p, false);
        const tanks = connected.filter(
          (c) => (c.type === 'tank_sm' || c.type === 'tank_lg') && c.fuel > 0
        );
        const totalAvail = tanks.reduce((s, tk) => s + tk.fuel, 0);

        if (totalAvail > 0) {
          const thrust = def.thrust * t;
          const mdot = thrust / (def.isp * G0);
          const needed = Math.min(totalAvail, mdot * dt);

          // Drain proportionally (or evenly)
          for (const tk of tanks) {
            tk.fuel -= needed * (tk.fuel / totalAvail);
            if (tk.fuel < 1e-4) tk.fuel = 0;
          }

          vessel.burningParts.add(p.id);
          vessel.activeThrust += thrust;

          // Gimballed thrust in local frame:
          // Positive gimbalAngle (D key) tilts nozzle right (+X_local), pushing tail left -> nose pitches right (CW, +omega)
          const gAng = vessel.gimbalAngle;
          const localFx = -Math.sin(gAng) * thrust;
          const localFy = Math.cos(gAng) * thrust;

          const worldF = localToWorldDelta(localFx, localFy, vessel.angle);
          fx += worldF.wx;
          fy += worldF.wy;

          const rx = (p.x - vessel.comPxX) / PX_PER_METER;
          const ry = (p.y - vessel.comPxY) / PX_PER_METER;
          // Clockwise-positive torque: r x F in CW convention:
          // rx * (-Fy) + ry * (Fx) ->Wait: if ry < 0 (tail) and Fx < 0 (push tail left),
          // nose pitches CW (+torque)! Check: ry * localFx > 0 when ry < 0 and localFx < 0!
          // And if rx > 0 (right) and Fy > 0 (push up), nose pitches CCW (-torque) -> -rx * localFy.
          torque += ry * localFx - rx * localFy;
        }
      }
    }
  }

  // Reaction Wheel Torque + SAS damping
  if (vessel.hasControl) {
    let maxReactionTorque = 0;
    for (const p of vessel.parts) {
      maxReactionTorque += PARTS_CATALOG[p.type].reactionTorque;
    }
    if (Math.abs(vessel.gimbalInput) > 0.01) {
      torque += vessel.gimbalInput * maxReactionTorque;
    } else if (vessel.sasEnabled) {
      // Gentle angular rate damping
      const dampTorque = -vessel.omega * vessel.inertia * 3.5;
      torque += Math.max(-maxReactionTorque, Math.min(maxReactionTorque, dampTorque));
    }
  }

  // Atmospheric Drag
  const rho = getAirDensity(altitude);
  if (rho > 0) {
    const speed2 = vessel.vx * vessel.vx + vessel.vy * vessel.vy;
    const speed = Math.sqrt(speed2);
    if (speed > 0.01) {
      // Effective width in meters (approx 4m for standard rocket)
      const area = 4.0;
      const dragMag = 0.5 * rho * speed2 * CD_DEFAULT * area;
      fx -= (vessel.vx / speed) * dragMag;
      fy -= (vessel.vy / speed) * dragMag;
    }
  }

  // PRE_LAUNCH pad constraint
  if (vessel.state === 'PRE_LAUNCH') {
    const weight = vessel.mass * G0;
    if (vessel.activeThrust > weight * 1.01) {
      vessel.state = 'IN_FLIGHT';
    } else {
      vessel.vx = 0;
      vessel.vy = 0;
      vessel.omega = 0;
      return;
    }
  }

  // Semi-implicit Euler integration (stable for rigid body with short dt)
  const ax = fx / vessel.mass;
  const ay = fy / vessel.mass;
  const alpha = torque / vessel.inertia;

  vessel.vx += ax * dt;
  vessel.vy += ay * dt;
  vessel.x += vessel.vx * dt;
  vessel.y += vessel.vy * dt;

  vessel.omega += alpha * dt;
  vessel.angle += vessel.omega * dt;

  // Surface collision check across all part corners
  let minDistFromCenter = Infinity;
  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    const hw = def.width / 2;
    const hh = def.height / 2;
    const corners = [
      { lx: (p.x - hw - vessel.comPxX) / PX_PER_METER, ly: (p.y - hh - vessel.comPxY) / PX_PER_METER },
      { lx: (p.x + hw - vessel.comPxX) / PX_PER_METER, ly: (p.y - hh - vessel.comPxY) / PX_PER_METER },
      { lx: (p.x - hw - vessel.comPxX) / PX_PER_METER, ly: (p.y + hh - vessel.comPxY) / PX_PER_METER },
      { lx: (p.x + hw - vessel.comPxX) / PX_PER_METER, ly: (p.y + hh - vessel.comPxY) / PX_PER_METER }
    ];
    for (const c of corners) {
      const wd = localToWorldDelta(c.lx, c.ly, vessel.angle);
      const wx = vessel.x + wd.wx;
      const wy = vessel.y + wd.wy;
      const d = Math.hypot(wx, wy);
      if (d < minDistFromCenter) minDistFromCenter = d;
    }
  }

  if (minDistFromCenter < R_PLANET) {
    const penetration = R_PLANET - minDistFromCenter;
    const dist = Math.hypot(vessel.x, vessel.y) || 1;
    vessel.x += (vessel.x / dist) * penetration;
    vessel.y += (vessel.y / dist) * penetration;

    const impactSpeed = Math.hypot(vessel.vx, vessel.vy);
    if (impactSpeed < 12) {
      vessel.vx = 0;
      vessel.vy = 0;
      vessel.omega = 0;
      vessel.state = 'LANDED';
    } else {
      vessel.vx = 0;
      vessel.vy = 0;
      vessel.omega = 0;
      vessel.state = 'CRASHED';
    }
  }
}

export function computeTelemetry(vessel: Vessel): OrbitalTelemetry {
  const r = Math.hypot(vessel.x, vessel.y) || R_PLANET;
  const altitude = Math.max(0, r - R_PLANET);
  const v2 = vessel.vx * vessel.vx + vessel.vy * vessel.vy;
  const speed = Math.sqrt(v2);

  // Specific orbital energy
  const energy = 0.5 * v2 - MU / r;
  const isEscaping = energy >= 0;

  // Eccentricity vector: e = ((v^2 - mu/r)*r_vec - (r_vec . v_vec)*v_vec) / mu
  const rDotV = vessel.x * vessel.vx + vessel.y * vessel.vy;
  const factor = v2 - MU / r;
  const ex = (factor * vessel.x - rDotV * vessel.vx) / MU;
  const ey = (factor * vessel.y - rDotV * vessel.vy) / MU;
  const eccentricity = Math.hypot(ex, ey);

  let apoapsis = Infinity;
  let periapsis = altitude;

  if (!isEscaping) {
    const a = -MU / (2 * energy);
    apoapsis = a * (1 + eccentricity) - R_PLANET;
    periapsis = a * (1 - eccentricity) - R_PLANET;
  } else {
    // Hyperbolic periapsis
    const h = vessel.x * vessel.vy - vessel.y * vessel.vx;
    const p = (h * h) / MU;
    periapsis = p / (1 + eccentricity) - R_PLANET;
  }

  // Prograde angle in our convention (0 = +Y, + = CW)
  const progradeAngle = speed > 0.2 ? Math.atan2(vessel.vx, vessel.vy) : vessel.angle;
  const retrogradeAngle = progradeAngle + Math.PI;

  const airDensity = getAirDensity(altitude);
  const localG = MU / (r * r);
  const twr = vessel.mass > 0 ? vessel.activeThrust / (vessel.mass * localG) : 0;

  // Fuel telemetry
  let stageFuel = 0;
  let stageFuelMax = 0;
  let totalFuel = 0;
  let totalFuelMax = 0;

  for (const p of vessel.parts) {
    const def = PARTS_CATALOG[p.type];
    if (def.fuelCapacity > 0) {
      totalFuel += p.fuel;
      totalFuelMax += def.fuelCapacity;
    }
  }

  // Active stage fuel: tanks connected to currently active engines or SRBs
  const countedIds = new Set<string>();
  for (const p of vessel.parts) {
    if (p.active) {
      if (p.type === 'srb') {
        if (!countedIds.has(p.id)) {
          countedIds.add(p.id);
          stageFuel += p.fuel;
          stageFuelMax += PARTS_CATALOG.srb.fuelCapacity;
        }
      } else if (p.type === 'engine_liq') {
        const connected = getConnectedParts(vessel.parts, p, false);
        for (const c of connected) {
          if ((c.type === 'tank_sm' || c.type === 'tank_lg') && !countedIds.has(c.id)) {
            countedIds.add(c.id);
            stageFuel += c.fuel;
            stageFuelMax += PARTS_CATALOG[c.type].fuelCapacity;
          }
        }
      }
    }
  }

  if (stageFuelMax === 0) {
    stageFuel = totalFuel;
    stageFuelMax = totalFuelMax;
  }

  return {
    altitude,
    speed,
    surfaceSpeed: speed,
    apoapsis,
    periapsis,
    eccentricity,
    isEscaping,
    progradeAngle,
    retrogradeAngle,
    airDensity,
    machApprox: speed / 340,
    twr,
    stageFuel,
    stageFuelMax,
    totalFuel,
    totalFuelMax
  };
}

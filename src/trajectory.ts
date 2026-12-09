import {
  BodyId,
  BodyState,
  SOLAR_SYSTEM,
  getBodyAirDensity,
  getBodyState
} from './celestial';
import { CD_DEFAULT, ManeuverNode } from './physics';

export interface TrajectoryPoint {
  /** Position relative to SOI body (m) */
  x: number;
  y: number;
  vx: number;
  vy: number;
  ut: number;
}

export interface PredictedTrajectory {
  soi: BodyId;
  points: TrajectoryPoint[];
  apoapsisPoint: { x: number; y: number; alt: number; ut: number } | null;
  periapsisPoint: { x: number; y: number; alt: number; ut: number } | null;
  crashPoint: { x: number; y: number } | null;
  escapePoint: { x: number; y: number } | null;
  encounterPoint: { x: number; y: number; bodyId: BodyId } | null;
  closestApproach: { x: number; y: number; distKm: number; label: string } | null;
}

function accelLocal(
  soi: BodyId,
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number,
  noDrag: boolean
): { ax: number; ay: number } {
  const def = SOLAR_SYSTEM[soi];
  const r2 = x * x + y * y;
  const r = Math.sqrt(r2) || 1;
  const invR3 = -def.mu / (r2 * r);
  let ax = x * invR3;
  let ay = y * invR3;

  if (!noDrag && def.atmoHeight > 0) {
    const alt = r - def.radius;
    if (alt >= 0 && alt < def.atmoHeight) {
      const rho = getBodyAirDensity(def, alt);
      const speed2 = vx * vx + vy * vy;
      const speed = Math.sqrt(speed2);
      if (speed > 0.01 && mass > 0) {
        const drag = (0.5 * rho * speed2 * CD_DEFAULT * 3.8) / mass;
        ax -= (vx / speed) * drag;
        ay -= (vy / speed) * drag;
      }
    }
  }
  return { ax, ay };
}

function rk4StepLocal(
  soi: BodyId,
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number,
  dt: number,
  noDrag: boolean
): { x: number; y: number; vx: number; vy: number } {
  const a1 = accelLocal(soi, x, y, vx, vy, mass, noDrag);
  const k1x = vx;
  const k1y = vy;
  const k1vx = a1.ax;
  const k1vy = a1.ay;

  const x2 = x + 0.5 * dt * k1x;
  const y2 = y + 0.5 * dt * k1y;
  const vx2 = vx + 0.5 * dt * k1vx;
  const vy2 = vy + 0.5 * dt * k1vy;
  const a2 = accelLocal(soi, x2, y2, vx2, vy2, mass, noDrag);

  const x3 = x + 0.5 * dt * vx2;
  const y3 = y + 0.5 * dt * vy2;
  const vx3 = vx + 0.5 * dt * a2.ax;
  const vy3 = vy + 0.5 * dt * a2.ay;
  const a3 = accelLocal(soi, x3, y3, vx3, vy3, mass, noDrag);

  const x4 = x + dt * vx3;
  const y4 = y + dt * vy3;
  const vx4 = vx + dt * a3.ax;
  const vy4 = vy + dt * a3.ay;
  const a4 = accelLocal(soi, x4, y4, vx4, vy4, mass, noDrag);

  return {
    x: x + (dt / 6) * (k1x + 2 * vx2 + 2 * vx3 + vx4),
    y: y + (dt / 6) * (k1y + 2 * vy2 + 2 * vy3 + vy4),
    vx: vx + (dt / 6) * (k1vx + 2 * a2.ax + 2 * a3.ax + a4.ax),
    vy: vy + (dt / 6) * (k1vy + 2 * a2.ay + 2 * a3.ay + a4.ay)
  };
}

export function predictTrajectoryRK4(
  soi: BodyId,
  startX: number,
  startY: number,
  startVx: number,
  startVy: number,
  mass: number,
  startUt: number,
  noDrag = false,
  targetBodyId?: BodyId | null
): PredictedTrajectory {
  const def = SOLAR_SYSTEM[soi];
  if (Math.hypot(startVx, startVy) < 1.5) {
    return {
      soi,
      points: [],
      apoapsisPoint: null,
      periapsisPoint: null,
      crashPoint: null,
      escapePoint: null,
      encounterPoint: null,
      closestApproach: null
    };
  }

  const childBodies = (Object.keys(SOLAR_SYSTEM) as BodyId[]).filter(
    (id) => SOLAR_SYSTEM[id].parentId === soi
  );

  const points: TrajectoryPoint[] = [
    { x: startX, y: startY, vx: startVx, vy: startVy, ut: startUt }
  ];
  let x = startX;
  let y = startY;
  let vx = startVx;
  let vy = startVy;
  let ut = startUt;

  let apoapsisPoint: { x: number; y: number; alt: number; ut: number } | null = null;
  let periapsisPoint: { x: number; y: number; alt: number; ut: number } | null = null;
  let crashPoint: { x: number; y: number } | null = null;
  let escapePoint: { x: number; y: number } | null = null;
  let encounterPoint: { x: number; y: number; bodyId: BodyId } | null = null;

  let bestTargetDist = Infinity;
  let bestTargetPt: { x: number; y: number } | null = null;

  let prevRDotV = x * vx + y * vy;
  let sweptAngle = 0;
  let prevTheta = Math.atan2(y, x);

  const maxSteps = 260;
  for (let i = 0; i < maxSteps; i++) {
    const rCurr = Math.hypot(x, y);
    const alt = rCurr - def.radius;
    const dt =
      soi === 'SUN'
        ? Math.min(1800, Math.max(40, rCurr / 12000))
        : alt < def.atmoHeight
          ? 1.5
          : Math.min(28, 2.0 + alt / 14000);

    const next = rk4StepLocal(soi, x, y, vx, vy, mass, dt, noDrag);
    const utNext = ut + dt;
    const rNext = Math.hypot(next.x, next.y);

    if (rNext <= def.radius) {
      const frac = Math.max(0, Math.min(1, (def.radius - rCurr) / (rNext - rCurr || -1)));
      const ix = x + (next.x - x) * frac;
      const iy = y + (next.y - y) * frac;
      points.push({ x: ix, y: iy, vx: next.vx, vy: next.vy, ut: utNext });
      crashPoint = { x: ix, y: iy };
      break;
    }

    if (Number.isFinite(def.soiRadius) && rNext >= def.soiRadius) {
      points.push({ x: next.x, y: next.y, vx: next.vx, vy: next.vy, ut: utNext });
      escapePoint = { x: next.x, y: next.y };
      break;
    }

    // Check encounter with child bodies & closest approach to targetBodyId
    if (childBodies.length > 0) {
      const parentSt = getBodyState(soi, utNext);
      for (const cid of childBodies) {
        const cDef = SOLAR_SYSTEM[cid];
        const cSt = getBodyState(cid, utNext);
        const relX = cSt.x - parentSt.x;
        const relY = cSt.y - parentSt.y;
        const d = Math.hypot(next.x - relX, next.y - relY);
        if (d < cDef.soiRadius && !encounterPoint) {
          encounterPoint = { x: next.x, y: next.y, bodyId: cid };
        }
        if (targetBodyId === cid && d < bestTargetDist) {
          bestTargetDist = d;
          bestTargetPt = { x: next.x, y: next.y };
        }
      }
    }

    const rDotV = next.x * next.vx + next.y * next.vy;
    if (prevRDotV > 0 && rDotV <= 0 && !apoapsisPoint) {
      apoapsisPoint = { x: next.x, y: next.y, alt: rNext - def.radius, ut: utNext };
    }
    if (prevRDotV < 0 && rDotV >= 0 && !periapsisPoint) {
      periapsisPoint = { x: next.x, y: next.y, alt: rNext - def.radius, ut: utNext };
    }

    points.push({ x: next.x, y: next.y, vx: next.vx, vy: next.vy, ut: utNext });

    const theta = Math.atan2(next.y, next.x);
    let dTheta = theta - prevTheta;
    if (dTheta > Math.PI) dTheta -= Math.PI * 2;
    if (dTheta < -Math.PI) dTheta += Math.PI * 2;
    sweptAngle += Math.abs(dTheta);
    prevTheta = theta;

    x = next.x;
    y = next.y;
    vx = next.vx;
    vy = next.vy;
    ut = utNext;
    prevRDotV = rDotV;

    if (encounterPoint || sweptAngle > Math.PI * 2.06) break;
  }

  let closestApproach: { x: number; y: number; distKm: number; label: string } | null = null;
  if (targetBodyId && bestTargetPt && Number.isFinite(bestTargetDist)) {
    const tDef = SOLAR_SYSTEM[targetBodyId];
    closestApproach = {
      x: bestTargetPt.x,
      y: bestTargetPt.y,
      distKm: Math.max(0, (bestTargetDist - tDef.radius) / 1000),
      label: `CA ${tDef.name} ${Math.max(0, (bestTargetDist - tDef.radius) / 1000).toFixed(0)}km`
    };
  }

  return {
    soi,
    points,
    apoapsisPoint,
    periapsisPoint,
    crashPoint,
    escapePoint,
    encounterPoint,
    closestApproach
  };
}

/**
 * Predicts the post-burn trajectory starting from a ManeuverNode!
 */
export function predictManeuverTrajectory(
  node: ManeuverNode,
  mass: number,
  noDrag: boolean,
  targetBodyId?: BodyId | null
): PredictedTrajectory {
  const spd = Math.hypot(node.vx, node.vy) || 1;
  const px = node.vx / spd;
  const py = node.vy / spd;
  const r = Math.hypot(node.x, node.y) || 1;
  const rx = node.x / r;
  const ry = node.y / r;

  const newVx = node.vx + px * node.progradeDv + rx * node.radialDv;
  const newVy = node.vy + py * node.progradeDv + ry * node.radialDv;

  return predictTrajectoryRK4(
    node.soi,
    node.x,
    node.y,
    newVx,
    newVy,
    mass,
    node.ut,
    noDrag,
    targetBodyId
  );
}

export function renderTrajectory(
  ctx: CanvasRenderingContext2D,
  traj: PredictedTrajectory,
  bodyState: BodyState,
  worldToScreen: (hx: number, hy: number) => { sx: number; sy: number },
  isManeuverPreview = false
): void {
  if (traj.points.length < 2) return;

  ctx.save();
  ctx.beginPath();
  const p0 = worldToScreen(bodyState.x + traj.points[0].x, bodyState.y + traj.points[0].y);
  ctx.moveTo(p0.sx, p0.sy);

  for (let i = 1; i < traj.points.length; i++) {
    const pt = traj.points[i];
    const sp = worldToScreen(bodyState.x + pt.x, bodyState.y + pt.y);
    ctx.lineTo(sp.sx, sp.sy);
  }

  ctx.strokeStyle = isManeuverPreview
    ? 'rgba(232, 121, 249, 0.92)'
    : 'rgba(56, 189, 248, 0.82)';
  ctx.lineWidth = isManeuverPreview ? 2.2 : 2;
  ctx.setLineDash(isManeuverPreview ? [4, 4] : [6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const drawMarker = (
    lx: number,
    ly: number,
    label: string,
    color: string,
    yOffset = 0
  ) => {
    const { sx, sy } = worldToScreen(bodyState.x + lx, bodyState.y + ly);
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const lyPx = sy + yOffset;
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
    ctx.fillRect(sx + 8, lyPx - 8, textW + 8, 16);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 8, lyPx - 8, textW + 8, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, sx + 12, lyPx);
  };

  const prefix = isManeuverPreview ? 'M·' : '';

  if (traj.apoapsisPoint) {
    drawMarker(
      traj.apoapsisPoint.x,
      traj.apoapsisPoint.y,
      `${prefix}Ap ${(traj.apoapsisPoint.alt / 1000).toFixed(1)}km`,
      isManeuverPreview ? '#e879f9' : '#38bdf8',
      -9
    );
  }

  if (traj.periapsisPoint) {
    drawMarker(
      traj.periapsisPoint.x,
      traj.periapsisPoint.y,
      `${prefix}Pe ${(traj.periapsisPoint.alt / 1000).toFixed(1)}km`,
      isManeuverPreview ? '#c084fc' : '#34d399',
      0
    );
  }

  if (traj.encounterPoint) {
    const encName = SOLAR_SYSTEM[traj.encounterPoint.bodyId].name.toUpperCase();
    drawMarker(
      traj.encounterPoint.x,
      traj.encounterPoint.y,
      `${prefix}${encName} SOI`,
      '#facc15',
      0
    );
  }

  if (traj.escapePoint) {
    drawMarker(traj.escapePoint.x, traj.escapePoint.y, `${prefix}SOI ESC`, '#fb923c', 0);
  }

  if (traj.closestApproach && !traj.encounterPoint) {
    drawMarker(
      traj.closestApproach.x,
      traj.closestApproach.y,
      traj.closestApproach.label,
      '#fde047',
      -12
    );
  }

  if (traj.crashPoint && !isManeuverPreview) {
    const { sx, sy } = worldToScreen(
      bodyState.x + traj.crashPoint.x,
      bodyState.y + traj.crashPoint.y
    );
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy - 5);
    ctx.lineTo(sx + 5, sy + 5);
    ctx.moveTo(sx + 5, sy - 5);
    ctx.lineTo(sx - 5, sy + 5);
    ctx.stroke();
    drawMarker(traj.crashPoint.x, traj.crashPoint.y, 'IMPACT', '#f87171', 15);
  }

  ctx.restore();
}

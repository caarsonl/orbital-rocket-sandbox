import {
  ATMO_HEIGHT,
  BodyId,
  CD_DEFAULT,
  R_MOON,
  R_PLANET,
  SOI_MOON,
  getAirDensity,
  getGravityAccel,
  getMoonState
} from './physics';

export interface TrajectoryPoint {
  x: number;
  y: number;
  inMoonSoi: boolean;
}

export interface PredictedTrajectory {
  points: TrajectoryPoint[];
  apoapsisPoint: { x: number; y: number; alt: number; body: BodyId } | null;
  periapsisPoint: { x: number; y: number; alt: number; body: BodyId } | null;
  crashPoint: { x: number; y: number; body: BodyId } | null;
  moonEncounterPoint: { x: number; y: number } | null;
}

function accelAt(
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number,
  t: number
): { ax: number; ay: number } {
  const { gx, gy, rEarth } = getGravityAccel(x, y, t);
  let ax = gx;
  let ay = gy;

  const alt = rEarth - R_PLANET;
  if (alt < ATMO_HEIGHT && alt >= 0) {
    const rho = getAirDensity(alt);
    const speed2 = vx * vx + vy * vy;
    const speed = Math.sqrt(speed2);
    if (speed > 0.01 && mass > 0) {
      const dragAccel = (0.5 * rho * speed2 * CD_DEFAULT * 3.8) / mass;
      ax -= (vx / speed) * dragAccel;
      ay -= (vy / speed) * dragAccel;
    }
  }
  return { ax, ay };
}

function rk4Step(
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number,
  t: number,
  dt: number
): { x: number; y: number; vx: number; vy: number } {
  const a1 = accelAt(x, y, vx, vy, mass, t);
  const k1x = vx;
  const k1y = vy;
  const k1vx = a1.ax;
  const k1vy = a1.ay;

  const x2 = x + 0.5 * dt * k1x;
  const y2 = y + 0.5 * dt * k1y;
  const vx2 = vx + 0.5 * dt * k1vx;
  const vy2 = vy + 0.5 * dt * k1vy;
  const a2 = accelAt(x2, y2, vx2, vy2, mass, t + 0.5 * dt);
  const k2x = vx2;
  const k2y = vy2;
  const k2vx = a2.ax;
  const k2vy = a2.ay;

  const x3 = x + 0.5 * dt * k2x;
  const y3 = y + 0.5 * dt * k2y;
  const vx3 = vx + 0.5 * dt * k2vx;
  const vy3 = vy + 0.5 * dt * k2vy;
  const a3 = accelAt(x3, y3, vx3, vy3, mass, t + 0.5 * dt);
  const k3x = vx3;
  const k3y = vy3;
  const k3vx = a3.ax;
  const k3vy = a3.ay;

  const x4 = x + dt * k3x;
  const y4 = y + dt * k3y;
  const vx4 = vx + dt * k3vx;
  const vy4 = vy + dt * k3vy;
  const a4 = accelAt(x4, y4, vx4, vy4, mass, t + dt);
  const k4x = vx4;
  const k4y = vy4;
  const k4vx = a4.ax;
  const k4vy = a4.ay;

  return {
    x: x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    y: y + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y),
    vx: vx + (dt / 6) * (k1vx + 2 * k2vx + 2 * k3vx + k4vx),
    vy: vy + (dt / 6) * (k1vy + 2 * k2vy + 2 * k3vy + k4vy)
  };
}

export function predictTrajectoryRK4(
  startX: number,
  startY: number,
  startVx: number,
  startVy: number,
  mass: number,
  worldTime: number
): PredictedTrajectory {
  const moon0 = getMoonState(worldTime);
  const startInMoon = Math.hypot(startX - moon0.x, startY - moon0.y) < SOI_MOON;
  const relSpeed0 = startInMoon
    ? Math.hypot(startVx - moon0.vx, startVy - moon0.vy)
    : Math.hypot(startVx, startVy);

  if (relSpeed0 < 1.5) {
    return {
      points: [],
      apoapsisPoint: null,
      periapsisPoint: null,
      crashPoint: null,
      moonEncounterPoint: null
    };
  }

  const points: TrajectoryPoint[] = [{ x: startX, y: startY, inMoonSoi: startInMoon }];
  let x = startX;
  let y = startY;
  let vx = startVx;
  let vy = startVy;
  let t = worldTime;

  let apoapsisPoint: { x: number; y: number; alt: number; body: BodyId } | null = null;
  let periapsisPoint: { x: number; y: number; alt: number; body: BodyId } | null = null;
  let crashPoint: { x: number; y: number; body: BodyId } | null = null;
  let moonEncounterPoint: { x: number; y: number } | null = null;

  const getRel = (px: number, py: number, pvx: number, pvy: number, pt: number) => {
    const m = getMoonState(pt);
    const rMoon = Math.hypot(px - m.x, py - m.y);
    if (rMoon < SOI_MOON) {
      const rx = px - m.x;
      const ry = py - m.y;
      return {
        body: 'MOON' as BodyId,
        r: rMoon,
        alt: rMoon - R_MOON,
        rDotV: rx * (pvx - m.vx) + ry * (pvy - m.vy),
        theta: Math.atan2(ry, rx)
      };
    }
    const rEarth = Math.hypot(px, py);
    return {
      body: 'EARTH' as BodyId,
      r: rEarth,
      alt: rEarth - R_PLANET,
      rDotV: px * pvx + py * pvy,
      theta: Math.atan2(py, px)
    };
  };

  let prev = getRel(x, y, vx, vy, t);
  let sweptAngle = 0;

  const maxSteps = 340;
  for (let i = 0; i < maxSteps; i++) {
    const dt =
      prev.body === 'EARTH' && prev.alt < ATMO_HEIGHT
        ? 1.5
        : prev.body === 'MOON'
          ? Math.min(5.0, 1.5 + prev.alt / 5000)
          : Math.min(10.0, 2.0 + prev.alt / 15000);

    const next = rk4Step(x, y, vx, vy, mass, t, dt);
    const tNext = t + dt;
    const moonNext = getMoonState(tNext);
    const rEarthNext = Math.hypot(next.x, next.y);
    const rMoonNext = Math.hypot(next.x - moonNext.x, next.y - moonNext.y);

    if (rEarthNext <= R_PLANET) {
      const rEarthPrev = Math.hypot(x, y);
      const frac = Math.max(0, Math.min(1, (R_PLANET - rEarthPrev) / (rEarthNext - rEarthPrev || -1)));
      const ix = x + (next.x - x) * frac;
      const iy = y + (next.y - y) * frac;
      points.push({ x: ix, y: iy, inMoonSoi: false });
      crashPoint = { x: ix, y: iy, body: 'EARTH' };
      break;
    }

    if (rMoonNext <= R_MOON) {
      points.push({ x: next.x, y: next.y, inMoonSoi: true });
      crashPoint = { x: next.x, y: next.y, body: 'MOON' };
      break;
    }

    const cur = getRel(next.x, next.y, next.vx, next.vy, tNext);

    if (!startInMoon && cur.body === 'MOON' && !moonEncounterPoint) {
      moonEncounterPoint = { x: next.x, y: next.y };
    }

    if (cur.body === prev.body) {
      if (prev.rDotV > 0 && cur.rDotV <= 0 && !apoapsisPoint) {
        apoapsisPoint = { x: next.x, y: next.y, alt: cur.alt, body: cur.body };
      }
      if (prev.rDotV < 0 && cur.rDotV >= 0 && !periapsisPoint) {
        periapsisPoint = { x: next.x, y: next.y, alt: cur.alt, body: cur.body };
      }

      let dTheta = cur.theta - prev.theta;
      if (dTheta > Math.PI) dTheta -= Math.PI * 2;
      if (dTheta < -Math.PI) dTheta += Math.PI * 2;
      sweptAngle += Math.abs(dTheta);
    }

    points.push({ x: next.x, y: next.y, inMoonSoi: cur.body === 'MOON' });

    x = next.x;
    y = next.y;
    vx = next.vx;
    vy = next.vy;
    t = tNext;
    prev = cur;

    if (sweptAngle > Math.PI * 2.08) break;
  }

  return {
    points,
    apoapsisPoint,
    periapsisPoint,
    crashPoint,
    moonEncounterPoint
  };
}

export function renderTrajectory(
  ctx: CanvasRenderingContext2D,
  traj: PredictedTrajectory,
  worldToScreen: (wx: number, wy: number) => { sx: number; sy: number }
): void {
  if (traj.points.length < 2) return;

  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);

  // Draw segments colored by Earth vs Moon SOI
  let curMoon = traj.points[0].inMoonSoi;
  ctx.beginPath();
  const p0 = worldToScreen(traj.points[0].x, traj.points[0].y);
  ctx.moveTo(p0.sx, p0.sy);

  for (let i = 1; i < traj.points.length; i++) {
    const pt = traj.points[i];
    const sp = worldToScreen(pt.x, pt.y);
    if (pt.inMoonSoi !== curMoon) {
      ctx.lineTo(sp.sx, sp.sy);
      ctx.strokeStyle = curMoon ? 'rgba(250, 204, 21, 0.9)' : 'rgba(56, 189, 248, 0.82)';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sp.sx, sp.sy);
      curMoon = pt.inMoonSoi;
    } else {
      ctx.lineTo(sp.sx, sp.sy);
    }
  }
  ctx.strokeStyle = curMoon ? 'rgba(250, 204, 21, 0.9)' : 'rgba(56, 189, 248, 0.82)';
  ctx.stroke();
  ctx.setLineDash([]);

  const drawMarker = (
    wx: number,
    wy: number,
    label: string,
    color: string,
    yOffset = 0
  ) => {
    const { sx, sy } = worldToScreen(wx, wy);
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const ly = sy + yOffset;
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.fillRect(sx + 8, ly - 9, textW + 8, 18);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 8, ly - 9, textW + 8, 18);
    ctx.fillStyle = color;
    ctx.fillText(label, sx + 12, ly);
  };

  if (traj.apoapsisPoint) {
    drawMarker(
      traj.apoapsisPoint.x,
      traj.apoapsisPoint.y,
      `Ap ${(traj.apoapsisPoint.alt / 1000).toFixed(1)}km`,
      '#38bdf8',
      -8
    );
  }

  if (traj.periapsisPoint) {
    drawMarker(
      traj.periapsisPoint.x,
      traj.periapsisPoint.y,
      `Pe ${(traj.periapsisPoint.alt / 1000).toFixed(1)}km`,
      '#34d399',
      0
    );
  }

  if (traj.moonEncounterPoint) {
    drawMarker(
      traj.moonEncounterPoint.x,
      traj.moonEncounterPoint.y,
      'LUNA SOI',
      '#facc15',
      0
    );
  }

  if (traj.crashPoint) {
    const { sx, sy } = worldToScreen(traj.crashPoint.x, traj.crashPoint.y);
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx - 5, sy - 5);
    ctx.lineTo(sx + 5, sy + 5);
    ctx.moveTo(sx + 5, sy - 5);
    ctx.lineTo(sx - 5, sy + 5);
    ctx.stroke();

    drawMarker(
      traj.crashPoint.x,
      traj.crashPoint.y,
      traj.crashPoint.body === 'MOON' ? 'MOON IMPACT' : 'IMPACT',
      '#f87171',
      16
    );
  }

  ctx.restore();
}

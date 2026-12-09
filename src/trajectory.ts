import {
  ATMO_HEIGHT,
  CD_DEFAULT,
  R_PLANET,
  getAirDensity,
  getGravityAccel
} from './physics';

export interface TrajectoryPoint {
  x: number;
  y: number;
  r: number;
}

export interface PredictedTrajectory {
  points: TrajectoryPoint[];
  apoapsisPoint: { x: number; y: number; alt: number } | null;
  periapsisPoint: { x: number; y: number; alt: number } | null;
  crashPoint: { x: number; y: number } | null;
}

function accelAt(
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number
): { ax: number; ay: number } {
  const { gx, gy, r } = getGravityAccel(x, y);
  let ax = gx;
  let ay = gy;

  const alt = r - R_PLANET;
  if (alt < ATMO_HEIGHT && alt >= 0) {
    const rho = getAirDensity(alt);
    const speed2 = vx * vx + vy * vy;
    const speed = Math.sqrt(speed2);
    if (speed > 0.01 && mass > 0) {
      const dragAccel = (0.5 * rho * speed2 * CD_DEFAULT * 4.0) / mass;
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
  dt: number
): { x: number; y: number; vx: number; vy: number } {
  const a1 = accelAt(x, y, vx, vy, mass);
  const k1x = vx;
  const k1y = vy;
  const k1vx = a1.ax;
  const k1vy = a1.ay;

  const x2 = x + 0.5 * dt * k1x;
  const y2 = y + 0.5 * dt * k1y;
  const vx2 = vx + 0.5 * dt * k1vx;
  const vy2 = vy + 0.5 * dt * k1vy;
  const a2 = accelAt(x2, y2, vx2, vy2, mass);
  const k2x = vx2;
  const k2y = vy2;
  const k2vx = a2.ax;
  const k2vy = a2.ay;

  const x3 = x + 0.5 * dt * k2x;
  const y3 = y + 0.5 * dt * k2y;
  const vx3 = vx + 0.5 * dt * k2vx;
  const vy3 = vy + 0.5 * dt * k2vy;
  const a3 = accelAt(x3, y3, vx3, vy3, mass);
  const k3x = vx3;
  const k3y = vy3;
  const k3vx = a3.ax;
  const k3vy = a3.ay;

  const x4 = x + dt * k3x;
  const y4 = y + dt * k3y;
  const vx4 = vx + dt * k3vx;
  const vy4 = vy + dt * k3vy;
  const a4 = accelAt(x4, y4, vx4, vy4, mass);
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
  mass: number
): PredictedTrajectory {
  const speed0 = Math.hypot(startVx, startVy);
  if (speed0 < 1.5) {
    return {
      points: [],
      apoapsisPoint: null,
      periapsisPoint: null,
      crashPoint: null
    };
  }

  const points: TrajectoryPoint[] = [{ x: startX, y: startY, r: Math.hypot(startX, startY) }];
  let x = startX;
  let y = startY;
  let vx = startVx;
  let vy = startVy;

  let apoapsisPoint: { x: number; y: number; alt: number } | null = null;
  let periapsisPoint: { x: number; y: number; alt: number } | null = null;
  let crashPoint: { x: number; y: number } | null = null;

  let prevRDotV = x * vx + y * vy;
  let sweptAngle = 0;
  let prevTheta = Math.atan2(y, x);

  const maxSteps = 320;
  for (let i = 0; i < maxSteps; i++) {
    const rCurr = Math.hypot(x, y);
    const alt = rCurr - R_PLANET;
    // Adaptive RK4 step size: finer in atmosphere, larger in space
    const dt = alt < ATMO_HEIGHT ? 1.5 : Math.min(8.0, 2.0 + alt / 12000);

    const next = rk4Step(x, y, vx, vy, mass, dt);
    const rNext = Math.hypot(next.x, next.y);

    if (rNext <= R_PLANET) {
      // Interpolate impact point on planet surface
      const t = (R_PLANET - rCurr) / (rNext - rCurr || -1);
      const ix = x + (next.x - x) * Math.max(0, Math.min(1, t));
      const iy = y + (next.y - y) * Math.max(0, Math.min(1, t));
      points.push({ x: ix, y: iy, r: R_PLANET });
      crashPoint = { x: ix, y: iy };
      break;
    }

    const rDotV = next.x * next.vx + next.y * next.vy;

    // Detect Apoapsis (rDotV crosses + to -)
    if (prevRDotV > 0 && rDotV <= 0 && !apoapsisPoint) {
      apoapsisPoint = {
        x: next.x,
        y: next.y,
        alt: rNext - R_PLANET
      };
    }

    // Detect Periapsis (rDotV crosses - to +)
    if (prevRDotV < 0 && rDotV >= 0 && !periapsisPoint) {
      periapsisPoint = {
        x: next.x,
        y: next.y,
        alt: rNext - R_PLANET
      };
    }

    points.push({ x: next.x, y: next.y, r: rNext });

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
    prevRDotV = rDotV;

    // Stop once we've completed a full orbit
    if (sweptAngle > Math.PI * 2.05) {
      break;
    }
  }

  return {
    points,
    apoapsisPoint,
    periapsisPoint,
    crashPoint
  };
}

export function renderTrajectory(
  ctx: CanvasRenderingContext2D,
  traj: PredictedTrajectory,
  worldToScreen: (wx: number, wy: number) => { sx: number; sy: number }
): void {
  if (traj.points.length < 2) return;

  ctx.save();
  ctx.beginPath();
  const p0 = worldToScreen(traj.points[0].x, traj.points[0].y);
  ctx.moveTo(p0.sx, p0.sy);

  for (let i = 1; i < traj.points.length; i++) {
    const p = worldToScreen(traj.points[i].x, traj.points[i].y);
    ctx.lineTo(p.sx, p.sy);
  }

  ctx.strokeStyle = traj.crashPoint ? 'rgba(56, 189, 248, 0.7)' : 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const drawMarker = (
    wx: number,
    wy: number,
    label: string,
    color: string
  ) => {
    const { sx, sy } = worldToScreen(wx, wy);
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
    ctx.fillRect(sx + 8, sy - 9, textW + 8, 18);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 8, sy - 9, textW + 8, 18);
    ctx.fillStyle = color;
    ctx.fillText(label, sx + 12, sy);
  };

  if (traj.apoapsisPoint) {
    drawMarker(
      traj.apoapsisPoint.x,
      traj.apoapsisPoint.y,
      `Ap ${(traj.apoapsisPoint.alt / 1000).toFixed(1)}km`,
      '#38bdf8'
    );
  }

  if (traj.periapsisPoint) {
    drawMarker(
      traj.periapsisPoint.x,
      traj.periapsisPoint.y,
      `Pe ${(traj.periapsisPoint.alt / 1000).toFixed(1)}km`,
      '#34d399'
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

    drawMarker(traj.crashPoint.x, traj.crashPoint.y, 'IMPACT', '#f87171');
  }

  ctx.restore();
}

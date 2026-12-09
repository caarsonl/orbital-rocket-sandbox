import { BodyId, BodyState } from './celestial';

export interface Particle {
  soi: BodyId;
  x: number; // relative to SOI body (m)
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number; // meters
  color: string;
  isRing?: boolean;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  public shakeIntensity = 0;

  public clear(): void {
    this.particles = [];
    this.shakeIntensity = 0;
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(14, Math.max(this.shakeIntensity, amount));
  }

  public spawnExhaustSmoke(
    soi: BodyId,
    x: number,
    y: number,
    vx: number,
    vy: number,
    isSolid: boolean,
    airDensityRatio: number
  ): void {
    // Only spawn smoke inside atmosphere (never floating grey circles in space!)
    if (airDensityRatio < 0.04 || this.particles.length > 240) return;
    const spread = isSolid ? 9 : 6;
    const alpha = Math.min(0.6, (isSolid ? 0.55 : 0.35) * airDensityRatio);
    this.particles.push({
      soi,
      x: x + (Math.random() - 0.5) * 1.1,
      y: y + (Math.random() - 0.5) * 1.1,
      vx: vx + (Math.random() - 0.5) * spread,
      vy: vy + (Math.random() - 0.5) * spread,
      life: 0,
      maxLife: isSolid ? 1.0 + Math.random() * 0.5 : 0.55 + Math.random() * 0.35,
      size: isSolid ? 1.7 + Math.random() * 1.2 : 1.0 + Math.random() * 0.8,
      color: `rgba(226, 232, 240, ${alpha.toFixed(2)})`
    });
  }

  public spawnDecouplePuff(soi: BodyId, x: number, y: number, vx: number, vy: number): void {
    this.addShake(4);
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const spd = 4 + Math.random() * 10;
      this.particles.push({
        soi,
        x,
        y,
        vx: vx + Math.cos(ang) * spd,
        vy: vy + Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        size: 0.9 + Math.random() * 0.8,
        color: 'rgba(248, 250, 252, 0.72)'
      });
    }
  }

  public spawnMachCone(soi: BodyId, x: number, y: number, vx: number, vy: number): void {
    this.addShake(6);
    this.particles.push({
      soi,
      x,
      y,
      vx: vx * 0.85,
      vy: vy * 0.85,
      life: 0,
      maxLife: 0.65,
      size: 6,
      color: 'rgba(224, 242, 254, 0.85)',
      isRing: true
    });
  }

  public spawnWaterSplash(soi: BodyId, x: number, y: number): void {
    this.addShake(3);
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 18;
      this.particles.push({
        soi,
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.5,
        size: 1.2 + Math.random() * 1.4,
        color: 'rgba(125, 211, 252, 0.85)'
      });
    }
  }

  public spawnExplosion(soi: BodyId, x: number, y: number): void {
    this.addShake(12);
    const colors = [
      'rgba(255, 255, 255, 0.95)',
      'rgba(253, 224, 71, 0.9)',
      'rgba(249, 115, 22, 0.85)',
      'rgba(239, 68, 68, 0.78)',
      'rgba(100, 116, 139, 0.65)'
    ];
    this.particles.push({
      soi,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.55,
      size: 4,
      color: 'rgba(254, 240, 138, 0.9)',
      isRing: true
    });
    for (let i = 0; i < 48; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 48;
      this.particles.push({
        soi,
        x: x + (Math.random() - 0.5) * 2,
        y: y + (Math.random() - 0.5) * 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.75 + Math.random() * 1.0,
        size: 1.5 + Math.random() * 3.2,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }

  public spawnReentrySpark(soi: BodyId, x: number, y: number, vx: number, vy: number): void {
    if (this.particles.length > 240) return;
    this.particles.push({
      soi,
      x: x + (Math.random() - 0.5) * 3,
      y: y + (Math.random() - 0.5) * 3,
      vx: vx * 0.78 + (Math.random() - 0.5) * 16,
      vy: vy * 0.78 + (Math.random() - 0.5) * 16,
      life: 0,
      maxLife: 0.22 + Math.random() * 0.18,
      size: 0.7 + Math.random() * 0.8,
      color: Math.random() > 0.4 ? 'rgba(251, 146, 60, 0.9)' : 'rgba(254, 240, 138, 0.95)'
    });
  }

  /** Called inside fixed-timestep physics loop so particles stay 100% locked to rocket motion! */
  public update(dt: number): void {
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 16);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += p.isRing ? dt * 42 : dt * 1.5;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    bodyStates: Record<BodyId, BodyState>,
    worldToScreen: (hx: number, hy: number) => { sx: number; sy: number },
    camZoom: number
  ): void {
    if (camZoom < 0.25 || this.particles.length === 0) return;
    ctx.save();
    for (const p of this.particles) {
      const b = bodyStates[p.soi];
      const sp = worldToScreen(b.x + p.x, b.y + p.y);
      const frac = Math.max(0, 1 - p.life / p.maxLife);
      const rPx = Math.max(1.2, p.size * camZoom);
      ctx.globalAlpha = frac;
      if (p.isRing) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 4 * frac);
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

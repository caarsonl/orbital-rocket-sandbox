export interface Particle {
  x: number; // world m
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number; // meters
  color: string;
  fadeOut: boolean;
}

export class ParticleSystem {
  private particles: Particle[] = [];

  public clear(): void {
    this.particles = [];
  }

  public spawnExhaustSmoke(
    wx: number,
    wy: number,
    vx: number,
    vy: number,
    isSolid: boolean
  ): void {
    if (this.particles.length > 260) return;
    const spread = isSolid ? 8 : 5;
    this.particles.push({
      x: wx + (Math.random() - 0.5) * 1.2,
      y: wy + (Math.random() - 0.5) * 1.2,
      vx: vx + (Math.random() - 0.5) * spread,
      vy: vy + (Math.random() - 0.5) * spread,
      life: 0,
      maxLife: isSolid ? 1.1 + Math.random() * 0.6 : 0.65 + Math.random() * 0.45,
      size: isSolid ? 1.8 + Math.random() * 1.4 : 1.1 + Math.random() * 0.9,
      color: isSolid ? 'rgba(226, 232, 240, 0.55)' : 'rgba(203, 213, 225, 0.35)',
      fadeOut: true
    });
  }

  public spawnDecouplePuff(wx: number, wy: number, vx: number, vy: number): void {
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const spd = 4 + Math.random() * 10;
      this.particles.push({
        x: wx,
        y: wy,
        vx: vx + Math.cos(ang) * spd,
        vy: vy + Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.4,
        size: 0.9 + Math.random() * 0.9,
        color: 'rgba(248, 250, 252, 0.72)',
        fadeOut: true
      });
    }
  }

  public spawnExplosion(wx: number, wy: number): void {
    const colors = [
      'rgba(255, 255, 255, 0.95)',
      'rgba(253, 224, 71, 0.9)',
      'rgba(249, 115, 22, 0.85)',
      'rgba(239, 68, 68, 0.75)',
      'rgba(100, 116, 139, 0.65)'
    ];
    for (let i = 0; i < 48; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 48;
      this.particles.push({
        x: wx + (Math.random() - 0.5) * 2,
        y: wy + (Math.random() - 0.5) * 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.8 + Math.random() * 1.1,
        size: 1.5 + Math.random() * 3.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        fadeOut: true
      });
    }
  }

  public spawnReentrySpark(wx: number, wy: number, vx: number, vy: number): void {
    if (this.particles.length > 260) return;
    this.particles.push({
      x: wx + (Math.random() - 0.5) * 3,
      y: wy + (Math.random() - 0.5) * 3,
      vx: vx * 0.75 + (Math.random() - 0.5) * 18,
      vy: vy * 0.75 + (Math.random() - 0.5) * 18,
      life: 0,
      maxLife: 0.25 + Math.random() * 0.2,
      size: 0.7 + Math.random() * 0.8,
      color: Math.random() > 0.4 ? 'rgba(251, 146, 60, 0.9)' : 'rgba(254, 240, 138, 0.95)',
      fadeOut: true
    });
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += dt * 1.2;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    worldToScreen: (wx: number, wy: number) => { sx: number; sy: number },
    camZoom: number
  ): void {
    if (camZoom < 0.25 || this.particles.length === 0) return;
    ctx.save();
    for (const p of this.particles) {
      const sp = worldToScreen(p.x, p.y);
      const frac = 1 - p.life / p.maxLife;
      const rPx = Math.max(1.2, p.size * camZoom);
      ctx.globalAlpha = p.fadeOut ? Math.max(0, frac) : 1;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, rPx, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

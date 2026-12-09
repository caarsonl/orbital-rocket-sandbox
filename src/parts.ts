export type PartType =
  | 'capsule'
  | 'tank_sm'
  | 'tank_lg'
  | 'engine_liq'
  | 'srb'
  | 'decoupler';

export type PartCategory = 'command' | 'fuel' | 'propulsion' | 'structural';

export interface AttachNode {
  x: number; // local offset from part center (px)
  y: number; // local offset from part center (px, +Y is up)
  dir: 'top' | 'bottom' | 'left' | 'right';
}

export interface PartDef {
  type: PartType;
  name: string;
  shortName: string;
  category: PartCategory;
  width: number;  // px (10 px = 1 m)
  height: number; // px (10 px = 1 m)
  dryMass: number; // kg
  fuelCapacity: number; // kg
  thrust: number; // N
  isp: number; // s
  gimbalMaxRad: number; // radians
  reactionTorque: number; // N*m
  stageable: boolean;
  defaultStage: number;
  nodes: AttachNode[];
  description: string;
}

export interface PlacedPart {
  id: string;
  type: PartType;
  /** Local X in pixels (+X right) */
  x: number;
  /** Local Y in pixels (+Y up) */
  y: number;
  /** 1-indexed stage number (1 = first to fire at bottom) */
  stage: number;
  /** Current fuel in kg */
  fuel: number;
  /** Whether engine/SRB is ignited or decoupler has fired */
  active: boolean;
  /** Whether this part has been separated */
  decoupled: boolean;
}

export const PX_PER_METER = 10;
export const VAB_GRID_PX = 20;

export const PARTS_CATALOG: Record<PartType, PartDef> = {
  capsule: {
    type: 'capsule',
    name: 'Command Capsule',
    shortName: 'Capsule',
    category: 'command',
    width: 40,
    height: 40,
    dryMass: 800,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 14000,
    stageable: false,
    defaultStage: 0,
    nodes: [{ x: 0, y: -20, dir: 'bottom' }],
    description: 'Root command pod with built-in reaction wheels (14 kN·m torque).'
  },
  tank_sm: {
    type: 'tank_sm',
    name: 'Small Fuel Tank',
    shortName: 'Sm Tank',
    category: 'fuel',
    width: 40,
    height: 40,
    dryMass: 400,
    fuelCapacity: 2000,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: '2,000 kg liquid propellant tank for upper stages.'
  },
  tank_lg: {
    type: 'tank_lg',
    name: 'Large Fuel Tank',
    shortName: 'Lg Tank',
    category: 'fuel',
    width: 40,
    height: 80,
    dryMass: 800,
    fuelCapacity: 5200,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: false,
    defaultStage: 0,
    nodes: [
      { x: 0, y: 40, dir: 'top' },
      { x: 0, y: -40, dir: 'bottom' },
      { x: -20, y: 0, dir: 'left' },
      { x: 20, y: 0, dir: 'right' }
    ],
    description: '5,200 kg high-capacity booster tank.'
  },
  engine_liq: {
    type: 'engine_liq',
    name: 'Liquid Rocket Engine',
    shortName: 'Liq Engine',
    category: 'propulsion',
    width: 40,
    height: 40,
    dryMass: 600,
    fuelCapacity: 0,
    thrust: 140000,
    isp: 150,
    gimbalMaxRad: (6 * Math.PI) / 180,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    nodes: [
      { x: 0, y: 20, dir: 'top' },
      { x: 0, y: -20, dir: 'bottom' }
    ],
    description: '140 kN throttleable & gimballed engine (Isp 150s).'
  },
  srb: {
    type: 'srb',
    name: 'Solid Rocket Booster',
    shortName: 'SRB',
    category: 'propulsion',
    width: 20,
    height: 60,
    dryMass: 500,
    fuelCapacity: 2000,
    thrust: 110000,
    isp: 120,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 1,
    nodes: [
      { x: 0, y: 30, dir: 'top' },
      { x: -10, y: 0, dir: 'left' },
      { x: 10, y: 0, dir: 'right' }
    ],
    description: '110 kN solid booster. Radially attachable, non-throttleable once lit.'
  },
  decoupler: {
    type: 'decoupler',
    name: 'Stack Decoupler',
    shortName: 'Decoupler',
    category: 'structural',
    width: 40,
    height: 20,
    dryMass: 200,
    fuelCapacity: 0,
    thrust: 0,
    isp: 0,
    gimbalMaxRad: 0,
    reactionTorque: 0,
    stageable: true,
    defaultStage: 2,
    nodes: [
      { x: 0, y: 10, dir: 'top' },
      { x: 0, y: -10, dir: 'bottom' }
    ],
    description: 'Separates lower stages cleanly when staged.'
  }
};

export const PART_ORDER: PartType[] = [
  'capsule',
  'tank_sm',
  'tank_lg',
  'engine_liq',
  'srb',
  'decoupler'
];

let nextPartUid = 1;
export function generatePartId(): string {
  return `p_${nextPartUid++}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createPartInstance(
  type: PartType,
  x: number,
  y: number,
  stage?: number
): PlacedPart {
  const def = PARTS_CATALOG[type];
  return {
    id: generatePartId(),
    type,
    x,
    y,
    stage: stage ?? def.defaultStage,
    fuel: def.fuelCapacity,
    active: false,
    decoupled: false
  };
}

/**
 * Returns the preset Two-Stage Orbit Rocket.
 * Total wet mass: 10,600 kg. Stage 1 TWR: ~1.35. Total dV: ~2,091 m/s.
 */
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

export interface DrawPartOptions {
  throttle?: number; // 0..1
  gimbalAngle?: number; // radians
  isFiring?: boolean;
  fuelRatio?: number; // 0..1
  selected?: boolean;
  hovered?: boolean;
  ghost?: boolean;
  time?: number;
}

/**
 * Procedural Canvas 2D vector drawing for each part.
 * Assumes ctx is centered at the part's center, with +Y DOWN in canvas space
 * (so top of part is y = -h/2, bottom of part is y = +h/2).
 */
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

  ctx.save();
  if (opts.ghost) {
    ctx.globalAlpha = 0.6;
  }

  switch (def.type) {
    case 'capsule': {
      // Heatshield base
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw, hh - 5, w, 5);

      // Main tapered capsule hull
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

      // Nose cap
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -hh + 7, 5, Math.PI, 0);
      ctx.fill();

      // Porthole window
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

    case 'tank_sm':
    case 'tank_lg': {
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#94a3b8');
      grad.addColorStop(0.3, '#f1f5f9');
      grad.addColorStop(0.7, '#cbd5e1');
      grad.addColorStop(1, '#64748b');

      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh, w, h);

      // Orange aerospace accent stripe
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(-hw, -hh + 5, w, 6);
      if (def.type === 'tank_lg') {
        ctx.fillRect(-hw, hh - 11, w, 6);
        // Center seam
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        ctx.stroke();
      }

      // Vertical panel lines
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.45, -hh);
      ctx.lineTo(-hw * 0.45, hh);
      ctx.moveTo(hw * 0.45, -hh);
      ctx.lineTo(hw * 0.45, hh);
      ctx.stroke();

      // Outer border
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-hw, -hh, w, h);

      // Subtle fuel level indicator on tank
      if (opts.fuelRatio !== undefined) {
        const barH = (h - 8) * Math.max(0, Math.min(1, opts.fuelRatio));
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.fillRect(-3, hh - 4 - barH, 6, barH);
      }
      break;
    }

    case 'engine_liq': {
      // Top mounting collar
      ctx.fillStyle = '#475569';
      ctx.fillRect(-hw * 0.85, -hh, w * 0.85, 8);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw * 0.85, -hh, w * 0.85, 8);

      // Gimballed nozzle assembly
      ctx.save();
      ctx.translate(0, -hh + 8);
      if (opts.gimbalAngle) {
        ctx.rotate(opts.gimbalAngle);
      }

      // Exhaust plume if firing
      if (opts.isFiring && (opts.throttle ?? 0) > 0.02) {
        const t = opts.throttle ?? 1;
        const flicker = 0.88 + 0.24 * Math.sin(time * 65 + Math.cos(time * 31));
        const plumeLen = (32 + 56 * t) * flicker;
        const plumeW = 9 + 7 * t;

        const plumeGrad = ctx.createLinearGradient(0, 26, 0, 26 + plumeLen);
        plumeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        plumeGrad.addColorStop(0.2, 'rgba(251, 191, 36, 0.9)');
        plumeGrad.addColorStop(0.6, 'rgba(249, 115, 22, 0.65)');
        plumeGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');

        ctx.beginPath();
        ctx.moveTo(-plumeW, 28);
        ctx.quadraticCurveTo(0, 28 + plumeLen * 1.15, plumeW, 28);
        ctx.closePath();
        ctx.fillStyle = plumeGrad;
        ctx.fill();

        // Shock diamonds / bright core
        ctx.beginPath();
        ctx.moveTo(-plumeW * 0.45, 28);
        ctx.lineTo(0, 28 + plumeLen * 0.45);
        ctx.lineTo(plumeW * 0.45, 28);
        ctx.closePath();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
        ctx.fill();
      }

      // Nozzle bell
      const bellGrad = ctx.createLinearGradient(-14, 0, 14, 0);
      bellGrad.addColorStop(0, '#334155');
      bellGrad.addColorStop(0.4, '#94a3b8');
      bellGrad.addColorStop(1, '#1e293b');

      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.quadraticCurveTo(13, 14, 16, 28);
      ctx.lineTo(-16, 28);
      ctx.quadraticCurveTo(-13, 14, -8, 0);
      ctx.closePath();
      ctx.fillStyle = bellGrad;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Cooling ribs
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1;
      for (const ry of [10, 17, 23]) {
        ctx.beginPath();
        ctx.moveTo(-12, ry);
        ctx.lineTo(12, ry);
        ctx.stroke();
      }

      ctx.restore();
      break;
    }

    case 'srb': {
      // Nosecone
      ctx.beginPath();
      ctx.moveTo(-hw, -hh + 14);
      ctx.lineTo(0, -hh);
      ctx.lineTo(hw, -hh + 14);
      ctx.closePath();
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Main body
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.4, '#f8fafc');
      grad.addColorStop(1, '#64748b');
      ctx.fillStyle = grad;
      ctx.fillRect(-hw, -hh + 14, w, h - 22);

      // Red/black SRB bands
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-hw, -hh + 16, w, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-hw, hh - 14, w, 4);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-hw, -hh + 14, w, h - 22);

      // Exhaust plume if firing
      if (opts.isFiring) {
        const flicker = 0.9 + 0.2 * Math.sin(time * 75);
        const plumeLen = 68 * flicker;
        const plumeGrad = ctx.createLinearGradient(0, hh, 0, hh + plumeLen);
        plumeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
        plumeGrad.addColorStop(0.25, 'rgba(253, 224, 71, 0.95)');
        plumeGrad.addColorStop(0.7, 'rgba(249, 115, 22, 0.7)');
        plumeGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.beginPath();
        ctx.moveTo(-9, hh);
        ctx.quadraticCurveTo(0, hh + plumeLen * 1.1, 9, hh);
        ctx.closePath();
        ctx.fillStyle = plumeGrad;
        ctx.fill();
      }

      // Nozzle
      ctx.beginPath();
      ctx.moveTo(-6, hh - 8);
      ctx.lineTo(6, hh - 8);
      ctx.lineTo(9, hh);
      ctx.lineTo(-9, hh);
      ctx.closePath();
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      break;
    }

    case 'decoupler': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw, -hh, w, h);

      // Yellow/black hazard chevrons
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
  }

  // Selection / hover highlight
  if (opts.selected || opts.hovered) {
    ctx.strokeStyle = opts.selected ? '#38bdf8' : 'rgba(56, 189, 248, 0.6)';
    ctx.lineWidth = opts.selected ? 2 : 1.5;
    ctx.setLineDash(opts.selected ? [] : [4, 3]);
    ctx.strokeRect(-hw - 2, -hh - 2, w + 4, h + 4);
  }

  ctx.restore();
}

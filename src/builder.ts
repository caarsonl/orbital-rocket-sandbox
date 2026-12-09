import {
  PARTS_CATALOG,
  PART_ORDER,
  PartType,
  PlacedPart,
  VAB_GRID_PX,
  createPartInstance,
  createPresetTwoStageRocket,
  drawPart
} from './parts';
import { G0, getConnectedParts } from './physics';

export interface VabStats {
  totalMassKg: number;
  stage1Twr: number;
  totalDeltaV: number;
  hasCapsule: boolean;
  partCount: number;
}

export class VabEditor {
  public parts: PlacedPart[] = [];
  public selectedPartId: string | null = null;
  public hoveredPartId: string | null = null;

  private activeDragType: PartType | null = null;
  private draggingExistingId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private ghostX = 0;
  private ghostY = 0;
  private isPointerOverCanvas = false;

  private onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
    this.parts = createPresetTwoStageRocket();
  }

  public loadPresetTwoStage(): void {
    this.parts = createPresetTwoStageRocket();
    this.selectedPartId = null;
    this.onChange();
  }

  public clear(): void {
    this.parts = [createPartInstance('capsule', 0, 100, 0)];
    this.selectedPartId = null;
    this.onChange();
  }

  public startPaletteDrag(type: PartType): void {
    this.activeDragType = type;
    this.draggingExistingId = null;
  }

  public cancelDrag(): void {
    this.activeDragType = null;
    this.draggingExistingId = null;
  }

  public isDragging(): boolean {
    return this.activeDragType !== null || this.draggingExistingId !== null;
  }

  private snapPosition(
    type: PartType,
    rawX: number,
    rawY: number,
    ignoreId?: string
  ): { x: number; y: number } {
    const def = PARTS_CATALOG[type];
    let bestX = Math.round(rawX / VAB_GRID_PX) * VAB_GRID_PX;
    let bestY = Math.round(rawY / VAB_GRID_PX) * VAB_GRID_PX;
    let bestDist = 22; // node snap radius in px

    // Snap to attachment nodes of existing parts
    for (const existing of this.parts) {
      if (existing.id === ignoreId) continue;
      const exDef = PARTS_CATALOG[existing.type];

      for (const exNode of exDef.nodes) {
        const exWx = existing.x + exNode.x;
        const exWy = existing.y + exNode.y;

        for (const myNode of def.nodes) {
          // Check compatible directions
          const compatible =
            (exNode.dir === 'bottom' && myNode.dir === 'top') ||
            (exNode.dir === 'top' && myNode.dir === 'bottom') ||
            (exNode.dir === 'left' && myNode.dir === 'right') ||
            (exNode.dir === 'right' && myNode.dir === 'left');

          if (!compatible) continue;

          const candX = exWx - myNode.x;
          const candY = exWy - myNode.y;
          const dist = Math.hypot(rawX - candX, rawY - candY);
          if (dist < bestDist) {
            bestDist = dist;
            bestX = candX;
            bestY = candY;
          }
        }
      }
    }

    // Symmetry magnet near X = 0
    if (Math.abs(bestX) < 12) {
      bestX = 0;
    }

    return { x: bestX, y: bestY };
  }

  public screenToVab(
    sx: number,
    sy: number,
    canvasW: number,
    canvasH: number
  ): { vx: number; vy: number } {
    // VAB center (0, 0) is at canvas center, +Y is UP
    return {
      vx: sx - canvasW / 2,
      vy: canvasH / 2 - sy
    };
  }

  public vabToScreen(
    vx: number,
    vy: number,
    canvasW: number,
    canvasH: number
  ): { sx: number; sy: number } {
    return {
      sx: canvasW / 2 + vx,
      sy: canvasH / 2 - vy
    };
  }

  public findPartAt(vx: number, vy: number): PlacedPart | null {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      const def = PARTS_CATALOG[p.type];
      if (
        Math.abs(vx - p.x) <= def.width / 2 &&
        Math.abs(vy - p.y) <= def.height / 2
      ) {
        return p;
      }
    }
    return null;
  }

  public onPointerDown(
    sx: number,
    sy: number,
    button: number,
    canvasW: number,
    canvasH: number
  ): void {
    const { vx, vy } = this.screenToVab(sx, sy, canvasW, canvasH);
    const hit = this.findPartAt(vx, vy);

    if (button === 2) {
      // Right click deletes part (except last capsule)
      if (hit) {
        this.deletePart(hit.id);
      }
      return;
    }

    if (this.activeDragType) {
      const snapped = this.snapPosition(this.activeDragType, vx, vy);
      const newPart = createPartInstance(this.activeDragType, snapped.x, snapped.y);
      this.parts.push(newPart);
      this.selectedPartId = newPart.id;
      this.activeDragType = null;
      this.onChange();
      return;
    }

    if (hit) {
      this.selectedPartId = hit.id;
      this.draggingExistingId = hit.id;
      this.dragOffsetX = hit.x - vx;
      this.dragOffsetY = hit.y - vy;
      this.ghostX = hit.x;
      this.ghostY = hit.y;
    } else {
      this.selectedPartId = null;
    }
    this.onChange();
  }

  public onPointerMove(
    sx: number,
    sy: number,
    canvasW: number,
    canvasH: number
  ): void {
    this.isPointerOverCanvas = true;
    const { vx, vy } = this.screenToVab(sx, sy, canvasW, canvasH);

    if (this.activeDragType) {
      const snapped = this.snapPosition(this.activeDragType, vx, vy);
      this.ghostX = snapped.x;
      this.ghostY = snapped.y;
      return;
    }

    if (this.draggingExistingId) {
      const part = this.parts.find((p) => p.id === this.draggingExistingId);
      if (part) {
        const snapped = this.snapPosition(
          part.type,
          vx + this.dragOffsetX,
          vy + this.dragOffsetY,
          part.id
        );
        part.x = snapped.x;
        part.y = snapped.y;
        this.ghostX = snapped.x;
        this.ghostY = snapped.y;
      }
      return;
    }

    const hit = this.findPartAt(vx, vy);
    this.hoveredPartId = hit ? hit.id : null;
  }

  public onPointerUp(
    sx: number,
    sy: number,
    canvasW: number,
    canvasH: number
  ): void {
    if (this.activeDragType) {
      const { vx, vy } = this.screenToVab(sx, sy, canvasW, canvasH);
      const snapped = this.snapPosition(this.activeDragType, vx, vy);
      const newPart = createPartInstance(this.activeDragType, snapped.x, snapped.y);
      this.parts.push(newPart);
      this.selectedPartId = newPart.id;
      this.activeDragType = null;
      this.onChange();
      return;
    }

    if (this.draggingExistingId) {
      this.draggingExistingId = null;
      this.onChange();
    }
  }

  public onPointerLeave(): void {
    this.isPointerOverCanvas = false;
    this.hoveredPartId = null;
  }

  public deletePart(id: string): void {
    const idx = this.parts.findIndex((p) => p.id === id);
    if (idx === -1) return;
    this.parts.splice(idx, 1);
    if (this.selectedPartId === id) this.selectedPartId = null;
    this.onChange();
  }

  public deleteSelected(): void {
    if (this.selectedPartId) {
      this.deletePart(this.selectedPartId);
    }
  }

  public setPartStage(partId: string, stage: number): void {
    const p = this.parts.find((pt) => pt.id === partId);
    if (!p) return;
    p.stage = Math.max(1, Math.min(9, stage));
    this.onChange();
  }

  public computeStats(): VabStats {
    let totalMassKg = 0;
    let hasCapsule = false;

    for (const p of this.parts) {
      const def = PARTS_CATALOG[p.type];
      totalMassKg += def.dryMass + def.fuelCapacity;
      if (p.type === 'capsule') hasCapsule = true;
    }

    // Stage 1 Thrust
    let stage1Thrust = 0;
    for (const p of this.parts) {
      if (p.stage === 1) {
        stage1Thrust += PARTS_CATALOG[p.type].thrust;
      }
    }
    const stage1Twr = totalMassKg > 0 ? stage1Thrust / (totalMassKg * G0) : 0;

    // Approximate stage-by-stage Delta-V
    const maxStage = this.parts.reduce((m, p) => Math.max(m, p.stage), 0);
    let totalDeltaV = 0;

    // Simulate stage-by-stage mass & fuel consumption from Stage 1 up
    let simParts = this.parts.map((p) => ({
      ...p,
      fuel: PARTS_CATALOG[p.type].fuelCapacity
    }));

    for (let st = 1; st <= maxStage; st++) {
      // 1. Check if decouplers fire in this stage (drop detached lower parts)
      const decouplers = simParts.filter((p) => p.type === 'decoupler' && p.stage === st);
      if (decouplers.length > 0) {
        const decIds = new Set(decouplers.map((d) => d.id));
        const rem = simParts.filter((p) => !decIds.has(p.id));
        const cap = rem.find((p) => p.type === 'capsule') ?? rem[0];
        if (cap) {
          simParts = getConnectedParts(rem, cap, true);
        }
      }

      // 2. Compute thrust & fuel burned in this stage
      const engines = simParts.filter(
        (p) => p.stage === st && (p.type === 'engine_liq' || p.type === 'srb')
      );
      if (engines.length === 0) continue;

      let stageThrust = 0;
      let weightedInvIsp = 0;
      let stageFuel = 0;
      const countedTanks = new Set<string>();

      for (const eng of engines) {
        const def = PARTS_CATALOG[eng.type];
        stageThrust += def.thrust;
        weightedInvIsp += def.thrust / def.isp;

        if (eng.type === 'srb') {
          if (!countedTanks.has(eng.id)) {
            countedTanks.add(eng.id);
            stageFuel += eng.fuel;
            eng.fuel = 0;
          }
        } else {
          const connected = getConnectedParts(simParts, eng, false);
          for (const c of connected) {
            if ((c.type === 'tank_sm' || c.type === 'tank_lg') && !countedTanks.has(c.id)) {
              countedTanks.add(c.id);
              stageFuel += c.fuel;
              c.fuel = 0;
            }
          }
        }
      }

      if (stageThrust > 0 && stageFuel > 0) {
        const effIsp = stageThrust / weightedInvIsp;
        const mEnd = simParts.reduce((s, p) => s + PARTS_CATALOG[p.type].dryMass + p.fuel, 0);
        const mStart = mEnd + stageFuel;
        if (mEnd > 0 && mStart > mEnd) {
          totalDeltaV += effIsp * G0 * Math.log(mStart / mEnd);
        }
      }
    }

    return {
      totalMassKg,
      stage1Twr,
      totalDeltaV,
      hasCapsule,
      partCount: this.parts.length
    };
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0b1120');
    bg.addColorStop(1, '#111827');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;

    // 20px Snap Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const startX = ((cx % VAB_GRID_PX) + VAB_GRID_PX) % VAB_GRID_PX;
    const startY = ((cy % VAB_GRID_PX) + VAB_GRID_PX) % VAB_GRID_PX;

    ctx.beginPath();
    for (let x = startX; x < width; x += VAB_GRID_PX) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = startY; y < height; y += VAB_GRID_PX) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Vertical Symmetry Guide Line
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Floor reference line
    const floorY = cy + 160;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 180, floorY);
    ctx.lineTo(cx + 180, floorY);
    ctx.stroke();

    // Draw placed parts
    for (const p of this.parts) {
      const def = PARTS_CATALOG[p.type];
      const { sx, sy } = this.vabToScreen(p.x, p.y, width, height);
      ctx.save();
      ctx.translate(sx, sy);
      drawPart(ctx, def, {
        selected: p.id === this.selectedPartId,
        hovered: p.id === this.hoveredPartId,
        fuelRatio: def.fuelCapacity > 0 ? 1 : undefined
      });
      ctx.restore();
    }

    // Draw ghost part when dragging from palette
    if (this.activeDragType && this.isPointerOverCanvas) {
      const def = PARTS_CATALOG[this.activeDragType];
      const { sx, sy } = this.vabToScreen(this.ghostX, this.ghostY, width, height);
      ctx.save();
      ctx.translate(sx, sy);
      drawPart(ctx, def, { ghost: true });
      ctx.restore();
    }
  }
}

export function renderPaletteThumbnails(container: HTMLElement, onSelect: (type: PartType) => void): void {
  container.innerHTML = '';
  for (const type of PART_ORDER) {
    const def = PARTS_CATALOG[type];
    const card = document.createElement('div');
    card.className = 'part-card';
    card.dataset.partType = type;
    card.draggable = true;

    const canvas = document.createElement('canvas');
    canvas.width = 56;
    canvas.height = 56;
    const cctx = canvas.getContext('2d');
    if (cctx) {
      cctx.save();
      cctx.translate(28, 28);
      const scale = Math.min(44 / def.width, 44 / def.height, 1);
      cctx.scale(scale, scale);
      drawPart(cctx, def);
      cctx.restore();
    }

    const info = document.createElement('div');
    info.className = 'part-info';
    const statsLine =
      def.thrust > 0
        ? `${(def.thrust / 1000).toFixed(0)}kN · Isp ${def.isp}s`
        : def.fuelCapacity > 0
          ? `Fuel ${(def.fuelCapacity / 1000).toFixed(1)}t`
          : `Dry ${(def.dryMass / 1000).toFixed(1)}t`;

    info.innerHTML = `
      <div class="part-name">${def.name}</div>
      <div class="part-meta">${statsLine}</div>
    `;

    card.appendChild(canvas);
    card.appendChild(info);

    const selectCard = () => {
      for (const el of Array.from(container.querySelectorAll('.part-card'))) {
        el.classList.remove('active-drag');
      }
      card.classList.add('active-drag');
      onSelect(type);
    };

    card.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selectCard();
    });
    card.addEventListener('click', (e) => {
      e.preventDefault();
      selectCard();
    });
    card.addEventListener('dragstart', (e) => {
      e.preventDefault();
      selectCard();
    });

    container.appendChild(card);
  }
}

import {
  PARTS_CATALOG,
  PART_ORDER,
  PRESET_FLEET,
  PartCategory,
  PartType,
  PlacedPart,
  VAB_GRID_PX,
  createPartInstance,
  createPresetTwoStageRocket,
  drawPart
} from './parts';
import { G0, computeMassProperties, getConnectedParts } from './physics';

export interface StageStat {
  stage: number;
  deltaV: number;
  burnTime: number;
  twr: number;
}

export interface VabStats {
  totalMassKg: number;
  stage1Twr: number;
  totalDeltaV: number;
  hasCommand: boolean;
  partCount: number;
  stages: Record<number, StageStat>;
}

export interface SavedBlueprint {
  name: string;
  savedAt: number;
  parts: PlacedPart[];
}

const BLUEPRINT_STORAGE_KEY = 'orbital_sandbox_blueprints_v2';

export class VabEditor {
  public parts: PlacedPart[] = [];
  public selectedPartId: string | null = null;
  public hoveredPartId: string | null = null;
  public activeDragType: PartType | null = null;

  // VAB View Transform
  public zoom = 1.0;
  public panX = 0; // in VAB px
  public panY = 0; // in VAB px

  // VAB Tools
  public symmetry: 1 | 2 = 1;
  public subAssemblyDrag = true;
  public showOverlays = true;

  private draggingGroupIds: string[] = [];
  private draggingBasePositions = new Map<string, { x: number; y: number }>();
  private dragAnchorId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private ghostX = 0;
  private ghostY = 0;
  private isPointerOverCanvas = false;
  private isPanningBg = false;
  private panStartScreenX = 0;
  private panStartScreenY = 0;

  // Undo / Redo
  private undoStack: PlacedPart[][] = [];
  private redoStack: PlacedPart[][] = [];

  private onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
    this.parts = createPresetTwoStageRocket();
  }

  private cloneParts(list: PlacedPart[]): PlacedPart[] {
    return list.map((p) => ({ ...p }));
  }

  private pushUndo(): void {
    this.undoStack.push(this.cloneParts(this.parts));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.cloneParts(this.parts));
    this.parts = prev;
    this.selectedPartId = null;
    this.onChange();
  }

  public redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.cloneParts(this.parts));
    this.parts = next;
    this.selectedPartId = null;
    this.onChange();
  }

  public loadPreset(presetId: string): void {
    const preset = PRESET_FLEET.find((p) => p.id === presetId) ?? PRESET_FLEET[0];
    this.pushUndo();
    this.parts = preset.build();
    this.selectedPartId = null;
    this.activeDragType = null;
    this.onChange();
  }

  public loadPresetTwoStage(): void {
    this.loadPreset('two_stage');
  }

  public clear(): void {
    this.pushUndo();
    this.parts = [createPartInstance('capsule', 0, 100, 0)];
    this.selectedPartId = null;
    this.activeDragType = null;
    this.onChange();
  }

  public fitToRocket(canvasW: number, canvasH: number): void {
    if (this.parts.length === 0) {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of this.parts) {
      const d = PARTS_CATALOG[p.type];
      minX = Math.min(minX, p.x - d.width / 2);
      maxX = Math.max(maxX, p.x + d.width / 2);
      minY = Math.min(minY, p.y - d.height / 2);
      maxY = Math.max(maxY, p.y + d.height / 2);
    }
    const rocketW = Math.max(120, maxX - minX + 100);
    const rocketH = Math.max(180, maxY - minY + 120);
    const fitZ = Math.min((canvasW * 0.8) / rocketW, (canvasH * 0.8) / rocketH, 1.35);
    this.zoom = Math.max(0.45, Math.min(2.2, fitZ));
    this.panX = (minX + maxX) / 2;
    this.panY = (minY + maxY) / 2;
  }

  public zoomBy(factor: number): void {
    this.zoom = Math.max(0.4, Math.min(2.6, this.zoom * factor));
  }

  public startPaletteDrag(type: PartType): void {
    this.activeDragType = type;
    this.dragAnchorId = null;
    this.draggingGroupIds = [];
  }

  public cancelDrag(): void {
    this.activeDragType = null;
    this.dragAnchorId = null;
    this.draggingGroupIds = [];
    this.isPanningBg = false;
  }

  public screenToVab(
    sx: number,
    sy: number,
    canvasW: number,
    canvasH: number
  ): { vx: number; vy: number } {
    return {
      vx: (sx - canvasW / 2) / this.zoom + this.panX,
      vy: (canvasH / 2 - sy) / this.zoom + this.panY
    };
  }

  public vabToScreen(
    vx: number,
    vy: number,
    canvasW: number,
    canvasH: number
  ): { sx: number; sy: number } {
    return {
      sx: canvasW / 2 + (vx - this.panX) * this.zoom,
      sy: canvasH / 2 - (vy - this.panY) * this.zoom
    };
  }

  private snapPosition(
    type: PartType,
    rawX: number,
    rawY: number,
    ignoreIds?: Set<string>
  ): { x: number; y: number } {
    const def = PARTS_CATALOG[type];
    let bestX = Math.round(rawX / (VAB_GRID_PX / 2)) * (VAB_GRID_PX / 2);
    let bestY = Math.round(rawY / (VAB_GRID_PX / 2)) * (VAB_GRID_PX / 2);
    let bestDist = 26;

    for (const existing of this.parts) {
      if (ignoreIds && ignoreIds.has(existing.id)) continue;
      const exDef = PARTS_CATALOG[existing.type];

      for (const exNode of exDef.nodes) {
        const exWx = existing.x + exNode.x;
        const exWy = existing.y + exNode.y;

        for (const myNode of def.nodes) {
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

    if (Math.abs(bestX) < 10) bestX = 0;
    return { x: bestX, y: bestY };
  }

  public findPartAt(vx: number, vy: number): PlacedPart | null {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      const def = PARTS_CATALOG[p.type];
      if (
        Math.abs(vx - p.x) <= def.width / 2 + 4 &&
        Math.abs(vy - p.y) <= def.height / 2 + 4
      ) {
        return p;
      }
    }
    return null;
  }

  private placePartWithSymmetry(type: PartType, vx: number, vy: number): void {
    this.pushUndo();
    const snapped = this.snapPosition(type, vx, vy);
    const newPart = createPartInstance(type, snapped.x, snapped.y);
    this.parts.push(newPart);
    this.selectedPartId = newPart.id;

    if (this.symmetry === 2 && Math.abs(snapped.x) >= 10) {
      const twin = createPartInstance(type, -snapped.x, snapped.y, newPart.stage);
      this.parts.push(twin);
    }

    this.activeDragType = null;
    this.onChange();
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
      if (hit) {
        this.deletePart(hit.id);
      } else {
        this.isPanningBg = true;
        this.panStartScreenX = sx;
        this.panStartScreenY = sy;
      }
      return;
    }

    if (this.activeDragType) {
      this.placePartWithSymmetry(this.activeDragType, vx, vy);
      return;
    }

    if (hit) {
      this.pushUndo();
      this.selectedPartId = hit.id;
      this.dragAnchorId = hit.id;
      this.dragOffsetX = hit.x - vx;
      this.dragOffsetY = hit.y - vy;
      this.ghostX = hit.x;
      this.ghostY = hit.y;

      // Sub-assembly selection: move hit + connected parts below it (unless hit is the top command root)
      if (this.subAssemblyDrag && !PARTS_CATALOG[hit.type].isCommand) {
        const connected = getConnectedParts(this.parts, hit, true);
        const sub = connected.filter((c) => c.id === hit.id || c.y < hit.y - 2);
        // Only treat as sub-assembly if it doesn't drag the command pod along
        const hasCmd = sub.some((c) => PARTS_CATALOG[c.type].isCommand);
        const group = hasCmd ? [hit] : sub;
        this.draggingGroupIds = group.map((g) => g.id);
      } else {
        this.draggingGroupIds = [hit.id];
      }

      this.draggingBasePositions.clear();
      for (const id of this.draggingGroupIds) {
        const pt = this.parts.find((p) => p.id === id);
        if (pt) this.draggingBasePositions.set(id, { x: pt.x, y: pt.y });
      }
      this.onChange();
    } else {
      this.selectedPartId = null;
      this.isPanningBg = true;
      this.panStartScreenX = sx;
      this.panStartScreenY = sy;
      this.onChange();
    }
  }

  public onPointerMove(
    sx: number,
    sy: number,
    canvasW: number,
    canvasH: number
  ): void {
    this.isPointerOverCanvas = true;
    const { vx, vy } = this.screenToVab(sx, sy, canvasW, canvasH);

    if (this.isPanningBg) {
      const dx = sx - this.panStartScreenX;
      const dy = sy - this.panStartScreenY;
      this.panStartScreenX = sx;
      this.panStartScreenY = sy;
      this.panX -= dx / this.zoom;
      this.panY += dy / this.zoom;
      return;
    }

    if (this.activeDragType) {
      const snapped = this.snapPosition(this.activeDragType, vx, vy);
      this.ghostX = snapped.x;
      this.ghostY = snapped.y;
      return;
    }

    if (this.dragAnchorId) {
      const anchor = this.parts.find((p) => p.id === this.dragAnchorId);
      const anchorBase = this.draggingBasePositions.get(this.dragAnchorId);
      if (anchor && anchorBase) {
        const ignoreSet = new Set(this.draggingGroupIds);
        const snapped = this.snapPosition(
          anchor.type,
          vx + this.dragOffsetX,
          vy + this.dragOffsetY,
          ignoreSet
        );
        const deltaX = snapped.x - anchorBase.x;
        const deltaY = snapped.y - anchorBase.y;

        for (const id of this.draggingGroupIds) {
          const pt = this.parts.find((p) => p.id === id);
          const base = this.draggingBasePositions.get(id);
          if (pt && base) {
            pt.x = base.x + deltaX;
            pt.y = base.y + deltaY;
          }
        }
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
    if (this.isPanningBg) {
      this.isPanningBg = false;
      return;
    }

    if (this.activeDragType) {
      const { vx, vy } = this.screenToVab(sx, sy, canvasW, canvasH);
      this.placePartWithSymmetry(this.activeDragType, vx, vy);
      return;
    }

    if (this.dragAnchorId) {
      this.dragAnchorId = null;
      this.draggingGroupIds = [];
      this.draggingBasePositions.clear();
      this.onChange();
    }
  }

  public onPointerLeave(): void {
    this.isPointerOverCanvas = false;
    this.hoveredPartId = null;
    this.isPanningBg = false;
  }

  public getSelectedPart(): PlacedPart | null {
    if (!this.selectedPartId) return null;
    return this.parts.find((p) => p.id === this.selectedPartId) ?? null;
  }

  public deletePart(id: string): void {
    const part = this.parts.find((p) => p.id === id);
    if (!part) return;
    this.pushUndo();

    const toDelete = new Set<string>([id]);
    if (this.symmetry === 2 && Math.abs(part.x) >= 10) {
      const twin = this.parts.find(
        (p) =>
          p.id !== id &&
          p.type === part.type &&
          Math.abs(p.x + part.x) < 2 &&
          Math.abs(p.y - part.y) < 2
      );
      if (twin) toDelete.add(twin.id);
    }

    this.parts = this.parts.filter((p) => !toDelete.has(p.id));
    if (this.selectedPartId && toDelete.has(this.selectedPartId)) {
      this.selectedPartId = null;
    }
    this.onChange();
  }

  public deleteSelected(): void {
    if (this.selectedPartId) this.deletePart(this.selectedPartId);
  }

  public duplicateSelected(): void {
    const sel = this.getSelectedPart();
    if (!sel) return;
    this.pushUndo();
    const def = PARTS_CATALOG[sel.type];
    const copy = createPartInstance(sel.type, sel.x, sel.y - def.height, sel.stage);
    this.parts.push(copy);
    this.selectedPartId = copy.id;
    if (this.symmetry === 2 && Math.abs(copy.x) >= 10) {
      const twin = createPartInstance(sel.type, -copy.x, copy.y, sel.stage);
      this.parts.push(twin);
    }
    this.onChange();
  }

  public setPartStage(partId: string, stage: number): void {
    const p = this.parts.find((pt) => pt.id === partId);
    if (!p) return;
    this.pushUndo();
    const clamped = Math.max(1, Math.min(9, stage));
    p.stage = clamped;
    this.onChange();
  }

  public computeStats(): VabStats {
    let totalMassKg = 0;
    let hasCommand = false;

    for (const p of this.parts) {
      const def = PARTS_CATALOG[p.type];
      totalMassKg += def.dryMass + def.fuelCapacity;
      if (def.isCommand) hasCommand = true;
    }

    let stage1Thrust = 0;
    for (const p of this.parts) {
      if (p.stage === 1) stage1Thrust += PARTS_CATALOG[p.type].thrust;
    }
    const stage1Twr = totalMassKg > 0 ? stage1Thrust / (totalMassKg * G0) : 0;

    const maxStage = this.parts.reduce((m, p) => Math.max(m, p.stage), 0);
    let totalDeltaV = 0;
    const stages: Record<number, StageStat> = {};

    let simParts = this.parts.map((p) => ({
      ...p,
      fuel: PARTS_CATALOG[p.type].fuelCapacity
    }));

    for (let st = 1; st <= maxStage; st++) {
      const decouplers = simParts.filter(
        (p) => PARTS_CATALOG[p.type].isDecoupler && p.stage === st
      );
      if (decouplers.length > 0) {
        const decIds = new Set(decouplers.map((d) => d.id));
        const rem = simParts.filter((p) => !decIds.has(p.id));
        const cmd = rem.find((p) => PARTS_CATALOG[p.type].isCommand) ?? rem[0];
        if (cmd) simParts = getConnectedParts(rem, cmd, true);
      }

      const engines = simParts.filter(
        (p) => p.stage === st && PARTS_CATALOG[p.type].isEngine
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

        if (def.isSolid) {
          if (!countedTanks.has(eng.id)) {
            countedTanks.add(eng.id);
            stageFuel += eng.fuel;
            eng.fuel = 0;
          }
        } else {
          const connected = getConnectedParts(simParts, eng, false);
          for (const c of connected) {
            if (PARTS_CATALOG[c.type].isFuelTank && !countedTanks.has(c.id)) {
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
        const mdot = stageThrust / (effIsp * G0);
        const burnTime = mdot > 0 ? stageFuel / mdot : 0;
        const twr = mStart > 0 ? stageThrust / (mStart * G0) : 0;
        const dv = mEnd > 0 && mStart > mEnd ? effIsp * G0 * Math.log(mStart / mEnd) : 0;
        totalDeltaV += dv;
        stages[st] = { stage: st, deltaV: dv, burnTime, twr };
      }
    }

    return {
      totalMassKg,
      stage1Twr,
      totalDeltaV,
      hasCommand,
      partCount: this.parts.length,
      stages
    };
  }

  public listBlueprints(): SavedBlueprint[] {
    try {
      const raw = localStorage.getItem(BLUEPRINT_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SavedBlueprint[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public saveBlueprint(name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    const all = this.listBlueprints().filter((b) => b.name !== trimmed);
    all.unshift({
      name: trimmed,
      savedAt: Date.now(),
      parts: this.cloneParts(this.parts)
    });
    try {
      localStorage.setItem(BLUEPRINT_STORAGE_KEY, JSON.stringify(all.slice(0, 20)));
    } catch {}
  }

  public loadBlueprint(name: string): boolean {
    const bp = this.listBlueprints().find((b) => b.name === name);
    if (!bp) return false;
    this.pushUndo();
    this.parts = this.cloneParts(bp.parts);
    this.selectedPartId = null;
    this.onChange();
    return true;
  }

  public deleteBlueprint(name: string): void {
    const all = this.listBlueprints().filter((b) => b.name !== name);
    try {
      localStorage.setItem(BLUEPRINT_STORAGE_KEY, JSON.stringify(all));
    } catch {}
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#070d1c');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const gridStep = VAB_GRID_PX * this.zoom;
    const origin = this.vabToScreen(0, 0, width, height);

    if (gridStep >= 6) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const startX = ((origin.sx % gridStep) + gridStep) % gridStep;
      const startY = ((origin.sy % gridStep) + gridStep) % gridStep;
      ctx.beginPath();
      for (let x = startX; x < width; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = startY; y < height; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }

    // Symmetry Guide Line
    ctx.strokeStyle =
      this.symmetry === 2
        ? 'rgba(56, 189, 248, 0.55)'
        : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = this.symmetry === 2 ? 2 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(origin.sx, 0);
    ctx.lineTo(origin.sx, height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Floor reference line
    const floor = this.vabToScreen(0, -240, width, height);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(origin.sx - 200 * this.zoom, floor.sy);
    ctx.lineTo(origin.sx + 200 * this.zoom, floor.sy);
    ctx.stroke();

    // Draw placed parts
    for (const p of this.parts) {
      const def = PARTS_CATALOG[p.type];
      const sp = this.vabToScreen(p.x, p.y, width, height);
      ctx.save();
      ctx.translate(sp.sx, sp.sy);
      ctx.scale(this.zoom, this.zoom);
      drawPart(ctx, def, {
        selected: p.id === this.selectedPartId,
        hovered: p.id === this.hoveredPartId,
        fuelRatio: def.fuelCapacity > 0 ? 1 : undefined,
        partX: p.x
      });
      ctx.restore();
    }

    // Draw ghost preview (with mirror ghost if 2x symmetry)
    if (this.activeDragType && this.isPointerOverCanvas) {
      const def = PARTS_CATALOG[this.activeDragType];
      const positions =
        this.symmetry === 2 && Math.abs(this.ghostX) >= 10
          ? [
              { x: this.ghostX, y: this.ghostY },
              { x: -this.ghostX, y: this.ghostY }
            ]
          : [{ x: this.ghostX, y: this.ghostY }];

      for (const pos of positions) {
        const sp = this.vabToScreen(pos.x, pos.y, width, height);
        ctx.save();
        ctx.translate(sp.sx, sp.sy);
        ctx.scale(this.zoom, this.zoom);
        drawPart(ctx, def, { ghost: true, partX: pos.x });
        ctx.restore();
      }
    }

    // Center of Mass & Center of Thrust Overlays
    if (this.showOverlays && this.parts.length > 0) {
      const fullParts = this.parts.map((p) => ({
        ...p,
        fuel: PARTS_CATALOG[p.type].fuelCapacity
      }));
      const props = computeMassProperties(fullParts);
      const comPt = this.vabToScreen(props.comPxX, props.comPxY, width, height);

      // CoM Marker (classic black/yellow quadrant circle)
      ctx.save();
      ctx.translate(comPt.sx, comPt.sy);
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 8, 0, Math.PI / 2);
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 8, Math.PI, Math.PI * 1.5);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillStyle = '#facc15';
      ctx.fillText('CoM', 11, 3);
      ctx.restore();

      // CoT Marker (Stage 1 engines)
      let thrustSum = 0;
      let cotX = 0;
      let cotY = 0;
      for (const p of this.parts) {
        const def = PARTS_CATALOG[p.type];
        if (def.isEngine && p.stage === 1) {
          thrustSum += def.thrust;
          cotX += p.x * def.thrust;
          cotY += p.y * def.thrust;
        }
      }
      if (thrustSum > 0) {
        const cotPt = this.vabToScreen(cotX / thrustSum, cotY / thrustSum, width, height);
        ctx.save();
        ctx.translate(cotPt.sx, cotPt.sy);
        ctx.strokeStyle = '#e879f9';
        ctx.fillStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.stroke();
        // Upward thrust vector arrow
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(0, -28);
        ctx.moveTo(-5, -22);
        ctx.lineTo(0, -28);
        ctx.lineTo(5, -22);
        ctx.stroke();
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.fillText('CoT', 10, 3);
        ctx.restore();
      }
    }
  }
}

export function renderPaletteThumbnails(
  container: HTMLElement,
  category: PartCategory,
  activeType: PartType | null,
  onSelect: (type: PartType) => void
): void {
  container.innerHTML = '';
  const filtered = PART_ORDER.filter((t) => PARTS_CATALOG[t].category === category);

  for (const type of filtered) {
    const def = PARTS_CATALOG[type];
    const card = document.createElement('div');
    card.className = 'part-card' + (activeType === type ? ' active-drag' : '');
    card.dataset.partType = type;
    card.title = def.description;

    const canvas = document.createElement('canvas');
    canvas.width = 50;
    canvas.height = 50;
    const cctx = canvas.getContext('2d');
    if (cctx) {
      cctx.save();
      cctx.translate(25, 25);
      const scale = Math.min(38 / def.width, 38 / def.height, 0.95);
      cctx.scale(scale, scale);
      drawPart(cctx, def);
      cctx.restore();
    }

    const info = document.createElement('div');
    info.className = 'part-info';
    const statsLine =
      def.thrust > 0
        ? `${(def.thrust / 1000).toFixed(0)}kN · ${def.isp}s`
        : def.fuelCapacity > 0
          ? `Fuel ${(def.fuelCapacity / 1000).toFixed(1)}t`
          : def.reactionTorque > 0
            ? `${(def.reactionTorque / 1000).toFixed(0)}kN·m`
            : `Dry ${(def.dryMass / 1000).toFixed(2)}t`;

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

    container.appendChild(card);
  }
}

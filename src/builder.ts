import { G0 } from './celestial';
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
import { computeMassProperties, getAttachedRocketParts, getConnectedParts } from './physics';

export interface StageStat {
  stage: number;
  deltaV: number;
  burnTime: number;
  twr: number;
}

export interface VabStats {
  totalMassKg: number;
  totalCost: number;
  stage1Twr: number;
  totalDeltaV: number;
  hasCommand: boolean;
  partCount: number;
  stages: Record<number, StageStat>;
  warnings: string[];
}

export interface SavedBlueprint {
  name: string;
  savedAt: number;
  parts: PlacedPart[];
}

const BLUEPRINT_STORAGE_KEY = 'orbital_sandbox_blueprints_v3';

export class VabEditor {
  public parts: PlacedPart[] = [];
  public selectedPartId: string | null = null;
  public hoveredPartId: string | null = null;
  public activeDragType: PartType | null = null;

  public zoom = 1.0;
  public panX = 0;
  public panY = 0;

  public symmetry: 1 | 2 = 1;
  public subAssemblyDrag = true;
  public showOverlays = true;
  public isDraggingPart = false;
  public isOverTrash = false;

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
    const fitZ = Math.min((canvasW * 0.78) / rocketW, (canvasH * 0.78) / rocketH, 1.35);
    this.zoom = Math.max(0.35, Math.min(2.2, fitZ));
    this.panX = (minX + maxX) / 2;
    this.panY = (minY + maxY) / 2;
  }

  public zoomBy(factor: number): void {
    this.zoom = Math.max(0.35, Math.min(2.6, this.zoom * factor));
  }

  public startPaletteDrag(type: PartType): void {
    this.activeDragType = type;
    this.dragAnchorId = null;
    this.draggingGroupIds = [];
    this.isDraggingPart = false;
  }

  public cancelDrag(): void {
    this.activeDragType = null;
    this.dragAnchorId = null;
    this.draggingGroupIds = [];
    this.isPanningBg = false;
    this.isDraggingPart = false;
    this.isOverTrash = false;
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

  private checkTrashZone(sx: number, sy: number, canvasW: number, canvasH: number): boolean {
    return sx > canvasW - 76 && sy > canvasH - 76;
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
      this.isDraggingPart = true;
      this.dragOffsetX = hit.x - vx;
      this.dragOffsetY = hit.y - vy;
      this.ghostX = hit.x;
      this.ghostY = hit.y;

      if (this.subAssemblyDrag && !PARTS_CATALOG[hit.type].isCommand) {
        const connected = getConnectedParts(this.parts, hit, true);
        const sub = connected.filter((c) => c.id === hit.id || c.y < hit.y - 2);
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
      this.isOverTrash = this.checkTrashZone(sx, sy, canvasW, canvasH);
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
      const droppedInTrash = this.checkTrashZone(sx, sy, canvasW, canvasH);
      const dropIds = new Set(this.draggingGroupIds);
      this.dragAnchorId = null;
      this.draggingGroupIds = [];
      this.draggingBasePositions.clear();
      this.isDraggingPart = false;
      this.isOverTrash = false;

      if (droppedInTrash) {
        this.parts = this.parts.filter((p) => !dropIds.has(p.id));
        if (this.selectedPartId && dropIds.has(this.selectedPartId)) {
          this.selectedPartId = null;
        }
      }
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

  public rotateSelected(): void {
    const sel = this.getSelectedPart();
    if (!sel) return;
    this.pushUndo();
    sel.rotation = ((sel.rotation ?? 0) + 90) % 360;
    this.onChange();
  }

  public setSelectedFuelPercent(pct: number): void {
    const sel = this.getSelectedPart();
    if (!sel) return;
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    sel.fuelPercent = clamped;
    const def = PARTS_CATALOG[sel.type];
    sel.fuel = (def.fuelCapacity * clamped) / 100;
    sel.xenon = ((def.xenonCapacity ?? 0) * clamped) / 100;
    this.onChange();
  }

  public setSelectedThrustLimit(pct: number): void {
    const sel = this.getSelectedPart();
    if (!sel) return;
    sel.thrustLimit = Math.max(10, Math.min(100, Math.round(pct)));
    this.onChange();
  }

  public duplicateSelected(): void {
    const sel = this.getSelectedPart();
    if (!sel) return;
    this.pushUndo();
    const def = PARTS_CATALOG[sel.type];
    const copy = createPartInstance(sel.type, sel.x, sel.y - def.height, sel.stage, sel.rotation ?? 0);
    copy.fuelPercent = sel.fuelPercent ?? 100;
    copy.thrustLimit = sel.thrustLimit ?? 100;
    this.parts.push(copy);
    this.selectedPartId = copy.id;
    if (this.symmetry === 2 && Math.abs(copy.x) >= 10) {
      const twin = createPartInstance(sel.type, -copy.x, copy.y, sel.stage, sel.rotation ?? 0);
      this.parts.push(twin);
    }
    this.onChange();
  }

  public setPartStage(partId: string, stage: number): void {
    const p = this.parts.find((pt) => pt.id === partId);
    if (!p) return;
    this.pushUndo();
    p.stage = Math.max(1, Math.min(9, stage));
    this.onChange();
  }

  public computeStats(): VabStats {
    const { attached, detached } = getAttachedRocketParts(this.parts);
    let totalMassKg = 0;
    let totalCost = 0;
    let hasCommand = false;
    let hasIon = false;
    let hasXenon = false;
    let hasStage1Engine = false;
    let hasStage1Decoupler = false;

    for (const p of attached) {
      const def = PARTS_CATALOG[p.type];
      const pct = (p.fuelPercent ?? 100) / 100;
      totalMassKg += def.dryMass + (def.fuelCapacity + (def.xenonCapacity ?? 0)) * pct;
      totalCost += def.cost;
      if (def.isCommand) hasCommand = true;
      if (def.isIon) hasIon = true;
      if (def.isXenonTank) hasXenon = true;
      if (def.isEngine && p.stage === 1) hasStage1Engine = true;
      if (def.isDecoupler && p.stage === 1) hasStage1Decoupler = true;
    }

    let stage1Thrust = 0;
    for (const p of attached) {
      if (p.stage === 1) {
        const lim = (p.thrustLimit ?? 100) / 100;
        stage1Thrust += PARTS_CATALOG[p.type].thrust * lim;
      }
    }
    const stage1Twr = totalMassKg > 0 ? stage1Thrust / (totalMassKg * G0) : 0;

    const maxStage = attached.reduce((m, p) => Math.max(m, p.stage), 0);
    let totalDeltaV = 0;
    const stages: Record<number, StageStat> = {};

    let simParts: PlacedPart[] = attached.map((p) => {
      const def = PARTS_CATALOG[p.type];
      const pct = (p.fuelPercent ?? 100) / 100;
      return {
        ...p,
        fuel: def.fuelCapacity * pct,
        xenon: (def.xenonCapacity ?? 0) * pct
      };
    });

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
      let stageProp = 0;
      const countedTanks = new Set<string>();

      for (const eng of engines) {
        const def = PARTS_CATALOG[eng.type];
        const lim = (eng.thrustLimit ?? 100) / 100;
        const t = def.thrust * lim;
        stageThrust += t;
        weightedInvIsp += t / def.isp;

        if (def.isSolid) {
          if (!countedTanks.has(eng.id)) {
            countedTanks.add(eng.id);
            stageProp += eng.fuel;
            eng.fuel = 0;
          }
        } else if (def.isIon) {
          const connected = getConnectedParts(simParts, eng, false);
          for (const c of connected) {
            if (PARTS_CATALOG[c.type].isXenonTank && !countedTanks.has(c.id)) {
              countedTanks.add(c.id);
              stageProp += c.xenon ?? 0;
              c.xenon = 0;
            }
          }
        } else {
          const connected = getConnectedParts(simParts, eng, false);
          for (const c of connected) {
            if (PARTS_CATALOG[c.type].isFuelTank && !countedTanks.has(c.id)) {
              countedTanks.add(c.id);
              stageProp += c.fuel;
              c.fuel = 0;
            }
          }
        }
      }

      if (stageThrust > 0 && stageProp > 0) {
        const effIsp = stageThrust / weightedInvIsp;
        const mEnd = simParts.reduce(
          (s, p) => s + PARTS_CATALOG[p.type].dryMass + p.fuel + (p.xenon ?? 0),
          0
        );
        const mStart = mEnd + stageProp;
        const mdot = stageThrust / (effIsp * G0);
        const burnTime = mdot > 0 ? stageProp / mdot : 0;
        const twr = mStart > 0 ? stageThrust / (mStart * G0) : 0;
        const dv = mEnd > 0 && mStart > mEnd ? effIsp * G0 * Math.log(mStart / mEnd) : 0;
        totalDeltaV += dv;
        stages[st] = { stage: st, deltaV: dv, burnTime, twr };
      }
    }

    // Smart Liftoff Pre-Flight Warnings
    const warnings: string[] = [];
    if (detached.length > 0) {
      warnings.push(
        `${detached.length} detached part${detached.length > 1 ? 's' : ''} — attach to rocket or delete (won't launch)`
      );
    }
    if (!hasCommand) warnings.push('Add a Command Capsule or Probe Core');
    if (!hasStage1Engine) warnings.push('Assign at least one Engine to Stage 1');
    else if (stage1Twr < 1.05) warnings.push(`Low Liftoff TWR (${stage1Twr.toFixed(2)} < 1.05)`);
    if (hasStage1Decoupler) warnings.push('Decoupler is in Stage 1 — will detach on pad!');
    if (hasIon && !hasXenon) warnings.push('Ion Drive needs a Xenon Gas Tank');

    return {
      totalMassKg,
      totalCost,
      stage1Twr,
      totalDeltaV,
      hasCommand,
      partCount: attached.length,
      stages,
      warnings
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
      localStorage.setItem(BLUEPRINT_STORAGE_KEY, JSON.stringify(all.slice(0, 24)));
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

  public exportBlueprintJson(): string {
    return JSON.stringify(this.parts);
  }

  public importBlueprintJson(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as PlacedPart[];
      if (!Array.isArray(parsed) || parsed.length === 0) return false;
      const valid = parsed.every((p) => p && typeof p.type === 'string' && p.type in PARTS_CATALOG);
      if (!valid) return false;
      this.pushUndo();
      this.parts = this.cloneParts(parsed);
      this.selectedPartId = null;
      this.onChange();
      return true;
    } catch {
      return false;
    }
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

    ctx.strokeStyle =
      this.symmetry === 2 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = this.symmetry === 2 ? 2 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(origin.sx, 0);
    ctx.lineTo(origin.sx, height);
    ctx.stroke();
    ctx.setLineDash([]);

    const floor = this.vabToScreen(0, -280, width, height);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(origin.sx - 200 * this.zoom, floor.sy);
    ctx.lineTo(origin.sx + 200 * this.zoom, floor.sy);
    ctx.stroke();

    const { attached, detached } = getAttachedRocketParts(this.parts);
    const detachedIds = new Set(detached.map((p) => p.id));

    for (const p of this.parts) {
      const def = PARTS_CATALOG[p.type];
      const sp = this.vabToScreen(p.x, p.y, width, height);
      const isDetached = detachedIds.has(p.id);
      ctx.save();
      ctx.translate(sp.sx, sp.sy);
      ctx.scale(this.zoom, this.zoom);
      if (isDetached) ctx.globalAlpha = 0.48;
      drawPart(ctx, def, {
        selected: p.id === this.selectedPartId,
        hovered: p.id === this.hoveredPartId,
        fuelRatio: def.fuelCapacity > 0 ? (p.fuelPercent ?? 100) / 100 : undefined,
        partX: p.x,
        rotation: p.rotation ?? 0
      });
      if (isDetached) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-def.width / 2 - 3, -def.height / 2 - 3, def.width + 6, def.height + 6);
        ctx.setLineDash([]);
        ctx.font = '700 8px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fca5a5';
        ctx.fillText('DETACHED', 0, -def.height / 2 - 7);
      }
      ctx.restore();
    }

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

    if (this.showOverlays && attached.length > 0) {
      const fullParts = attached.map((p) => {
        const def = PARTS_CATALOG[p.type];
        const pct = (p.fuelPercent ?? 100) / 100;
        return {
          ...p,
          fuel: def.fuelCapacity * pct,
          xenon: (def.xenonCapacity ?? 0) * pct
        };
      });
      const props = computeMassProperties(fullParts);
      const comPt = this.vabToScreen(props.comPxX, props.comPxY, width, height);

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

      let thrustSum = 0;
      let cotX = 0;
      let cotY = 0;
      for (const p of attached) {
        const def = PARTS_CATALOG[p.type];
        if (def.isEngine && p.stage === 1) {
          const t = def.thrust * ((p.thrustLimit ?? 100) / 100);
          thrustSum += t;
          cotX += p.x * t;
          cotY += p.y * t;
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

    // Drag-to-Delete Trash Zone in bottom-right corner
    if (this.isDraggingPart) {
      ctx.save();
      const tx = width - 44;
      const ty = height - 44;
      ctx.beginPath();
      ctx.arc(tx, ty, this.isOverTrash ? 32 : 26, 0, Math.PI * 2);
      ctx.fillStyle = this.isOverTrash
        ? 'rgba(239, 68, 68, 0.88)'
        : 'rgba(153, 27, 27, 0.58)';
      ctx.fill();
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('🗑', tx, ty);
      ctx.restore();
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
    canvas.width = 48;
    canvas.height = 48;
    const cctx = canvas.getContext('2d');
    if (cctx) {
      cctx.save();
      cctx.translate(24, 24);
      const scale = Math.min(36 / def.width, 36 / def.height, 0.92);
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
          : def.xenonCapacity
            ? `Xenon ${def.xenonCapacity}kg`
            : def.electricCapacity
              ? `${def.electricCapacity} EC`
              : `Dry ${(def.dryMass / 1000).toFixed(2)}t`;

    info.innerHTML = `
      <div class="part-name">${def.name}</div>
      <div class="part-meta">${statsLine} · $${def.cost}</div>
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

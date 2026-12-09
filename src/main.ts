import { RocketAudio } from './audio';
import { VabEditor, renderPaletteThumbnails } from './builder';
import { PARTS_CATALOG, PX_PER_METER, drawPart } from './parts';
import {
  ATMO_HEIGHT,
  OrbitalTelemetry,
  R_PLANET,
  Vessel,
  activateNextStage,
  computeTelemetry,
  createVesselFromParts,
  stepVesselPhysics
} from './physics';
import { predictTrajectoryRK4, renderTrajectory } from './trajectory';

type GameMode = 'VAB' | 'FLIGHT';

const WARP_LEVELS = [1, 5, 20, 100] as const;

class GameApp {
  private mode: GameMode = 'VAB';
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private navballCanvas: HTMLCanvasElement;
  private navballCtx: CanvasRenderingContext2D;

  private audio = new RocketAudio();
  private vab: VabEditor;

  private playerVessel: Vessel | null = null;
  private debrisVessels: Vessel[] = [];
  private timeWarp = 1;
  private isMapMode = false;
  private camZoom = 8; // px per meter
  private camX = 0;
  private camY = R_PLANET;
  private manualPanX = 0;
  private manualPanY = 0;
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;

  private keys = new Set<string>();
  private simTime = 0;
  private lastFrameTime = performance.now();
  private extraStageSlots = 0;
  private orbitAchieved = false;

  // Stars
  private stars: Array<{ x: number; y: number; size: number; alpha: number }> = [];

  // DOM Elements
  private modeBadge = document.getElementById('mode-badge')!;
  private vabStatsEl = document.getElementById('vab-stats')!;
  private flightTopStatsEl = document.getElementById('flight-top-stats')!;
  private vabPaletteEl = document.getElementById('vab-palette')!;
  private flightHudLeftEl = document.getElementById('flight-hud-left')!;
  private flightStageActionEl = document.getElementById('flight-stage-action')!;
  private flightBannerEl = document.getElementById('flight-banner')!;

  private btnPreset = document.getElementById('btn-preset') as HTMLButtonElement;
  private btnClear = document.getElementById('btn-clear') as HTMLButtonElement;
  private btnLaunch = document.getElementById('btn-launch') as HTMLButtonElement;
  private btnMap = document.getElementById('btn-map') as HTMLButtonElement;
  private btnRevert = document.getElementById('btn-revert') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnAddStage = document.getElementById('btn-add-stage') as HTMLButtonElement;
  private btnStageNow = document.getElementById('btn-stage-now') as HTMLButtonElement;

  private statMass = document.getElementById('stat-mass')!;
  private statTwr = document.getElementById('stat-twr')!;
  private statDv = document.getElementById('stat-dv')!;

  private hudAlt = document.getElementById('hud-alt')!;
  private hudVel = document.getElementById('hud-vel')!;
  private hudAp = document.getElementById('hud-ap')!;
  private hudPe = document.getElementById('hud-pe')!;
  private hudSas = document.getElementById('hud-sas')!;
  private hudThrottlePct = document.getElementById('hud-throttle-pct')!;
  private hudThrottleFill = document.getElementById('hud-throttle-fill')!;
  private hudStageFuel = document.getElementById('hud-stage-fuel')!;
  private hudStageFuelFill = document.getElementById('hud-stage-fuel-fill')!;
  private hudTotalFuel = document.getElementById('hud-total-fuel')!;
  private hudTotalFuelFill = document.getElementById('hud-total-fuel-fill')!;

  private stagingListEl = document.getElementById('staging-list')!;
  private warpButtons = Array.from(document.querySelectorAll('.warp-btn')) as HTMLButtonElement[];

  constructor() {
    this.canvas = document.getElementById('main-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.navballCanvas = document.getElementById('navball-canvas') as HTMLCanvasElement;
    this.navballCtx = this.navballCanvas.getContext('2d')!;

    this.generateStars();

    this.vab = new VabEditor(() => {
      this.refreshVabUI();
    });

    const paletteList = document.getElementById('palette-list')!;
    renderPaletteThumbnails(paletteList, (type) => {
      this.audio.init();
      this.vab.startPaletteDrag(type);
    });

    this.bindEvents();
    this.resizeCanvas();
    this.refreshVabUI();

    requestAnimationFrame((t) => this.loop(t));
  }

  private generateStars(): void {
    this.stars = [];
    for (let i = 0; i < 240; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.7 + Math.random() * 1.5,
        alpha: 0.35 + Math.random() * 0.65
      });
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resizeCanvas());

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.init();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.mode === 'VAB') {
        this.vab.onPointerDown(sx, sy, e.button, rect.width, rect.height);
      } else if (e.button === 0 || e.button === 2) {
        this.isPanning = true;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
      }
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.mode === 'VAB') {
        this.vab.onPointerMove(sx, sy, rect.width, rect.height);
      } else if (this.isPanning) {
        const dx = e.clientX - this.panStartX;
        const dy = e.clientY - this.panStartY;
        this.panStartX = e.clientX;
        this.panStartY = e.clientY;
        this.manualPanX -= dx / this.camZoom;
        this.manualPanY += dy / this.camZoom;
      }
    });

    window.addEventListener('mouseup', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.mode === 'VAB') {
        this.vab.onPointerUp(sx, sy, rect.width, rect.height);
      } else {
        this.isPanning = false;
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (this.mode === 'VAB') {
        this.vab.onPointerLeave();
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'FLIGHT') return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.85 : 1.18;
        this.camZoom = Math.max(0.001, Math.min(24, this.camZoom * factor));
        this.isMapMode = this.camZoom < 0.08;
      },
      { passive: false }
    );

    this.canvas.addEventListener('dblclick', () => {
      if (this.mode === 'FLIGHT') {
        this.manualPanX = 0;
        this.manualPanY = 0;
      }
    });

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (this.mode === 'VAB') {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          this.vab.deleteSelected();
        } else if (e.key === 'Escape') {
          this.vab.cancelDrag();
        }
        return;
      }

      // Flight Controls
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          this.triggerNextStage();
        }
        return;
      }

      if (key === 'm' && !e.repeat) {
        this.toggleMapMode();
        return;
      }

      if (key === 't' && !e.repeat && this.playerVessel) {
        this.playerVessel.sasEnabled = !this.playerVessel.sasEnabled;
        this.audio.playStageClick();
        return;
      }

      if (key === 'z' && this.playerVessel) {
        this.playerVessel.throttle = 1;
        return;
      }

      if (key === 'x' && this.playerVessel) {
        this.playerVessel.throttle = 0;
        return;
      }

      if ((e.key === ',' || e.key === '<') && !e.repeat) {
        this.stepWarp(-1);
        return;
      }

      if ((e.key === '.' || e.key === '>') && !e.repeat) {
        this.stepWarp(1);
        return;
      }

      this.keys.add(key);
      if (e.key === 'Shift') this.keys.add('shift');
      if (e.key === 'Control') this.keys.add('control');
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      this.keys.delete(key);
      if (e.key === 'Shift') this.keys.delete('shift');
      if (e.key === 'Control') this.keys.delete('control');
    });

    // Buttons
    this.btnPreset.addEventListener('click', () => {
      this.audio.init();
      this.extraStageSlots = 0;
      this.vab.loadPresetTwoStage();
    });

    this.btnClear.addEventListener('click', () => {
      this.audio.init();
      this.extraStageSlots = 0;
      this.vab.clear();
    });

    this.btnLaunch.addEventListener('click', () => {
      this.audio.init();
      this.launchRocket();
    });

    this.btnRevert.addEventListener('click', () => {
      this.revertToVab();
    });

    this.btnMap.addEventListener('click', () => {
      this.toggleMapMode();
    });

    this.btnMute.addEventListener('click', () => {
      this.audio.init();
      const next = !this.audio.isMuted();
      this.audio.setMuted(next);
      this.btnMute.textContent = next ? '🔇' : '🔊';
    });

    this.btnAddStage.addEventListener('click', () => {
      this.extraStageSlots += 1;
      this.renderStagingStack();
    });

    this.btnStageNow.addEventListener('click', () => {
      this.audio.init();
      this.triggerNextStage();
    });

    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        this.audio.init();
        const t = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        const sx = t.clientX - rect.left;
        const sy = t.clientY - rect.top;
        if (this.mode === 'VAB') {
          this.vab.onPointerDown(sx, sy, 0, rect.width, rect.height);
          for (const el of Array.from(document.querySelectorAll('.part-card.active-drag'))) {
            el.classList.remove('active-drag');
          }
        } else {
          this.isPanning = true;
          this.panStartX = t.clientX;
          this.panStartY = t.clientY;
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        const t = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        const sx = t.clientX - rect.left;
        const sy = t.clientY - rect.top;
        if (this.mode === 'VAB') {
          this.vab.onPointerMove(sx, sy, rect.width, rect.height);
        } else if (this.isPanning) {
          const dx = t.clientX - this.panStartX;
          const dy = t.clientY - this.panStartY;
          this.panStartX = t.clientX;
          this.panStartY = t.clientY;
          this.manualPanX -= dx / this.camZoom;
          this.manualPanY += dy / this.camZoom;
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = t.clientX - rect.left;
      const sy = t.clientY - rect.top;
      if (this.mode === 'VAB') {
        this.vab.onPointerUp(sx, sy, rect.width, rect.height);
      } else {
        this.isPanning = false;
      }
    });

    this.hudSas.addEventListener('click', () => {
      if (!this.playerVessel) return;
      this.audio.init();
      this.playerVessel.sasEnabled = !this.playerVessel.sasEnabled;
      this.audio.playStageClick();
    });

    const bindHoldKey = (id: string, keyName: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (e: Event) => {
        e.preventDefault();
        this.audio.init();
        this.keys.add(keyName);
      };
      const up = (e: Event) => {
        e.preventDefault();
        this.keys.delete(keyName);
      };
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up, { passive: false });
      el.addEventListener('touchcancel', up, { passive: false });
    };

    bindHoldKey('btn-throt-up', 'w');
    bindHoldKey('btn-throt-down', 's');
    bindHoldKey('btn-pitch-left', 'a');
    bindHoldKey('btn-pitch-right', 'd');

    document.getElementById('btn-throt-100')?.addEventListener('click', () => {
      this.audio.init();
      if (this.playerVessel) this.playerVessel.throttle = 1;
    });
    document.getElementById('btn-throt-0')?.addEventListener('click', () => {
      this.audio.init();
      if (this.playerVessel) this.playerVessel.throttle = 0;
    });

    for (const btn of this.warpButtons) {
      btn.addEventListener('click', () => {
        const w = Number(btn.dataset.warp);
        this.setWarp(w);
      });
    }
  }

  private resizeCanvas(): void {
    const wrap = this.canvas.parentElement!;
    const dpr = window.devicePixelRatio || 1;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private refreshVabUI(): void {
    if (!this.vab) return;
    const stats = this.vab.computeStats();
    this.statMass.textContent = `${(stats.totalMassKg / 1000).toFixed(1)} t`;
    this.statTwr.textContent = stats.stage1Twr.toFixed(2);
    this.statTwr.className =
      'stat-val ' +
      (stats.stage1Twr >= 1.3 ? 'good' : stats.stage1Twr >= 1.0 ? 'warn' : 'bad');
    this.statDv.textContent = `${Math.round(stats.totalDeltaV)} m/s`;
    this.btnLaunch.disabled = !stats.hasCapsule;
    this.renderStagingStack();
  }

  private renderStagingStack(): void {
    const parts =
      this.mode === 'VAB'
        ? this.vab.parts
        : this.playerVessel
          ? this.playerVessel.parts
          : [];

    const stageableParts = parts.filter((p) => PARTS_CATALOG[p.type].stageable);
    const maxPartStage = stageableParts.reduce((m, p) => Math.max(m, p.stage), 1);
    const totalStages = Math.max(2, maxPartStage) + (this.mode === 'VAB' ? this.extraStageSlots : 0);

    this.stagingListEl.innerHTML = '';

    for (let st = 1; st <= totalStages; st++) {
      const group = document.createElement('div');
      group.className = 'stage-group';
      group.dataset.stage = String(st);

      if (this.mode === 'FLIGHT' && this.playerVessel) {
        if (st < this.playerVessel.nextStage) {
          group.classList.add('completed');
        } else if (st === this.playerVessel.nextStage) {
          group.classList.add('active-next');
        }
      }

      // Drag-and-drop target in VAB
      if (this.mode === 'VAB') {
        group.addEventListener('dragover', (e) => {
          e.preventDefault();
        });
        group.addEventListener('drop', (e) => {
          e.preventDefault();
          const partId = e.dataTransfer?.getData('text/plain');
          if (partId) {
            this.vab.setPartStage(partId, st);
          }
        });
      }

      const header = document.createElement('div');
      header.className = 'stage-header';
      header.innerHTML = `<span>STAGE ${st}</span><span>${
        this.mode === 'FLIGHT' && this.playerVessel && st === this.playerVessel.nextStage
          ? 'NEXT'
          : ''
      }</span>`;
      group.appendChild(header);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'stage-items';

      const inStage = stageableParts.filter((p) => p.stage === st);
      for (const p of inStage) {
        const item = document.createElement('div');
        item.className = 'stage-item';
        if (this.mode === 'VAB') {
          item.draggable = true;
          item.addEventListener('dragstart', (e) => {
            e.dataTransfer?.setData('text/plain', p.id);
          });
        }

        const label = document.createElement('span');
        label.textContent = PARTS_CATALOG[p.type].shortName;
        item.appendChild(label);

        if (this.mode === 'VAB') {
          const ctrls = document.createElement('div');
          ctrls.className = 'stage-item-controls';

          const btnUp = document.createElement('button');
          btnUp.className = 'stage-move-btn';
          btnUp.textContent = '▲';
          btnUp.title = 'Move to higher stage';
          btnUp.addEventListener('click', () => this.vab.setPartStage(p.id, st + 1));

          const btnDn = document.createElement('button');
          btnDn.className = 'stage-move-btn';
          btnDn.textContent = '▼';
          btnDn.title = 'Move to lower stage';
          btnDn.addEventListener('click', () => this.vab.setPartStage(p.id, Math.max(1, st - 1)));

          ctrls.appendChild(btnUp);
          ctrls.appendChild(btnDn);
          item.appendChild(ctrls);
        }

        itemsWrap.appendChild(item);
      }

      group.appendChild(itemsWrap);
      this.stagingListEl.appendChild(group);
    }
  }

  public launchRocket(): void {
    const stats = this.vab.computeStats();
    if (!stats.hasCapsule) return;

    this.mode = 'FLIGHT';
    this.playerVessel = createVesselFromParts(this.vab.parts);
    this.debrisVessels = [];
    this.timeWarp = 1;
    this.isMapMode = false;
    this.camZoom = 8;
    this.manualPanX = 0;
    this.manualPanY = 0;
    this.orbitAchieved = false;
    this.keys.clear();

    this.camX = this.playerVessel.x;
    this.camY = this.playerVessel.y;

    this.modeBadge.textContent = 'FLIGHT';
    this.modeBadge.className = 'badge badge-flight';
    this.vabStatsEl.classList.add('hidden');
    this.flightTopStatsEl.classList.remove('hidden');
    this.vabPaletteEl.classList.add('hidden');
    this.flightHudLeftEl.classList.remove('hidden');
    this.flightStageActionEl.classList.remove('hidden');
    this.flightBannerEl.classList.add('hidden');

    this.btnPreset.classList.add('hidden');
    this.btnClear.classList.add('hidden');
    this.btnLaunch.classList.add('hidden');
    this.btnAddStage.classList.add('hidden');
    this.btnMap.classList.remove('hidden');
    this.btnRevert.classList.remove('hidden');

    this.resizeCanvas();
    this.renderStagingStack();
    this.updateWarpButtons(false);
  }

  public revertToVab(): void {
    this.mode = 'VAB';
    this.playerVessel = null;
    this.debrisVessels = [];
    this.audio.updateThrust(0, 0);
    this.keys.clear();

    this.modeBadge.textContent = 'VAB';
    this.modeBadge.className = 'badge badge-vab';
    this.vabStatsEl.classList.remove('hidden');
    this.flightTopStatsEl.classList.add('hidden');
    this.vabPaletteEl.classList.remove('hidden');
    this.flightHudLeftEl.classList.add('hidden');
    this.flightStageActionEl.classList.add('hidden');
    this.flightBannerEl.classList.add('hidden');

    this.btnPreset.classList.remove('hidden');
    this.btnClear.classList.remove('hidden');
    this.btnLaunch.classList.remove('hidden');
    this.btnAddStage.classList.remove('hidden');
    this.btnMap.classList.add('hidden');
    this.btnRevert.classList.add('hidden');

    this.resizeCanvas();
    this.refreshVabUI();
  }

  private triggerNextStage(): void {
    if (!this.playerVessel) return;
    const prevPartsCount = this.playerVessel.parts.length;
    const debris = activateNextStage(this.playerVessel);
    if (debris.length > 0 || this.playerVessel.parts.length < prevPartsCount) {
      this.debrisVessels.push(...debris);
      this.audio.playDecouple();
    } else {
      this.audio.playStageClick();
    }
    this.renderStagingStack();
  }

  private toggleMapMode(): void {
    this.isMapMode = !this.isMapMode;
    this.manualPanX = 0;
    this.manualPanY = 0;
    if (this.isMapMode) {
      this.camZoom = 0.0032;
    } else {
      this.camZoom = 8;
    }
  }

  private canWarp(): boolean {
    if (!this.playerVessel) return false;
    const r = Math.hypot(this.playerVessel.x, this.playerVessel.y);
    const alt = r - R_PLANET;
    if (alt < ATMO_HEIGHT) return false;
    if (this.playerVessel.throttle > 0.005) return false;
    for (const p of this.playerVessel.parts) {
      if (p.type === 'srb' && p.active && p.fuel > 0) return false;
    }
    return true;
  }

  private setWarp(w: number): void {
    if (w > 1 && !this.canWarp()) {
      this.timeWarp = 1;
    } else {
      this.timeWarp = w;
    }
    this.updateWarpButtons(!this.canWarp());
  }

  private stepWarp(dir: number): void {
    const idx = WARP_LEVELS.indexOf(this.timeWarp as (typeof WARP_LEVELS)[number]);
    const nextIdx = Math.max(0, Math.min(WARP_LEVELS.length - 1, idx + dir));
    this.setWarp(WARP_LEVELS[nextIdx]);
  }

  private updateWarpButtons(warpBlocked: boolean): void {
    for (const btn of this.warpButtons) {
      const w = Number(btn.dataset.warp);
      btn.classList.toggle('active', w === this.timeWarp);
      btn.disabled = w > 1 && warpBlocked;
    }
  }

  private loop(now: number): void {
    const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.simTime += rawDt;

    const width = this.canvas.parentElement!.clientWidth;
    const height = this.canvas.parentElement!.clientHeight;

    if (this.mode === 'VAB') {
      this.vab.render(this.ctx, width, height);
    } else if (this.playerVessel) {
      this.updateFlight(rawDt, width, height);
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private updateFlight(rawDt: number, width: number, height: number): void {
    const v = this.playerVessel!;

    // Process continuous keyboard inputs
    if (this.keys.has('w') || this.keys.has('shift')) {
      v.throttle = Math.min(1, v.throttle + 0.85 * rawDt);
    }
    if (this.keys.has('s') || this.keys.has('control')) {
      v.throttle = Math.max(0, v.throttle - 0.85 * rawDt);
    }

    let gIn = 0;
    if (this.keys.has('a')) gIn -= 1;
    if (this.keys.has('d')) gIn += 1;
    v.gimbalInput = gIn;

    // Enforce warp constraints
    const warpBlocked = !this.canWarp();
    if (warpBlocked && this.timeWarp > 1) {
      this.timeWarp = 1;
    }
    this.updateWarpButtons(warpBlocked);

    // Sub-step physics
    const subDt = 1 / 60;
    const steps = this.timeWarp;
    for (let s = 0; s < steps; s++) {
      stepVesselPhysics(v, subDt);
      for (const d of this.debrisVessels) {
        stepVesselPhysics(d, subDt);
      }
    }

    const telem = computeTelemetry(v);

    // Update audio
    const thrustRatio = v.mass > 0 ? v.activeThrust / (v.mass * 9.81) : 0;
    this.audio.updateThrust(thrustRatio, telem.airDensity / 1.225);

    // Update camera target
    if (this.isMapMode) {
      this.camX = this.manualPanX;
      this.camY = this.manualPanY;
    } else {
      this.camX = v.x + this.manualPanX;
      this.camY = v.y + this.manualPanY;
    }

    this.renderFlightScene(v, telem, width, height);
    this.updateFlightHud(v, telem);
  }

  private renderFlightScene(
    vessel: Vessel,
    telem: OrbitalTelemetry,
    width: number,
    height: number
  ): void {
    const ctx = this.ctx;

    // Sky-to-space background gradient based on altitude
    const atmoFrac = Math.max(0, Math.min(1, 1 - telem.altitude / ATMO_HEIGHT));
    const skyR = Math.round(2 + atmoFrac * 24);
    const skyG = Math.round(6 + atmoFrac * 68);
    const skyB = Math.round(23 + atmoFrac * 145);
    ctx.fillStyle = `rgb(${skyR}, ${skyG}, ${skyB})`;
    ctx.fillRect(0, 0, width, height);

    // Stars (fade out in bright lower atmosphere)
    const starAlpha = Math.max(0, 1 - atmoFrac * 1.35);
    if (starAlpha > 0.02) {
      ctx.fillStyle = '#f8fafc';
      for (const s of this.stars) {
        ctx.globalAlpha = s.alpha * starAlpha;
        ctx.fillRect(s.x * width, s.y * height, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    }

    const worldToScreen = (wx: number, wy: number) => ({
      sx: width / 2 + (wx - this.camX) * this.camZoom,
      sy: height / 2 - (wy - this.camY) * this.camZoom
    });

    // Planet & Atmosphere rendering
    const center = worldToScreen(0, 0);
    const rPlanetPx = R_PLANET * this.camZoom;
    const rAtmoPx = (R_PLANET + ATMO_HEIGHT) * this.camZoom;

    // Atmospheric glow
    if (rAtmoPx > 4) {
      const atmoGrad = ctx.createRadialGradient(
        center.sx,
        center.sy,
        rPlanetPx * 0.99,
        center.sx,
        center.sy,
        rAtmoPx
      );
      atmoGrad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
      atmoGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.12)');
      atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.beginPath();
      ctx.arc(center.sx, center.sy, rAtmoPx, 0, Math.PI * 2);
      ctx.fillStyle = atmoGrad;
      ctx.fill();
    }

    // Solid Planet body
    ctx.beginPath();
    ctx.arc(center.sx, center.sy, rPlanetPx, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, Math.min(4, this.camZoom * 2));
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    // Green/slate surface crust ring
    ctx.beginPath();
    ctx.arc(center.sx, center.sy, rPlanetPx, 0, Math.PI * 2);
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = Math.max(1.5, Math.min(6, this.camZoom * 1.5));
    ctx.stroke();

    // Launchpad at (0, R_PLANET)
    if (this.camZoom > 0.25) {
      const pad = worldToScreen(0, R_PLANET);
      ctx.fillStyle = '#475569';
      ctx.fillRect(
        pad.sx - 18 * this.camZoom,
        pad.sy,
        36 * this.camZoom,
        4 * this.camZoom
      );
      // Launch tower
      ctx.fillStyle = '#64748b';
      ctx.fillRect(
        pad.sx - 14 * this.camZoom,
        pad.sy - 28 * this.camZoom,
        3 * this.camZoom,
        28 * this.camZoom
      );
    }

    // Real-time RK4 Trajectory
    if (vessel.state === 'IN_FLIGHT') {
      const traj = predictTrajectoryRK4(
        vessel.x,
        vessel.y,
        vessel.vx,
        vessel.vy,
        vessel.mass
      );
      renderTrajectory(ctx, traj, worldToScreen);
    }

    // Render Debris & Player Vessel
    for (const d of this.debrisVessels) {
      this.renderVessel(ctx, d, worldToScreen);
    }
    this.renderVessel(ctx, vessel, worldToScreen);
  }

  private renderVessel(
    ctx: CanvasRenderingContext2D,
    v: Vessel,
    worldToScreen: (wx: number, wy: number) => { sx: number; sy: number }
  ): void {
    const pos = worldToScreen(v.x, v.y);

    // In map mode (tiny zoom), draw a crisp vessel marker icon
    if (this.camZoom < 0.2) {
      ctx.save();
      ctx.translate(pos.sx, pos.sy);
      ctx.rotate(v.angle);
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 6);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fillStyle = v.isPlayer ? '#38bdf8' : '#94a3b8';
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const scale = this.camZoom / PX_PER_METER;
    ctx.save();
    ctx.translate(pos.sx, pos.sy);
    ctx.rotate(v.angle);
    ctx.scale(scale, scale);

    for (const p of v.parts) {
      const def = PARTS_CATALOG[p.type];
      const lx = p.x - v.comPxX;
      const ly = -(p.y - v.comPxY); // canvas +Y is down

      ctx.save();
      ctx.translate(lx, ly);
      drawPart(ctx, def, {
        isFiring: v.burningParts.has(p.id),
        throttle: p.type === 'srb' ? 1 : v.throttle,
        gimbalAngle: p.type === 'engine_liq' ? v.gimbalAngle : 0,
        fuelRatio: def.fuelCapacity > 0 ? p.fuel / def.fuelCapacity : undefined,
        time: this.simTime
      });
      ctx.restore();
    }

    ctx.restore();
  }

  private updateFlightHud(v: Vessel, telem: OrbitalTelemetry): void {
    const fmtAlt = (m: number) =>
      Math.abs(m) >= 10000
        ? `${(m / 1000).toFixed(2)} km`
        : `${Math.round(m)} m`;

    this.hudAlt.textContent = fmtAlt(telem.altitude);
    this.hudVel.textContent = `${telem.speed.toFixed(1)} m/s`;
    this.hudAp.textContent = telem.isEscaping ? 'ESCAPE' : fmtAlt(telem.apoapsis);
    this.hudPe.textContent = fmtAlt(telem.periapsis);

    this.hudSas.textContent = v.sasEnabled ? 'SAS ON (T)' : 'SAS OFF (T)';
    this.hudSas.className = `sas-badge ${v.sasEnabled ? 'on' : 'off'}`;

    const tPct = Math.round(v.throttle * 100);
    this.hudThrottlePct.textContent = `${tPct}%`;
    this.hudThrottleFill.style.width = `${tPct}%`;

    const sfRatio = telem.stageFuelMax > 0 ? (telem.stageFuel / telem.stageFuelMax) * 100 : 0;
    this.hudStageFuel.textContent = `${Math.round(telem.stageFuel)} kg`;
    this.hudStageFuelFill.style.width = `${sfRatio}%`;

    const tfRatio = telem.totalFuelMax > 0 ? (telem.totalFuel / telem.totalFuelMax) * 100 : 0;
    this.hudTotalFuel.textContent = `${Math.round(telem.totalFuel)} kg`;
    this.hudTotalFuelFill.style.width = `${tfRatio}%`;

    // Navball
    this.renderNavball(v, telem);

    // Status banners
    if (v.state === 'CRASHED') {
      this.flightBannerEl.textContent = 'MISSION FAILED — VEHICLE DESTROYED ON IMPACT';
      this.flightBannerEl.className = 'flight-banner crash';
    } else if (v.state === 'LANDED' && telem.altitude < 10 && this.simTime > 1) {
      // Only show landed if it actually flew and landed
      if (v.nextStage > 1) {
        this.flightBannerEl.textContent = 'TOUCHDOWN — VEHICLE LANDED SAFELY';
        this.flightBannerEl.className = 'flight-banner orbit';
      }
    } else if (!telem.isEscaping && telem.periapsis > ATMO_HEIGHT && !this.orbitAchieved) {
      this.orbitAchieved = true;
      this.flightBannerEl.textContent = `STABLE ORBIT ACHIEVED! (Ap ${fmtAlt(telem.apoapsis)} × Pe ${fmtAlt(telem.periapsis)})`;
      this.flightBannerEl.className = 'flight-banner orbit';
    }
  }

  private renderNavball(v: Vessel, telem: OrbitalTelemetry): void {
    const ctx = this.navballCtx;
    const w = this.navballCanvas.width;
    const h = this.navballCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = 62;

    ctx.clearRect(0, 0, w, h);

    // Local vertical angle in our convention (0 = +Y)
    const localUpAngle = Math.atan2(v.x, v.y);
    // Relative pitch from local vertical (+ = pitched East/right)
    let pitchRel = v.angle - localUpAngle;
    while (pitchRel > Math.PI) pitchRel -= Math.PI * 2;
    while (pitchRel < -Math.PI) pitchRel += Math.PI * 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Rotate horizon opposite to vessel pitch
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-pitchRel);

    // Sky (top) & Ground (bottom)
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 1.5);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-r * 1.5, 0, r * 3, r * 1.5);

    // Horizon line
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, 0);
    ctx.lineTo(r * 1.5, 0);
    ctx.stroke();

    // Pitch ticks
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 1;
    for (const off of [-30, -15, 15, 30]) {
      ctx.beginPath();
      ctx.moveTo(-14, off);
      ctx.lineTo(14, off);
      ctx.stroke();
    }
    ctx.restore();

    // Prograde & Retrograde markers on Navball rim/arc
    if (telem.speed > 2) {
      let proRel = telem.progradeAngle - v.angle;
      while (proRel > Math.PI) proRel -= Math.PI * 2;
      while (proRel < -Math.PI) proRel += Math.PI * 2;

      const px = cx + Math.sin(proRel) * (r * 0.68);
      const py = cy - Math.cos(proRel) * (r * 0.68);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, py - 9);
      ctx.lineTo(px, py - 6);
      ctx.moveTo(px - 9, py);
      ctx.lineTo(px - 6, py);
      ctx.moveTo(px + 6, py);
      ctx.lineTo(px + 9, py);
      ctx.stroke();

      let retRel = telem.retrogradeAngle - v.angle;
      while (retRel > Math.PI) retRel -= Math.PI * 2;
      while (retRel < -Math.PI) retRel += Math.PI * 2;

      const rx = cx + Math.sin(retRel) * (r * 0.68);
      const ry = cy - Math.cos(retRel) * (r * 0.68);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 6, 0, Math.PI * 2);
      ctx.moveTo(rx - 4, ry - 4);
      ctx.lineTo(rx + 4, ry + 4);
      ctx.moveTo(rx + 4, ry - 4);
      ctx.lineTo(rx - 4, ry + 4);
      ctx.stroke();
    }

    ctx.restore();

    // Outer bezel
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Fixed center ship chevron
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 4);
    ctx.lineTo(cx, cy - 5);
    ctx.lineTo(cx + 10, cy + 4);
    ctx.stroke();
  }
}

declare global {
  interface Window {
    __GAME_APP__?: GameApp;
  }
}

const app = new GameApp();
window.__GAME_APP__ = app;

import { RocketAudio } from './audio';
import { VabEditor, renderPaletteThumbnails } from './builder';
import { ParticleSystem } from './effects';
import { MISSIONS, MissionDef, MissionTracker } from './missions';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  PARTS_CATALOG,
  PRESET_FLEET,
  PX_PER_METER,
  PartCategory,
  drawPart
} from './parts';
import {
  ATMO_HEIGHT,
  MOON_ORBIT_R,
  OrbitalTelemetry,
  R_MOON,
  R_PLANET,
  SOI_MOON,
  SasMode,
  Vessel,
  activateNextStage,
  computeTelemetry,
  createVesselFromParts,
  getMoonState,
  localToWorldDelta,
  stepVesselPhysics,
  toggleLandingLegs,
  triggerParachutes
} from './physics';
import { predictTrajectoryRK4, renderTrajectory } from './trajectory';

type GameMode = 'VAB' | 'FLIGHT';

const WARP_LEVELS = [1, 5, 20, 100, 500] as const;
const SAS_CYCLE: SasMode[] = ['HOLD', 'PROGRADE', 'RETROGRADE', 'RADIAL_UP', 'OFF'];
const FIXED_DT = 1 / 60;

class GameApp {
  private mode: GameMode = 'VAB';
  private activeCategory: PartCategory = 'command';

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private navballCanvas: HTMLCanvasElement;
  private navballCtx: CanvasRenderingContext2D;

  private audio = new RocketAudio();
  private particles = new ParticleSystem();
  private missions: MissionTracker;
  private vab: VabEditor;

  private playerVessel: Vessel | null = null;
  private debrisVessels: Vessel[] = [];
  private timeWarp = 1;
  private isMapMode = false;
  private focusBody: 'VESSEL' | 'EARTH' | 'MOON' = 'VESSEL';
  private showVectors = false;

  private camZoom = 7.5; // px per meter
  private camX = 0;
  private camY = R_PLANET;
  private manualPanX = 0;
  private manualPanY = 0;
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private pinchStartDist = 0;
  private pinchStartZoom = 1;

  private keys = new Set<string>();
  private simTime = 0;
  private worldTime = 0;
  private physicsAccum = 0;
  private lastFrameTime = performance.now();
  private extraStageSlots = 0;
  private maxAltReached = 0;
  private toastTimer = 0;
  private bannerType: '' | 'orbit' | 'crash' = '';
  private bannerTimer = 0;

  private stars: Array<{ x: number; y: number; size: number; alpha: number }> = [];

  // DOM Elements
  private modeBadge = document.getElementById('mode-badge')!;
  private soiBadge = document.getElementById('soi-badge')!;
  private vabStatsEl = document.getElementById('vab-stats')!;
  private flightTopStatsEl = document.getElementById('flight-top-stats')!;
  private vabPaletteEl = document.getElementById('vab-palette')!;
  private stagingPanelEl = document.getElementById('staging-panel')!;
  private vabToolsBarEl = document.getElementById('vab-tools-bar')!;
  private vabSelectedBarEl = document.getElementById('vab-selected-bar')!;
  private vabMobileTabsEl = document.getElementById('vab-mobile-tabs')!;
  private selPartNameEl = document.getElementById('sel-part-name')!;

  private flightAlertsEl = document.getElementById('flight-alerts')!;
  private maneuverPillEl = document.getElementById('maneuver-pill')!;
  private stageEmptyPillEl = document.getElementById('stage-empty-pill')!;
  private reentryPillEl = document.getElementById('reentry-pill')!;
  private reentryPctEl = document.getElementById('reentry-pct')!;

  private flightHudLeftEl = document.getElementById('flight-hud-left')!;
  private flightHudBottomEl = document.getElementById('flight-hud-bottom')!;
  private flightThrottleDockEl = document.getElementById('flight-throttle-dock')!;
  private flightStageActionEl = document.getElementById('flight-stage-action')!;
  private flightBannerEl = document.getElementById('flight-banner')!;
  private missionToastEl = document.getElementById('mission-toast')!;

  private btnPresets = document.getElementById('btn-presets') as HTMLButtonElement;
  private btnMissions = document.getElementById('btn-missions') as HTMLButtonElement;
  private missionCountEl = document.getElementById('mission-count')!;
  private btnLaunch = document.getElementById('btn-launch') as HTMLButtonElement;
  private btnMap = document.getElementById('btn-map') as HTMLButtonElement;
  private btnVectors = document.getElementById('btn-vectors') as HTMLButtonElement;
  private btnRevert = document.getElementById('btn-revert') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnAddStage = document.getElementById('btn-add-stage') as HTMLButtonElement;
  private btnStageNow = document.getElementById('btn-stage-now') as HTMLButtonElement;
  private btnStageHud = document.getElementById('btn-stage-hud') as HTMLButtonElement;
  private btnChutes = document.getElementById('btn-chutes') as HTMLButtonElement;
  private btnLegs = document.getElementById('btn-legs') as HTMLButtonElement;
  private btnCamMoon = document.getElementById('btn-cam-moon') as HTMLButtonElement;

  private btnSymmetry = document.getElementById('btn-symmetry') as HTMLButtonElement;
  private btnSubdrag = document.getElementById('btn-subdrag') as HTMLButtonElement;
  private btnComCot = document.getElementById('btn-com-cot') as HTMLButtonElement;
  private btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
  private btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;
  private btnClear = document.getElementById('btn-clear') as HTMLButtonElement;

  private statMass = document.getElementById('stat-mass')!;
  private statTwr = document.getElementById('stat-twr')!;
  private statDv = document.getElementById('stat-dv')!;

  private hudAlt = document.getElementById('hud-alt')!;
  private hudVel = document.getElementById('hud-vel')!;
  private hudAp = document.getElementById('hud-ap')!;
  private hudPe = document.getElementById('hud-pe')!;
  private hudTwr = document.getElementById('hud-twr')!;
  private hudThrottlePct = document.getElementById('hud-throttle-pct')!;
  private throttleTrack = document.getElementById('throttle-slider-track')!;
  private throttleFill = document.getElementById('throttle-slider-fill')!;
  private throttleThumb = document.getElementById('throttle-slider-thumb')!;
  private hudStageFuel = document.getElementById('hud-stage-fuel')!;
  private hudStageFuelFill = document.getElementById('hud-stage-fuel-fill')!;
  private hudTotalFuel = document.getElementById('hud-total-fuel')!;
  private hudTotalFuelFill = document.getElementById('hud-total-fuel-fill')!;

  private paletteTabsEl = document.getElementById('palette-tabs')!;
  private paletteListEl = document.getElementById('palette-list')!;
  private stagingListEl = document.getElementById('staging-list')!;
  private warpButtons = Array.from(document.querySelectorAll('.warp-btn')) as HTMLButtonElement[];
  private sasButtons = Array.from(document.querySelectorAll('.sas-pill')) as HTMLButtonElement[];

  private modalPresets = document.getElementById('modal-presets')!;
  private modalMissions = document.getElementById('modal-missions')!;

  constructor() {
    this.canvas = document.getElementById('main-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.navballCanvas = document.getElementById('navball-canvas') as HTMLCanvasElement;
    this.navballCtx = this.navballCanvas.getContext('2d')!;

    this.generateStars();

    this.missions = new MissionTracker((m) => this.onMissionUnlocked(m));

    this.vab = new VabEditor(() => {
      this.refreshVabUI();
    });

    this.renderCategoryTabs();
    this.renderPalette();
    this.bindEvents();
    this.resizeCanvas();
    this.vab.fitToRocket(
      this.canvas.parentElement!.clientWidth,
      this.canvas.parentElement!.clientHeight
    );
    this.refreshVabUI();
    this.updateMissionCounter();

    requestAnimationFrame((t) => this.loop(t));
  }

  private generateStars(): void {
    this.stars = [];
    for (let i = 0; i < 280; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.7 + Math.random() * 1.6,
        alpha: 0.35 + Math.random() * 0.65
      });
    }
  }

  private onMissionUnlocked(m: MissionDef): void {
    this.updateMissionCounter();
    this.missionToastEl.textContent = `${m.icon} Mission Complete: ${m.title}`;
    this.missionToastEl.classList.remove('hidden');
    this.toastTimer = 4.5;
    this.audio.playChute();
  }

  private updateMissionCounter(): void {
    const p = this.missions.getProgress();
    this.missionCountEl.textContent = `${p.done}/${p.total}`;
  }

  private showBanner(text: string, type: '' | 'orbit' | 'crash', durationSec = 5): void {
    this.bannerType = type;
    this.bannerTimer = durationSec;
    this.flightBannerEl.textContent = text;
    this.flightBannerEl.className = `flight-banner ${type}`;
  }

  private renderCategoryTabs(): void {
    this.paletteTabsEl.innerHTML = '';
    for (const cat of CATEGORY_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-tab' + (cat === this.activeCategory ? ' active' : '');
      btn.textContent = CATEGORY_LABELS[cat];
      btn.addEventListener('click', () => {
        this.activeCategory = cat;
        this.renderCategoryTabs();
        this.renderPalette();
      });
      this.paletteTabsEl.appendChild(btn);
    }
  }

  private renderPalette(): void {
    renderPaletteThumbnails(
      this.paletteListEl,
      this.activeCategory,
      this.vab.activeDragType,
      (type) => {
        this.audio.init();
        this.vab.startPaletteDrag(type);
        // On compact phones, auto-close parts drawer after picking a part so user sees the grid!
        if (window.innerWidth < 768) {
          this.vabPaletteEl.classList.remove('drawer-open');
        }
      }
    );
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resizeCanvas());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // === MOUSE EVENTS ON CANVAS ===
    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.init();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.mode === 'VAB') {
        this.vab.onPointerDown(sx, sy, e.button, rect.width, rect.height);
        this.renderPalette();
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
        this.renderPalette();
      } else {
        this.isPanning = false;
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (this.mode === 'VAB') this.vab.onPointerLeave();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.86 : 1.16;
        if (this.mode === 'VAB') {
          this.vab.zoomBy(factor);
        } else {
          this.applyFlightZoom(this.camZoom * factor);
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('dblclick', () => {
      if (this.mode === 'FLIGHT') {
        this.manualPanX = 0;
        this.manualPanY = 0;
        this.focusBody = 'VESSEL';
      } else {
        this.vab.fitToRocket(
          this.canvas.parentElement!.clientWidth,
          this.canvas.parentElement!.clientHeight
        );
      }
    });

    // === TOUCH EVENTS (SINGLE-FINGER DRAG/PAN + TWO-FINGER PINCH-TO-ZOOM) ===
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this.audio.init();
        if (e.touches.length === 2) {
          this.isPanning = false;
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          this.pinchStartDist = Math.hypot(dx, dy) || 1;
          this.pinchStartZoom = this.mode === 'VAB' ? this.vab.zoom : this.camZoom;
          return;
        }
        if (e.touches.length === 1) {
          const t = e.touches[0];
          const rect = this.canvas.getBoundingClientRect();
          const sx = t.clientX - rect.left;
          const sy = t.clientY - rect.top;
          if (this.mode === 'VAB') {
            this.vab.onPointerDown(sx, sy, 0, rect.width, rect.height);
            this.renderPalette();
          } else {
            this.isPanning = true;
            this.panStartX = t.clientX;
            this.panStartY = t.clientY;
          }
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        if (e.touches.length === 2 && this.pinchStartDist > 0) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          const ratio = dist / this.pinchStartDist;
          if (this.mode === 'VAB') {
            this.vab.zoom = Math.max(0.4, Math.min(2.6, this.pinchStartZoom * ratio));
          } else {
            this.applyFlightZoom(this.pinchStartZoom * ratio);
          }
          return;
        }
        if (e.touches.length === 1) {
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
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) this.pinchStartDist = 0;
      const t = e.changedTouches[0];
      if (!t) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = t.clientX - rect.left;
      const sy = t.clientY - rect.top;
      if (this.mode === 'VAB') {
        this.vab.onPointerUp(sx, sy, rect.width, rect.height);
        this.renderPalette();
      } else {
        this.isPanning = false;
      }
    });

    // === VERTICAL THROTTLE SLIDER (MOUSE & TOUCH DRAG) ===
    let slidingThrottle = false;
    const setThrottleFromClientY = (clientY: number) => {
      if (!this.playerVessel) return;
      const rect = this.throttleTrack.getBoundingClientRect();
      const frac = 1 - (clientY - rect.top) / rect.height;
      this.playerVessel.throttle = Math.max(0, Math.min(1, frac));
    };

    this.throttleTrack.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.audio.init();
      slidingThrottle = true;
      setThrottleFromClientY(e.clientY);
    });
    window.addEventListener('mousemove', (e) => {
      if (slidingThrottle) setThrottleFromClientY(e.clientY);
    });
    window.addEventListener('mouseup', () => {
      slidingThrottle = false;
    });

    this.throttleTrack.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this.audio.init();
        slidingThrottle = true;
        if (e.touches[0]) setThrottleFromClientY(e.touches[0].clientY);
      },
      { passive: false }
    );
    this.throttleTrack.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        if (slidingThrottle && e.touches[0]) setThrottleFromClientY(e.touches[0].clientY);
      },
      { passive: false }
    );
    this.throttleTrack.addEventListener('touchend', () => {
      slidingThrottle = false;
    });

    document.getElementById('btn-throt-100')?.addEventListener('click', () => {
      this.audio.init();
      if (this.playerVessel) this.playerVessel.throttle = 1;
    });
    document.getElementById('btn-throt-0')?.addEventListener('click', () => {
      this.audio.init();
      if (this.playerVessel) this.playerVessel.throttle = 0;
    });

    // === HOLDABLE PITCH BUTTONS ===
    const bindHold = (id: string, keyName: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (e: Event) => {
        e.preventDefault();
        this.audio.init();
        this.keys.add(keyName);
        el.classList.add('pressed');
      };
      const up = (e: Event) => {
        e.preventDefault();
        this.keys.delete(keyName);
        el.classList.remove('pressed');
      };
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up, { passive: false });
      el.addEventListener('touchcancel', up, { passive: false });
    };
    bindHold('btn-pitch-left', 'a');
    bindHold('btn-pitch-right', 'd');

    // === SAS PILLS ===
    for (const btn of this.sasButtons) {
      btn.addEventListener('click', () => {
        if (!this.playerVessel) return;
        this.audio.init();
        const mode = btn.dataset.sas as SasMode;
        this.playerVessel.sasMode = mode;
        if (mode === 'HOLD') this.playerVessel.sasTargetAngle = this.playerVessel.angle;
        this.audio.playStageClick();
        this.syncSasButtons();
      });
    }

    // === ZOOM CLUSTER ===
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
      if (this.mode === 'VAB') this.vab.zoomBy(1.22);
      else this.applyFlightZoom(this.camZoom * 1.45);
    });
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
      if (this.mode === 'VAB') this.vab.zoomBy(0.82);
      else this.applyFlightZoom(this.camZoom * 0.68);
    });
    document.getElementById('btn-zoom-fit')?.addEventListener('click', () => {
      if (this.mode === 'VAB') {
        this.vab.fitToRocket(
          this.canvas.parentElement!.clientWidth,
          this.canvas.parentElement!.clientHeight
        );
      } else {
        this.manualPanX = 0;
        this.manualPanY = 0;
        this.focusBody = 'VESSEL';
        this.isMapMode = false;
        this.camZoom = 7.5;
      }
    });
    this.btnCamMoon.addEventListener('click', () => {
      if (this.mode !== 'FLIGHT') return;
      this.manualPanX = 0;
      this.manualPanY = 0;
      this.focusBody = this.focusBody === 'MOON' ? 'VESSEL' : 'MOON';
      if (this.focusBody === 'MOON') {
        this.camZoom = 0.0045;
        this.isMapMode = true;
      } else {
        this.camZoom = 7.5;
        this.isMapMode = false;
      }
    });

    // === KEYBOARD ===
    window.addEventListener('keydown', (e) => {
      // Ignore keys when typing in blueprint input
      if (document.activeElement?.tagName === 'INPUT') return;

      const key = e.key.toLowerCase();
      if (this.mode === 'VAB') {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          this.vab.deleteSelected();
        } else if (e.key === 'Escape') {
          this.vab.cancelDrag();
          this.renderPalette();
        } else if ((e.ctrlKey || e.metaKey) && key === 'z') {
          e.preventDefault();
          this.vab.undo();
        } else if ((e.ctrlKey || e.metaKey) && (key === 'y' || (e.shiftKey && key === 'z'))) {
          e.preventDefault();
          this.vab.redo();
        } else if (e.key === '+' || e.key === '=') {
          this.vab.zoomBy(1.18);
        } else if (e.key === '-') {
          this.vab.zoomBy(0.85);
        }
        return;
      }

      // Flight Controls
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.triggerNextStage();
        return;
      }
      if (key === 'm' && !e.repeat) {
        this.toggleMapMode();
        return;
      }
      if (key === 't' && !e.repeat && this.playerVessel) {
        const idx = SAS_CYCLE.indexOf(this.playerVessel.sasMode);
        this.playerVessel.sasMode = SAS_CYCLE[(idx + 1) % SAS_CYCLE.length];
        if (this.playerVessel.sasMode === 'HOLD') {
          this.playerVessel.sasTargetAngle = this.playerVessel.angle;
        }
        this.audio.playStageClick();
        this.syncSasButtons();
        return;
      }
      if (key === 'g' && !e.repeat && this.playerVessel) {
        toggleLandingLegs(this.playerVessel);
        this.audio.playStageClick();
        return;
      }
      if (key === 'p' && !e.repeat && this.playerVessel) {
        triggerParachutes(this.playerVessel);
        this.audio.playChute();
        return;
      }
      if (key === 'v' && !e.repeat) {
        this.showVectors = !this.showVectors;
        this.btnVectors.classList.toggle('active', this.showVectors);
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
      if ((e.key === '+' || e.key === '=') && !e.repeat) {
        this.applyFlightZoom(this.camZoom * 1.4);
        return;
      }
      if (e.key === '-' && !e.repeat) {
        this.applyFlightZoom(this.camZoom * 0.7);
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

    // === VAB TOOLBARS ===
    this.btnSymmetry.addEventListener('click', () => {
      this.vab.symmetry = this.vab.symmetry === 1 ? 2 : 1;
      this.btnSymmetry.textContent = `Sym: ${this.vab.symmetry}x`;
      this.btnSymmetry.classList.toggle('active', this.vab.symmetry === 2);
    });
    this.btnSubdrag.addEventListener('click', () => {
      this.vab.subAssemblyDrag = !this.vab.subAssemblyDrag;
      this.btnSubdrag.classList.toggle('active', this.vab.subAssemblyDrag);
    });
    this.btnComCot.addEventListener('click', () => {
      this.vab.showOverlays = !this.vab.showOverlays;
      this.btnComCot.classList.toggle('active', this.vab.showOverlays);
    });
    this.btnUndo.addEventListener('click', () => this.vab.undo());
    this.btnRedo.addEventListener('click', () => this.vab.redo());
    this.btnClear.addEventListener('click', () => {
      this.extraStageSlots = 0;
      this.vab.clear();
    });

    // Selected Part Toolbar
    document.getElementById('btn-sel-del')?.addEventListener('click', () => this.vab.deleteSelected());
    document.getElementById('btn-sel-dup')?.addEventListener('click', () => this.vab.duplicateSelected());
    document.getElementById('btn-sel-stage-up')?.addEventListener('click', () => {
      const s = this.vab.getSelectedPart();
      if (s && PARTS_CATALOG[s.type].stageable) this.vab.setPartStage(s.id, s.stage + 1);
    });
    document.getElementById('btn-sel-stage-dn')?.addEventListener('click', () => {
      const s = this.vab.getSelectedPart();
      if (s && PARTS_CATALOG[s.type].stageable) this.vab.setPartStage(s.id, Math.max(1, s.stage - 1));
    });

    // Mobile Drawers
    document.getElementById('btn-mob-parts')?.addEventListener('click', () => {
      this.stagingPanelEl.classList.remove('drawer-open');
      this.vabPaletteEl.classList.toggle('drawer-open');
    });
    document.getElementById('btn-mob-stages')?.addEventListener('click', () => {
      this.vabPaletteEl.classList.remove('drawer-open');
      this.stagingPanelEl.classList.toggle('drawer-open');
    });
    document.getElementById('btn-close-palette')?.addEventListener('click', () => {
      this.vabPaletteEl.classList.remove('drawer-open');
    });
    document.getElementById('btn-close-staging')?.addEventListener('click', () => {
      this.stagingPanelEl.classList.remove('drawer-open');
    });

    // === TOP BAR & FLIGHT BUTTONS ===
    this.btnLaunch.addEventListener('click', () => {
      this.audio.init();
      this.launchRocket();
    });
    this.btnRevert.addEventListener('click', () => this.revertToVab());
    this.btnMap.addEventListener('click', () => this.toggleMapMode());
    this.btnVectors.addEventListener('click', () => {
      this.showVectors = !this.showVectors;
      this.btnVectors.classList.toggle('active', this.showVectors);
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

    const onStageBtn = () => {
      this.audio.init();
      this.triggerNextStage();
    };
    this.btnStageNow.addEventListener('click', onStageBtn);
    this.btnStageHud.addEventListener('click', onStageBtn);

    this.btnChutes.addEventListener('click', () => {
      if (!this.playerVessel) return;
      this.audio.init();
      triggerParachutes(this.playerVessel);
      this.audio.playChute();
    });
    this.btnLegs.addEventListener('click', () => {
      if (!this.playerVessel) return;
      this.audio.init();
      toggleLandingLegs(this.playerVessel);
      this.audio.playStageClick();
    });

    for (const btn of this.warpButtons) {
      btn.addEventListener('click', () => {
        this.setWarp(Number(btn.dataset.warp));
      });
    }

    // === PRESETS & BLUEPRINTS MODAL ===
    this.btnPresets.addEventListener('click', () => this.openPresetsModal());
    document.getElementById('btn-close-presets')?.addEventListener('click', () => {
      this.modalPresets.classList.add('hidden');
    });
    this.modalPresets.addEventListener('click', (e) => {
      if (e.target === this.modalPresets) this.modalPresets.classList.add('hidden');
    });
    document.getElementById('btn-save-bp')?.addEventListener('click', () => {
      const inp = document.getElementById('input-bp-name') as HTMLInputElement;
      if (inp.value.trim()) {
        this.vab.saveBlueprint(inp.value);
        inp.value = '';
        this.renderPresetsModalContent();
      }
    });

    // === MISSIONS MODAL ===
    this.btnMissions.addEventListener('click', () => this.openMissionsModal());
    document.getElementById('btn-close-missions')?.addEventListener('click', () => {
      this.modalMissions.classList.add('hidden');
    });
    this.modalMissions.addEventListener('click', (e) => {
      if (e.target === this.modalMissions) this.modalMissions.classList.add('hidden');
    });
  }

  private openPresetsModal(): void {
    this.renderPresetsModalContent();
    this.modalPresets.classList.remove('hidden');
  }

  private renderPresetsModalContent(): void {
    const fleetList = document.getElementById('preset-fleet-list')!;
    fleetList.innerHTML = '';
    for (const pr of PRESET_FLEET) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-item';
      btn.innerHTML = `<div class="preset-item-title">${pr.name}</div><div class="preset-item-sub">${pr.subtitle}</div>`;
      btn.addEventListener('click', () => {
        this.audio.init();
        this.extraStageSlots = 0;
        this.vab.loadPreset(pr.id);
        this.vab.fitToRocket(
          this.canvas.parentElement!.clientWidth,
          this.canvas.parentElement!.clientHeight
        );
        this.modalPresets.classList.add('hidden');
        if (this.mode === 'FLIGHT') this.revertToVab();
      });
      fleetList.appendChild(btn);
    }

    const bpList = document.getElementById('saved-bp-list')!;
    const saved = this.vab.listBlueprints();
    if (saved.length === 0) {
      bpList.innerHTML = '<div style="font-size:11px;color:#94a3b8">No saved blueprints yet.</div>';
      return;
    }
    bpList.innerHTML = '';
    for (const bp of saved) {
      const row = document.createElement('div');
      row.className = 'bp-row';
      row.innerHTML = `<span>${bp.name} (${bp.parts.length} parts)</span>`;
      const actions = document.createElement('div');
      actions.className = 'bp-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn-mini';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => {
        this.vab.loadBlueprint(bp.name);
        this.vab.fitToRocket(
          this.canvas.parentElement!.clientWidth,
          this.canvas.parentElement!.clientHeight
        );
        this.modalPresets.classList.add('hidden');
        if (this.mode === 'FLIGHT') this.revertToVab();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini';
      delBtn.style.color = '#f87171';
      delBtn.textContent = 'Del';
      delBtn.addEventListener('click', () => {
        this.vab.deleteBlueprint(bp.name);
        this.renderPresetsModalContent();
      });

      actions.appendChild(loadBtn);
      actions.appendChild(delBtn);
      row.appendChild(actions);
      bpList.appendChild(row);
    }
  }

  private openMissionsModal(): void {
    const list = document.getElementById('missions-list')!;
    list.innerHTML = '';
    for (const m of MISSIONS) {
      const done = this.missions.isCompleted(m.id);
      const row = document.createElement('div');
      row.className = 'mission-row' + (done ? ' done' : '');
      row.innerHTML = `
        <span class="mission-icon">${m.icon}</span>
        <div class="mission-info">
          <div class="mission-title">${m.title}</div>
          <div class="mission-desc">${m.description}</div>
        </div>
        <span class="mission-check">${done ? '✓ DONE' : '—'}</span>
      `;
      list.appendChild(row);
    }
    this.modalMissions.classList.remove('hidden');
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
    this.btnLaunch.disabled = !stats.hasCommand;
    this.btnUndo.disabled = !this.vab.canUndo();
    this.btnRedo.disabled = !this.vab.canRedo();

    // Selected part floating bar
    const sel = this.vab.getSelectedPart();
    if (sel && this.mode === 'VAB') {
      const def = PARTS_CATALOG[sel.type];
      this.selPartNameEl.textContent = def.shortName + (def.stageable ? ` (S${sel.stage})` : '');
      this.vabSelectedBarEl.classList.remove('hidden');
      const stgUp = document.getElementById('btn-sel-stage-up')!;
      const stgDn = document.getElementById('btn-sel-stage-dn')!;
      stgUp.classList.toggle('hidden', !def.stageable);
      stgDn.classList.toggle('hidden', !def.stageable);
    } else {
      this.vabSelectedBarEl.classList.add('hidden');
    }

    this.renderStagingStack(stats.stages);
  }

  private renderStagingStack(stageStats?: Record<number, { deltaV: number; burnTime: number; twr: number }>): void {
    const parts =
      this.mode === 'VAB'
        ? this.vab.parts
        : this.playerVessel
          ? this.playerVessel.parts
          : [];

    const statsMap = stageStats ?? (this.mode === 'VAB' ? this.vab.computeStats().stages : {});
    const stageableParts = parts.filter((p) => PARTS_CATALOG[p.type].stageable);
    const maxPartStage = stageableParts.reduce((m, p) => Math.max(m, p.stage), 1);
    const totalStages = Math.max(2, maxPartStage) + (this.mode === 'VAB' ? this.extraStageSlots : 0);

    this.stagingListEl.innerHTML = '';

    for (let st = 1; st <= totalStages; st++) {
      const group = document.createElement('div');
      group.className = 'stage-group';
      group.dataset.stage = String(st);

      if (this.mode === 'FLIGHT' && this.playerVessel) {
        if (st < this.playerVessel.nextStage) group.classList.add('completed');
        else if (st === this.playerVessel.nextStage) group.classList.add('active-next');
      }

      if (this.mode === 'VAB') {
        group.addEventListener('dragover', (e) => e.preventDefault());
        group.addEventListener('drop', (e) => {
          e.preventDefault();
          const partId = e.dataTransfer?.getData('text/plain');
          if (partId) this.vab.setPartStage(partId, st);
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

      const stInfo = statsMap[st];
      if (stInfo && this.mode === 'VAB') {
        const metrics = document.createElement('div');
        metrics.className = 'stage-metrics';
        metrics.textContent = `Δv ${Math.round(stInfo.deltaV)}m/s · ${Math.round(stInfo.burnTime)}s · TWR ${stInfo.twr.toFixed(2)}`;
        group.appendChild(metrics);
      }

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
          btnUp.type = 'button';
          btnUp.className = 'stage-move-btn';
          btnUp.textContent = '▲';
          btnUp.addEventListener('click', () => this.vab.setPartStage(p.id, st + 1));

          const btnDn = document.createElement('button');
          btnDn.type = 'button';
          btnDn.className = 'stage-move-btn';
          btnDn.textContent = '▼';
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

  private syncSasButtons(): void {
    const mode = this.playerVessel?.sasMode ?? 'OFF';
    for (const btn of this.sasButtons) {
      btn.classList.toggle('active', btn.dataset.sas === mode);
    }
  }

  public launchRocket(): void {
    const stats = this.vab.computeStats();
    if (!stats.hasCommand) return;

    this.mode = 'FLIGHT';
    this.playerVessel = createVesselFromParts(this.vab.parts);
    this.debrisVessels = [];
    this.particles.clear();
    this.timeWarp = 1;
    this.worldTime = 0;
    this.physicsAccum = 0;
    this.isMapMode = false;
    this.focusBody = 'VESSEL';
    this.camZoom = 7.5;
    this.manualPanX = 0;
    this.manualPanY = 0;
    this.maxAltReached = 0;
    this.keys.clear();

    this.camX = this.playerVessel.x;
    this.camY = this.playerVessel.y;

    this.modeBadge.textContent = 'FLIGHT';
    this.modeBadge.className = 'badge badge-flight';
    this.soiBadge.classList.remove('hidden');

    this.vabStatsEl.classList.add('hidden');
    this.flightTopStatsEl.classList.remove('hidden');
    this.vabPaletteEl.classList.add('hidden');
    this.vabPaletteEl.classList.remove('drawer-open');
    this.stagingPanelEl.classList.remove('drawer-open');
    this.vabToolsBarEl.classList.add('hidden');
    this.vabSelectedBarEl.classList.add('hidden');
    this.vabMobileTabsEl.classList.add('hidden');

    this.flightAlertsEl.classList.remove('hidden');
    this.flightHudLeftEl.classList.remove('hidden');
    this.flightHudBottomEl.classList.remove('hidden');
    this.flightThrottleDockEl.classList.remove('hidden');
    this.flightStageActionEl.classList.remove('hidden');
    this.flightBannerEl.classList.add('hidden');
    this.btnCamMoon.classList.remove('hidden');

    this.btnPresets.classList.add('hidden');
    this.btnLaunch.classList.add('hidden');
    this.btnAddStage.classList.add('hidden');
    this.btnMap.classList.remove('hidden');
    this.btnVectors.classList.remove('hidden');
    this.btnRevert.classList.remove('hidden');

    this.syncSasButtons();
    this.resizeCanvas();
    this.renderStagingStack();
    this.updateWarpButtons(false);
  }

  public revertToVab(): void {
    this.mode = 'VAB';
    this.playerVessel = null;
    this.debrisVessels = [];
    this.particles.clear();
    this.audio.updateThrust(0, 0);
    this.keys.clear();

    this.modeBadge.textContent = 'VAB';
    this.modeBadge.className = 'badge badge-vab';
    this.soiBadge.classList.add('hidden');

    this.vabStatsEl.classList.remove('hidden');
    this.flightTopStatsEl.classList.add('hidden');
    this.vabPaletteEl.classList.remove('hidden');
    this.vabToolsBarEl.classList.remove('hidden');
    this.vabMobileTabsEl.classList.remove('hidden');

    this.flightAlertsEl.classList.add('hidden');
    this.flightHudLeftEl.classList.add('hidden');
    this.flightHudBottomEl.classList.add('hidden');
    this.flightThrottleDockEl.classList.add('hidden');
    this.flightStageActionEl.classList.add('hidden');
    this.flightBannerEl.classList.add('hidden');
    this.btnCamMoon.classList.add('hidden');

    this.btnPresets.classList.remove('hidden');
    this.btnLaunch.classList.remove('hidden');
    this.btnAddStage.classList.remove('hidden');
    this.btnMap.classList.add('hidden');
    this.btnVectors.classList.add('hidden');
    this.btnRevert.classList.add('hidden');

    this.resizeCanvas();
    this.refreshVabUI();
  }

  private triggerNextStage(): void {
    if (!this.playerVessel) return;
    const v = this.playerVessel;

    // Convenience: if on launchpad at 0% throttle and firing Stage 1 liquid engine, hint or auto-raise throttle?
    // Keep realistic control: if throttle === 0 on pad and staging a liquid engine, give a helpful banner!
    const wasPreLaunch = v.state === 'PRE_LAUNCH';
    const res = activateNextStage(v);

    if (res.decoupled) {
      this.debrisVessels.push(...res.debris);
      this.particles.spawnDecouplePuff(v.x, v.y, v.vx, v.vy);
      this.audio.playDecouple();
    } else if (res.chuteArmed) {
      this.audio.playChute();
      this.showBanner('PARACHUTE ARMED (OPENS BELOW 3.5 KM)', 'orbit', 3);
    } else {
      this.audio.playStageClick();
    }

    if (wasPreLaunch && res.ignitedEngine && v.throttle < 0.05) {
      // Check if an SRB lit; if only liquid engine lit at 0% throttle, remind player to slide throttle up!
      const hasSrb = v.parts.some((p) => p.active && PARTS_CATALOG[p.type].isSolid);
      if (!hasSrb) {
        this.showBanner('ENGINE IGNITED — SLIDE THROTTLE UP (OR TAP MAX / Z)', '', 3.5);
      }
    }

    this.renderStagingStack();
  }

  private applyFlightZoom(newZoom: number): void {
    this.camZoom = Math.max(0.0007, Math.min(24, newZoom));
    this.isMapMode = this.camZoom < 0.08;
  }

  private toggleMapMode(): void {
    this.isMapMode = !this.isMapMode;
    this.manualPanX = 0;
    this.manualPanY = 0;
    this.focusBody = this.isMapMode ? 'EARTH' : 'VESSEL';
    this.camZoom = this.isMapMode ? 0.0014 : 7.5;
  }

  private canWarp(): boolean {
    if (!this.playerVessel) return false;
    const rEarth = Math.hypot(this.playerVessel.x, this.playerVessel.y);
    const altEarth = rEarth - R_PLANET;
    if (altEarth < ATMO_HEIGHT && this.playerVessel.state === 'IN_FLIGHT') return false;
    if (this.playerVessel.throttle > 0.005) return false;
    for (const p of this.playerVessel.parts) {
      if (PARTS_CATALOG[p.type].isSolid && p.active && p.fuel > 0) return false;
    }
    return true;
  }

  private setWarp(w: number): void {
    this.timeWarp = w > 1 && !this.canWarp() ? 1 : w;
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
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.simTime += rawDt;

    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) this.missionToastEl.classList.add('hidden');
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0 && this.bannerType !== 'crash') {
        this.flightBannerEl.classList.add('hidden');
      }
    }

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

    const warpBlocked = !this.canWarp();
    if (warpBlocked && this.timeWarp > 1) this.timeWarp = 1;
    this.updateWarpButtons(warpBlocked);

    // Fixed-timestep accumulator (fixes 120Hz iPad / 30fps speed discrepancies!)
    this.physicsAccum += rawDt * this.timeWarp;
    const maxStepsPerFrame = this.timeWarp >= 100 ? 180 : 60;
    const stepDt = this.timeWarp >= 100 ? FIXED_DT * 3 : FIXED_DT;
    let steps = 0;

    while (this.physicsAccum >= stepDt && steps < maxStepsPerFrame) {
      this.physicsAccum -= stepDt;
      this.worldTime += stepDt;
      steps += 1;

      const res = stepVesselPhysics(v, stepDt, this.worldTime);
      if (res.crashed) {
        this.particles.spawnExplosion(v.x, v.y);
        this.audio.playExplosion();
        this.showBanner('VEHICLE DESTROYED ON IMPACT — TAP VAB TO RETRY', 'crash', 999);
      } else if (res.landedBody) {
        if (res.landedBody === 'MOON') {
          this.missions.unlock('moon_landing');
          this.showBanner('🌕 TOUCHDOWN ON LUNA! (THROTTLE UP TO RE-LAUNCH)', 'orbit', 6);
        } else if (this.maxAltReached > 500) {
          this.missions.unlock('safe_landing');
          this.showBanner('🪂 SAFE EARTH LANDING! (THROTTLE UP TO RE-LAUNCH)', 'orbit', 6);
        }
      }

      for (const d of this.debrisVessels) {
        stepVesselPhysics(d, stepDt, this.worldTime);
      }
    }
    if (steps >= maxStepsPerFrame) this.physicsAccum = 0;

    // Spawn particles in real time (1x)
    if (this.timeWarp === 1 && v.state === 'IN_FLIGHT') {
      if (v.burningParts.size > 0 && Math.random() < 0.7) {
        for (const p of v.parts) {
          if (!v.burningParts.has(p.id)) continue;
          const def = PARTS_CATALOG[p.type];
          const lx = (p.x - v.comPxX) / PX_PER_METER;
          const ly = (p.y - def.height / 2 - v.comPxY) / PX_PER_METER;
          const wd = localToWorldDelta(lx, ly, v.angle);
          const exhaustDir = localToWorldDelta(0, -1, v.angle);
          this.particles.spawnExhaustSmoke(
            v.x + wd.wx,
            v.y + wd.wy,
            v.vx + exhaustDir.wx * 38,
            v.vy + exhaustDir.wy * 38,
            Boolean(def.isSolid)
          );
        }
      }
      if (v.reentryHeat > 0.25 && Math.random() < v.reentryHeat) {
        this.particles.spawnReentrySpark(v.x, v.y, v.vx, v.vy);
      }
    }
    this.particles.update(rawDt);

    const telem = computeTelemetry(v, this.worldTime);
    if (telem.soi === 'EARTH' && telem.altitude > this.maxAltReached) {
      this.maxAltReached = telem.altitude;
    }

    // Check Missions
    if (telem.soi === 'EARTH' && telem.altitude > 100 && v.state === 'IN_FLIGHT') {
      this.missions.unlock('liftoff');
    }
    if (telem.soi === 'EARTH' && telem.altitude > ATMO_HEIGHT) {
      this.missions.unlock('space');
    }
    if (telem.soi === 'EARTH' && !telem.isEscaping && telem.periapsis > ATMO_HEIGHT) {
      this.missions.unlock('earth_orbit');
    }
    if (telem.soi === 'MOON') {
      this.missions.unlock('moon_soi');
      if (!telem.isEscaping && telem.periapsis > 500 && telem.apoapsis < SOI_MOON - R_MOON) {
        this.missions.unlock('moon_orbit');
      }
    }

    const thrustRatio = v.mass > 0 ? v.activeThrust / (v.mass * 9.81) : 0;
    this.audio.updateThrust(thrustRatio, telem.airDensity / 1.225);

    // Camera target
    const moon = getMoonState(this.worldTime);
    if (this.focusBody === 'EARTH') {
      this.camX = this.manualPanX;
      this.camY = this.manualPanY;
    } else if (this.focusBody === 'MOON') {
      this.camX = moon.x + this.manualPanX;
      this.camY = moon.y + this.manualPanY;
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
    const moon = getMoonState(this.worldTime);

    // Sky-to-space background
    const atmoFrac =
      telem.soi === 'EARTH' ? Math.max(0, Math.min(1, 1 - telem.altitude / ATMO_HEIGHT)) : 0;
    const skyR = Math.round(2 + atmoFrac * 20);
    const skyG = Math.round(6 + atmoFrac * 68);
    const skyB = Math.round(23 + atmoFrac * 150);
    ctx.fillStyle = `rgb(${skyR}, ${skyG}, ${skyB})`;
    ctx.fillRect(0, 0, width, height);

    // Stars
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

    const earthCenter = worldToScreen(0, 0);
    const rPlanetPx = R_PLANET * this.camZoom;
    const rAtmoPx = (R_PLANET + ATMO_HEIGHT) * this.camZoom;

    // Moon orbit path ring (in map view)
    if (this.camZoom < 0.02) {
      ctx.beginPath();
      ctx.arc(earthCenter.sx, earthCenter.sy, MOON_ORBIT_R * this.camZoom, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Earth Atmosphere glow
    if (rAtmoPx > 4) {
      const atmoGrad = ctx.createRadialGradient(
        earthCenter.sx,
        earthCenter.sy,
        rPlanetPx * 0.99,
        earthCenter.sx,
        earthCenter.sy,
        rAtmoPx
      );
      atmoGrad.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
      atmoGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.12)');
      atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.beginPath();
      ctx.arc(earthCenter.sx, earthCenter.sy, rAtmoPx, 0, Math.PI * 2);
      ctx.fillStyle = atmoGrad;
      ctx.fill();
    }

    // Earth Body
    ctx.beginPath();
    ctx.arc(earthCenter.sx, earthCenter.sy, rPlanetPx, 0, Math.PI * 2);
    ctx.fillStyle = '#0f2942';
    ctx.fill();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = Math.max(1.5, Math.min(7, this.camZoom * 1.8));
    ctx.stroke();

    // Launchpad & horizon landmarks when zoomed near Earth surface
    if (this.camZoom > 0.2) {
      const pad = worldToScreen(0, R_PLANET);
      // Distant mountains silhouette
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.moveTo(pad.sx - 240 * this.camZoom, pad.sy + 4 * this.camZoom);
      ctx.lineTo(pad.sx - 130 * this.camZoom, pad.sy - 32 * this.camZoom);
      ctx.lineTo(pad.sx - 55 * this.camZoom, pad.sy + 2 * this.camZoom);
      ctx.lineTo(pad.sx + 70 * this.camZoom, pad.sy + 2 * this.camZoom);
      ctx.lineTo(pad.sx + 150 * this.camZoom, pad.sy - 42 * this.camZoom);
      ctx.lineTo(pad.sx + 260 * this.camZoom, pad.sy + 4 * this.camZoom);
      ctx.closePath();
      ctx.fill();

      // Concrete launchpad & gantry tower
      ctx.fillStyle = '#475569';
      ctx.fillRect(pad.sx - 24 * this.camZoom, pad.sy, 48 * this.camZoom, 5 * this.camZoom);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(pad.sx - 18 * this.camZoom, pad.sy - 34 * this.camZoom, 3.5 * this.camZoom, 34 * this.camZoom);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(pad.sx - 18 * this.camZoom, pad.sy - 24 * this.camZoom, 12 * this.camZoom, 1.8 * this.camZoom);
    }

    // Orbiting Moon (Luna)
    const moonScreen = worldToScreen(moon.x, moon.y);
    const rMoonPx = R_MOON * this.camZoom;
    const rSoiPx = SOI_MOON * this.camZoom;

    if (this.camZoom < 0.05) {
      // Luna SOI boundary
      ctx.beginPath();
      ctx.arc(moonScreen.sx, moonScreen.sy, rSoiPx, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (rMoonPx >= 1.5) {
      ctx.beginPath();
      ctx.arc(moonScreen.sx, moonScreen.sy, Math.max(3, rMoonPx), 0, Math.PI * 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1, Math.min(4, this.camZoom * 1.4));
      ctx.stroke();

      // Subtle moon craters
      if (rMoonPx > 14) {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.35)';
        ctx.beginPath();
        ctx.arc(moonScreen.sx - rMoonPx * 0.32, moonScreen.sy - rMoonPx * 0.2, rMoonPx * 0.16, 0, Math.PI * 2);
        ctx.arc(moonScreen.sx + rMoonPx * 0.28, moonScreen.sy + rMoonPx * 0.25, rMoonPx * 0.22, 0, Math.PI * 2);
        ctx.arc(moonScreen.sx + rMoonPx * 0.15, moonScreen.sy - rMoonPx * 0.42, rMoonPx * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this.camZoom < 0.05) {
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillStyle = '#fde047';
        ctx.fillText('LUNA', moonScreen.sx + Math.max(6, rMoonPx) + 6, moonScreen.sy + 4);
      }
    }

    // Real-time 2-Body RK4 Trajectory
    if (vessel.state === 'IN_FLIGHT') {
      const traj = predictTrajectoryRK4(
        vessel.x,
        vessel.y,
        vessel.vx,
        vessel.vy,
        vessel.mass,
        this.worldTime
      );
      renderTrajectory(ctx, traj, worldToScreen);
    }

    // Particles (exhaust smoke, decouple puffs, explosions)
    this.particles.render(ctx, worldToScreen, this.camZoom);

    // Debris & Player Vessel
    for (const d of this.debrisVessels) {
      this.renderVessel(ctx, d, worldToScreen);
    }
    if (vessel.state !== 'CRASHED') {
      this.renderVessel(ctx, vessel, worldToScreen);
    }

    // Debug Vector Overlay (CoM, Velocity, Thrust)
    if (this.showVectors && vessel.state !== 'CRASHED') {
      this.renderDebugVectors(ctx, vessel, telem, worldToScreen);
    }
  }

  private renderDebugVectors(
    ctx: CanvasRenderingContext2D,
    v: Vessel,
    telem: OrbitalTelemetry,
    worldToScreen: (wx: number, wy: number) => { sx: number; sy: number }
  ): void {
    const p = worldToScreen(v.x, v.y);
    ctx.save();

    // Velocity vector (green)
    if (telem.speed > 1) {
      const len = Math.min(90, 22 + telem.speed * 0.1);
      const vx = Math.sin(telem.progradeAngle) * len;
      const vy = -Math.cos(telem.progradeAngle) * len;
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(p.sx + vx, p.sy + vy);
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText('V', p.sx + vx + 4, p.sy + vy);
    }

    // Thrust vector (orange)
    if (v.activeThrust > 100) {
      const mag = Math.hypot(v.thrustFx, v.thrustFy) || 1;
      const len = Math.min(85, 26 + (v.activeThrust / 150000) * 35);
      const tx = (v.thrustFx / mag) * len;
      const ty = -(v.thrustFy / mag) * len;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(p.sx + tx, p.sy + ty);
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText('T', p.sx + tx + 4, p.sy + ty);
    }

    // CoM Crosshair (yellow)
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  private renderVessel(
    ctx: CanvasRenderingContext2D,
    v: Vessel,
    worldToScreen: (wx: number, wy: number) => { sx: number; sy: number }
  ): void {
    const pos = worldToScreen(v.x, v.y);

    if (this.camZoom < 0.2) {
      ctx.save();
      ctx.translate(pos.sx, pos.sy);
      ctx.rotate(v.angle);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fillStyle = v.isPlayer ? '#38bdf8' : '#94a3b8';
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const scale = this.camZoom / PX_PER_METER;
    ctx.save();
    ctx.translate(pos.sx, pos.sy);
    ctx.rotate(v.angle);
    ctx.scale(scale, scale);

    // Reentry plasma bow-shock glow
    if (v.reentryHeat > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, v.reentryHeat);
      const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 75);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
      glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.55)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 75, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const p of v.parts) {
      const def = PARTS_CATALOG[p.type];
      const lx = p.x - v.comPxX;
      const ly = -(p.y - v.comPxY);
      ctx.save();
      ctx.translate(lx, ly);
      drawPart(ctx, def, {
        isFiring: v.burningParts.has(p.id),
        throttle: def.isSolid ? 1 : v.throttle,
        gimbalAngle: def.isEngine && !def.isSolid ? v.gimbalAngle : 0,
        fuelRatio: def.fuelCapacity > 0 ? p.fuel / def.fuelCapacity : undefined,
        time: this.simTime,
        partX: p.x,
        deployProgress: p.deployProgress ?? 0,
        rcsInput: def.isRcs ? v.gimbalInput : 0,
        heatRatio: v.reentryHeat
      });
      ctx.restore();
    }

    ctx.restore();
  }

  private updateFlightHud(v: Vessel, telem: OrbitalTelemetry): void {
    const fmtAlt = (m: number) =>
      Math.abs(m) >= 10000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;

    this.soiBadge.textContent = telem.soi === 'MOON' ? 'LUNA SOI' : 'EARTH';
    this.hudAlt.textContent = fmtAlt(telem.altitude);
    this.hudVel.textContent = `${telem.speed.toFixed(1)} m/s`;
    this.hudAp.textContent = telem.isEscaping ? 'ESCAPE' : fmtAlt(telem.apoapsis);
    this.hudPe.textContent = fmtAlt(telem.periapsis);
    this.hudTwr.textContent = `TWR ${telem.twr.toFixed(2)}`;

    // Throttle slider UI
    const tPct = Math.round(v.throttle * 100);
    this.hudThrottlePct.textContent = `${tPct}%`;
    this.throttleFill.style.height = `${tPct}%`;
    this.throttleThumb.style.bottom = `${tPct}%`;

    // Fuel bars
    const sfRatio = telem.stageFuelMax > 0 ? (telem.stageFuel / telem.stageFuelMax) * 100 : 0;
    this.hudStageFuel.textContent = `${Math.round(telem.stageFuel)} kg`;
    this.hudStageFuelFill.style.width = `${sfRatio}%`;

    const tfRatio = telem.totalFuelMax > 0 ? (telem.totalFuel / telem.totalFuelMax) * 100 : 0;
    this.hudTotalFuel.textContent = `${Math.round(telem.totalFuel)} kg`;
    this.hudTotalFuelFill.style.width = `${tfRatio}%`;

    // Parachute & Landing Leg quick buttons
    this.btnChutes.classList.toggle('hidden', !telem.hasChutes);
    this.btnChutes.classList.toggle('active', telem.chutesActive);
    this.btnChutes.textContent = telem.chutesActive ? '🪂 CHUTE ON' : '🪂 CHUTE (P)';

    this.btnLegs.classList.toggle('hidden', !telem.hasLegs);
    this.btnLegs.classList.toggle('active', telem.legsDeployed);
    this.btnLegs.textContent = telem.legsDeployed ? '🦵 LEGS OUT' : '🦵 LEGS (G)';

    // Alerts: Maneuver Helper, Stage Empty, Reentry Heat
    if (v.state === 'IN_FLIGHT' && telem.circApDeltaV !== null && Math.abs(telem.circApDeltaV) > 5) {
      const sign = telem.circApDeltaV >= 0 ? '+' : '';
      this.maneuverPillEl.textContent = `Circ @ Ap: ${sign}${Math.round(telem.circApDeltaV)} m/s`;
      this.maneuverPillEl.classList.remove('hidden');
    } else if (v.state === 'IN_FLIGHT' && telem.circPeDeltaV !== null && telem.isEscaping) {
      this.maneuverPillEl.textContent = `Capture @ Pe: ${Math.round(telem.circPeDeltaV)} m/s`;
      this.maneuverPillEl.classList.remove('hidden');
    } else {
      this.maneuverPillEl.classList.add('hidden');
    }

    this.stageEmptyPillEl.classList.toggle('hidden', !telem.stageEmptyWarning);

    if (telem.reentryHeat > 0.15) {
      this.reentryPctEl.textContent = `${Math.round(telem.reentryHeat * 100)}%`;
      this.reentryPillEl.classList.remove('hidden');
    } else {
      this.reentryPillEl.classList.add('hidden');
    }

    this.renderNavball(v, telem);
  }

  private renderNavball(v: Vessel, telem: OrbitalTelemetry): void {
    const ctx = this.navballCtx;
    const w = this.navballCanvas.width;
    const h = this.navballCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) / 2 - 6;

    ctx.clearRect(0, 0, w, h);

    let pitchRel = v.angle - telem.radialUpAngle;
    while (pitchRel > Math.PI) pitchRel -= Math.PI * 2;
    while (pitchRel < -Math.PI) pitchRel += Math.PI * 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-pitchRel);

    ctx.fillStyle = telem.soi === 'MOON' ? '#1e293b' : '#0284c7';
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 1.5);
    ctx.fillStyle = telem.soi === 'MOON' ? '#475569' : '#78350f';
    ctx.fillRect(-r * 1.5, 0, r * 3, r * 1.5);

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, 0);
    ctx.lineTo(r * 1.5, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 1;
    for (const off of [-28, -14, 14, 28]) {
      ctx.beginPath();
      ctx.moveTo(-12, off);
      ctx.lineTo(12, off);
      ctx.stroke();
    }
    ctx.restore();

    if (telem.speed > 2) {
      let proRel = telem.progradeAngle - v.angle;
      while (proRel > Math.PI) proRel -= Math.PI * 2;
      while (proRel < -Math.PI) proRel += Math.PI * 2;

      const px = cx + Math.sin(proRel) * (r * 0.68);
      const py = cy - Math.cos(proRel) * (r * 0.68);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, py - 8.5);
      ctx.lineTo(px, py - 5.5);
      ctx.moveTo(px - 8.5, py);
      ctx.lineTo(px - 5.5, py);
      ctx.moveTo(px + 5.5, py);
      ctx.lineTo(px + 8.5, py);
      ctx.stroke();

      let retRel = telem.retrogradeAngle - v.angle;
      while (retRel > Math.PI) retRel -= Math.PI * 2;
      while (retRel < -Math.PI) retRel += Math.PI * 2;

      const rx = cx + Math.sin(retRel) * (r * 0.68);
      const ry = cy - Math.cos(retRel) * (r * 0.68);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
      ctx.moveTo(rx - 3.8, ry - 3.8);
      ctx.lineTo(rx + 3.8, ry + 3.8);
      ctx.moveTo(rx + 3.8, ry - 3.8);
      ctx.lineTo(rx - 3.8, ry + 3.8);
      ctx.stroke();
    }

    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 4);
    ctx.lineTo(cx, cy - 5);
    ctx.lineTo(cx + 9, cy + 4);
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

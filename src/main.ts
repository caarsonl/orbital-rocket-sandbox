import { RocketAudio } from './audio';
import { VabEditor, renderPaletteThumbnails } from './builder';
import {
  BODY_ORDER,
  BodyId,
  BodyState,
  SOLAR_SYSTEM,
  TARGETABLE_BODIES,
  getAllBodyStates
} from './celestial';
import { ParticleSystem } from './effects';
import { CONTRACTS, CareerManager, ContractDef } from './missions';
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
  ManeuverNode,
  OrbitalTelemetry,
  SandboxConfig,
  SasMode,
  Vessel,
  activateNextStage,
  computeTelemetry,
  createIssStationVessel,
  createVesselFromParts,
  dockVessels,
  findDockableVessel,
  getAttachedRocketParts,
  getVesselHelioPos,
  localToWorldDelta,
  stepVesselPhysics,
  teleportVesselToOrbit,
  toggleAirbrakes,
  toggleLandingLegs,
  triggerParachutes
} from './physics';
import {
  PredictedTrajectory,
  predictManeuverTrajectory,
  predictTrajectoryRK4,
  renderTrajectory
} from './trajectory';

type GameMode = 'VAB' | 'FLIGHT';
type PovMode = 'AUTO' | 'HORIZON' | 'WORLD';

const WARP_LEVELS = [1, 5, 25, 100, 1000, 10000, 100000] as const;
const SAS_CYCLE: SasMode[] = ['HOLD', 'PROGRADE', 'RETROGRADE', 'RADIAL_UP', 'LAND', 'NODE', 'OFF'];
const FIXED_DT = 1 / 60;

interface QuickSaveSnapshot {
  savedAt: string;
  worldTime: number;
  playerVesselId: string;
  vessels: Vessel[];
  maneuverNode: ManeuverNode | null;
}

class GameApp {
  private mode: GameMode = 'VAB';
  private activeCategory: PartCategory = 'command';

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private navballCanvas: HTMLCanvasElement;
  private navballCtx: CanvasRenderingContext2D;
  private graphsCanvas: HTMLCanvasElement;
  private graphsCtx: CanvasRenderingContext2D;

  private audio = new RocketAudio();
  private particles = new ParticleSystem();
  private career: CareerManager;
  private vab: VabEditor;

  private worldVessels: Vessel[] = [];
  private playerVessel: Vessel | null = null;
  private maneuverNode: ManeuverNode | null = null;
  private targetBodyId: BodyId | null = 'LUNA';
  private lastTrajectory: PredictedTrajectory | null = null;
  private quickSave: QuickSaveSnapshot | null = null;

  private sandbox: SandboxConfig = {
    infiniteFuel: false,
    unbreakable: false,
    noHeatDamage: false,
    noDrag: false
  };

  private timeWarp = 1;
  private autoWarpTargetUt: number | null = null;
  private isMapMode = false;
  private camViewMode: 'VESSEL' | 'PLANET' | 'SYSTEM' = 'VESSEL';
  private povMode: PovMode = 'AUTO';
  private camRotation = 0; // smooth horizon-up camera rotation (rad)
  private userZoomedManual = false;
  private showVectors = false;
  private showGraphs = false;
  private tutorialDismissed = false;

  private camZoom = 7.5;
  private camX = 0;
  private camY = 0;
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
  private toastTimer = 0;
  private bannerType: '' | 'orbit' | 'crash' = '';
  private bannerTimer = 0;

  // Rolling telemetry history for live graphs
  private graphHistory: Array<{ alt: number; vel: number; g: number; q: number }> = [];
  private graphSampleTimer = 0;

  private stars: Array<{ x: number; y: number; size: number; alpha: number }> = [];

  // DOM Elements
  private modeBadge = document.getElementById('mode-badge')!;
  private soiBadge = document.getElementById('soi-badge')!;
  private biomeBadge = document.getElementById('biome-badge')!;
  private vabStatsEl = document.getElementById('vab-stats')!;
  private careerPillEl = document.getElementById('career-pill')!;
  private statCashEl = document.getElementById('stat-cash')!;
  private flightTopStatsEl = document.getElementById('flight-top-stats')!;
  private vabPaletteEl = document.getElementById('vab-palette')!;
  private stagingPanelEl = document.getElementById('staging-panel')!;
  private vabToolsBarEl = document.getElementById('vab-tools-bar')!;
  private vabWarningsEl = document.getElementById('vab-warnings')!;
  private vabSelectedBarEl = document.getElementById('vab-selected-bar')!;
  private vabMobileTabsEl = document.getElementById('vab-mobile-tabs')!;
  private selPartNameEl = document.getElementById('sel-part-name')!;

  private flightAlertsEl = document.getElementById('flight-alerts')!;
  private maneuverPillEl = document.getElementById('maneuver-pill')!;
  private stageEmptyPillEl = document.getElementById('stage-empty-pill')!;
  private reentryPillEl = document.getElementById('reentry-pill')!;
  private reentryPctEl = document.getElementById('reentry-pct')!;
  private ablatorPctEl = document.getElementById('ablator-pct')!;

  private tutorialCardEl = document.getElementById('tutorial-card')!;
  private navPanelEl = document.getElementById('nav-panel')!;
  private graphsPanelEl = document.getElementById('graphs-panel')!;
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
  private btnPov = document.getElementById('btn-pov') as HTMLButtonElement;
  private btnNavDrawer = document.getElementById('btn-nav-drawer') as HTMLButtonElement;
  private btnGraphs = document.getElementById('btn-graphs') as HTMLButtonElement;
  private btnVectors = document.getElementById('btn-vectors') as HTMLButtonElement;
  private btnFlightMenu = document.getElementById('btn-flight-menu') as HTMLButtonElement;
  private btnSandbox = document.getElementById('btn-sandbox') as HTMLButtonElement;
  private btnHudToggle = document.getElementById('btn-hud-toggle') as HTMLButtonElement;
  private btnShowHud = document.getElementById('btn-show-hud') as HTMLButtonElement;
  private btnMusic = document.getElementById('btn-music') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnAddStage = document.getElementById('btn-add-stage') as HTMLButtonElement;
  private btnStageNow = document.getElementById('btn-stage-now') as HTMLButtonElement;
  private btnStageHud = document.getElementById('btn-stage-hud') as HTMLButtonElement;
  private btnChutes = document.getElementById('btn-chutes') as HTMLButtonElement;
  private btnLegs = document.getElementById('btn-legs') as HTMLButtonElement;
  private btnBrakes = document.getElementById('btn-brakes') as HTMLButtonElement;
  private btnScience = document.getElementById('btn-science') as HTMLButtonElement;
  private btnDock = document.getElementById('btn-dock') as HTMLButtonElement;
  private btnCamSystem = document.getElementById('btn-cam-system') as HTMLButtonElement;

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
  private hudVvel = document.getElementById('hud-vvel')!;
  private hudHvel = document.getElementById('hud-hvel')!;
  private hudAp = document.getElementById('hud-ap')!;
  private hudPe = document.getElementById('hud-pe')!;
  private landingRadarEl = document.getElementById('landing-radar')!;
  private radarStatusEl = document.getElementById('radar-status')!;
  private radarVvelEl = document.getElementById('radar-vvel')!;
  private radarHvelEl = document.getElementById('radar-hvel')!;
  private radarAltEl = document.getElementById('radar-alt')!;
  private radarStopEl = document.getElementById('radar-stop')!;
  private radarDriftDotEl = document.getElementById('radar-drift-dot')!;
  private btnRadarLandSas = document.getElementById('btn-radar-land-sas') as HTMLButtonElement;
  private hudTwr = document.getElementById('hud-twr')!;
  private hudThrottlePct = document.getElementById('hud-throttle-pct')!;
  private throttleTrack = document.getElementById('throttle-slider-track')!;
  private throttleFill = document.getElementById('throttle-slider-fill')!;
  private throttleThumb = document.getElementById('throttle-slider-thumb')!;
  private hudStageFuel = document.getElementById('hud-stage-fuel')!;
  private hudStageFuelFill = document.getElementById('hud-stage-fuel-fill')!;
  private hudTotalFuel = document.getElementById('hud-total-fuel')!;
  private hudTotalFuelFill = document.getElementById('hud-total-fuel-fill')!;
  private hudEc = document.getElementById('hud-ec')!;
  private hudEcFill = document.getElementById('hud-ec-fill')!;

  private selectTargetEl = document.getElementById('select-target') as HTMLSelectElement;
  private nodeSlidersEl = document.getElementById('node-sliders')!;
  private nodeProRange = document.getElementById('node-pro-range') as HTMLInputElement;
  private nodeRadRange = document.getElementById('node-rad-range') as HTMLInputElement;
  private nodeProVal = document.getElementById('node-pro-val')!;
  private nodeRadVal = document.getElementById('node-rad-val')!;
  private nodeReadoutEl = document.getElementById('node-readout')!;
  private vesselsListEl = document.getElementById('vessels-list')!;

  private paletteTabsEl = document.getElementById('palette-tabs')!;
  private paletteListEl = document.getElementById('palette-list')!;
  private stagingListEl = document.getElementById('staging-list')!;
  private warpButtons = Array.from(document.querySelectorAll('.warp-btn')) as HTMLButtonElement[];
  private sasButtons = Array.from(document.querySelectorAll('.sas-pill')) as HTMLButtonElement[];

  private modalPresets = document.getElementById('modal-presets')!;
  private modalMissions = document.getElementById('modal-missions')!;
  private modalFlightMenu = document.getElementById('modal-flight-menu')!;
  private modalSandbox = document.getElementById('modal-sandbox')!;

  constructor() {
    this.canvas = document.getElementById('main-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.navballCanvas = document.getElementById('navball-canvas') as HTMLCanvasElement;
    this.navballCtx = this.navballCanvas.getContext('2d')!;
    this.graphsCanvas = document.getElementById('graphs-canvas') as HTMLCanvasElement;
    this.graphsCtx = this.graphsCanvas.getContext('2d')!;

    this.generateStars();
    this.career = new CareerManager((c) => this.onContractUnlocked(c));

    // Seed persistent Orbital Space Station (ISS) in LEO!
    this.worldVessels = [createIssStationVessel()];

    this.vab = new VabEditor(() => {
      this.refreshVabUI();
    });

    this.populateTargetSelect();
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
    for (let i = 0; i < 300; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.7 + Math.random() * 1.6,
        alpha: 0.3 + Math.random() * 0.7
      });
    }
  }

  private populateTargetSelect(): void {
    this.selectTargetEl.innerHTML = '<option value="">None</option>';
    for (const id of TARGETABLE_BODIES) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = SOLAR_SYSTEM[id].name;
      if (id === this.targetBodyId) opt.selected = true;
      this.selectTargetEl.appendChild(opt);
    }
  }

  private onContractUnlocked(c: ContractDef): void {
    this.updateMissionCounter();
    this.missionToastEl.textContent = `${c.icon} ${c.title} (+$${c.rewardCash.toLocaleString()}, +${c.rewardScience} 🧪)`;
    this.missionToastEl.classList.remove('hidden');
    this.toastTimer = 4.8;
    this.audio.playChute();
  }

  private updateMissionCounter(): void {
    const p = this.career.getProgress();
    this.missionCountEl.textContent = `${p.done}/${p.total}`;
    this.careerPillEl.classList.toggle('hidden', this.career.playMode !== 'CONTRACTS');
    this.statCashEl.textContent = `${Math.round(this.career.cash / 1000)}k`;
  }

  private showBanner(text: string, type: '' | 'orbit' | 'crash', durationSec = 4.5): void {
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
        if (window.innerWidth < 768) {
          this.vabPaletteEl.classList.remove('drawer-open');
        }
      }
    );
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resizeCanvas());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // === MOUSE ON CANVAS ===
    let downScreenX = 0;
    let downScreenY = 0;

    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.init();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      downScreenX = sx;
      downScreenY = sy;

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
        if (this.isPanning && this.isMapMode && Math.hypot(sx - downScreenX, sy - downScreenY) < 7) {
          this.tryPlaceManeuverNodeAtScreen(sx, sy, rect.width, rect.height);
        }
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
        const factor = e.deltaY > 0 ? 0.85 : 1.18;
        if (this.mode === 'VAB') this.vab.zoomBy(factor);
        else this.applyFlightZoom(this.camZoom * factor);
      },
      { passive: false }
    );

    this.canvas.addEventListener('dblclick', () => {
      if (this.mode === 'FLIGHT') {
        this.manualPanX = 0;
        this.manualPanY = 0;
        this.camViewMode = 'VESSEL';
      } else {
        this.vab.fitToRocket(
          this.canvas.parentElement!.clientWidth,
          this.canvas.parentElement!.clientHeight
        );
      }
    });

    // === TOUCH (DRAG/PAN + 2-FINGER PINCH-TO-ZOOM) ===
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
          downScreenX = sx;
          downScreenY = sy;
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
            this.vab.zoom = Math.max(0.35, Math.min(2.6, this.pinchStartZoom * ratio));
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
        if (this.isPanning && this.isMapMode && Math.hypot(sx - downScreenX, sy - downScreenY) < 10) {
          this.tryPlaceManeuverNodeAtScreen(sx, sy, rect.width, rect.height);
        }
        this.isPanning = false;
      }
    });

    // === VERTICAL THROTTLE SLIDER ===
    let slidingThrottle = false;
    const setThrottleFromY = (clientY: number) => {
      if (!this.playerVessel) return;
      const rect = this.throttleTrack.getBoundingClientRect();
      const frac = 1 - (clientY - rect.top) / rect.height;
      this.playerVessel.throttle = Math.max(0, Math.min(1, frac));
    };

    this.throttleTrack.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.audio.init();
      slidingThrottle = true;
      setThrottleFromY(e.clientY);
    });
    window.addEventListener('mousemove', (e) => {
      if (slidingThrottle) setThrottleFromY(e.clientY);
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
        if (e.touches[0]) setThrottleFromY(e.touches[0].clientY);
      },
      { passive: false }
    );
    this.throttleTrack.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        if (slidingThrottle && e.touches[0]) setThrottleFromY(e.touches[0].clientY);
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

    // === ZOOM & SOLAR SYSTEM BUTTONS ===
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
      if (this.mode === 'VAB') this.vab.zoomBy(1.22);
      else this.applyFlightZoom(this.camZoom * 1.55);
    });
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
      if (this.mode === 'VAB') this.vab.zoomBy(0.82);
      else this.applyFlightZoom(this.camZoom * 0.62);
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
        this.userZoomedManual = false;
        this.camViewMode = 'VESSEL';
        this.isMapMode = false;
        this.camZoom = 7.5;
      }
    });
    this.btnCamSystem.addEventListener('click', () => {
      if (this.mode !== 'FLIGHT') return;
      this.manualPanX = 0;
      this.manualPanY = 0;
      this.userZoomedManual = true;
      if (this.camViewMode !== 'SYSTEM') {
        this.camViewMode = 'SYSTEM';
        this.isMapMode = true;
        this.camZoom = 0.0000038;
      } else {
        this.camViewMode = 'VESSEL';
        this.isMapMode = false;
        this.userZoomedManual = false;
        this.camZoom = 7.5;
      }
    });
    this.btnPov.addEventListener('click', () => {
      const order: PovMode[] = ['AUTO', 'HORIZON', 'WORLD'];
      this.povMode = order[(order.indexOf(this.povMode) + 1) % order.length];
      this.btnPov.textContent = `POV: ${this.povMode}`;
      this.userZoomedManual = false;
      this.audio.playStageClick();
    });
    this.btnRadarLandSas.addEventListener('click', () => {
      if (!this.playerVessel) return;
      this.audio.init();
      this.playerVessel.sasMode = this.playerVessel.sasMode === 'LAND' ? 'HOLD' : 'LAND';
      this.syncSasButtons();
      this.audio.playStageClick();
    });

    // === KEYBOARD ===
    window.addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'SELECT') {
        return;
      }
      const key = e.key.toLowerCase();

      if (this.mode === 'VAB') {
        if (e.key === 'Delete' || e.key === 'Backspace') this.vab.deleteSelected();
        else if (e.key === 'Escape') {
          this.vab.cancelDrag();
          this.renderPalette();
        } else if (key === 'r') this.vab.rotateSelected();
        else if ((e.ctrlKey || e.metaKey) && key === 'z') {
          e.preventDefault();
          this.vab.undo();
        } else if ((e.ctrlKey || e.metaKey) && (key === 'y' || (e.shiftKey && key === 'z'))) {
          e.preventDefault();
          this.vab.redo();
        } else if (e.key === '+' || e.key === '=') this.vab.zoomBy(1.18);
        else if (e.key === '-') this.vab.zoomBy(0.85);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.triggerNextStage();
        return;
      }
      if (key === 'm' && !e.repeat) {
        this.toggleMapMode();
        return;
      }
      if (key === 'h' && !e.repeat) {
        this.toggleCleanHud();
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
      if (key === 'b' && !e.repeat && this.playerVessel) {
        toggleAirbrakes(this.playerVessel);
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
        this.applyFlightZoom(this.camZoom * 1.45);
        return;
      }
      if (e.key === '-' && !e.repeat) {
        this.applyFlightZoom(this.camZoom * 0.68);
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

    // === VAB TOOLBARS & INSPECTOR ===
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

    document.getElementById('btn-sel-rot')?.addEventListener('click', () => this.vab.rotateSelected());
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
    document.getElementById('sel-fuel-range')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.vab.setSelectedFuelPercent(val);
    });
    document.getElementById('sel-thrust-range')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.vab.setSelectedThrustLimit(val);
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

    // === NAV / MANEUVER / VESSELS PANEL ===
    this.btnNavDrawer.addEventListener('click', () => {
      this.navPanelEl.classList.toggle('hidden');
      this.btnNavDrawer.classList.toggle('active', !this.navPanelEl.classList.contains('hidden'));
      this.renderVesselsList();
    });
    document.getElementById('btn-close-nav')?.addEventListener('click', () => {
      this.navPanelEl.classList.add('hidden');
      this.btnNavDrawer.classList.remove('active');
    });
    this.selectTargetEl.addEventListener('change', () => {
      this.targetBodyId = (this.selectTargetEl.value as BodyId) || null;
    });

    document.getElementById('btn-warp-ap')?.addEventListener('click', () => {
      if (this.lastTrajectory?.apoapsisPoint) {
        this.startAutoWarpTo(this.lastTrajectory.apoapsisPoint.ut - 12);
      } else {
        this.showBanner('NO APOAPSIS AVAILABLE TO WARP TO', '', 2.5);
      }
    });
    document.getElementById('btn-warp-pe')?.addEventListener('click', () => {
      if (this.lastTrajectory?.periapsisPoint) {
        this.startAutoWarpTo(this.lastTrajectory.periapsisPoint.ut - 12);
      } else {
        this.showBanner('NO PERIAPSIS AVAILABLE TO WARP TO', '', 2.5);
      }
    });
    document.getElementById('btn-warp-node')?.addEventListener('click', () => {
      if (this.maneuverNode) {
        this.startAutoWarpTo(this.maneuverNode.ut - 10);
      } else {
        this.showBanner('CREATE A MANEUVER NODE FIRST', '', 2.5);
      }
    });

    document.getElementById('btn-node-ap')?.addEventListener('click', () => this.createNodeAtApsis('AP'));
    document.getElementById('btn-node-pe')?.addEventListener('click', () => this.createNodeAtApsis('PE'));
    document.getElementById('btn-node-clear')?.addEventListener('click', () => {
      this.maneuverNode = null;
      this.syncNodeSliders();
    });
    this.nodeProRange.addEventListener('input', () => {
      if (!this.maneuverNode) return;
      this.maneuverNode.progradeDv = Number(this.nodeProRange.value);
      this.nodeProVal.textContent = `${this.maneuverNode.progradeDv} m/s`;
    });
    this.nodeRadRange.addEventListener('input', () => {
      if (!this.maneuverNode) return;
      this.maneuverNode.radialDv = Number(this.nodeRadRange.value);
      this.nodeRadVal.textContent = `${this.maneuverNode.radialDv} m/s`;
    });

    // === GRAPHS, TUTORIAL & CLEAN HUD ===
    this.btnGraphs.addEventListener('click', () => {
      this.showGraphs = !this.showGraphs;
      this.graphsPanelEl.classList.toggle('hidden', !this.showGraphs);
      this.btnGraphs.classList.toggle('active', this.showGraphs);
    });
    document.getElementById('btn-close-graphs')?.addEventListener('click', () => {
      this.showGraphs = false;
      this.graphsPanelEl.classList.add('hidden');
      this.btnGraphs.classList.remove('active');
    });
    document.getElementById('btn-close-tut')?.addEventListener('click', () => {
      this.tutorialDismissed = true;
      this.tutorialCardEl.classList.add('hidden');
    });
    this.btnHudToggle.addEventListener('click', () => this.toggleCleanHud());
    this.btnShowHud.addEventListener('click', () => this.toggleCleanHud());

    // === TOP BAR & FLIGHT UTILITIES ===
    this.btnLaunch.addEventListener('click', () => {
      this.audio.init();
      this.launchRocket();
    });
    this.btnMap.addEventListener('click', () => this.toggleMapMode());
    this.btnVectors.addEventListener('click', () => {
      this.showVectors = !this.showVectors;
      this.btnVectors.classList.toggle('active', this.showVectors);
    });
    this.btnMusic.addEventListener('click', () => {
      const on = this.audio.toggleMusic();
      this.btnMusic.classList.toggle('active', on);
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
    this.btnBrakes.addEventListener('click', () => {
      if (!this.playerVessel) return;
      this.audio.init();
      toggleAirbrakes(this.playerVessel);
      this.audio.playStageClick();
    });
    this.btnScience.addEventListener('click', () => this.runScienceExperiment());
    this.btnDock.addEventListener('click', () => this.tryDockNow());

    for (const btn of this.warpButtons) {
      btn.addEventListener('click', () => {
        this.autoWarpTargetUt = null;
        this.setWarp(Number(btn.dataset.warp));
      });
    }

    // === MODALS ===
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
    document.getElementById('btn-export-bp')?.addEventListener('click', () => {
      const json = this.vab.exportBlueprintJson();
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(json).catch(() => {});
      }
      window.prompt('Copy Rocket Blueprint JSON:', json);
    });
    document.getElementById('btn-import-bp')?.addEventListener('click', () => {
      const raw = window.prompt('Paste Rocket Blueprint JSON:');
      if (raw && this.vab.importBlueprintJson(raw)) {
        this.vab.fitToRocket(
          this.canvas.parentElement!.clientWidth,
          this.canvas.parentElement!.clientHeight
        );
        this.modalPresets.classList.add('hidden');
      }
    });

    // Missions / Contracts Modal
    this.btnMissions.addEventListener('click', () => this.openMissionsModal());
    document.getElementById('btn-close-missions')?.addEventListener('click', () => {
      this.modalMissions.classList.add('hidden');
    });
    this.modalMissions.addEventListener('click', (e) => {
      if (e.target === this.modalMissions) this.modalMissions.classList.add('hidden');
    });
    document.getElementById('btn-mode-sandbox')?.addEventListener('click', () => {
      this.career.setPlayMode('SANDBOX');
      this.updateMissionCounter();
      this.openMissionsModal();
    });
    document.getElementById('btn-mode-contracts')?.addEventListener('click', () => {
      this.career.setPlayMode('CONTRACTS');
      this.updateMissionCounter();
      this.openMissionsModal();
    });

    // Flight Operations Menu (Quick-Save, Quick-Load, Revert, Flight Summary)
    this.btnFlightMenu.addEventListener('click', () => this.openFlightMenuModal());
    document.getElementById('btn-close-flight-menu')?.addEventListener('click', () => {
      this.modalFlightMenu.classList.add('hidden');
    });
    this.modalFlightMenu.addEventListener('click', (e) => {
      if (e.target === this.modalFlightMenu) this.modalFlightMenu.classList.add('hidden');
    });
    document.getElementById('btn-quicksave')?.addEventListener('click', () => {
      this.saveQuickSnapshot();
      this.modalFlightMenu.classList.add('hidden');
    });
    document.getElementById('btn-quickload')?.addEventListener('click', () => {
      if (this.loadQuickSnapshot()) {
        this.modalFlightMenu.classList.add('hidden');
      }
    });
    document.getElementById('btn-revert-pad')?.addEventListener('click', () => {
      this.modalFlightMenu.classList.add('hidden');
      this.launchRocket();
    });
    document.getElementById('btn-revert-vab')?.addEventListener('click', () => {
      this.modalFlightMenu.classList.add('hidden');
      this.revertToVab();
    });

    // Sandbox Settings & Teleport Modal
    this.btnSandbox.addEventListener('click', () => {
      this.modalSandbox.classList.remove('hidden');
    });
    document.getElementById('btn-close-sandbox')?.addEventListener('click', () => {
      this.modalSandbox.classList.add('hidden');
    });
    this.modalSandbox.addEventListener('click', (e) => {
      if (e.target === this.modalSandbox) this.modalSandbox.classList.add('hidden');
    });
    document.getElementById('chk-inf-fuel')?.addEventListener('change', (e) => {
      this.sandbox.infiniteFuel = (e.target as HTMLInputElement).checked;
    });
    document.getElementById('chk-unbreakable')?.addEventListener('change', (e) => {
      this.sandbox.unbreakable = (e.target as HTMLInputElement).checked;
    });
    document.getElementById('chk-no-heat')?.addEventListener('change', (e) => {
      this.sandbox.noHeatDamage = (e.target as HTMLInputElement).checked;
    });
    document.getElementById('chk-no-drag')?.addEventListener('change', (e) => {
      this.sandbox.noDrag = (e.target as HTMLInputElement).checked;
    });
    for (const btn of Array.from(document.querySelectorAll('.tp-btn')) as HTMLButtonElement[]) {
      btn.addEventListener('click', () => {
        if (this.mode === 'VAB') this.launchRocket();
        if (!this.playerVessel) return;
        const bodyId = btn.dataset.body as BodyId;
        const alt = Number(btn.dataset.alt || 15000);
        teleportVesselToOrbit(this.playerVessel, bodyId, alt);
        this.maneuverNode = null;
        this.syncNodeSliders();
        this.camViewMode = 'VESSEL';
        this.isMapMode = false;
        this.camZoom = 3.5;
        this.manualPanX = 0;
        this.manualPanY = 0;
        this.modalSandbox.classList.add('hidden');
        this.showBanner(`TELEPORTED TO ${SOLAR_SYSTEM[bodyId].name.toUpperCase()} ORBIT`, 'orbit', 3.5);
      });
    }
  }

  private toggleCleanHud(): void {
    const collapsed = document.body.classList.toggle('hud-collapsed');
    this.btnShowHud.classList.toggle('hidden', !collapsed);
  }

  private saveQuickSnapshot(): void {
    if (!this.playerVessel) return;
    const cloneVessel = (v: Vessel): Vessel => ({
      ...v,
      parts: v.parts.map((p) => ({ ...p })),
      burningParts: new Set(),
      stats: {
        ...v.stats,
        biomesVisited: [...v.stats.biomesVisited],
        bodiesVisited: [...v.stats.bodiesVisited]
      }
    });
    this.quickSave = {
      savedAt: new Date().toLocaleTimeString(),
      worldTime: this.worldTime,
      playerVesselId: this.playerVessel.id,
      vessels: this.worldVessels.map(cloneVessel),
      maneuverNode: this.maneuverNode ? { ...this.maneuverNode } : null
    };
    this.showBanner(`💾 QUICK-SAVED AT ${this.quickSave.savedAt}`, 'orbit', 3);
  }

  private loadQuickSnapshot(): boolean {
    if (!this.quickSave) {
      this.showBanner('NO QUICK-SAVE SNAPSHOT YET', '', 2.5);
      return false;
    }
    const cloneVessel = (v: Vessel): Vessel => ({
      ...v,
      parts: v.parts.map((p) => ({ ...p })),
      burningParts: new Set(),
      stats: {
        ...v.stats,
        biomesVisited: [...v.stats.biomesVisited],
        bodiesVisited: [...v.stats.bodiesVisited]
      }
    });
    this.worldTime = this.quickSave.worldTime;
    this.worldVessels = this.quickSave.vessels.map(cloneVessel);
    this.playerVessel =
      this.worldVessels.find((v) => v.id === this.quickSave!.playerVesselId) ??
      this.worldVessels[0];
    this.maneuverNode = this.quickSave.maneuverNode ? { ...this.quickSave.maneuverNode } : null;
    this.particles.clear();
    this.timeWarp = 1;
    this.autoWarpTargetUt = null;
    this.syncNodeSliders();
    this.syncSasButtons();
    this.renderStagingStack();
    this.showBanner(`⏪ RESTORED SNAPSHOT (${this.quickSave.savedAt})`, 'orbit', 3);
    return true;
  }

  private tryPlaceManeuverNodeAtScreen(sx: number, sy: number, w: number, h: number): void {
    if (!this.playerVessel || !this.lastTrajectory || this.lastTrajectory.points.length < 4) return;
    const bodySt = getAllBodyStates(this.worldTime)[this.playerVessel.soi];
    let bestDist = 24;
    let bestPt = null;
    for (const pt of this.lastTrajectory.points) {
      if (pt.ut <= this.worldTime + 2) continue;
      const px = w / 2 + (bodySt.x + pt.x - this.camX) * this.camZoom;
      const py = h / 2 - (bodySt.y + pt.y - this.camY) * this.camZoom;
      const d = Math.hypot(px - sx, py - sy);
      if (d < bestDist) {
        bestDist = d;
        bestPt = pt;
      }
    }
    if (bestPt) {
      this.maneuverNode = {
        soi: this.playerVessel.soi,
        ut: bestPt.ut,
        progradeDv: 0,
        radialDv: 0,
        x: bestPt.x,
        y: bestPt.y,
        vx: bestPt.vx,
        vy: bestPt.vy
      };
      this.syncNodeSliders();
      this.navPanelEl.classList.remove('hidden');
      this.btnNavDrawer.classList.add('active');
      this.audio.playStageClick();
    }
  }

  private createNodeAtApsis(which: 'AP' | 'PE'): void {
    if (!this.playerVessel || !this.lastTrajectory) return;
    const apsis = which === 'AP' ? this.lastTrajectory.apoapsisPoint : this.lastTrajectory.periapsisPoint;
    if (!apsis) {
      this.showBanner(`NO ${which} FOUND ON CURRENT TRAJECTORY`, '', 2.5);
      return;
    }
    const pt =
      this.lastTrajectory.points.find((p) => p.ut >= apsis.ut) ??
      this.lastTrajectory.points[Math.floor(this.lastTrajectory.points.length / 2)];
    if (!pt) return;

    const telem = computeTelemetry(this.playerVessel, this.worldTime, null);
    const defaultPro =
      which === 'AP' && telem.circApDeltaV !== null
        ? Math.round(telem.circApDeltaV)
        : which === 'PE' && telem.circPeDeltaV !== null
          ? Math.round(telem.circPeDeltaV)
          : 0;

    this.maneuverNode = {
      soi: this.playerVessel.soi,
      ut: pt.ut,
      progradeDv: Math.max(-1500, Math.min(1500, defaultPro)),
      radialDv: 0,
      x: pt.x,
      y: pt.y,
      vx: pt.vx,
      vy: pt.vy
    };
    this.syncNodeSliders();
    this.audio.playStageClick();
  }

  private syncNodeSliders(): void {
    if (!this.maneuverNode) {
      this.nodeSlidersEl.classList.add('hidden');
      return;
    }
    this.nodeSlidersEl.classList.remove('hidden');
    this.nodeProRange.value = String(Math.round(this.maneuverNode.progradeDv));
    this.nodeRadRange.value = String(Math.round(this.maneuverNode.radialDv));
    this.nodeProVal.textContent = `${Math.round(this.maneuverNode.progradeDv)} m/s`;
    this.nodeRadVal.textContent = `${Math.round(this.maneuverNode.radialDv)} m/s`;
  }

  private startAutoWarpTo(targetUt: number): void {
    if (!this.canWarp()) {
      this.showBanner('CUT THROTTLE & EXIT ATMOSPHERE TO WARP', '', 3);
      return;
    }
    if (targetUt <= this.worldTime + 3) {
      this.showBanner('ALREADY NEAR TARGET POINT', '', 2);
      return;
    }
    this.autoWarpTargetUt = targetUt;
    this.showBanner('⏩ AUTO-WARPING TO TARGET POINT...', 'orbit', 3);
  }

  private runScienceExperiment(): void {
    if (!this.playerVessel) return;
    const telem = computeTelemetry(this.playerVessel, this.worldTime, this.maneuverNode);
    const sit =
      this.playerVessel.state === 'LANDED' || this.playerVessel.state === 'SPLASHED'
        ? `Surface (${telem.biomeName})`
        : telem.altitude > SOLAR_SYSTEM[telem.soi].atmoHeight
          ? 'Orbit'
          : 'Atmosphere';
    const key = `${telem.soi}_${sit}`;
    const gain = telem.soi === 'EARTH' ? 35 : telem.soi === 'LUNA' ? 90 : 180;
    const fresh = this.career.recordScienceExperiment(key, gain);
    this.career.unlock('science_exp');
    this.updateMissionCounter();
    this.audio.playChute();
    if (fresh) {
      this.showBanner(`🧪 SCIENCE LOGGED: ${telem.bodyName} ${sit} (+${gain} 🧪)`, 'orbit', 4);
    } else {
      this.showBanner(`🧪 DATA ALREADY COLLECTED AT ${telem.bodyName} ${sit}`, '', 3);
    }
  }

  private tryDockNow(): void {
    if (!this.playerVessel) return;
    const target = findDockableVessel(this.playerVessel, this.worldVessels);
    if (!target) return;
    dockVessels(this.playerVessel, target);
    this.career.unlock('iss_dock');
    this.audio.playChute();
    this.showBanner(`🔗 DOCKED WITH ${target.name.toUpperCase()} — FUEL & POWER TRANSFERRED!`, 'orbit', 5);
  }

  private renderVesselsList(): void {
    this.vesselsListEl.innerHTML = '';
    for (const v of this.worldVessels) {
      if (v.state === 'CRASHED') continue;
      if (!v.hasControl && !v.isStation && v.id !== this.playerVessel?.id) continue;
      const row = document.createElement('div');
      row.className = 'vessel-row' + (v.id === this.playerVessel?.id ? ' current' : '');
      const altKm = Math.max(0, (Math.hypot(v.x, v.y) - SOLAR_SYSTEM[v.soi].radius) / 1000);
      row.innerHTML = `<span>${v.name} · ${SOLAR_SYSTEM[v.soi].name} ${altKm.toFixed(1)}km</span>`;
      if (v.id !== this.playerVessel?.id) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'btn-mini';
        sw.textContent = 'Fly';
        sw.addEventListener('click', () => {
          if (this.playerVessel) this.playerVessel.isPlayer = false;
          v.isPlayer = true;
          this.playerVessel = v;
          this.maneuverNode = null;
          this.syncNodeSliders();
          this.syncSasButtons();
          this.renderStagingStack();
          this.renderVesselsList();
          this.showBanner(`SWITCHED TO ${v.name.toUpperCase()}`, 'orbit', 3);
        });
        row.appendChild(sw);
      }
      this.vesselsListEl.appendChild(row);
    }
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
    const p = this.career.getProgress();
    document.getElementById('btn-mode-sandbox')?.classList.toggle('active', this.career.playMode === 'SANDBOX');
    document.getElementById('btn-mode-contracts')?.classList.toggle('active', this.career.playMode === 'CONTRACTS');
    document.getElementById('career-summary')!.textContent =
      `$${this.career.cash.toLocaleString()} · ${this.career.science} 🧪 · ${p.stars}/${p.maxStars} ★`;

    const list = document.getElementById('missions-list')!;
    list.innerHTML = '';
    for (const c of CONTRACTS) {
      const done = this.career.isCompleted(c.id);
      const row = document.createElement('div');
      row.className = 'mission-row' + (done ? ' done' : '');
      row.innerHTML = `
        <span class="mission-icon">${c.icon}</span>
        <div class="mission-info">
          <div class="mission-title">${c.title} ${'★'.repeat(c.stars)}</div>
          <div class="mission-desc">${c.description}</div>
          <div class="mission-reward">Reward: $${c.rewardCash.toLocaleString()} · ${c.rewardScience} 🧪</div>
        </div>
        <span class="mission-check">${done ? '✓ DONE' : '—'}</span>
      `;
      list.appendChild(row);
    }
    this.modalMissions.classList.remove('hidden');
  }

  private openFlightMenuModal(): void {
    const sub = document.getElementById('quickload-sub')!;
    sub.textContent = this.quickSave
      ? `Saved at ${this.quickSave.savedAt}`
      : 'No snapshot saved yet';

    const grid = document.getElementById('flight-summary-grid')!;
    if (this.playerVessel) {
      const s = this.playerVessel.stats;
      const fmtAlt = (m: number) => (m >= 10000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
      grid.innerHTML = `
        <div class="summary-item"><div class="preset-item-sub">MAX ALTITUDE</div><div class="preset-item-title">${fmtAlt(s.maxAlt)}</div></div>
        <div class="summary-item"><div class="preset-item-sub">TOP SPEED</div><div class="preset-item-title">${s.maxSpeed.toFixed(1)} m/s</div></div>
        <div class="summary-item"><div class="preset-item-sub">PEAK G-FORCE</div><div class="preset-item-title">${s.peakG.toFixed(2)} G</div></div>
        <div class="summary-item"><div class="preset-item-sub">TOTAL Δv SPENT</div><div class="preset-item-title">${Math.round(s.deltaVSpent)} m/s</div></div>
        <div class="summary-item"><div class="preset-item-sub">WORLDS VISITED</div><div class="preset-item-title">${s.bodiesVisited.join(', ')}</div></div>
        <div class="summary-item"><div class="preset-item-sub">BIOMES LOGGED</div><div class="preset-item-title">${s.biomesVisited.length}</div></div>
      `;
    }
    this.modalFlightMenu.classList.remove('hidden');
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
      'stat-val ' + (stats.stage1Twr >= 1.3 ? 'good' : stats.stage1Twr >= 1.0 ? 'warn' : 'bad');
    this.statDv.textContent = `${Math.round(stats.totalDeltaV)} m/s`;
    this.btnLaunch.disabled = !stats.hasCommand;
    this.btnUndo.disabled = !this.vab.canUndo();
    this.btnRedo.disabled = !this.vab.canRedo();

    // Smart Liftoff Warnings
    if (stats.warnings.length > 0 && this.mode === 'VAB') {
      this.vabWarningsEl.innerHTML = stats.warnings
        .map((w) => `<div class="vab-warn-pill">⚠ ${w}</div>`)
        .join('');
      this.vabWarningsEl.classList.remove('hidden');
    } else {
      this.vabWarningsEl.classList.add('hidden');
    }

    // VAB Part Inspector Floating Bar
    const sel = this.vab.getSelectedPart();
    if (sel && this.mode === 'VAB') {
      const def = PARTS_CATALOG[sel.type];
      this.selPartNameEl.textContent = def.shortName + (def.stageable ? ` (S${sel.stage})` : '');
      this.vabSelectedBarEl.classList.remove('hidden');
      document.getElementById('btn-sel-stage-up')!.classList.toggle('hidden', !def.stageable);
      document.getElementById('btn-sel-stage-dn')!.classList.toggle('hidden', !def.stageable);

      const hasProp = def.fuelCapacity > 0 || Boolean(def.xenonCapacity);
      const fuelWrap = document.getElementById('sel-fuel-wrap')!;
      fuelWrap.classList.toggle('hidden', !hasProp);
      if (hasProp) {
        const pct = sel.fuelPercent ?? 100;
        (document.getElementById('sel-fuel-range') as HTMLInputElement).value = String(pct);
        document.getElementById('sel-fuel-val')!.textContent = `${pct}%`;
      }

      const thrWrap = document.getElementById('sel-thrust-wrap')!;
      thrWrap.classList.toggle('hidden', !def.isEngine);
      if (def.isEngine) {
        const lim = sel.thrustLimit ?? 100;
        (document.getElementById('sel-thrust-range') as HTMLInputElement).value = String(lim);
        document.getElementById('sel-thrust-val')!.textContent = `${lim}%`;
      }
    } else {
      this.vabSelectedBarEl.classList.add('hidden');
    }

    this.renderStagingStack(stats.stages);
  }

  private renderStagingStack(
    stageStats?: Record<number, { deltaV: number; burnTime: number; twr: number }>
  ): void {
    const parts =
      this.mode === 'VAB'
        ? getAttachedRocketParts(this.vab.parts).attached
        : this.playerVessel
          ? this.playerVessel.parts
          : [];

    const statsMap = stageStats ?? (this.mode === 'VAB' ? this.vab.computeStats().stages : {});
    const stageableParts = parts.filter((p) => PARTS_CATALOG[p.type].stageable);
    const maxPartStage = stageableParts.reduce((m, p) => Math.max(m, p.stage), 1);
    const totalStages =
      Math.max(2, maxPartStage) + (this.mode === 'VAB' ? this.extraStageSlots : 0);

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

    // Keep persistent orbiting vessels (ISS + any previous orbital satellites/stations!)
    this.worldVessels = this.worldVessels.filter(
      (v) =>
        v.isStation ||
        (v.hasControl &&
          v.state === 'IN_FLIGHT' &&
          Math.hypot(v.x, v.y) - SOLAR_SYSTEM[v.soi].radius > SOLAR_SYSTEM[v.soi].atmoHeight)
    );
    for (const v of this.worldVessels) v.isPlayer = false;
    if (!this.worldVessels.some((v) => v.isStation)) {
      this.worldVessels.unshift(createIssStationVessel());
    }

    const newCraft = createVesselFromParts(this.vab.parts, `Mission-${this.worldVessels.length}`);
    this.worldVessels.push(newCraft);
    this.playerVessel = newCraft;
    this.maneuverNode = null;
    this.autoWarpTargetUt = null;
    this.graphHistory = [];

    this.mode = 'FLIGHT';
    this.particles.clear();
    this.timeWarp = 1;
    this.physicsAccum = 0;
    this.isMapMode = false;
    this.camViewMode = 'VESSEL';
    this.camZoom = 7.5;
    this.manualPanX = 0;
    this.manualPanY = 0;
    this.keys.clear();

    const bSt = getAllBodyStates(this.worldTime)[newCraft.soi];
    this.camX = bSt.x + newCraft.x;
    this.camY = bSt.y + newCraft.y;

    this.modeBadge.textContent = 'FLIGHT';
    this.modeBadge.className = 'badge badge-flight';
    this.soiBadge.classList.remove('hidden');
    this.biomeBadge.classList.remove('hidden');

    this.vabStatsEl.classList.add('hidden');
    this.flightTopStatsEl.classList.remove('hidden');
    this.vabPaletteEl.classList.add('hidden');
    this.vabPaletteEl.classList.remove('drawer-open');
    this.stagingPanelEl.classList.remove('drawer-open');
    this.vabToolsBarEl.classList.add('hidden');
    this.vabWarningsEl.classList.add('hidden');
    this.vabSelectedBarEl.classList.add('hidden');
    this.vabMobileTabsEl.classList.add('hidden');

    this.flightAlertsEl.classList.remove('hidden');
    this.flightHudLeftEl.classList.remove('hidden');
    this.flightHudBottomEl.classList.remove('hidden');
    this.flightThrottleDockEl.classList.remove('hidden');
    this.flightStageActionEl.classList.remove('hidden');
    this.flightBannerEl.classList.add('hidden');
    this.btnCamSystem.classList.remove('hidden');
    this.navPanelEl.classList.add('hidden');
    this.btnNavDrawer.classList.remove('active');

    if (!this.tutorialDismissed && !this.career.isCompleted('earth_orbit')) {
      this.tutorialCardEl.classList.remove('hidden');
    }

    this.btnPresets.classList.add('hidden');
    this.btnLaunch.classList.add('hidden');
    this.btnAddStage.classList.add('hidden');
    this.btnMap.classList.remove('hidden');
    this.btnPov.classList.remove('hidden');
    this.btnNavDrawer.classList.remove('hidden');
    this.btnGraphs.classList.remove('hidden');
    this.btnVectors.classList.remove('hidden');
    this.btnFlightMenu.classList.remove('hidden');
    this.btnHudToggle.classList.remove('hidden');
    this.landingRadarEl.classList.add('hidden');
    this.camRotation = 0;
    this.userZoomedManual = false;

    this.audio.playBeep(520, 0.08);
    this.syncNodeSliders();
    this.syncSasButtons();
    this.resizeCanvas();
    this.renderStagingStack();
    this.updateWarpButtons(false);
  }

  public revertToVab(): void {
    document.body.classList.remove('hud-collapsed');
    this.btnShowHud.classList.add('hidden');
    this.mode = 'VAB';
    this.playerVessel = null;
    this.maneuverNode = null;
    this.autoWarpTargetUt = null;
    this.particles.clear();
    this.audio.updateThrust(0, 0, false);
    this.keys.clear();

    this.modeBadge.textContent = 'VAB';
    this.modeBadge.className = 'badge badge-vab';
    this.soiBadge.classList.add('hidden');
    this.biomeBadge.classList.add('hidden');

    this.vabStatsEl.classList.remove('hidden');
    this.flightTopStatsEl.classList.add('hidden');
    this.vabPaletteEl.classList.remove('hidden');
    this.vabToolsBarEl.classList.remove('hidden');
    this.vabMobileTabsEl.classList.remove('hidden');

    this.flightAlertsEl.classList.add('hidden');
    this.tutorialCardEl.classList.add('hidden');
    this.navPanelEl.classList.add('hidden');
    this.graphsPanelEl.classList.add('hidden');
    this.landingRadarEl.classList.add('hidden');
    this.flightHudLeftEl.classList.add('hidden');
    this.flightHudBottomEl.classList.add('hidden');
    this.flightThrottleDockEl.classList.add('hidden');
    this.flightStageActionEl.classList.add('hidden');
    this.flightBannerEl.classList.add('hidden');
    this.btnCamSystem.classList.add('hidden');

    this.btnPresets.classList.remove('hidden');
    this.btnLaunch.classList.remove('hidden');
    this.btnAddStage.classList.remove('hidden');
    this.btnMap.classList.add('hidden');
    this.btnPov.classList.add('hidden');
    this.btnNavDrawer.classList.add('hidden');
    this.btnGraphs.classList.add('hidden');
    this.btnVectors.classList.add('hidden');
    this.btnFlightMenu.classList.add('hidden');
    this.btnHudToggle.classList.add('hidden');

    this.resizeCanvas();
    this.refreshVabUI();
  }

  private triggerNextStage(): void {
    if (!this.playerVessel) return;
    const v = this.playerVessel;
    const wasPreLaunch = v.state === 'PRE_LAUNCH';
    const res = activateNextStage(v);

    if (res.decoupled) {
      this.worldVessels.push(...res.debris);
      this.particles.spawnDecouplePuff(v.soi, v.x, v.y, v.vx, v.vy);
      this.audio.playDecouple();
    } else if (res.fairingEjected) {
      this.particles.spawnDecouplePuff(v.soi, v.x, v.y, v.vx, v.vy);
      this.audio.playDecouple();
      this.showBanner('PAYLOAD FAIRING JETTISONED', 'orbit', 2.5);
    } else if (res.chuteArmed) {
      this.audio.playChute();
      this.showBanner('🪂 PARACHUTE ARMED (DEPLOYS BELOW 3.5 KM)', 'orbit', 3);
    } else {
      this.audio.playStageClick();
    }

    if (wasPreLaunch && res.ignitedEngine) {
      this.audio.playBeep(880, 0.14);
      if (v.throttle < 0.05) {
        const hasSrb = v.parts.some((p) => p.active && PARTS_CATALOG[p.type].isSolid);
        if (!hasSrb) {
          this.showBanner('ENGINE IGNITED — SLIDE THROTTLE UP (OR TAP MAX)', '', 3.5);
        }
      }
    }

    this.renderStagingStack();
  }

  private applyFlightZoom(newZoom: number): void {
    this.userZoomedManual = true;
    this.camZoom = Math.max(0.0000022, Math.min(24, newZoom));
    this.isMapMode = this.camZoom < 0.08;
    if (this.camZoom < 0.00003) this.camViewMode = 'SYSTEM';
    else if (this.camViewMode === 'SYSTEM') this.camViewMode = 'VESSEL';
  }

  private toggleMapMode(): void {
    this.isMapMode = !this.isMapMode;
    this.manualPanX = 0;
    this.manualPanY = 0;
    if (this.isMapMode) {
      this.userZoomedManual = true;
      this.camViewMode = 'PLANET';
      this.camZoom = this.playerVessel?.soi === 'SUN' ? 0.0000045 : 0.00065;
    } else {
      this.userZoomedManual = false;
      this.camViewMode = 'VESSEL';
      this.camZoom = 7.5;
    }
  }

  private canWarp(): boolean {
    if (!this.playerVessel) return false;
    const def = SOLAR_SYSTEM[this.playerVessel.soi];
    const alt = Math.hypot(this.playerVessel.x, this.playerVessel.y) - def.radius;
    if (def.atmoHeight > 0 && alt < def.atmoHeight && this.playerVessel.state === 'IN_FLIGHT') {
      return false;
    }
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
    this.autoWarpTargetUt = null;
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

    // Auto-Warp-To logic
    const warpBlocked = !this.canWarp();
    if (warpBlocked) {
      this.timeWarp = 1;
      this.autoWarpTargetUt = null;
    } else if (this.autoWarpTargetUt !== null) {
      const rem = this.autoWarpTargetUt - this.worldTime;
      if (rem <= 1) {
        this.timeWarp = 1;
        this.autoWarpTargetUt = null;
        this.showBanner('ARRIVED AT TARGET POINT (1x)', 'orbit', 2.5);
      } else if (rem > 50000) this.timeWarp = 100000;
      else if (rem > 6000) this.timeWarp = 10000;
      else if (rem > 700) this.timeWarp = 1000;
      else if (rem > 90) this.timeWarp = 100;
      else if (rem > 20) this.timeWarp = 25;
      else this.timeWarp = 5;
    }
    this.updateWarpButtons(warpBlocked);

    // Fixed-timestep physics + particle update (eliminates 120Hz smoke drift!)
    this.physicsAccum += rawDt * this.timeWarp;
    const stepDt =
      this.timeWarp >= 100000
        ? FIXED_DT * 450
        : this.timeWarp >= 10000
          ? FIXED_DT * 50
          : this.timeWarp >= 1000
            ? FIXED_DT * 8
            : this.timeWarp >= 100
              ? FIXED_DT * 3
              : FIXED_DT;
    const maxSteps = 240;
    let steps = 0;
    let bodyStates = getAllBodyStates(this.worldTime);

    while (this.physicsAccum >= stepDt && steps < maxSteps) {
      this.physicsAccum -= stepDt;
      this.worldTime += stepDt;
      steps += 1;
      bodyStates = getAllBodyStates(this.worldTime);

      for (const craft of this.worldVessels) {
        const res = stepVesselPhysics(
          craft,
          stepDt,
          this.worldTime,
          bodyStates,
          this.sandbox,
          craft.id === v.id ? this.maneuverNode : null
        );

        if (craft.id === v.id) {
          if (res.machBoom) {
            this.particles.spawnMachCone(v.soi, v.x, v.y, v.vx, v.vy);
            this.audio.playMachBoom();
            this.career.unlock('mach1');
            this.showBanner('💨 MACH 1 — SONIC BOOM!', 'orbit', 2.5);
          }
          if (res.soiChangedTo) {
            this.maneuverNode = null;
            this.syncNodeSliders();
            this.autoWarpTargetUt = null;
            this.timeWarp = 1;
            const bName = SOLAR_SYSTEM[res.soiChangedTo].name.toUpperCase();
            this.showBanner(`ENTERED ${bName} SPHERE OF INFLUENCE`, 'orbit', 4);
            if (res.soiChangedTo === 'LUNA') this.career.unlock('moon_soi');
            if (res.soiChangedTo === 'SUN') this.career.unlock('heliocentric');
            if (
              res.soiChangedTo === 'JUPITER' ||
              res.soiChangedTo === 'SATURN' ||
              res.soiChangedTo === 'URANUS' ||
              res.soiChangedTo === 'NEPTUNE'
            ) {
              this.career.unlock('outer_planet');
            }
          }
          if (res.crashed) {
            this.particles.spawnExplosion(v.soi, v.x, v.y);
            this.audio.playExplosion();
            this.showBanner(
              res.overheated
                ? '🔥 DESTROYED BY REENTRY HEAT — ADD HEATSHIELD OR RETRO-BURN'
                : '💥 VEHICLE DESTROYED ON IMPACT — TAP 💾 TO RETRY OR QUICK-LOAD',
              'crash',
              999
            );
          } else if (res.landedBody) {
            if (res.splashed) {
              this.particles.spawnWaterSplash(v.soi, v.x, v.y);
            }
            if (res.landedBody === 'LUNA') {
              this.career.unlock('moon_landing');
              this.showBanner('🌕 TOUCHDOWN ON LUNA! (A/D DRIVE ROVER OR THROTTLE UP)', 'orbit', 6);
            } else if (res.landedBody === 'MARS') {
              this.career.unlock('mars_landing');
              this.showBanner('🔴 TOUCHDOWN ON MARS! MISSION LEGENDARY!', 'orbit', 6);
            } else if (res.landedBody === 'EARTH' && v.stats.maxAlt > 500) {
              this.career.unlock('safe_landing');
              this.showBanner(
                res.splashed
                  ? '🌊 SAFE OCEAN SPLASHDOWN! CAPSULE FLOATING'
                  : '🪂 SAFE EARTH LANDING! (THROTTLE UP TO RE-LAUNCH)',
                'orbit',
                6
              );
            }
          }
        }
      }

      // Spawn & advance particles inside fixed physics loop at 1x!
      if (this.timeWarp === 1) {
        if (v.state === 'IN_FLIGHT') {
          const def = SOLAR_SYSTEM[v.soi];
          const alt = Math.hypot(v.x, v.y) - def.radius;
          const airRatio = def.atmoHeight > 0 ? Math.max(0, 1 - alt / def.atmoHeight) : 0;
          if (v.burningParts.size > 0 && airRatio > 0.05 && Math.random() < 0.65) {
            for (const p of v.parts) {
              if (!v.burningParts.has(p.id)) continue;
              const pdef = PARTS_CATALOG[p.type];
              const lx = (p.x - v.comPxX) / PX_PER_METER;
              const ly = (p.y - pdef.height / 2 - v.comPxY) / PX_PER_METER;
              const wd = localToWorldDelta(lx, ly, v.angle);
              const exDir = localToWorldDelta(0, -1, v.angle);
              this.particles.spawnExhaustSmoke(
                v.soi,
                v.x + wd.wx,
                v.y + wd.wy,
                v.vx + exDir.wx * 52,
                v.vy + exDir.wy * 52,
                Boolean(pdef.isSolid),
                airRatio
              );
            }
          }
          if (v.activeThrust > 120000 && alt < 600) {
            this.particles.addShake(Math.min(3.5, (v.activeThrust / 220000) * (1 - alt / 600)));
          }
          if (v.reentryHeat > 0.25 && Math.random() < v.reentryHeat) {
            this.particles.spawnReentrySpark(v.soi, v.x, v.y, v.vx, v.vy);
          }
        }
        this.particles.update(stepDt);
      }
    }
    if (steps >= maxSteps) this.physicsAccum = 0;

    const telem = computeTelemetry(v, this.worldTime, this.maneuverNode);

    // Unlock Contracts & Update First-Orbit Guide
    if (telem.soi === 'EARTH' && telem.altitude > 100 && v.state === 'IN_FLIGHT') {
      this.career.unlock('liftoff');
    }
    if (telem.soi === 'EARTH' && telem.altitude > SOLAR_SYSTEM.EARTH.atmoHeight) {
      this.career.unlock('space');
    }
    if (telem.soi === 'EARTH' && !telem.isEscaping && telem.periapsis > SOLAR_SYSTEM.EARTH.atmoHeight) {
      this.career.unlock('earth_orbit');
    }
    if (telem.soi === 'LUNA' && !telem.isEscaping && telem.periapsis > 500) {
      this.career.unlock('moon_orbit');
    }

    if (!this.tutorialCardEl.classList.contains('hidden')) {
      document.getElementById('tut-1')?.classList.toggle('done', v.state === 'IN_FLIGHT');
      document.getElementById('tut-2')?.classList.toggle('done', telem.altitude > 3000 && Math.abs(v.angle) > 0.35);
      document.getElementById('tut-3')?.classList.toggle('done', telem.apoapsis > 12000);
      document.getElementById('tut-4')?.classList.toggle(
        'done',
        !telem.isEscaping && telem.periapsis > 7000
      );
    }

    // Audio
    const thrustRatio = v.mass > 0 ? v.activeThrust / (v.mass * 9.81) : 0;
    const hasRcs = v.parts.some((p) => PARTS_CATALOG[p.type].isRcs) && Math.abs(v.gimbalInput) > 0.1;
    this.audio.updateThrust(thrustRatio, telem.airDensity / 1.225, hasRcs);

    // Record live telemetry graph sample every 0.25s
    this.graphSampleTimer += rawDt;
    if (this.graphSampleTimer >= 0.25) {
      this.graphSampleTimer = 0;
      this.graphHistory.push({
        alt: telem.altitude / 1000,
        vel: telem.speed,
        g: telem.gForce,
        q: telem.dynamicPressureQ / 1000
      });
      if (this.graphHistory.length > 90) this.graphHistory.shift();
      if (this.showGraphs) this.renderGraphs(v, telem);
    }

    // Camera Position in Heliocentric Coordinates
    const vesselHelio = getVesselHelioPos(v, this.worldTime, bodyStates);
    const curBodySt = bodyStates[v.soi];
    if (this.camViewMode === 'SYSTEM') {
      this.camX = this.manualPanX;
      this.camY = this.manualPanY;
    } else if (this.camViewMode === 'PLANET') {
      this.camX = curBodySt.x + this.manualPanX;
      this.camY = curBodySt.y + this.manualPanY;
    } else {
      this.camX = vesselHelio.hx + this.manualPanX;
      this.camY = vesselHelio.hy + this.manualPanY;
    }

    // Auto-POV: Horizon-Locked Camera when near planet surface / descending for landing
    const useHorizon =
      !this.isMapMode &&
      this.camViewMode === 'VESSEL' &&
      v.soi !== 'SUN' &&
      (this.povMode === 'HORIZON' ||
        (this.povMode === 'AUTO' &&
          (telem.landingApproach ||
            telem.altitude < 12000 ||
            v.state === 'LANDED' ||
            v.state === 'SPLASHED')));
    const targetRot = useHorizon ? telem.radialUpAngle : 0;
    let dRot = targetRot - this.camRotation;
    while (dRot > Math.PI) dRot -= Math.PI * 2;
    while (dRot < -Math.PI) dRot += Math.PI * 2;
    this.camRotation += dRot * Math.min(1, rawDt * 6);
    if (Math.abs(dRot) < 0.0004) this.camRotation = targetRot;

    this.btnPov.classList.toggle('active', useHorizon);
    if (this.povMode === 'AUTO') {
      this.btnPov.textContent = useHorizon ? 'POV: LAND' : 'POV: AUTO';
    }

    // Gentle auto-zoom framing during landing descent (unless user manually zoomed)
    if (
      this.povMode === 'AUTO' &&
      !this.isMapMode &&
      this.camViewMode === 'VESSEL' &&
      telem.landingApproach &&
      !this.userZoomedManual
    ) {
      const idealZoom = Math.max(1.8, Math.min(8.5, 2200 / (telem.altitude + 240)));
      this.camZoom += (idealZoom - this.camZoom) * Math.min(1, rawDt * 1.8);
    }

    this.renderFlightScene(v, telem, bodyStates, width, height);
    this.updateFlightHud(v, telem);
  }

  private renderFlightScene(
    vessel: Vessel,
    telem: OrbitalTelemetry,
    bodyStates: Record<BodyId, BodyState>,
    width: number,
    height: number
  ): void {
    const ctx = this.ctx;
    const curDef = SOLAR_SYSTEM[vessel.soi];

    // Sky-to-space background
    const atmoFrac =
      curDef.atmoHeight > 0
        ? Math.max(0, Math.min(1, 1 - telem.altitude / curDef.atmoHeight))
        : 0;
    let skyR = 2;
    let skyG = 6;
    let skyB = 23;
    if (atmoFrac > 0.01) {
      if (vessel.soi === 'MARS') {
        skyR = Math.round(2 + atmoFrac * 125);
        skyG = Math.round(6 + atmoFrac * 45);
        skyB = Math.round(23 + atmoFrac * 18);
      } else if (vessel.soi === 'VENUS' || vessel.soi === 'TITAN') {
        skyR = Math.round(2 + atmoFrac * 145);
        skyG = Math.round(6 + atmoFrac * 96);
        skyB = Math.round(23 + atmoFrac * 14);
      } else {
        skyR = Math.round(2 + atmoFrac * 20);
        skyG = Math.round(6 + atmoFrac * 68);
        skyB = Math.round(23 + atmoFrac * 150);
      }
    }
    ctx.fillStyle = `rgb(${skyR}, ${skyG}, ${skyB})`;
    ctx.fillRect(0, 0, width, height);

    // Stars
    const starAlpha = Math.max(0, 1 - atmoFrac * 1.3);
    if (starAlpha > 0.02) {
      ctx.fillStyle = '#f8fafc';
      for (const s of this.stars) {
        ctx.globalAlpha = s.alpha * starAlpha;
        ctx.fillRect(s.x * width, s.y * height, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    }

    // Subtle Camera Shake offset
    const shakeX =
      this.particles.shakeIntensity > 0.2
        ? (Math.random() - 0.5) * this.particles.shakeIntensity * 1.4
        : 0;
    const shakeY =
      this.particles.shakeIntensity > 0.2
        ? (Math.random() - 0.5) * this.particles.shakeIntensity * 1.4
        : 0;

    const worldToScreen = (hx: number, hy: number) => ({
      sx: width / 2 + (hx - this.camX) * this.camZoom + shakeX,
      sy: height / 2 - (hy - this.camY) * this.camZoom + shakeY
    });

    // Apply Horizon-Locked POV camera rotation around viewport center
    ctx.save();
    if (Math.abs(this.camRotation) > 0.0005) {
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-this.camRotation);
      ctx.translate(-width / 2, -height / 2);
    }

    // === RENDER ALL 13 CELESTIAL BODIES ===
    for (const id of BODY_ORDER) {
      const def = SOLAR_SYSTEM[id];
      const st = bodyStates[id];
      const sp = worldToScreen(st.x, st.y);
      const rPx = def.radius * this.camZoom;

      // Orbit rings in map/system view
      if (def.parentId && this.camZoom < 0.04) {
        const pSt = bodyStates[def.parentId];
        const pSp = worldToScreen(pSt.x, pSt.y);
        const orbPx = def.orbitRadius * this.camZoom;
        if (orbPx > 8 && orbPx < 24000) {
          ctx.beginPath();
          ctx.arc(pSp.sx, pSp.sy, orbPx, 0, Math.PI * 2);
          ctx.strokeStyle =
            this.targetBodyId === id
              ? 'rgba(250, 204, 21, 0.45)'
              : 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = this.targetBodyId === id ? 1.5 : 1;
          ctx.stroke();
        }
      }

      // Skip drawing body body if totally off-screen
      const maxDrawR = Math.max(def.soiRadius * this.camZoom, rPx * 2.5, 40);
      if (
        sp.sx + maxDrawR < -60 ||
        sp.sx - maxDrawR > width + 60 ||
        sp.sy + maxDrawR < -60 ||
        sp.sy - maxDrawR > height + 60
      ) {
        continue;
      }

      // SOI ring in map view
      if (Number.isFinite(def.soiRadius) && this.camZoom < 0.04) {
        const soiPx = def.soiRadius * this.camZoom;
        if (soiPx > 8 && soiPx < 3000) {
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, soiPx, 0, Math.PI * 2);
          ctx.strokeStyle =
            id === this.targetBodyId
              ? 'rgba(250, 204, 21, 0.35)'
              : 'rgba(148, 163, 184, 0.14)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Saturn / Uranus rings behind/around planet
      if (def.hasRings && rPx > 3) {
        ctx.save();
        ctx.translate(sp.sx, sp.sy);
        ctx.rotate(-0.22);
        ctx.strokeStyle = def.ringColor ?? 'rgba(254, 240, 138, 0.45)';
        ctx.lineWidth = Math.max(2, rPx * 0.35);
        ctx.beginPath();
        ctx.ellipse(0, 0, rPx * 2.05, rPx * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Atmosphere glow or Solar corona
      if ((def.atmoHeight > 0 || def.isStar) && rPx > 2) {
        const rAtmo = def.isStar ? rPx * 2.2 : (def.radius + def.atmoHeight) * this.camZoom;
        const grad = ctx.createRadialGradient(sp.sx, sp.sy, rPx * 0.96, sp.sx, sp.sy, rAtmo);
        grad.addColorStop(0, def.colorAtmo);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, rAtmo, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // Solid planet disk
      const drawR = Math.max(this.camZoom < 0.01 ? 3.5 : 1.5, rPx);
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, drawR, 0, Math.PI * 2);
      ctx.fillStyle = def.colorBody;
      ctx.fill();

      // Surface Biomes Crust Arcs (Earth Ocean/Land/Desert/Ice!)
      if (rPx > 14 && def.biomes.length > 1) {
        ctx.lineWidth = Math.max(2, Math.min(10, this.camZoom * 2.2));
        for (const b of def.biomes) {
          // Our surfaceAngle 0 is +Y (canvas -PI/2), +CW -> canvas angle = surfaceAngle - PI/2
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, rPx, b.startAngle - Math.PI / 2, b.endAngle - Math.PI / 2);
          ctx.strokeStyle = b.color;
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = def.colorCrust;
        ctx.lineWidth = Math.max(1.2, Math.min(6, this.camZoom * 1.6));
        ctx.stroke();
      }

      // Moving clouds on Earth / Venus / Jupiter
      if (def.hasClouds && rPx > 30 && rPx < 12000) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = Math.max(2, rPx * 0.025);
        const cloudR = rPx + Math.min(28, def.atmoHeight * 0.35 * this.camZoom);
        for (let c = 0; c < 6; c++) {
          const baseA = c * 1.05 + this.worldTime * 0.0008;
          ctx.beginPath();
          ctx.arc(sp.sx, sp.sy, cloudR, baseA, baseA + 0.42);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Dynamic Day/Night Terminator Shadow (lit from Sun at (0,0)!)
      if (!def.isStar && rPx > 5 && rPx < 3000) {
        const sunAng = Math.atan2(-st.y, -st.x); // direction to Sun in world (+Y up)
        // Convert to canvas angle (+Y down -> negate y)
        const sunCanvasAng = Math.atan2(st.y, -st.x);
        const darkSideAng = sunCanvasAng + Math.PI;
        ctx.save();
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, drawR + 0.5, darkSideAng - Math.PI / 2, darkSideAng + Math.PI / 2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
        ctx.fill();
        ctx.restore();
        void sunAng;
      }

      // Planet Label in map/system view
      if (this.camZoom < 0.04) {
        ctx.font = '700 10.5px ui-monospace, monospace';
        ctx.fillStyle = this.targetBodyId === id ? '#fde047' : '#cbd5e1';
        ctx.fillText(def.name.toUpperCase(), sp.sx + drawR + 5, sp.sy + 3);
      }
    }

    // Launchpad & Space Center Landmarks on Earth
    if (vessel.soi === 'EARTH' && this.camZoom > 0.2) {
      const eSt = bodyStates.EARTH;
      const pad = worldToScreen(eSt.x, eSt.y + SOLAR_SYSTEM.EARTH.radius);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.beginPath();
      ctx.moveTo(pad.sx - 240 * this.camZoom, pad.sy + 4 * this.camZoom);
      ctx.lineTo(pad.sx - 130 * this.camZoom, pad.sy - 34 * this.camZoom);
      ctx.lineTo(pad.sx - 55 * this.camZoom, pad.sy + 2 * this.camZoom);
      ctx.lineTo(pad.sx + 70 * this.camZoom, pad.sy + 2 * this.camZoom);
      ctx.lineTo(pad.sx + 150 * this.camZoom, pad.sy - 44 * this.camZoom);
      ctx.lineTo(pad.sx + 260 * this.camZoom, pad.sy + 4 * this.camZoom);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.fillRect(pad.sx - 26 * this.camZoom, pad.sy, 52 * this.camZoom, 5 * this.camZoom);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(pad.sx - 18 * this.camZoom, pad.sy - 34 * this.camZoom, 3.5 * this.camZoom, 34 * this.camZoom);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(pad.sx - 18 * this.camZoom, pad.sy - 24 * this.camZoom, 12 * this.camZoom, 1.8 * this.camZoom);
    }

    // Real-time Patched-Conic RK4 Trajectory + Maneuver Preview
    if (vessel.state === 'IN_FLIGHT') {
      const traj = predictTrajectoryRK4(
        vessel.soi,
        vessel.x,
        vessel.y,
        vessel.vx,
        vessel.vy,
        vessel.mass,
        this.worldTime,
        this.sandbox.noDrag,
        this.targetBodyId
      );
      this.lastTrajectory = traj;
      renderTrajectory(ctx, traj, bodyStates[vessel.soi], worldToScreen, false);

      if (this.maneuverNode && this.maneuverNode.soi === vessel.soi) {
        const mTraj = predictManeuverTrajectory(
          this.maneuverNode,
          vessel.mass,
          this.sandbox.noDrag,
          this.targetBodyId
        );
        renderTrajectory(ctx, mTraj, bodyStates[vessel.soi], worldToScreen, true);

        // Draw Maneuver Node diamond marker
        const bSt = bodyStates[vessel.soi];
        const np = worldToScreen(bSt.x + this.maneuverNode.x, bSt.y + this.maneuverNode.y);
        ctx.save();
        ctx.translate(np.sx, np.sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();
      }
    } else {
      this.lastTrajectory = null;
    }

    // Particles
    this.particles.render(ctx, bodyStates, worldToScreen, this.camZoom);

    // Render all persistent vessels (ISS, deployed satellites, debris, player craft!)
    for (const craft of this.worldVessels) {
      if (craft.state === 'CRASHED') continue;
      this.renderVessel(ctx, craft, bodyStates, worldToScreen);
    }

    if (this.showVectors && vessel.state !== 'CRASHED') {
      this.renderDebugVectors(ctx, vessel, telem, bodyStates, worldToScreen);
    }

    ctx.restore();
  }

  private renderDebugVectors(
    ctx: CanvasRenderingContext2D,
    v: Vessel,
    telem: OrbitalTelemetry,
    bodyStates: Record<BodyId, BodyState>,
    worldToScreen: (hx: number, hy: number) => { sx: number; sy: number }
  ): void {
    const h = getVesselHelioPos(v, this.worldTime, bodyStates);
    const p = worldToScreen(h.hx, h.hy);
    ctx.save();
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
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.restore();
  }

  private renderVessel(
    ctx: CanvasRenderingContext2D,
    v: Vessel,
    bodyStates: Record<BodyId, BodyState>,
    worldToScreen: (hx: number, hy: number) => { sx: number; sy: number }
  ): void {
    const h = getVesselHelioPos(v, this.worldTime, bodyStates);
    const pos = worldToScreen(h.hx, h.hy);

    if (this.camZoom < 0.2) {
      ctx.save();
      ctx.translate(pos.sx, pos.sy);
      ctx.rotate(v.angle);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fillStyle = v.isPlayer ? '#38bdf8' : v.isStation ? '#34d399' : '#94a3b8';
      ctx.fill();
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      if (v.isStation) {
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillStyle = '#34d399';
        ctx.fillText('ISS', pos.sx + 9, pos.sy + 3);
      }
      return;
    }

    const scale = this.camZoom / PX_PER_METER;
    const defSoi = SOLAR_SYSTEM[v.soi];
    const alt = Math.hypot(v.x, v.y) - defSoi.radius;
    const airRatio = defSoi.atmoHeight > 0 ? Math.max(0, 1 - alt / defSoi.atmoHeight) : 0;

    ctx.save();
    ctx.translate(pos.sx, pos.sy);
    ctx.rotate(v.angle);
    ctx.scale(scale, scale);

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
        rotation: p.rotation ?? 0,
        deployProgress: p.deployProgress ?? 0,
        rcsInput: def.isRcs ? v.gimbalInput : 0,
        heatRatio: v.reentryHeat,
        airDensityRatio: airRatio
      });
      ctx.restore();
    }

    ctx.restore();
  }

  private renderGraphs(v: Vessel, telem: OrbitalTelemetry): void {
    document.getElementById('graph-g')!.textContent = telem.gForce.toFixed(1);
    document.getElementById('graph-q')!.textContent = `${(telem.dynamicPressureQ / 1000).toFixed(1)} kPa`;
    document.getElementById('graph-dv')!.textContent = `${Math.round(v.stats.deltaVSpent)} m/s`;

    const ctx = this.graphsCtx;
    const w = this.graphsCanvas.width;
    const h = this.graphsCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.graphHistory.length < 2) return;

    const plot = (
      getter: (pt: { alt: number; vel: number; g: number; q: number }) => number,
      color: string,
      minMax: number
    ) => {
      let maxVal = minMax;
      for (const pt of this.graphHistory) maxVal = Math.max(maxVal, getter(pt));
      ctx.beginPath();
      for (let i = 0; i < this.graphHistory.length; i++) {
        const x = (i / (this.graphHistory.length - 1)) * w;
        const y = h - 8 - (getter(this.graphHistory[i]) / maxVal) * (h - 18);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };

    plot((p) => p.alt, '#38bdf8', 5);
    plot((p) => p.vel, '#34d399', 200);
    plot((p) => p.g, '#fbbf24', 5);
    plot((p) => p.q, '#e879f9', 15);
  }

  private updateFlightHud(v: Vessel, telem: OrbitalTelemetry): void {
    const fmtAlt = (m: number) =>
      Math.abs(m) >= 1000000
        ? `${(m / 1000000).toFixed(2)} Mm`
        : Math.abs(m) >= 10000
          ? `${(m / 1000).toFixed(1)} km`
          : `${Math.round(m)} m`;

    this.soiBadge.textContent = telem.bodyName.toUpperCase();
    this.biomeBadge.textContent = telem.biomeName;
    this.hudAlt.textContent = fmtAlt(telem.altitude);
    this.hudVel.textContent = `${telem.speed.toFixed(1)} m/s`;
    const vArrow = telem.verticalSpeed >= 0.5 ? '↑' : telem.verticalSpeed <= -0.5 ? '↓' : '·';
    const hArrow = telem.horizontalSpeed >= 0.5 ? '→' : telem.horizontalSpeed <= -0.5 ? '←' : '·';
    this.hudVvel.textContent = `${vArrow} ${Math.abs(telem.verticalSpeed).toFixed(1)} m/s`;
    this.hudVvel.classList.toggle(
      'bad',
      telem.verticalSpeed < -telem.safeLandingSpeed * 2.5 && telem.altitude < 4000
    );
    this.hudVvel.classList.toggle(
      'warn',
      telem.verticalSpeed < -telem.safeLandingSpeed &&
        telem.verticalSpeed >= -telem.safeLandingSpeed * 2.5 &&
        telem.altitude < 4000
    );
    this.hudVvel.classList.toggle(
      'good',
      telem.verticalSpeed >= -telem.safeLandingSpeed && telem.verticalSpeed < 2 && telem.altitude < 4000
    );
    this.hudHvel.textContent = `${hArrow} ${Math.abs(telem.horizontalSpeed).toFixed(1)} m/s`;
    this.hudAp.textContent = telem.isEscaping ? 'ESCAPE' : fmtAlt(telem.apoapsis);
    this.hudPe.textContent = fmtAlt(telem.periapsis);
    this.hudTwr.textContent = `TWR ${telem.twr.toFixed(2)}`;

    // Landing Radar HUD (auto-opens on planetary descent approach)
    const showRadar = telem.landingApproach && !this.isMapMode && v.state === 'IN_FLIGHT';
    this.landingRadarEl.classList.toggle('hidden', !showRadar);
    if (showRadar) {
      this.radarVvelEl.textContent = `${vArrow} ${telem.verticalSpeed.toFixed(1)} m/s`;
      this.radarHvelEl.textContent = `${hArrow} ${Math.abs(telem.horizontalSpeed).toFixed(1)} m/s`;
      this.radarAltEl.textContent = fmtAlt(telem.altitude);

      const stopDist = telem.suicideBurnDist;
      const burnUrgent =
        stopDist !== null &&
        telem.verticalSpeed < -telem.safeLandingSpeed &&
        stopDist >= telem.altitude * 0.85;
      const safeTouchdown =
        Math.abs(telem.verticalSpeed) <= telem.safeLandingSpeed &&
        Math.abs(telem.horizontalSpeed) <= 8;

      if (burnUrgent) {
        this.radarStopEl.textContent = '🔥 BURN NOW!';
        this.radarStopEl.style.color = '#fb7185';
        this.radarStatusEl.textContent = 'BURN NOW';
        this.radarStatusEl.className = 'radar-status danger';
      } else if (safeTouchdown) {
        this.radarStopEl.textContent = stopDist !== null ? `${Math.round(stopDist)} m` : '0 m';
        this.radarStopEl.style.color = '#4ade80';
        this.radarStatusEl.textContent = 'SAFE SPEED';
        this.radarStatusEl.className = 'radar-status safe';
      } else {
        this.radarStopEl.textContent =
          stopDist !== null && stopDist > 0 ? `${Math.round(stopDist)} m` : 'NO ENGINE';
        this.radarStopEl.style.color = '#fbbf24';
        this.radarStatusEl.textContent = 'DESCENT';
        this.radarStatusEl.className = 'radar-status warn';
      }

      const driftPct = Math.max(6, Math.min(94, 50 + telem.horizontalSpeed * 0.6));
      this.radarDriftDotEl.style.left = `${driftPct}%`;
      this.btnRadarLandSas.classList.toggle('active', v.sasMode === 'LAND');
      this.btnRadarLandSas.textContent =
        v.sasMode === 'LAND' ? '✓ LAND SAS ACTIVE' : '🎯 Enable LAND SAS';
    }

    const tPct = Math.round(v.throttle * 100);
    this.hudThrottlePct.textContent = `${tPct}%`;
    this.throttleFill.style.height = `${tPct}%`;
    this.throttleThumb.style.bottom = `${tPct}%`;

    const sfRatio = telem.stageFuelMax > 0 ? (telem.stageFuel / telem.stageFuelMax) * 100 : 0;
    this.hudStageFuel.textContent = `${Math.round(telem.stageFuel)} kg`;
    this.hudStageFuelFill.style.width = `${sfRatio}%`;

    const tfRatio = telem.totalFuelMax > 0 ? (telem.totalFuel / telem.totalFuelMax) * 100 : 0;
    this.hudTotalFuel.textContent = `${Math.round(telem.totalFuel)} kg`;
    this.hudTotalFuelFill.style.width = `${tfRatio}%`;

    const ecPct = telem.electricMax > 0 ? Math.round((telem.electricCharge / telem.electricMax) * 100) : 100;
    this.hudEc.textContent = `${ecPct}%`;
    this.hudEcFill.style.width = `${ecPct}%`;

    // Utility quick buttons
    this.btnChutes.classList.toggle('hidden', !telem.hasChutes);
    this.btnChutes.classList.toggle('active', telem.chutesActive);
    this.btnLegs.classList.toggle('hidden', !telem.hasLegs);
    this.btnLegs.classList.toggle('active', telem.legsDeployed);
    this.btnBrakes.classList.toggle('hidden', !telem.hasAirbrakes);
    this.btnBrakes.classList.toggle('active', telem.airbrakesDeployed);
    this.btnScience.classList.toggle('hidden', !telem.hasScienceLab);

    const dockable = findDockableVessel(v, this.worldVessels);
    this.btnDock.classList.toggle('hidden', !dockable);

    // Maneuver readout & Top Alerts
    if (this.maneuverNode && this.maneuverNode.soi === v.soi) {
      const tSign = telem.nodeTimeTo >= 0 ? 'T-' : 'T+';
      this.nodeReadoutEl.textContent = `Δv ${Math.round(telem.nodeBurnDv)} m/s · Burn ${telem.nodeBurnTime.toFixed(1)}s · ${tSign}${Math.abs(Math.round(telem.nodeTimeTo))}s`;
      this.maneuverPillEl.textContent = `NODE: ${Math.round(telem.nodeBurnDv)} m/s (${tSign}${Math.abs(Math.round(telem.nodeTimeTo))}s)`;
      this.maneuverPillEl.classList.remove('hidden');
    } else if (v.state === 'IN_FLIGHT' && telem.circApDeltaV !== null && Math.abs(telem.circApDeltaV) > 5) {
      const sign = telem.circApDeltaV >= 0 ? '+' : '';
      this.maneuverPillEl.textContent = `Circ @ Ap: ${sign}${Math.round(telem.circApDeltaV)} m/s`;
      this.maneuverPillEl.classList.remove('hidden');
    } else {
      this.maneuverPillEl.classList.add('hidden');
    }

    this.stageEmptyPillEl.classList.toggle('hidden', !telem.stageEmptyWarning);

    if (telem.reentryHeat > 0.15) {
      this.reentryPctEl.textContent = `${Math.round(telem.reentryHeat * 100)}%`;
      this.ablatorPctEl.textContent = `${Math.round(telem.ablator)}%`;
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
    ctx.fillStyle = telem.soi === 'LUNA' || telem.soi === 'CERES' ? '#1e293b' : '#0284c7';
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 1.5);
    ctx.fillStyle = telem.soi === 'MARS' ? '#9a3412' : telem.soi === 'LUNA' ? '#475569' : '#78350f';
    ctx.fillRect(-r * 1.5, 0, r * 3, r * 1.5);

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, 0);
    ctx.lineTo(r * 1.5, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.5)';
    ctx.lineWidth = 1;
    for (const off of [-28, -14, 14, 28]) {
      ctx.beginPath();
      ctx.moveTo(-12, off);
      ctx.lineTo(12, off);
      ctx.stroke();
    }
    ctx.restore();

    const drawNavMarker = (worldAng: number, color: string, kind: 'pro' | 'ret' | 'asc' | 'node') => {
      let rel = worldAng - v.angle;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const mx = cx + Math.sin(rel) * (r * 0.68);
      const my = cy - Math.cos(rel) * (r * 0.68);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      if (kind === 'pro') {
        ctx.beginPath();
        ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind === 'ret') {
        ctx.beginPath();
        ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
        ctx.moveTo(mx - 3.6, my - 3.6);
        ctx.lineTo(mx + 3.6, my + 3.6);
        ctx.moveTo(mx + 3.6, my - 3.6);
        ctx.lineTo(mx - 3.6, my + 3.6);
        ctx.stroke();
      } else {
        // Diamond for Ascent Target or Maneuver Node
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-4.5, -4.5, 9, 9);
        ctx.restore();
      }
    };

    if (telem.speed > 2) {
      drawNavMarker(telem.progradeAngle, '#4ade80', 'pro');
      drawNavMarker(telem.retrogradeAngle, '#fbbf24', 'ret');
    }
    if (telem.ascentTargetAngle !== null) {
      drawNavMarker(telem.ascentTargetAngle, '#38bdf8', 'asc');
    }
    if (telem.nodeBurnAngle !== null) {
      drawNavMarker(telem.nodeBurnAngle, '#e879f9', 'node');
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

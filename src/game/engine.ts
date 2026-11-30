import { SoundEngine, type SfxKind } from './audio.ts';
import {
  DFN,
  DIFFICULTY,
  FACTORY_DEFS,
  NEWT,
  NOPWR,
  OWNER_CODE,
  SAVE_KEYS,
  SPEEDS,
  TOOLS,
  UNIT_FACTORY_Z,
  UNIT_MAX,
  createAttackUnitDefs,
  isTurretTile,
  newCost,
  rgbTuple,
  turInfo,
} from './config.ts';
import { buildingCost, classicUpgradeCost, demolishRefund, stepEconomyAndTribes } from './economy.ts';
import { createGrid, createInitialTribes, populateTerrain } from './mapGen.ts';
import { computeCityStats, computeDisabledTurretIds, computePoweredMap } from './powerGrid.ts';
import { IsometricRenderer2D } from './render2d.ts';
import { IsometricRenderer3D } from './render3d.ts';
import { TURRETS, TURRET_MAX_LEVEL, levelMults } from './turretRules.ts';
import { TurretSystem } from './turretSystem.ts';
import type {
  BodyState,
  CitySummary,
  DifficultyKey,
  Enemy,
  EnemyStructure,
  FXItem,
  FactoryInspectSnapshot,
  GameMode,
  GamePhase,
  HudSnapshot,
  Tile,
  TribeStats,
  TurretInspectSnapshot,
  TurretInstance,
  UndoCommand,
  Unit,
  UnitDef,
  WaveQueueItem,
} from './types.ts';
import { findUnitPath, unitCostPerSec, unitGroupAllowed } from './unitsLogic.ts';
import { createEnemy, createWaveSchedule, waveDuration } from './waves.ts';

interface MountTargets {
  scrollEl: HTMLDivElement;
  wrapEl: HTMLDivElement;
  canvas2d: HTMLCanvasElement;
  canvas3d: HTMLCanvasElement;
}

interface SnapTileState {
  z: string | null;
  r: number;
  t: number;
  ammo: string;
  cd: number;
  b: number;
  unitType?: string;
  building?: { type: string; progress: number } | null;
  hp?: number;
}

declare global {
  interface Window {
    __attackMapDebug?: () => Record<string, unknown>;
  }
}

export class FeeteamEngine {
  private onSnapshot: (snap: HudSnapshot) => void;
  private sound = new SoundEngine();
  private renderer2d = new IsometricRenderer2D();
  private renderer3d: IsometricRenderer3D | null = null;
  private mounts: MountTargets | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;

  // Core state
  private mode: GameMode = 'survival';
  private phase: GamePhase = 'menu';
  private paused = false;
  private win: boolean | null = null;
  private df: DifficultyKey = 'medium';
  private spdIdx = 0;
  private owner = false;
  private soundEnabled = true;

  // Map dimensions & camera
  private N = 64;
  private CX = 32;
  private CY = 32;
  private zoom = 1;
  private zv = 1;
  private zTarget = 1;
  private zFx = 0;
  private zFy = 0;
  private zvTimer: number | null = null;
  private tw = 28;
  private th = 14;
  private W = 1792;
  private H = 910;
  private ox = 896;
  private oy = 14;
  private dpr = 1;
  private wheelBusy = 0;
  private scrollBusy = 0;
  private pinchStart = 0;
  private pinchZoom = 1;
  private pinchActive = false;

  // Pointer interactions
  private sp0: [number, number] | null = null;
  private dragging = false;
  private panDragging = false;
  private panStartScroll: [number, number] = [0, 0];
  private dragCell: [number, number] | null = null;
  private wireA: [number, number] | null = null;

  // World data
  private G: Tile[][] = [];
  private TR: TribeStats[] = createInitialTribes();
  private NZ: number[][] = [];
  private PO: number[][] = [];
  private statsSummary: CitySummary = {
    S: {},
    jobs: 0,
    PWR: [],
    hoN: 0,
    rc: 0,
    rl: 0,
  };
  private powerDirty = true;
  private work = 1;
  private avgH = 0;

  // Resources & waves
  private cu = 100;
  private pb = 20;
  private iron = 120;
  private power = 120;
  private powerCap = 1000;
  private core = 100;
  private coreMaxHp = 100;
  private wave = 0;
  private wt = 0;
  private boss = 0;
  private tick = 0;
  private coreCd = 0;
  private elapsedSec = 0;
  private kills = 0;

  // Tool & selection
  private tool = 'h';
  private tribe = 0;
  private tcur = 't1';
  private ovl: 0 | 1 | 2 = 0;
  private msg = '';
  private alerts: string[] = [];
  private undoStack: UndoCommand[] = [];
  private tpCoords: [number, number] | null = null;
  private factoryCoords: [number, number] | null = null;

  // Combat entities
  private E: Enemy[] = [];
  private Q: WaveQueueItem[] = [];
  private FX: FXItem[] = [];
  private TS: TurretSystem;
  private TSM = new Map<string, TurretInstance>();

  // Attack units & mission structures
  private UNIT_DEFS: Record<string, UnitDef> = createAttackUnitDefs();
  private UNITS: Unit[] = [];
  private unitNextId = 1;
  private unitSelected = new Set<number>();
  private unitDragRect: [number, number, number, number] | null = null;
  private unitCommand: { mode: 'move' | 'attack' | 'protect' | 'follow' | 'return'; unitIds: number[] } | null = null;
  private enemyCore: EnemyStructure | null = null;
  private enemyTurrets: EnemyStructure[] = [];

  // Loop & throttling
  private rafId = 0;
  private lastTs = 0;
  private lastHudPush = 0;
  private unitDragClearTimer: number | null = null;
  private cleanupFns: Array<() => void> = [];

  constructor(onSnapshot: (snap: HudSnapshot) => void) {
    this.onSnapshot = onSnapshot;
    this.TS = new TurretSystem({
      getEnemies: () => this.E,
      onEvent: (type, data) => this.handleTurretEvent(type, data),
    });
    this.initSurvivalWorld();
  }

  private handleTurretEvent(type: string, data: Record<string, any>): void {
    const t = data.turret as TurretInstance | undefined;
    if (type === 'beam') {
      const tg = data.target as Enemy;
      this.FX.push({ k: 'l', x: t!.x, y: t!.y, x2: tg.x, y2: tg.y, t: 0.06, c: '#ff4d4d', w: 3 });
      this.renderer3d?.triggerTurretFire(t!.x, t!.y);
    } else if (type === 'shot') {
      const tg = data.target as Enemy;
      this.renderer3d?.triggerTurretFire(t!.x, t!.y);
      if (data.kind === 'hitscan') {
        const col = t?.defId === 'cryo' ? '#a5f3ff' : t?.defId === 'flak' ? '#ffd54f' : '#ffb347';
        this.FX.push({ k: 'l', x: t!.x, y: t!.y, x2: tg.x, y2: tg.y, t: 0.08, c: col, w: 2 });
        this.playSFX('shoot_t1');
      } else if (data.kind === 'burst') {
        this.FX.push({ k: 'b', x: tg.x, y: tg.y, t: 0.35, c: '255,213,79', r: 1.6 });
        this.playSFX('shoot_t2');
      } else if (data.kind === 'projectile') {
        this.playSFX('shoot_t1');
      }
    } else if (type === 'chain') {
      this.renderer3d?.triggerTurretFire(t!.x, t!.y);
      const pts = data.points as Array<{ x: number; y: number }>;
      for (let i = 1; i < pts.length; i++) {
        this.FX.push({ k: 'l', x: pts[i - 1].x, y: pts[i - 1].y, x2: pts[i].x, y2: pts[i].y, t: 0.14, c: '#b388ff', w: 2.5 });
      }
      this.playSFX('shoot_t1');
    } else if (type === 'pierce') {
      this.renderer3d?.triggerTurretFire(t!.x, t!.y);
      const from = data.from as { x: number; y: number };
      const to = data.to as { x: number; y: number };
      this.FX.push({ k: 'l', x: from.x, y: from.y, x2: to.x, y2: to.y, t: 0.18, c: '#82b1ff', w: 3.5 });
      this.playSFX('shoot_t2');
    } else if (type === 'pulse') {
      this.renderer3d?.triggerTurretFire(t!.x, t!.y);
      this.FX.push({ k: 'b', x: t!.x, y: t!.y, t: 0.4, c: '64,196,255', r: data.radius as number });
      this.playSFX('shoot_t2');
    } else if (type === 'explosion') {
      this.FX.push({
        k: 'b',
        x: data.x as number,
        y: data.y as number,
        t: 0.45,
        c: '255,150,70',
        r: Math.max(0.8, (data.radius as number) || 1.2),
      });
    } else if (type === 'kill') {
      this.kills++;
    }
  }

  mount(targets: MountTargets): void {
    this.mounts = targets;
    this.ctx2d = targets.canvas2d.getContext('2d');
    this.renderer3d = new IsometricRenderer3D(targets.canvas3d);

    const { scrollEl, canvas2d } = targets;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.wheelBusy = performance.now() + 180;
      const rect = scrollEl.getBoundingClientRect();
      this.zoomRequest(
        this.zTarget * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.001),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    };

    const onScroll = () => {
      this.scrollBusy = performance.now() + 140;
    };

    const onPointerDown = (e: PointerEvent) => {
      this.sound.init();
      if (e.button === 1 || e.button === 2) {
        e.preventDefault();
        this.panDragging = true;
        this.sp0 = [e.clientX, e.clientY];
        this.panStartScroll = [scrollEl.scrollLeft, scrollEl.scrollTop];
        canvas2d.setPointerCapture?.(e.pointerId);
        return;
      }
      this.sp0 = [e.clientX, e.clientY];
      this.dragging = false;
      this.panDragging = false;
      this.panStartScroll = [scrollEl.scrollLeft, scrollEl.scrollTop];
      this.dragCell = null;

      if (this.tool === 'w') {
        const cell = this.atEvent(e);
        this.dragCell = cell;
        this.wireA = cell;
      } else if (this.mode === 'attack' && this.tool === 'u') {
        const cell = this.atEvent(e);
        this.unitDragRect = [cell[0], cell[1], cell[0], cell[1]];
      }
      canvas2d.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.sp0) return;
      const dist = Math.hypot(e.clientX - this.sp0[0], e.clientY - this.sp0[1]);

      if (this.panDragging) {
        scrollEl.scrollLeft = Math.max(0, this.panStartScroll[0] - (e.clientX - this.sp0[0]));
        scrollEl.scrollTop = Math.max(0, this.panStartScroll[1] - (e.clientY - this.sp0[1]));
        return;
      }

      if (this.tool === 'w') {
        if (dist > 8) this.dragging = true;
        if (this.dragging) {
          const c = this.atEvent(e);
          if (this.dragCell && (c[0] !== this.dragCell[0] || c[1] !== this.dragCell[1])) {
            this.wireLine(this.dragCell, c);
            this.dragCell = c;
            this.wireA = c;
            this.emitSnapshot(true);
          }
        }
      } else if (this.mode === 'attack' && this.tool === 'u') {
        if (dist > 10 && !this.pinchActive) {
          this.dragging = true;
          const a = this.atCoords(this.sp0[0], this.sp0[1]);
          const b = this.atEvent(e);
          this.unitDragRect = [a[0], a[1], b[0], b[1]];
        }
      } else if (dist > 8 && !this.pinchActive) {
        // Desktop map drag pan when not drawing wire or unit-box
        this.panDragging = true;
        scrollEl.scrollLeft = Math.max(0, this.panStartScroll[0] - (e.clientX - this.sp0[0]));
        scrollEl.scrollTop = Math.max(0, this.panStartScroll[1] - (e.clientY - this.sp0[1]));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.panDragging) {
        this.panDragging = false;
        this.sp0 = null;
        this.dragging = false;
        this.dragCell = null;
        this.unitDragRect = null;
        canvas2d.releasePointerCapture?.(e.pointerId);
        return;
      }

      if (this.sp0 && this.dragging && this.tool === 'w') {
        const c = this.atEvent(e);
        const prev = this.dragCell ?? c;
        this.wireLine(prev, c);
      } else if (
        this.sp0 &&
        Math.hypot(e.clientX - this.sp0[0], e.clientY - this.sp0[1]) < 10 &&
        !this.pinchActive
      ) {
        this.unitDragRect = null;
        const [gx, gy] = this.atEvent(e);
        this.place(gx, gy);
      } else if (this.sp0 && !this.pinchActive && this.mode === 'attack' && this.tool === 'u') {
        const a = this.atCoords(this.sp0[0], this.sp0[1]);
        const b = this.atEvent(e);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5) {
          this.unitDragRect = [a[0], a[1], b[0], b[1]];
          this.selectUnits(this.unitsAtRect(a[0], a[1], b[0], b[1]), e.shiftKey);
          if (this.unitDragClearTimer) window.clearTimeout(this.unitDragClearTimer);
          this.unitDragClearTimer = window.setTimeout(() => {
            this.unitDragRect = null;
          }, 120);
        } else {
          this.unitDragRect = null;
        }
      } else {
        this.unitDragRect = null;
      }

      this.sp0 = null;
      this.dragging = false;
      this.dragCell = null;
      canvas2d.releasePointerCapture?.(e.pointerId);
    };

    const onPointerCancel = (e: PointerEvent) => {
      this.sp0 = null;
      this.dragging = false;
      this.panDragging = false;
      this.dragCell = null;
      this.unitDragRect = null;
      canvas2d.releasePointerCapture?.(e.pointerId);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        this.pinchActive = true;
        const a = e.touches[0];
        const b = e.touches[1];
        this.pinchStart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        this.pinchZoom = this.zTarget;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!this.pinchActive || e.touches.length !== 2) return;
      const a = e.touches[0];
      const b = e.touches[1];
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (this.pinchStart > 0) {
        const r = scrollEl.getBoundingClientRect();
        const fx = (a.clientX + b.clientX) / 2 - r.left;
        const fy = (a.clientY + b.clientY) / 2 - r.top;
        this.zoomRequest((this.pinchZoom * dist) / this.pinchStart, fx, fy);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        this.pinchActive = false;
        this.pinchStart = 0;
        this.zoomSettle(60);
      }
    };

    const onResize = () => this.updateSize();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        this.forceCommitZoom();
        if (this.phase === 'play') this.save(true);
      }
    };
    const onBeforeUnload = () => {
      if (this.phase === 'play') this.save(true);
    };

    canvas2d.addEventListener('wheel', onWheel, { passive: false });
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    canvas2d.addEventListener('pointerdown', onPointerDown);
    canvas2d.addEventListener('pointermove', onPointerMove);
    canvas2d.addEventListener('pointerup', onPointerUp);
    canvas2d.addEventListener('pointercancel', onPointerCancel);
    canvas2d.addEventListener('contextmenu', onContextMenu);
    canvas2d.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas2d.addEventListener('touchmove', onTouchMove, { passive: true });
    canvas2d.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onBeforeUnload);

    this.cleanupFns.push(() => {
      canvas2d.removeEventListener('wheel', onWheel);
      scrollEl.removeEventListener('scroll', onScroll);
      canvas2d.removeEventListener('pointerdown', onPointerDown);
      canvas2d.removeEventListener('pointermove', onPointerMove);
      canvas2d.removeEventListener('pointerup', onPointerUp);
      canvas2d.removeEventListener('pointercancel', onPointerCancel);
      canvas2d.removeEventListener('contextmenu', onContextMenu);
      canvas2d.removeEventListener('touchstart', onTouchStart);
      canvas2d.removeEventListener('touchmove', onTouchMove);
      canvas2d.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    });

    window.__attackMapDebug = () => ({
      mode: this.mode,
      phase: this.phase,
      paused: this.paused,
      core: this.core,
      units: this.UNITS.length,
      unitAlive: this.unitAliveCount(),
      enemyCore: this.enemyCore ? { ...this.enemyCore } : null,
      enemyTurrets: this.enemyTurrets.map((t) => ({ label: t.label, hp: t.hp, x: t.x, y: t.y })),
    });

    this.updateSize();
    this.centerCamera();
    this.syncBodyDataset();
    this.emitSnapshot(true);

    this.lastTs = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTs) / 1000));
      this.lastTs = now;
      if (this.phase === 'play' && !this.paused) {
        const s = SPEEDS[this.spdIdx];
        for (let i = 0; i < s; i++) {
          this.step(rawDt);
        }
      }
      this.render(now);
      if (now - this.lastHudPush >= 110) {
        this.emitSnapshot(false);
        this.lastHudPush = now;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.zvTimer) window.clearTimeout(this.zvTimer);
    if (this.unitDragClearTimer) window.clearTimeout(this.unitDragClearTimer);
    this.cleanupFns.forEach((fn) => fn());
    this.cleanupFns = [];
    this.renderer3d?.dispose();
    this.renderer3d = null;
    this.sound.dispose();
  }

  private syncBodyDataset(forceTitle = false): void {
    if (typeof document === 'undefined') return;
    let state: BodyState = 'title';
    if (!forceTitle) {
      if (this.phase === 'menu') state = 'title';
      else if (this.phase === 'over') state = 'gameover';
      else if (this.paused) state = 'paused';
      else state = 'playing';
    }
    document.body.dataset.state = state;
  }

  private playSFX(k: SfxKind): void {
    if (!this.soundEnabled) return;
    this.sound.play(k);
  }

  private getDifficultyCfg() {
    return DIFFICULTY[this.df];
  }

  private initSurvivalWorld(): void {
    this.mode = 'survival';
    this.N = 64;
    this.CX = 32;
    this.CY = 32;
    this.core = 100;
    this.coreMaxHp = 100;
    this.cu = 100;
    this.pb = 20;
    this.iron = 0;
    this.power = 0;
    this.powerCap = 1000;
    this.wave = 0;
    this.wt = 0;
    this.boss = 0;
    this.tick = 0;
    this.coreCd = 0;
    this.elapsedSec = 0;
    this.kills = 0;
    this.win = null;
    this.owner = false;
    this.tool = 'h';
    this.tribe = 0;
    this.wireA = null;
    this.tpCoords = null;
    this.factoryCoords = null;
    this.undoStack = [];
    this.E = [];
    this.Q = [];
    this.FX = [];
    this.UNITS = [];
    this.unitSelected.clear();
    this.unitCommand = null;
    this.enemyCore = null;
    this.enemyTurrets = [];
    this.TR = createInitialTribes();
    this.G = createGrid(this.N, this.CX, this.CY, 'survival');
    this.NZ = Array.from({ length: this.N }, () => Array<number>(this.N).fill(0));
    this.PO = Array.from({ length: this.N }, () => Array<number>(this.N).fill(0));
    this.TS.restore({ time: 0, nextId: 1, turrets: [] });
    this.TSM.clear();
    this.msg = 'Kharon ở đất (chịu bụi tốt) · Marivex ở nước (khỏe & +25% điện tuabin gió)';
    this.powerDirty = true;
    this.computeStats();
    this.tsSync();
    this.renderer3d?.clearAll();
  }

  private setupAttackMission(): void {
    this.mode = 'attack';
    this.N = 50;
    this.CX = 3;
    this.CY = 25;
    this.core = 1500;
    this.coreMaxHp = 1500;
    this.cu = 9999;
    this.pb = 9999;
    this.iron = 9999;
    this.power = 500;
    this.powerCap = 500;
    this.wave = 0;
    this.wt = 0;
    this.boss = 0;
    this.tick = 0;
    this.coreCd = 0;
    this.elapsedSec = 0;
    this.kills = 0;
    this.win = null;
    this.owner = true;
    this.tribe = 0;
    this.tool = 'u';
    this.spdIdx = 0;
    this.wireA = null;
    this.tpCoords = null;
    this.factoryCoords = null;
    this.undoStack = [];
    this.E = [];
    this.Q = [];
    this.FX = [];
    this.UNITS = [];
    this.unitNextId = 1;
    this.unitSelected.clear();
    this.unitCommand = null;
    this.TR = createInitialTribes();
    this.G = createGrid(this.N, this.CX, this.CY, 'attack');
    this.NZ = Array.from({ length: this.N }, () => Array<number>(this.N).fill(0));
    this.PO = Array.from({ length: this.N }, () => Array<number>(this.N).fill(0));
    this.TS.restore({ time: 0, nextId: 1, turrets: [] });
    this.TSM.clear();

    populateTerrain(this.G, this.N, this.CX, this.CY);

    // Player base: generator + wires + 3 Ground Factories
    this.G[5][25].z = 'p';
    this.G[5][24].z = 'w';
    this.G[5][26].z = 'w';
    for (const y of [24, 25, 26]) {
      const t = this.G[6][y];
      t.z = 'gf';
      t.hp = FACTORY_DEFS.gf.hp;
      t.unitType = '';
      t.building = null;
      t.gx = 6;
      t.gy = y;
      t.t = 1;
    }

    this.enemyCore = {
      x: 44,
      y: 25,
      z: 'enemyCore',
      hp: 1500,
      mh: 1500,
      label: 'CORE ĐỊCH',
    };
    this.enemyTurrets = [
      { x: 38, y: 21, z: 'enemyTurret', hp: 240, mh: 240, range: 8, damage: 4, cooldown: 3.1, cd: 1.0, label: 'T1' },
      { x: 38, y: 29, z: 'enemyTurret', hp: 240, mh: 240, range: 8, damage: 4, cooldown: 3.1, cd: 2.0, label: 'T2' },
      { x: 43, y: 18, z: 'enemyTurret', hp: 240, mh: 240, range: 8, damage: 4, cooldown: 3.1, cd: 2.5, label: 'T3' },
    ];

    const squad: Array<[string, number, number]> = [
      ['bront', 8.1, 21.2],
      ['bront', 8.1, 23.1],
      ['bront', 8.1, 25.0],
      ['bront', 8.1, 26.9],
      ['varkon', 9.2, 22.1],
      ['varkon', 9.2, 24.0],
      ['varkon', 9.2, 25.9],
      ['varkon', 9.2, 27.8],
    ];
    for (const [type, x, y] of squad) {
      this.spawnUnit(type, x, y);
    }

    this.powerDirty = true;
    this.computeStats();
    this.tsSync();
    this.renderer3d?.clearAll();
    this.renderer3d?.markDirty();
    this.msg = 'Chọn unit → Tấn công → chạm turret hoặc Core đỏ của địch.';
  }

  startMode(mode: GameMode, autoBegin = false, continueSave = false): void {
    this.sound.init();
    this.paused = false;
    this.phase = 'menu';
    if (mode === 'attack') {
      this.setupAttackMission();
    } else {
      this.initSurvivalWorld();
    }
    this.updateSize();
    if (autoBegin) {
      this.begin(continueSave);
    } else {
      this.centerCamera();
      this.syncBodyDataset();
      this.emitSnapshot(true);
    }
  }

  begin(continueSave = false): void {
    this.sound.init();
    this.paused = false;
    this.phase = 'play';
    this.win = null;

    if (continueSave && this.load()) {
      this.msg = this.mode === 'attack' ? 'Tiếp tục nhiệm vụ Attack' : 'Tiếp tục tiến trình';
    } else if (this.mode === 'attack') {
      this.setupAttackMission();
      this.phase = 'play';
      this.updateSize();
      this.jumpTo(5, 25);
    } else {
      this.initSurvivalWorld();
      this.phase = 'play';
      this.updateSize();
      this.centerCamera();
      this.startWave();
    }

    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  enterTitleState(): void {
    this.paused = false;
    this.phase = 'menu';
    this.syncBodyDataset(true);
    this.emitSnapshot(true);
  }

  togglePause(): void {
    if (this.phase !== 'play') return;
    this.paused = !this.paused;
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  restart(): void {
    this.begin(false);
  }

  cycleDifficulty(): void {
    const keys: DifficultyKey[] = ['easy', 'medium', 'hard'];
    this.df = keys[(keys.indexOf(this.df) + 1) % keys.length];
    this.msg = `Độ khó: ${DFN[this.df]} (${this.getDifficultyCfg().totalWaves} đợt)`;
    this.emitSnapshot(true);
  }

  cycleSpeed(): void {
    this.spdIdx = (this.spdIdx + 1) % SPEEDS.length;
    this.msg = `Tốc độ ×${SPEEDS[this.spdIdx]}`;
    this.emitSnapshot(true);
  }

  cycleOverlay(): void {
    this.ovl = ((this.ovl + 1) % 3) as 0 | 1 | 2;
    this.msg = this.ovl === 0 ? 'Tắt bản đồ phủ' : this.ovl === 1 ? 'Đang xem: Tiếng ồn' : 'Đang xem: Ô nhiễm';
    this.emitSnapshot(true);
  }

  toggleSound(): void {
    this.soundEnabled = !this.soundEnabled;
    this.sound.enabled = this.soundEnabled;
    if (this.soundEnabled) this.sound.init();
    this.emitSnapshot(true);
  }

  selectTool(toolKey: string): void {
    this.tool = toolKey;
    if (toolKey !== 'w') this.wireA = null;
    if (toolKey !== 'u') this.unitCommand = null;
    this.emitSnapshot(true);
  }

  selectTribe(r: number): void {
    this.tribe = r === 1 ? 1 : 0;
    this.tool = 'h';
    this.msg = r === 1 ? 'Đã chọn tộc Marivex (ở nước, +25% điện tuabin gió)' : 'Đã chọn tộc Kharon (ở đất, chịu bụi tốt)';
    this.emitSnapshot(true);
  }

  selectTurret(k: string): void {
    if (!isTurretTile(k)) return;
    this.tcur = k;
    this.tool = 'tur';
    const [icon, name, cost] = turInfo(k);
    this.msg = `${icon} ${name} (${cost[0]}Cu ${cost[1]}Pb)`;
    this.emitSnapshot(true);
  }

  skipWave(): void {
    if (this.mode !== 'survival' || this.phase !== 'play') return;
    if (this.wave < this.getDifficultyCfg().totalWaves) {
      this.wt = waveDuration(this.wave);
      this.msg = 'Đã gọi đợt tiếp theo!';
      this.emitSnapshot(true);
    }
  }

  submitOwnerCode(code: string): boolean {
    if (code.trim() === OWNER_CODE) {
      this.owner = true;
      this.msg = 'Chế độ Owner ON (xây dựng & nâng cấp miễn phí)';
      this.emitSnapshot(true);
      return true;
    }
    this.msg = 'Sai mã Owner';
    this.emitSnapshot(true);
    return false;
  }

  toggleOwnerOff(): void {
    this.owner = false;
    this.msg = 'Đã tắt chế độ Owner';
    this.emitSnapshot(true);
  }

  undo(): void {
    const c = this.undoStack.pop();
    if (c) {
      c.undo();
      this.playSFX('demolish');
      this.msg = 'Đã hoàn tác';
    } else {
      this.msg = 'Không có thao tác để hoàn tác';
    }
    this.emitSnapshot(true);
  }

  // Camera & Zoom
  private iso(x: number, y: number): [number, number] {
    return [this.ox + (x - y) * (this.tw / 2), this.oy + (x + y) * (this.th / 2)];
  }

  private atCoords(clientX: number, clientY: number): [number, number] {
    const cv = this.mounts?.canvas2d;
    if (!cv) return [0, 0];
    const r = cv.getBoundingClientRect();
    const pw = Math.max(1, r.width);
    const ph = Math.max(1, r.height);
    const px = ((clientX - r.left) * this.W) / pw;
    const py = ((clientY - r.top) * this.H) / ph;
    const u = (px - this.ox) / (this.tw / 2);
    const v = (py - this.oy - this.th / 2) / (this.th / 2);
    return [Math.round((u + v) / 2), Math.round((v - u) / 2)];
  }

  private atEvent(e: PointerEvent | MouseEvent): [number, number] {
    return this.atCoords(e.clientX, e.clientY);
  }

  private updateSize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.tw = 28 * this.zoom;
    this.th = this.tw / 2;
    this.W = Math.round(this.N * this.tw);
    this.ox = this.W / 2;
    this.oy = this.tw * 0.5;
    this.H = Math.round(this.oy + this.N * this.th + this.tw * 0.3);

    if (this.mounts) {
      const { canvas2d, wrapEl } = this.mounts;
      const targetW = Math.round(this.W * this.dpr);
      const targetH = Math.round(this.H * this.dpr);
      if (canvas2d.width !== targetW || canvas2d.height !== targetH) {
        canvas2d.width = targetW;
        canvas2d.height = targetH;
      }
      canvas2d.style.width = `${this.W}px`;
      canvas2d.style.height = `${this.H}px`;
      wrapEl.style.width = `${this.W}px`;
      wrapEl.style.height = `${this.H}px`;
      this.renderer3d?.resize(this.W, this.H);
    }
    this.renderer3d?.markDirty();
  }

  private centerCamera(): void {
    this.jumpTo(this.CX, this.CY);
  }

  jumpTo(gx: number, gy: number): void {
    const sc = this.mounts?.scrollEl;
    if (!sc) return;
    const [sx, sy] = this.iso(gx, gy);
    sc.scrollLeft = Math.max(0, sx - sc.clientWidth / 2);
    sc.scrollTop = Math.max(0, sy - sc.clientHeight / 2);
  }

  private zoomSettle(ms = 140): void {
    if (this.zvTimer) window.clearTimeout(this.zvTimer);
    this.zvTimer = window.setTimeout(() => this.commitZoom(), ms);
  }

  forceCommitZoom(): void {
    if (this.zv !== 1 || this.zvTimer) this.commitZoom();
  }

  zoomRequest(z: number, fx?: number, fy?: number): void {
    const sc = this.mounts?.scrollEl;
    const mw = this.mounts?.wrapEl;
    if (!sc || !mw) return;
    z = Math.max(0.5, Math.min(2, Number(z) || 1));
    if (fx == null) fx = sc.clientWidth / 2;
    if (fy == null) fy = sc.clientHeight / 2;
    const s = Math.abs(z / this.zoom - 1) < 0.0005 ? 1 : z / this.zoom;
    if (s === this.zv && Math.abs(z - this.zTarget) < 0.0005) return;
    const px = (sc.scrollLeft + fx) / this.zv;
    const py = (sc.scrollTop + fy) / this.zv;
    this.zv = s;
    this.zTarget = z;
    this.zFx = fx;
    this.zFy = fy;
    mw.style.transformOrigin = '0 0';
    mw.style.transform = this.zv === 1 ? '' : `scale(${this.zv})`;
    sc.scrollLeft = Math.max(0, px * this.zv - fx);
    sc.scrollTop = Math.max(0, py * this.zv - fy);
    this.zoomSettle(140);
    this.emitSnapshot(true);
  }

  private commitZoom(): void {
    if (this.zvTimer) {
      window.clearTimeout(this.zvTimer);
      this.zvTimer = null;
    }
    if (this.zv === 1) return;
    const sc = this.mounts?.scrollEl;
    const mw = this.mounts?.wrapEl;
    if (!sc || !mw) return;
    const z = this.zTarget;
    const px = (sc.scrollLeft + this.zFx) / this.zv;
    const py = (sc.scrollTop + this.zFy) / this.zv;
    mw.style.transform = '';
    mw.style.transformOrigin = '';
    this.zv = 1;
    sc.scrollLeft = Math.max(0, px - this.zFx);
    sc.scrollTop = Math.max(0, py - this.zFy);
    this.setZoomImmediate(z, this.zFx, this.zFy);
    this.zTarget = this.zoom;
  }

  private setZoomImmediate(z: number, focusX?: number, focusY?: number): void {
    const sc = this.mounts?.scrollEl;
    if (!sc) return;
    const oldZoom = this.zoom;
    this.zoom = Math.max(0.5, Math.min(2, Number(z) || 1));
    if (Math.abs(this.zoom - oldZoom) < 0.001) return;
    const fx = focusX == null ? sc.clientWidth / 2 : focusX;
    const fy = focusY == null ? sc.clientHeight / 2 : focusY;
    const oldX = sc.scrollLeft + fx;
    const oldY = sc.scrollTop + fy;
    this.updateSize();
    const k = this.zoom / oldZoom;
    sc.scrollLeft = Math.max(0, oldX * k - fx);
    sc.scrollTop = Math.max(0, oldY * k - fy);
    this.zTarget = this.zoom;
    this.emitSnapshot(true);
  }

  zoomDelta(delta: number): void {
    this.zoomRequest(this.zTarget + delta);
  }

  zoomReset(): void {
    this.zoomRequest(1);
  }

  // Power, stats & turret registry
  private computeStats(): void {
    const PWR = this.powerDirty ? computePoweredMap(this.G, this.N) : this.statsSummary.PWR;
    if (this.powerDirty) {
      this.statsSummary.PWR = PWR;
      this.powerDirty = false;
    }
    const { summary, work, avgH } = computeCityStats(this.G, this.N, this.TR, this.NZ, this.PO);
    summary.rc = this.statsSummary.rc;
    summary.rl = this.statsSummary.rl;
    this.statsSummary = summary;
    this.work = work;
    this.avgH = avgH;
    this.syncAlerts();
  }

  private syncAlerts(): void {
    const a: string[] = [];
    const S = this.statsSummary.S;
    if (this.mode === 'survival') {
      if ((S.p || 0) === 0 && (S.dr > 0 || this.TR.some((r) => r.k > 0))) a.push('⚡ Thiếu tuabin gió');
      if (this.TR.some((r) => r.k > 0 && r.kp === 0)) a.push('⚡ Nhà chưa nối điện');
      if (this.work < 0.7 && this.TR[0].pop + this.TR[1].pop > 0) a.push('👷 Thiếu việc làm');
      if (this.TR.some((r) => r.k > 0 && r.no > r.tN)) a.push('🔊 Khu dân ồn ào');
      if (this.TR.some((r) => r.k > 0 && r.po > r.tP)) a.push('☁️ Ô nhiễm cao');
    }
    this.alerts = a;
  }

  private tsSync(): void {
    const keep = new Set<string>();
    const list: Array<{ id: number; x: number; y: number; z: string }> = [];
    for (let x = 0; x < this.N; x++) {
      for (let y = 0; y < this.N; y++) {
        const t = this.G[x][y];
        const defId = t.z ? NEWT[t.z] : undefined;
        if (!defId) continue;
        const key = `${x},${y}`;
        keep.add(key);
        let st = this.TSM.get(key);
        if (!st || st.defId !== defId) {
          if (st) this.TS.remove(st.id);
          const placed = this.TS.place(defId, x, y, t.t || 1);
          if (placed) {
            st = placed;
            this.TSM.set(key, st);
          }
        } else {
          st.level = t.t || 1;
        }
        if (st) list.push({ id: st.id, x, y, z: t.z! });
      }
    }
    for (const [key, st] of this.TSM) {
      if (!keep.has(key)) {
        this.TS.remove(st.id);
        this.TSM.delete(key);
      }
    }
    const { disabledIds } = computeDisabledTurretIds(list, this.statsSummary.PWR, this.statsSummary.S.pOn || 0, NOPWR);
    for (const st of this.TSM.values()) {
      st.disabled = disabledIds.has(st.id);
    }
    this.TS.rateScale = Math.max(0.3, Math.max(0.15, this.avgH / 100));
  }

  // History / Undo
  private snapTile(t: Tile): SnapTileState {
    return {
      z: t.z,
      r: t.r,
      t: t.t,
      ammo: t.ammo,
      cd: t.cd,
      b: t.b,
      unitType: t.unitType,
      building: t.building ? { ...t.building } : null,
      hp: t.hp,
    };
  }

  private pushCmd(changes: Array<[Tile, SnapTileState]>, costCu: number, costPb: number): void {
    this.undoStack.push({
      undo: () => {
        for (let i = changes.length - 1; i >= 0; i--) {
          const [tile, old] = changes[i];
          tile.z = old.z;
          tile.r = old.r;
          tile.t = old.t;
          tile.ammo = old.ammo;
          tile.cd = old.cd;
          tile.b = old.b;
          tile.unitType = old.unitType;
          tile.building = old.building ? { ...old.building } : null;
          tile.hp = old.hp;
        }
        this.cu += costCu;
        this.pb += costPb;
        this.powerDirty = true;
        this.renderer3d?.markDirty();
        this.computeStats();
        this.tsSync();
      },
    });
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  // Wires
  private wireAt(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.N || y >= this.N || (x === this.CX && y === this.CY)) return false;
    const t = this.G[x][y];
    if (t.z) return false;
    if (!this.owner && this.cu < 3) {
      this.msg = 'Không đủ đồng';
      return false;
    }
    const cost = this.owner ? 0 : 3;
    this.pushCmd([[t, this.snapTile(t)]], cost, 0);
    this.cu -= cost;
    t.z = 'w';
    t.t = 1;
    t.b = 0;
    t.ammo = '';
    this.powerDirty = true;
    this.computeStats();
    this.tsSync();
    return true;
  }

  private wireLine(a: [number, number], b: [number, number]): void {
    let [x, y] = a;
    const [tx, ty] = b;
    const sx = Math.sign(tx - x);
    const sy = Math.sign(ty - y);
    const list: Tile[] = [];
    const cur = (cx: number, cy: number) => {
      if (cx < 0 || cy < 0 || cx >= this.N || cy >= this.N || (cx === this.CX && cy === this.CY)) return;
      const t = this.G[cx][cy];
      if (!t.z && !list.includes(t)) list.push(t);
    };
    while (x !== tx) {
      x += sx;
      cur(x, y);
    }
    while (y !== ty) {
      y += sy;
      cur(x, y);
    }
    const ch: Array<[Tile, SnapTileState]> = [];
    let ok = 0;
    for (const t of list) {
      if (!this.owner && this.cu < 3) {
        this.msg = 'Hết đồng khi kéo dây';
        break;
      }
      ch.push([t, this.snapTile(t)]);
      if (!this.owner) this.cu -= 3;
      t.z = 'w';
      t.t = 1;
      t.b = 0;
      t.ammo = '';
      ok++;
    }
    if (ok) {
      this.pushCmd(ch, this.owner ? 0 : ok * 3, 0);
      this.powerDirty = true;
      this.computeStats();
      this.tsSync();
      this.playSFX('build');
    }
  }

  private wireTap(x: number, y: number): void {
    if (!this.wireA) {
      this.wireAt(x, y);
      this.wireA = [x, y];
      this.msg = 'Chọn điểm B để nối dây điện';
    } else if (this.wireA[0] === x && this.wireA[1] === y) {
      this.wireA = null;
    } else {
      this.wireLine(this.wireA, [x, y]);
      this.wireA = null;
    }
    this.emitSnapshot(true);
  }

  // Placement, Turret Inspect & Attack clicks
  place(x: number, y: number): void {
    this.forceCommitZoom();
    if (this.phase !== 'play' || x < 0 || y < 0 || x >= this.N || y >= this.N) return;

    // Attack mission enemy target clicks take priority when units are issuing attack
    if (this.mode === 'attack' && this.tool === 'u') {
      const clickedFactory = this.G[x][y];
      if (UNIT_FACTORY_Z.has(clickedFactory.z || '')) {
        this.openFactoryPanel(x, y);
        return;
      }
      const es = this.enemyStructureAt(x, y);
      if (es && this.selectedUnitList().length > 0) {
        this.issueAttackOnStructure(this.selectedUnitList(), es);
        return;
      }
      if (this.handleUnitClick(x, y)) return;
    }

    if (x === this.CX && y === this.CY) return;
    const t = this.G[x][y];

    if (this.tool === 'w') {
      this.wireTap(x, y);
      return;
    }

    if (isTurretTile(t.z) && this.tool !== 'x' && this.tool !== 'm') {
      this.openTurretInspect(x, y);
      return;
    }

    if (this.tool === 'x') {
      if (t.z) {
        const [rc, rp] = this.owner ? [0, 0] : demolishRefund(t.z);
        this.pushCmd([[t, this.snapTile(t)]], -rc, -rp);
        this.cu += rc;
        this.pb += rp;
        t.z = null;
        t.t = 1;
        t.unitType = undefined;
        t.building = null;
        if (this.tpCoords && this.tpCoords[0] === x && this.tpCoords[1] === y) this.tpCoords = null;
        if (this.factoryCoords && this.factoryCoords[0] === x && this.factoryCoords[1] === y) this.factoryCoords = null;
        this.powerDirty = true;
        this.renderer3d?.markDirty();
        this.computeStats();
        this.tsSync();
        this.playSFX('demolish');
        this.emitSnapshot(true);
      }
      return;
    }

    if (this.tool === 'm') {
      if (t.z && (t.z === 'dr' || t.z === 't1' || t.z === 't2' || t.z === 'p' || NEWT[t.z])) {
        t.b = 20;
        this.msg = 'Đã điều dân đến tăng tốc khu này 20 giây';
        this.emitSnapshot(true);
      }
      return;
    }

    if (this.tool === 'u') {
      const f: 'gf' | 'nf' = t.w ? 'nf' : 'gf';
      if ((t.w && this.tribe !== 1) || (!t.w && this.tribe !== 0)) {
        this.msg = 'Chỉ tộc phù hợp mới đặt được factory này';
        this.emitSnapshot(true);
        return;
      }
      if (t.z) {
        this.msg = 'Ô này đã có công trình';
        this.emitSnapshot(true);
        return;
      }
      if (!this.owner && (this.cu < 15 || this.pb < 8)) {
        this.msg = 'Không đủ tài nguyên';
        this.emitSnapshot(true);
        return;
      }
      const fc = this.owner ? 0 : 15;
      const fp = this.owner ? 0 : 8;
      this.pushCmd([[t, this.snapTile(t)]], fc, fp);
      this.cu -= fc;
      this.pb -= fp;
      t.z = f;
      t.hp = FACTORY_DEFS[f].hp;
      t.unitType = '';
      t.building = null;
      t.gx = x;
      t.gy = y;
      t.t = 1;
      this.powerDirty = true;
      this.renderer3d?.markDirty();
      this.computeStats();
      this.tsSync();
      this.playSFX('build');
      this.openFactoryPanel(x, y);
      this.emitSnapshot(true);
      return;
    }

    const d = this.tool === 'tur' ? this.tcur : this.tool;
    if (d === 'dr' && !t.o) {
      this.msg = 'Mũi khoan chỉ đặt được trên ô có quặng (đồng hoặc chì)';
      this.emitSnapshot(true);
      return;
    }
    if (t.w && d !== 'h' && d !== 'p' && d !== 'w' && d !== 'ho') {
      this.msg = 'Chỉ khu sinh sống, tuabin gió, máy chiếu và dây điện đặt được trên nước';
      this.emitSnapshot(true);
      return;
    }
    if (d === 'h' && (this.tribe === 1) !== t.w) {
      this.msg = this.tribe ? 'Marivex chỉ sống trên nước' : 'Kharon chỉ sống trên đất';
      this.emitSnapshot(true);
      return;
    }
    if (t.z === d && (d !== 'h' || t.r === this.tribe)) return;

    const cost = buildingCost(d);
    let refundC = 0;
    let refundP = 0;
    if (!this.owner && t.z && t.z !== d) {
      [refundC, refundP] = demolishRefund(t.z);
    }
    const needC = this.owner ? 0 : Math.max(0, cost[0] - refundC);
    const needP = this.owner ? 0 : Math.max(0, cost[1] - refundP);
    if (!this.owner && (this.cu < needC || this.pb < needP)) {
      this.msg = 'Không đủ tài nguyên';
      this.emitSnapshot(true);
      return;
    }

    this.pushCmd([[t, this.snapTile(t)]], needC, needP);
    this.cu -= needC;
    this.pb -= needP;
    t.z = d;
    t.cd = 0;
    t.t = 1;
    t.b = 0;
    t.ammo = d === 't1' ? 'copper' : d === 't2' ? 'lead' : '';
    if (d === 'h') t.r = this.tribe;

    this.powerDirty = true;
    this.renderer3d?.markDirty();
    this.computeStats();
    this.tsSync();
    this.playSFX('build');
    this.emitSnapshot(true);
  }

  openTurretInspect(x: number, y: number): void {
    this.tpCoords = [x, y];
    this.factoryCoords = null;
    this.emitSnapshot(true);
  }

  closeTurretInspect(): void {
    this.tpCoords = null;
    this.emitSnapshot(true);
  }

  upgradeTurret(x: number, y: number): void {
    const t = this.G[x]?.[y];
    if (!t || !isTurretTile(t.z)) return;
    if (t.t >= TURRET_MAX_LEVEL) {
      this.msg = 'Turret đã đạt cấp tối đa';
      this.emitSnapshot(true);
      return;
    }
    const st = NEWT[t.z] ? this.TSM.get(`${x},${y}`) : null;
    let needC = 0;
    let needP = 0;
    if (st) {
      const uc = this.TS.upgradeCost(st);
      const pair = uc ? [Math.ceil((uc.copper || 0) * 0.5), uc.lead || 0] : [20, 10];
      // Use classic toGameCost scaled upgrade cost consistent with TS
      needC = uc ? Object.entries(uc).reduce((acc, [r, n]) => (r !== 'lead' ? acc + n : acc), 0) : 20;
      needC = Math.round(needC * 0.5);
      needP = uc?.lead ?? Math.round((pair[0] || 20) * 0.25);
    } else if (t.z === 't1' || t.z === 't2') {
      [needC, needP] = classicUpgradeCost(t.z, t.t);
    }
    if (!this.owner && (this.cu < needC || this.pb < needP)) {
      this.msg = 'Không đủ tài nguyên để nâng cấp';
      this.emitSnapshot(true);
      return;
    }
    if (!this.owner) {
      this.cu -= needC;
      this.pb -= needP;
    }
    t.t = Math.min(TURRET_MAX_LEVEL, (t.t || 1) + 1);
    if (st) st.level = t.t;
    this.renderer3d?.markDirty();
    this.tsSync();
    this.playSFX('build');
    this.msg = `Đã nâng cấp lên Cấp ${t.t}`;
    this.emitSnapshot(true);
  }

  openFactoryPanel(x: number, y: number): void {
    this.factoryCoords = [x, y];
    this.tpCoords = null;
    this.emitSnapshot(true);
  }

  closeFactoryPanel(): void {
    this.factoryCoords = null;
    this.emitSnapshot(true);
  }

  selectFactoryUnitType(x: number, y: number, unitType: string): void {
    const t = this.G[x]?.[y];
    if (!t || !t.z || !UNIT_FACTORY_Z.has(t.z)) return;
    if (!unitGroupAllowed(t.z, unitType, this.UNIT_DEFS)) return;
    t.unitType = unitType;
    this.emitSnapshot(true);
  }

  startUnitBuild(x: number, y: number): void {
    const t = this.G[x]?.[y];
    if (!t || !t.unitType || t.building) return;
    if (this.unitAliveCount() >= UNIT_MAX) {
      this.msg = `Đã đạt giới hạn ${UNIT_MAX} unit`;
      this.emitSnapshot(true);
      return;
    }
    if (!this.statsSummary.PWR?.[x]?.[y]) {
      this.msg = 'Factory chưa có điện (cần nối dây từ tuabin gió)';
      this.emitSnapshot(true);
      return;
    }
    t.building = { type: t.unitType, progress: 0 };
    t.cd = 0;
    this.msg = `Đang xây ${this.UNIT_DEFS[t.unitType].name} · 0%`;
    this.playSFX('build');
    this.emitSnapshot(true);
  }

  // Units & Attack combat
  private unitAliveCount(): number {
    let n = 0;
    for (const u of this.UNITS) if (u.alive) n++;
    return n;
  }

  private spawnUnit(type: string, x: number, y: number): Unit | null {
    const d = this.UNIT_DEFS[type];
    if (!d || this.unitAliveCount() >= UNIT_MAX) return null;
    const u: Unit = {
      id: this.unitNextId++,
      type,
      x,
      y,
      hp: d.hp,
      mh: d.hp,
      alive: true,
      cmd: 'idle',
      target: null,
      dest: null,
      selected: false,
      attackCd: 0,
      burst: 0,
      burstCd: 0,
      mineCd: 0,
      carrier: null,
    };
    this.UNITS.push(u);
    return u;
  }

  private unitAt(x: number, y: number, r = 0.75): Unit | null {
    let best: Unit | null = null;
    let bd = Infinity;
    for (const u of this.UNITS) {
      if (!u.alive) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d <= r && d < bd) {
        best = u;
        bd = d;
      }
    }
    return best;
  }

  private unitsAtRect(x0: number, y0: number, x1: number, y1: number): Unit[] {
    const a = Math.min(x0, x1) - 0.6;
    const b = Math.max(x0, x1) + 0.6;
    const c = Math.min(y0, y1) - 0.6;
    const d = Math.max(y0, y1) + 0.6;
    return this.UNITS.filter((u) => u.alive && u.x >= a && u.x <= b && u.y >= c && u.y <= d);
  }

  private selectedUnitList(): Unit[] {
    return this.UNITS.filter((u) => this.unitSelected.has(u.id) && u.alive);
  }

  selectUnits(list: Unit[], add = false): void {
    if (!add) this.unitSelected.clear();
    for (const u of list) {
      u.selected = true;
      this.unitSelected.add(u.id);
    }
    for (const u of this.UNITS) u.selected = this.unitSelected.has(u.id);
    this.emitSnapshot(true);
  }

  selectAllUnits(): void {
    const alive = this.UNITS.filter((u) => u.alive);
    this.selectUnits(alive);
    this.msg = `Đã chọn ${alive.length} unit.`;
    this.emitSnapshot(true);
  }

  setPendingUnitCommand(cmd: 'move' | 'attack' | 'protect' | 'follow' | 'return'): void {
    const list = this.selectedUnitList();
    if (!list.length) return;
    if (cmd === 'return') {
      for (const a of list) {
        a.cmd = 'return';
        a.dest = [this.CX, this.CY];
        a.target = null;
      }
      this.unitCommand = null;
      this.msg = 'Đội unit đang rút về Core';
      this.emitSnapshot(true);
      return;
    }
    this.unitCommand = { mode: cmd, unitIds: list.map((u) => u.id) };
    this.msg = cmd === 'attack' ? 'Chạm turret hoặc Core địch để tấn công' : 'Chạm vị trí trên bản đồ để ra lệnh';
    this.emitSnapshot(true);
  }

  issueAllAttackEnemyCore(): void {
    const alive = this.UNITS.filter((u) => u.alive);
    if (!alive.length) {
      this.msg = 'Không có unit còn sống — hãy xây thêm từ Factory!';
      this.emitSnapshot(true);
      return;
    }
    this.selectUnits(alive);
    if (this.enemyCore && this.enemyCore.z && this.enemyCore.hp > 0) {
      this.issueAttackOnStructure(alive, this.enemyCore);
      this.jumpTo(this.enemyCore.x, this.enemyCore.y);
    }
  }

  private enemyStructureAt(x: number, y: number): EnemyStructure | null {
    if (this.enemyCore && this.enemyCore.z && Math.hypot(x - this.enemyCore.x, y - this.enemyCore.y) <= 1.25) {
      return this.enemyCore;
    }
    for (const t of this.enemyTurrets) {
      if (t.z && Math.hypot(x - t.x, y - t.y) <= 1.15) return t;
    }
    return null;
  }

  private issueAttackOnStructure(list: Unit[], structure: EnemyStructure): void {
    if (!list.length || !structure.z) return;
    const target = { kind: 'tile' as const, x: structure.x, y: structure.y, t: structure };
    for (const u of list) {
      u.cmd = 'attack';
      u.target = target;
      u.dest = null;
      u._path = [];
      u._pathKey = '';
    }
    this.unitCommand = null;
    this.msg = structure === this.enemyCore ? 'Đội unit đang tiến công Core địch!' : 'Đội unit đang tấn công turret địch!';
    this.emitSnapshot(true);
  }

  private handleUnitClick(x: number, y: number): boolean {
    const clickedUnit = this.unitAt(x, y);
    if (clickedUnit && this.unitCommand?.mode !== 'follow') {
      this.selectUnits([clickedUnit]);
      return true;
    }

    if (this.unitCommand) {
      const list = this.selectedUnitList();
      if (!list.length) {
        this.unitCommand = null;
        return true;
      }
      if (this.unitCommand.mode === 'attack') {
        const es = this.enemyStructureAt(x, y);
        if (es) {
          this.issueAttackOnStructure(list, es);
          return true;
        }
        let bestE: Enemy | null = null;
        let bd = 1.4;
        for (const e of this.E) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < bd) {
            bd = d;
            bestE = e;
          }
        }
        if (bestE) {
          for (const a of list) {
            a.cmd = 'attack';
            a.target = { kind: 'enemy', x: bestE.x, y: bestE.y, ref: bestE, alive: bestE.alive };
          }
          this.unitCommand = null;
          this.msg = 'Đã ra lệnh tấn công';
          this.emitSnapshot(true);
          return true;
        }
        return true;
      }

      if (this.unitCommand.mode === 'follow' && clickedUnit) {
        for (const a of list) {
          a.cmd = 'follow';
          a.target = { kind: 'unit', x: clickedUnit.x, y: clickedUnit.y, ref: clickedUnit, alive: clickedUnit.alive, id: clickedUnit.id };
        }
        this.unitCommand = null;
        this.msg = `Đang theo sau ${this.UNIT_DEFS[clickedUnit.type].name}`;
        this.emitSnapshot(true);
        return true;
      }

      for (const a of list) {
        a.cmd = this.unitCommand.mode;
        a.dest = this.unitCommand.mode === 'return' ? [this.CX, this.CY] : [x, y];
        a.target = null;
      }
      this.unitCommand = null;
      this.msg = 'Đã ra lệnh';
      this.emitSnapshot(true);
      return true;
    }

    // Convenience: clicking open ground while units are selected moves them directly!
    const sel = this.selectedUnitList();
    if (sel.length > 0 && !this.G[x]?.[y]?.z) {
      for (const a of sel) {
        a.cmd = 'move';
        a.dest = [x, y];
        a.target = null;
      }
      this.msg = `Di chuyển ${sel.length} unit đến (${x}, ${y})`;
      this.emitSnapshot(true);
      return true;
    }

    return false;
  }

  private moveUnit(u: Unit, tx: number, ty: number, dt: number): boolean {
    const d = this.UNIT_DEFS[u.type];
    if (!d) return true;
    let dx = tx - u.x;
    let dy = ty - u.y;
    let len = Math.hypot(dx, dy);
    if (len < 0.08) {
      u._path = [];
      return true;
    }
    const sx = Math.max(0, Math.min(this.N - 1, Math.floor(u.x)));
    const sy = Math.max(0, Math.min(this.N - 1, Math.floor(u.y)));
    const gx = Math.max(0, Math.min(this.N - 1, Math.floor(tx)));
    const gy = Math.max(0, Math.min(this.N - 1, Math.floor(ty)));
    const key = `${sx},${sy}>${gx},${gy}>${d.group}`;
    if (u._pathKey !== key || !u._path) {
      u._path = findUnitPath(this.G, this.N, u, tx, ty, this.UNIT_DEFS);
      u._pathKey = key;
    }
    const nextCell = u._path[0];
    const nx = nextCell ? nextCell[0] + 0.5 : tx;
    const ny = nextCell ? nextCell[1] + 0.5 : ty;
    dx = nx - u.x;
    dy = ny - u.y;
    len = Math.hypot(dx, dy) || 1;
    const step = (d.speed / 120) * dt;
    const k = Math.min(1, step / len);
    u.x += dx * k;
    u.y += dy * k;
    if (Math.hypot(tx - u.x, ty - u.y) < 0.35) {
      u._path = [];
      return true;
    }
    if (u._path.length && Math.hypot(u.x - (u._path[0][0] + 0.5), u.y - (u._path[0][1] + 0.5)) < 0.25) {
      u._path.shift();
    }
    return false;
  }

  private unitAttackTarget(u: Unit, target: NonNullable<Unit['target']>, dt: number): void {
    const d = this.UNIT_DEFS[u.type];
    if (!d || d.attackEvery == null || d.damage <= 0) return;
    u.attackCd -= dt;
    if (u.attackCd > 0) return;
    u.attackCd = d.attackEvery;

    if (target.kind === 'enemy' && target.ref) {
      const en = target.ref as Enemy;
      en.hp -= d.damage;
      if (d.blast) {
        for (const e of this.E) {
          if (e !== en && Math.hypot(e.x - en.x, e.y - en.y) <= d.blast) e.hp -= d.damage * 0.45;
        }
      }
      if (en.hp <= 0) {
        en.hp = 0;
        en.alive = false;
        this.kills++;
      }
      this.FX.push({ k: 'l', x: u.x, y: u.y, x2: en.x, y2: en.y, t: 0.12, c: '#38bdf8', w: 2 });
      this.playSFX('shoot_t1');
    } else if (target.kind === 'tile' && target.t) {
      target.t.hp -= d.damage;
      this.FX.push({ k: 'l', x: u.x, y: u.y, x2: target.x, y2: target.y, t: 0.12, c: '#fbbf24', w: 2.2 });
      this.playSFX('shoot_t1');
      if (target.t.hp <= 0) {
        target.t.hp = 0;
        target.t.z = null;
        this.FX.push({ k: 'b', x: target.x, y: target.y, t: 0.55, c: '255,100,90', r: 1.8 });
        this.playSFX('shoot_t2');
        this.kills++;
      }
    }
  }

  private updateUnitsAndFactories(dt: number): void {
    // Factories
    let generators = 0;
    let ironGen = 0;
    for (let x = 0; x < this.N; x++) {
      for (let y = 0; y < this.N; y++) {
        const t = this.G[x][y];
        const pwr = !!this.statsSummary.PWR?.[x]?.[y];
        if (t.z === 'p' && pwr) generators++;
        if (t.z === 'dr' && pwr && t.o) ironGen += t.o === 3 ? 1.2 : t.o === 2 ? 0.25 : 0.15;
        if (!t.z || !UNIT_FACTORY_Z.has(t.z)) continue;
        t.gx = x;
        t.gy = y;
        if (t.building) {
          const d = this.UNIT_DEFS[t.building.type];
          if (!d || !pwr || (t.hp ?? 1) <= 0) continue;
          const r = unitCostPerSec(d);
          const canPay =
            this.owner ||
            (this.cu >= r.copper * dt - 1e-6 &&
              this.pb >= r.lead * dt - 1e-6 &&
              this.iron >= r.iron * dt - 1e-6 &&
              this.power >= r.power * dt - 1e-6);
          if (canPay) {
            if (!this.owner) {
              this.cu -= r.copper * dt;
              this.pb -= r.lead * dt;
              this.iron -= r.iron * dt;
              this.power -= r.power * dt;
            }
            t.building.progress = Math.min(1, t.building.progress + dt / d.build);
            if (t.building.progress >= 1) {
              const type = t.building.type;
              const spots: Array<[number, number]> = [
                [x + 1, y],
                [x - 1, y],
                [x, y + 1],
                [x, y - 1],
                [x + 1, y + 1],
                [x - 1, y - 1],
                [x + 2, y],
                [x, y + 2],
              ];
              let sx = x + 0.1;
              let sy = y + 0.1;
              for (const [cx, cy] of spots) {
                if (cx < 0 || cy < 0 || cx >= this.N || cy >= this.N) continue;
                const cell = this.G[cx][cy];
                if (!cell || cell.z === 'gf' || cell.z === 'nf') continue;
                if (t.z === 'nf' && !cell.w) continue;
                if (t.z === 'gf' && cell.w) continue;
                if (!this.unitAt(cx, cy, 0.35)) {
                  sx = cx + (Math.random() - 0.5) * 0.4;
                  sy = cy + (Math.random() - 0.5) * 0.4;
                  break;
                }
              }
              const spawned = this.spawnUnit(type, sx, sy);
              t.building = null;
              t.unitType = type;
              this.msg = spawned ? `${this.UNIT_DEFS[type].name} đã sẵn sàng` : 'Đạt giới hạn unit';
              this.playSFX('build');
              this.emitSnapshot(true);
            }
          }
        }
      }
    }
    this.power = Math.min(this.powerCap, this.power + generators * 1.8 * dt);
    this.iron = Math.min(9999, this.iron + ironGen * dt);

    // Attack mission: auto-advance unit onto enemyCore if its targeted turret was destroyed
    if (this.mode === 'attack' && this.enemyCore && this.enemyCore.z && this.enemyCore.hp > 0) {
      for (const u of this.UNITS) {
        if (!u.alive || u.cmd !== 'attack' || !u.target || u.target.kind !== 'tile') continue;
        if (!u.target.t?.z || u.target.t.hp <= 0) {
          u.target = { kind: 'tile', x: this.enemyCore.x, y: this.enemyCore.y, t: this.enemyCore };
          u._path = [];
          u._pathKey = '';
        }
      }
    }

    // Update each unit
    for (const u of this.UNITS) {
      if (!u.alive) continue;
      const d = this.UNIT_DEFS[u.type];
      if (!d) continue;

      let target = u.cmd === 'attack' && u.target ? u.target : null;
      if (target) {
        if (target.kind === 'enemy' && (!target.ref || !(target.ref as Enemy).alive)) target = null;
        else if (target.kind === 'tile' && (!target.t?.z || target.t.hp <= 0)) target = null;
      }

      if (!target && u.cmd === 'idle') {
        let bestE: Enemy | null = null;
        let bd = d.range;
        for (const e of this.E) {
          if (!e.alive) continue;
          const dist = Math.hypot(e.x - u.x, e.y - u.y);
          if (dist < bd) {
            bd = dist;
            bestE = e;
          }
        }
        if (bestE) target = { kind: 'enemy', x: bestE.x, y: bestE.y, ref: bestE, alive: true };
      }

      if (target) {
        const tx = target.kind === 'enemy' && target.ref ? (target.ref as Enemy).x : target.x;
        const ty = target.kind === 'enemy' && target.ref ? (target.ref as Enemy).y : target.y;
        const dist = Math.hypot(tx - u.x, ty - u.y);
        if (dist > d.range) {
          this.moveUnit(u, tx, ty, dt);
        } else {
          this.unitAttackTarget(u, target, dt);
        }
        continue;
      }

      if (u.cmd === 'move' || u.cmd === 'protect' || u.cmd === 'return') {
        const p = u.dest ?? [this.CX, this.CY];
        if (this.moveUnit(u, p[0], p[1], dt) && (u.cmd === 'move' || u.cmd === 'return')) {
          u.cmd = 'idle';
        }
      } else if (u.cmd === 'follow' && u.target?.ref) {
        const leader = u.target.ref as Unit;
        if (leader.alive) this.moveUnit(u, leader.x, leader.y, dt);
        else u.cmd = 'idle';
      } else if (d.mineRate && u.cmd === 'idle') {
        let mined = false;
        for (let x = Math.max(0, Math.floor(u.x) - 1); x <= Math.min(this.N - 1, Math.floor(u.x) + 1); x++) {
          for (let y = Math.max(0, Math.floor(u.y) - 1); y <= Math.min(this.N - 1, Math.floor(u.y) + 1); y++) {
            if (this.G[x][y].o) {
              mined = true;
              break;
            }
          }
        }
        if (mined) {
          u.mineCd += dt;
          if (u.mineCd >= 0.6) {
            u.mineCd = 0;
            this.iron = Math.min(9999, this.iron + Math.min(20, d.mineRate / 600));
          }
        }
      }
    }

    this.UNITS = this.UNITS.filter((u) => u.alive);

    // Enemy turrets return fire in attack mode
    if (this.mode === 'attack') {
      for (const et of this.enemyTurrets) {
        if (!et.z || et.hp <= 0) continue;
        et.cd = (et.cd ?? 0) - dt;
        if (et.cd > 0) continue;
        let bestU: Unit | null = null;
        let bd = et.range ?? 8;
        for (const u of this.UNITS) {
          if (!u.alive) continue;
          const dist = Math.hypot(u.x - et.x, u.y - et.y);
          if (dist <= bd) {
            bd = dist;
            bestU = u;
          }
        }
        if (bestU) {
          et.cd = et.cooldown ?? 3.1;
          bestU.hp -= et.damage ?? 4;
          this.FX.push({ k: 'l', x: et.x, y: et.y, x2: bestU.x, y2: bestU.y, t: 0.14, c: '#ff536b', w: 2 });
          this.playSFX('shoot_t1');
          if (bestU.hp <= 0) {
            bestU.hp = 0;
            bestU.alive = false;
            this.unitSelected.delete(bestU.id);
            this.msg = `${this.UNIT_DEFS[bestU.type].name} đã bị tiêu diệt`;
          }
        }
      }
    }
  }

  // Waves & Combat
  private startWave(): void {
    if (this.mode !== 'survival') return;
    if (this.wave === 11) this.msg = 'Đợt 11: quái tấn công!';
    if (this.wave === 20) this.msg = 'Đợt 20: quái biến thể + tàu biển!';
    if (this.wave === this.getDifficultyCfg().totalWaves) this.msg = 'BOSS cuối xuất hiện!';
    if (this.wave >= 11) this.playSFX('wave_start');
    this.Q = createWaveSchedule(this.wave, this.df);
  }

  private fireClassic(
    x: number,
    y: number,
    range: number,
    flyingOnly: boolean,
    dmg: number,
    _unused: number,
    turretType?: string,
  ): boolean {
    let best: Enemy | null = null;
    let bd = 1e9;
    for (const e of this.E) {
      if (!e.alive || (flyingOnly && e.k !== 'a')) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= range && d < bd) {
        bd = d;
        best = e;
      }
    }
    if (!best) return false;
    best.hp -= dmg;
    if (best.hp <= 0) {
      best.hp = 0;
      best.alive = false;
      this.kills++;
    }
    this.FX.push({ k: 'l', x, y, x2: best.x, y2: best.y, t: 0.14, c: '#ffc857', w: 2 });
    if (turretType === 't1') this.playSFX('shoot_t1');
    return true;
  }

  private step(dt: number): void {
    this.elapsedSec += dt;

    if (this.mode === 'survival') {
      this.wt += dt;
      if (this.wt >= waveDuration(this.wave)) {
        this.wt = 0;
        if (this.wave < this.getDifficultyCfg().totalWaves) {
          this.wave++;
          this.startWave();
          this.save(true);
        }
      }

      this.Q.forEach((q) => {
        q.t -= dt;
      });
      this.Q = this.Q.filter((q) => {
        if (q.t <= 0) {
          const spawned = createEnemy(q.k, !!q.b, q.v, this.wave, this.N, this.df);
          this.E.push(spawned);
          if (q.b) this.boss = 1;
          return false;
        }
        return true;
      });
    }

    this.tick += dt;
    if (this.tick >= 0.25) {
      this.tick = 0;
      this.computeStats();
      this.tsSync();
    }

    // Economy & Tribes
    const eco = stepEconomyAndTribes(
      this.G,
      this.N,
      this.TR,
      this.statsSummary.S,
      this.statsSummary.PWR,
      this.avgH,
      dt,
    );
    this.cu += eco.dCu;
    this.pb += eco.dPb;
    this.statsSummary.rc = eco.rc;
    this.statsSummary.rl = eco.rl;

    // Classic turrets t1 & t2
    for (let x = 0; x < this.N; x++) {
      for (let y = 0; y < this.N; y++) {
        const t = this.G[x][y];
        if (t.z !== 't1' && t.z !== 't2') continue;
        if (!NOPWR.has(t.z) && !this.statsSummary.PWR?.[x]?.[y]) continue;
        const m = levelMults(t.t);
        t.cd -= dt * Math.max(0.3, eco.eff) * (t.b > 0 ? 1.6 : 1) * m.f;
        if (t.cd > 0) continue;
        if (t.z === 't1') {
          if (this.pb >= 1 && this.fireClassic(x, y, 5.2 * m.r, false, 35 * m.d, 0, 't1')) {
            this.pb -= 1;
            t.cd = 1.8 / m.f;
            t.ammo = 'lead';
          } else if (this.cu >= 0.25 && this.fireClassic(x, y, 5.2 * m.r, false, 10 * m.d, 0, 't1')) {
            this.cu -= 0.25;
            t.cd = 0.45 / m.f;
            t.ammo = 'copper';
          }
        } else {
          let target: Enemy | null = null;
          let bd = 1e9;
          for (const e of this.E) {
            if (!e.alive) continue;
            const d = Math.hypot(e.x - x, e.y - y);
            if (d <= 8 * m.r && d < bd && e.k === 'a') {
              target = e;
              bd = d;
            }
          }
          if (!target) {
            for (const e of this.E) {
              if (!e.alive) continue;
              const d = Math.hypot(e.x - x, e.y - y);
              if (d <= 8 * m.r && d < bd) {
                target = e;
                bd = d;
              }
            }
          }
          if (target && this.pb >= 2) {
            for (const e of this.E) {
              if (e.alive && Math.hypot(e.x - target.x, e.y - target.y) <= 1.3) {
                e.hp -= 55 * m.d;
                if (e.hp <= 0) {
                  e.hp = 0;
                  e.alive = false;
                  this.kills++;
                }
              }
            }
            this.FX.push({ k: 'b', x: target.x, y: target.y, t: 0.5, c: '255,160,60', r: 1.4 });
            this.playSFX('shoot_t2');
            this.pb -= 2;
            t.cd = 3.5 / m.f;
            t.ammo = 'lead';
          }
        }
      }
    }

    // Modern turret system
    this.TS.update(dt);

    // Core defense
    this.coreCd -= dt;
    if (this.coreCd <= 0 && this.fireClassic(this.CX, this.CY, 3.5, false, 9, 0)) {
      this.coreCd = 0.6;
    }

    // Enemies movement & Core siege
    for (const e of this.E) {
      if (!e.alive) continue;
      const dx = this.CX - e.x;
      const dy = this.CY - e.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.6) {
        const sm = this.TS.speedMultiplier(e);
        const vx = (dx / d) * e.sp * sm;
        const vy = (dy / d) * e.sp * sm;
        e.vx = vx;
        e.vy = vy;
        e.x += vx * dt;
        e.y += vy * dt;
      } else if (this.TS.canAttack(e)) {
        this.core -= (e.b ? 9 : 2) * this.getDifficultyCfg().statMult * dt;
        this.playSFX('core_hit');
      }
    }

    // Cleanup dead enemies
    this.E = this.E.filter((e) => {
      if (!e.alive || e.hp <= 0) {
        if (e.b) this.boss = 0;
        return false;
      }
      return true;
    });

    // Units & factories
    this.updateUnitsAndFactories(dt);

    // FX aging
    for (let i = this.FX.length - 1; i >= 0; i--) {
      this.FX[i].t -= dt;
      if (this.FX[i].t <= 0) {
        this.FX[i] = this.FX[this.FX.length - 1];
        this.FX.pop();
      }
    }
    if (this.FX.length > 60) this.FX.length = 60;

    // Win / Loss conditions
    if (this.mode === 'attack') {
      if (this.enemyCore && this.enemyCore.hp <= 0) {
        this.endGame(true);
      } else if (this.core <= 0) {
        this.endGame(false);
      }
    } else {
      if (
        this.wave >= this.getDifficultyCfg().totalWaves &&
        !this.boss &&
        this.Q.length === 0 &&
        this.E.length === 0 &&
        this.wt > 5
      ) {
        this.endGame(true);
      } else if (this.core <= 0) {
        this.endGame(false);
      }
    }
  }

  private endGame(win: boolean): void {
    this.phase = 'over';
    this.win = win;
    this.paused = false;
    this.core = Math.max(0, this.core);
    try {
      localStorage.removeItem(SAVE_KEYS[this.mode]);
    } catch {
      // ignore storage quota errors
    }
    this.playSFX(win ? 'win' : 'gameover');
    this.syncBodyDataset();
    this.emitSnapshot(true);
  }

  // Persistence
  save(auto = false): void {
    try {
      const z: Array<[number, number, string, number, string, number, number, string, { type: string; progress: number } | null, number]> = [];
      this.G.forEach((col, x) =>
        col.forEach((t, y) => {
          if (t.z) {
            z.push([
              x,
              y,
              t.z,
              t.z === 'h' ? t.r : t.t,
              t.ammo || '',
              t.cd || 0,
              t.b || 0,
              t.unitType || '',
              t.building || null,
              t.hp || 0,
            ]);
          }
        }),
      );
      const payload = {
        v: 2,
        z,
        cu: this.cu,
        pb: this.pb,
        iron: this.iron,
        power: this.power,
        wave: this.wave,
        wt: this.wt,
        core: this.core,
        df: this.df,
        pop: this.TR.map((r) => r.pop),
        tribe: this.tribe,
        owner: this.owner,
        units: this.UNITS.map((u) => ({
          id: u.id,
          type: u.type,
          x: u.x,
          y: u.y,
          hp: u.hp,
          mh: u.mh,
          cmd: u.cmd,
          dest: u.dest,
        })),
      };
      localStorage.setItem(SAVE_KEYS[this.mode], JSON.stringify(payload));
      this.msg = auto ? `Đã tự lưu ở đợt ${this.wave}` : 'Đã lưu tiến trình';
    } catch {
      this.msg = 'Không lưu được trên trình duyệt này';
    }
    if (!auto) this.emitSnapshot(true);
  }

  load(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEYS[this.mode]);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (this.mode === 'attack') this.setupAttackMission();
      else this.initSurvivalWorld();

      if (Array.isArray(s.z)) {
        for (const [x, y, z, tVal, ammo, cd, b, unitType, building, hp] of s.z) {
          const g = this.G[x]?.[y];
          if (!g) continue;
          g.z = z;
          if (z === 'h') g.r = tVal;
          else g.t = tVal;
          if (ammo != null) g.ammo = ammo;
          if (cd != null) g.cd = cd;
          if (b != null) g.b = b;
          if (unitType) g.unitType = unitType;
          if (building) g.building = building;
          if (hp) g.hp = hp;
        }
      }
      this.cu = Number(s.cu) || 0;
      this.pb = Number(s.pb) || 0;
      if (Number.isFinite(s.iron)) this.iron = s.iron;
      if (Number.isFinite(s.power)) this.power = s.power;
      this.wave = Number(s.wave) || 0;
      this.wt = Number(s.wt) || 0;
      this.core = Number(s.core) || 100;
      if (s.df && DIFFICULTY[s.df as DifficultyKey]) this.df = s.df;
      if (Array.isArray(s.pop)) this.TR.forEach((r, i) => (r.pop = Number(s.pop[i]) || 0));
      if (s.tribe === 0 || s.tribe === 1) this.tribe = s.tribe;
      this.owner = !!s.owner;

      if (Array.isArray(s.units)) {
        this.UNITS = [];
        for (const a of s.units) {
          const d = this.UNIT_DEFS[a.type];
          if (d && this.unitAliveCount() < UNIT_MAX) {
            this.UNITS.push({
              id: a.id || this.unitNextId++,
              type: a.type,
              x: Number.isFinite(a.x) ? a.x : 0,
              y: Number.isFinite(a.y) ? a.y : 0,
              hp: Math.max(0, Math.min(a.hp ?? d.hp, a.mh ?? d.hp)),
              mh: a.mh ?? d.hp,
              alive: (a.hp ?? d.hp) > 0,
              cmd: a.cmd || 'idle',
              dest: Array.isArray(a.dest) ? a.dest : null,
              target: null,
              selected: false,
              attackCd: 0,
              burst: 0,
              burstCd: 0,
              mineCd: 0,
              carrier: null,
            });
          }
        }
      }

      this.powerDirty = true;
      this.renderer3d?.markDirty();
      this.computeStats();
      this.tsSync();
      return true;
    } catch {
      return false;
    }
  }

  private render(now: number): void {
    const sc = this.mounts?.scrollEl;
    const ctx = this.ctx2d;
    if (!sc || !ctx) return;

    this.renderer2d.drawFrame({
      ctx,
      G: this.G,
      N: this.N,
      CX: this.CX,
      CY: this.CY,
      W: this.W,
      H: this.H,
      dpr: this.dpr,
      tw: this.tw,
      th: this.th,
      ox: this.ox,
      oy: this.oy,
      zoom: this.zoom,
      zv: this.zv,
      scrollLeft: sc.scrollLeft,
      scrollTop: sc.scrollTop,
      clientWidth: sc.clientWidth,
      clientHeight: sc.clientHeight,
      tool: this.tool,
      wireA: this.wireA,
      ovl: this.ovl,
      NZ: this.NZ,
      PO: this.PO,
      PWR: this.statsSummary.PWR,
      TR: this.TR,
      threeReady: !!this.renderer3d?.isReady,
      TS: this.TS,
      TSM: this.TSM,
      E: this.E,
      UNITS: this.UNITS,
      UNIT_DEFS: this.UNIT_DEFS,
      unitDragRect: this.unitDragRect,
      FX: this.FX,
      mode: this.mode,
      enemyCore: this.enemyCore,
      enemyTurrets: this.enemyTurrets,
    });

    const busy = now < this.wheelBusy || now < this.scrollBusy;
    this.renderer3d?.renderFrame({
      G: this.G,
      N: this.N,
      tw: this.tw,
      th: this.th,
      ox: this.ox,
      oy: this.oy,
      PWR: this.statsSummary.PWR,
      TSM: this.TSM,
      E: this.E,
      paused: this.paused,
      busy,
    });
  }

  private buildTurretInspect(): TurretInspectSnapshot | null {
    if (!this.tpCoords) return null;
    const [x, y] = this.tpCoords;
    const t = this.G[x]?.[y];
    if (!t || !isTurretTile(t.z)) return null;
    const lv = Math.max(1, (t.t | 0) || 1);
    const maxLevel = TURRET_MAX_LEVEL;
    const st = NEWT[t.z] ? this.TSM.get(`${x},${y}`) : null;
    const wired = !!(this.statsSummary.PWR?.[x]?.[y]) || NOPWR.has(t.z);
    const on = wired && !(st && st.disabled);
    const [icon, name] = turInfo(t.z);
    const nextLv = lv < maxLevel ? lv + 1 : null;
    let nextCost: [number, number] | null = null;
    if (nextLv) {
      if (st) {
        const uc = this.TS.upgradeCost(st);
        if (uc) {
          let sum = 0;
          for (const r in uc) if (r !== 'lead') sum += uc[r];
          nextCost = [Math.round(sum * 0.5), uc.lead || Math.round(sum * 0.1)];
        }
      } else if (t.z === 't1' || t.z === 't2') {
        nextCost = classicUpgradeCost(t.z, lv);
      }
    }
    const canAfford = !nextCost || this.owner || (this.cu >= nextCost[0] && this.pb >= nextCost[1]);
    return {
      x,
      y,
      z: t.z,
      icon,
      name,
      level: lv,
      maxLevel,
      wired,
      on,
      disabled: !!(st && st.disabled),
      canAfford,
      nextCost,
      mults: levelMults(lv),
      nextMults: nextLv ? levelMults(nextLv) : null,
      sig: NEWT[t.z] ? TURRETS[NEWT[t.z]].name : t.z,
    };
  }

  private buildFactoryInspect(): FactoryInspectSnapshot | null {
    if (!this.factoryCoords) return null;
    const [x, y] = this.factoryCoords;
    const t = this.G[x]?.[y];
    if (!t || (t.z !== 'gf' && t.z !== 'nf')) return null;
    const fDef = FACTORY_DEFS[t.z];
    return {
      x,
      y,
      factoryType: t.z,
      factoryName: fDef.name,
      hp: Math.round(t.hp ?? fDef.hp),
      selectedUnitType: t.unitType || '',
      building: t.building ? { ...t.building } : null,
      powered: !!(this.statsSummary.PWR?.[x]?.[y]),
      unitCount: this.unitAliveCount(),
      unitMax: UNIT_MAX,
    };
  }

  getSnapshot(): HudSnapshot {
    let hasSave = false;
    try {
      hasSave = !!localStorage.getItem(SAVE_KEYS[this.mode]);
    } catch {
      hasSave = false;
    }

    let bodyState: BodyState = 'title';
    if (this.phase === 'menu') bodyState = 'title';
    else if (this.phase === 'over') bodyState = 'gameover';
    else if (this.paused) bodyState = 'paused';
    else bodyState = 'playing';

    const aliveTurrets = this.enemyTurrets.filter((t) => t.z && t.hp > 0).length;

    return {
      mode: this.mode,
      phase: this.phase,
      bodyState,
      paused: this.paused,
      win: this.win,
      difficulty: this.df,
      speed: SPEEDS[this.spdIdx],
      zoom: this.zTarget,
      soundEnabled: this.soundEnabled,
      owner: this.owner,
      overlay: this.ovl,
      tool: this.tool,
      tribe: this.tribe,
      tcur: this.tcur,
      wave: this.wave,
      totalWaves: this.getDifficultyCfg().totalWaves,
      waveTimer: this.wt,
      waveDuration: waveDuration(this.wave),
      coreHp: Math.round(this.core),
      coreMaxHp: this.coreMaxHp,
      cu: Math.floor(this.cu),
      pb: Math.floor(this.pb),
      iron: Math.floor(this.iron),
      power: Math.floor(this.power),
      powerCap: this.powerCap,
      rc: this.statsSummary.rc,
      rl: this.statsSummary.rl,
      work: this.work,
      avgH: Math.round(this.avgH),
      hoN: this.statsSummary.hoN,
      tribes: this.TR.map((r) => ({ ...r })),
      alerts: [...this.alerts],
      msg: this.msg,
      hasSave,
      undoCount: this.undoStack.length,
      enemyCoreHp: Math.max(0, Math.round(this.enemyCore?.hp ?? 0)),
      enemyCoreMaxHp: this.enemyCore?.mh ?? 1500,
      enemyTurretsAlive: aliveTurrets,
      enemyTurretsTotal: this.enemyTurrets.length,
      unitAlive: this.unitAliveCount(),
      unitMax: UNIT_MAX,
      selectedUnits: this.selectedUnitList().map((u) => ({
        id: u.id,
        type: u.type,
        name: this.UNIT_DEFS[u.type]?.name ?? u.type,
        icon: this.UNIT_DEFS[u.type]?.icon ?? '🤖',
        hp: Math.round(u.hp),
        mh: u.mh,
      })),
      pendingUnitCommand: this.unitCommand?.mode ?? null,
      turretInspect: this.buildTurretInspect(),
      factoryInspect: this.buildFactoryInspect(),
      elapsedSec: Math.round(this.elapsedSec),
      kills: this.kills,
    };
  }

  private emitSnapshot(force = false): void {
    const snap = this.getSnapshot();
    this.onSnapshot(snap);
    if (force) {
      this.lastHudPush = performance.now();
    }
  }

  // Helpers exposed to React
  getUnitDefs(): Record<string, UnitDef> {
    return this.UNIT_DEFS;
  }

  static checkSaveExists(mode: GameMode): boolean {
    try {
      return !!localStorage.getItem(SAVE_KEYS[mode]);
    } catch {
      return false;
    }
  }

  static getToolsMeta() {
    return TOOLS;
  }

  static getRgbTuple(hex: string): string {
    return rgbTuple(hex);
  }
}

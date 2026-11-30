export type GameMode = 'survival' | 'attack';
export type DifficultyKey = 'easy' | 'medium' | 'hard';
export type GamePhase = 'menu' | 'play' | 'over';
export type BodyState = 'title' | 'playing' | 'paused' | 'gameover';
export type Altitude = 'low' | 'high';
export type TurretAttackKind =
  | 'hitscan'
  | 'burst'
  | 'projectile'
  | 'chain'
  | 'pierce'
  | 'pulse'
  | 'beam';

export interface Tile {
  w: boolean; // water
  z: string | null; // structure id ('h', 'i', 'dr', 'ho', 'p', 'w', 't1', 't2', 'gf', 'nf', or NEWT key)
  t: number; // turret level (1..3)
  b: number; // boost timer (s)
  cd: number; // cooldown (s)
  o: number; // ore: 0=none, 1=copper, 2=lead, 3=iron
  r: number; // tribe index (0=Kharon, 1=Marivex)
  ammo: string;
  m?: number; // terrain biome variant 0..2
  v?: number; // tile variation 0..3
  sh?: number; // shallow water
  fm?: number; // foam edge mask
  dc?: number; // decoration id
  sd?: number; // sand shore
  dt?: number; // dirt
  gx?: number;
  gy?: number;
  hp?: number;
  unitType?: string;
  building?: { type: string; progress: number } | null;
}

export interface TribeStats {
  n: string;
  c: string;
  tN: number;
  tP: number;
  r: number;
  pop: number;
  h: number;
  no: number;
  po: number;
  k: number;
  kp: number;
  pw: number;
  hc: number;
  hb: number;
}

export interface TurretSlow {
  factor: number;
  duration: number;
}

export interface TurretProfile {
  kind: TurretAttackKind;
  damage?: number;
  cooldown?: number;
  speed?: number;
  flightTime?: number;
  splash?: number;
  splashHits?: 'air' | 'ground' | 'both';
  maxAltitude?: Altitude;
  homing?: boolean;
  salvo?: number;
  spread?: number;
  jumps?: number;
  jumpRange?: number;
  falloff?: number;
  pierce?: boolean;
  pierceMult?: number;
  width?: number;
  dps?: number;
  rampPerSec?: number;
  maxMult?: number;
  slow?: TurretSlow;
  stun?: number;
  disarm?: number;
  freeze?: number;
}

export interface TurretDef {
  name: string;
  cls: 'dual' | 'antiair';
  cost: Record<string, number>;
  range: number;
  minRange?: number;
  prefer: 'any' | 'air' | 'ground';
  select: 'nearest' | 'strongest';
  profiles: {
    ground?: TurretProfile;
    air?: TurretProfile;
  };
}

export interface TurretInstance {
  id: number;
  defId: string;
  x: number;
  y: number;
  level: number;
  cooldown: number;
  retarget: number;
  ramp: number;
  disabled?: boolean;
  _target: Enemy | null;
  _beamTarget: Enemy | null;
}

export interface EnemyFxState {
  slowUntil?: number;
  slowFactor?: number;
  stunUntil?: number;
  disarmUntil?: number;
  frozenUntil?: number;
  freezeImmuneUntil?: number;
}

export interface Enemy {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  hp: number;
  mh: number;
  k: 'g' | 'a' | 's';
  sp: number;
  b?: number;
  v?: string;
  col?: string;
  sz?: number;
  alive: boolean;
  flying: boolean;
  altitude: Altitude | null;
  boss: boolean;
  fx?: EnemyFxState;
}

export interface WaveQueueItem {
  t: number;
  k: 'g' | 'a' | 's';
  b?: number;
  v?: string;
}

export interface FXItem {
  k: 'l' | 'b';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  t: number;
  c?: string;
  w?: number;
  r?: number;
}

export interface UnitDef {
  name: string;
  race: number;
  group: 'ground' | 'naval';
  icon: string;
  hp: number;
  damage: number;
  range: number;
  speed: number;
  build: number;
  cost: { copper: number; lead: number; iron: number; power: number };
  role: string;
  attackEvery?: number;
  shots?: number;
  blind?: number;
  blast?: number;
  mineRate?: number;
  capacity?: number;
  heal?: number;
}

export interface UnitTarget {
  kind: 'enemy' | 'unit' | 'tile';
  x: number;
  y: number;
  ref?: any;
  t?: { z: string | null; hp: number; mh?: number; x?: number; y?: number; label?: string };
  alive?: boolean;
  id?: number;
  hp?: number;
  mh?: number;
}

export interface Unit {
  id: number;
  type: string;
  x: number;
  y: number;
  hp: number;
  mh: number;
  alive: boolean;
  cmd: 'idle' | 'move' | 'attack' | 'protect' | 'follow' | 'return';
  target: UnitTarget | null;
  dest: [number, number] | null;
  selected: boolean;
  attackCd: number;
  burst: number;
  burstCd: number;
  mineCd: number;
  carrier: number | null;
  _path?: [number, number][];
  _pathKey?: string;
}

export interface EnemyStructure {
  x: number;
  y: number;
  z: string | null;
  hp: number;
  mh: number;
  range?: number;
  damage?: number;
  cooldown?: number;
  cd?: number;
  label?: string;
}

export interface CitySummary {
  S: Record<string, number>;
  jobs: number;
  PWR: boolean[][];
  hoN: number;
  rc: number;
  rl: number;
}

export interface UndoCommand {
  undo(): void;
}

export interface TurretInspectSnapshot {
  x: number;
  y: number;
  z: string;
  icon: string;
  name: string;
  level: number;
  maxLevel: number;
  wired: boolean;
  on: boolean;
  disabled: boolean;
  canAfford: boolean;
  nextCost: [number, number] | null;
  mults: { d: number; r: number; f: number };
  nextMults: { d: number; r: number; f: number } | null;
  sig: string;
}

export interface FactoryInspectSnapshot {
  x: number;
  y: number;
  factoryType: 'gf' | 'nf';
  factoryName: string;
  hp: number;
  selectedUnitType: string;
  building: { type: string; progress: number } | null;
  powered: boolean;
  unitCount: number;
  unitMax: number;
}

export interface HudSnapshot {
  mode: GameMode;
  phase: GamePhase;
  bodyState: BodyState;
  paused: boolean;
  win: boolean | null;
  difficulty: DifficultyKey;
  speed: number;
  zoom: number;
  soundEnabled: boolean;
  owner: boolean;
  overlay: 0 | 1 | 2;
  tool: string;
  tribe: number;
  tcur: string;
  wave: number;
  totalWaves: number;
  waveTimer: number;
  waveDuration: number;
  coreHp: number;
  coreMaxHp: number;
  cu: number;
  pb: number;
  iron: number;
  power: number;
  powerCap: number;
  rc: number;
  rl: number;
  work: number;
  avgH: number;
  hoN: number;
  tribes: TribeStats[];
  alerts: string[];
  msg: string;
  hasSave: boolean;
  undoCount: number;
  // Attack mission telemetry
  enemyCoreHp: number;
  enemyCoreMaxHp: number;
  enemyTurretsAlive: number;
  enemyTurretsTotal: number;
  unitAlive: number;
  unitMax: number;
  selectedUnits: Array<{ id: number; type: string; name: string; icon: string; hp: number; mh: number }>;
  pendingUnitCommand: string | null;
  turretInspect: TurretInspectSnapshot | null;
  factoryInspect: FactoryInspectSnapshot | null;
  // End-of-run metrics
  elapsedSec: number;
  kills: number;
}

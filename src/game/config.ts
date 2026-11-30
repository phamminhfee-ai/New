import { TURRETS, toGameCost } from './turretRules.ts';
import type { DifficultyKey, UnitDef } from './types.ts';

export const OWNER_CODE = '382011';
export const SAVE_KEYS = {
  survival: 'km-survival-save5',
  attack: 'km-attack-save5',
} as const;

export const DIFFICULTY: Record<DifficultyKey, { totalWaves: number; bossHp: number; statMult: number }> = {
  easy: { totalWaves: 45, bossHp: 1500, statMult: 1 },
  medium: { totalWaves: 50, bossHp: 3000, statMult: 1.25 },
  hard: { totalWaves: 60, bossHp: 4500, statMult: 1.5 },
};

export const DFN: Record<DifficultyKey, string> = {
  easy: 'Dễ',
  medium: 'Vừa',
  hard: 'Khó',
};

export const SPEEDS = [1, 2, 4] as const;

export const NOPWR = new Set<string>(['t1', 'gt', 'sm']);

export const NEWT: Record<string, string> = {
  tc: 'tesla',
  lz: 'laser',
  pl: 'plasma',
  fk: 'flak',
  sm: 'sam',
  em: 'emp',
  rg: 'railgun',
  cr: 'cryo',
  gt: 'gatling',
  mt: 'mortar',
};

export const NEWI: Record<string, string> = {
  tc: '⚡',
  lz: '🔴',
  pl: '🟢',
  fk: '💨',
  sm: '🚀',
  em: '📡',
  rg: '🎯',
  cr: '❄️',
  gt: '⚙️',
  mt: '💣',
};

export const NEWCOL: Record<string, string> = {
  tesla: '#b388ff',
  laser: '#ff4d4d',
  plasma: '#66ffcc',
  flak: '#ffd54f',
  sam: '#ff7043',
  emp: '#40c4ff',
  railgun: '#82b1ff',
  cryo: '#a5f3ff',
  gatling: '#ffb347',
  mortar: '#ffa726',
};

export const NEWSRC: Record<string, [number, number]> = {
  tc: [18, 0],
  lz: [12, 0],
  pl: [22, 6],
  fk: [24, 10],
  sm: [14, 6],
  em: [10, 0],
  rg: [20, 0],
  cr: [10, 0],
  gt: [20, 8],
  mt: [22, 10],
};

export const BASE_ZN: Record<string, [string, string]> = {
  h: ['🏠', '#4a78c2'],
  i: ['🏭', '#b8862f'],
  u: ['🛠️', '#8c5fb0'],
  gf: ['🏭', '#4f6b8a'],
  nf: ['⚓', '#2f7898'],
  t1: ['🔫', '#a9653b'],
  t2: ['💥', '#75624c'],
  p: ['🌀', '#59666f'],
  dr: ['⛏️', '#b8743a'],
  ho: ['📽️', '#3a6ea5'],
  w: ['╋', '#8d9aa8'],
};

export const ZN: Record<string, [string, string]> = {
  ...BASE_ZN,
  ...Object.fromEntries(Object.keys(NEWT).map((k) => [k, [NEWI[k], '#454b50'] as [string, string]])),
};

export const SRC: Record<string, [number, number]> = {
  i: [35, 30],
  p: [24, 0],
  t1: [15, 8],
  t2: [20, 18],
  u: [10, 8],
  dr: [30, 22],
  ...NEWSRC,
};

export const NEWZERO: Record<string, number> = Object.fromEntries(Object.keys(NEWT).map((k) => [k, 0]));

export const TOOLS: Array<[string, string, string, number]> = [
  ['h', '🏠', 'Sinh sống', 15],
  ['i', '🏭', 'Công nghiệp', 15],
  ['dr', '⛏️', 'Mũi khoan', 30],
  ['ho', '📽️', 'Hologram', 60],
  ['u', '🛠️', 'Xây unit', 15],
  ['tur', '🔫', 'Turret', 35],
  ['p', '🌀', 'Tuabin gió', 35],
  ['w', '🔌', 'Dây điện', 3],
  ['m', '👥', 'Điều dân', 0],
  ['x', '✖', 'Xóa', 0],
];

export const TLIST: string[] = ['t1', 't2', ...Object.keys(NEWT)];

export function newCost(k: string): [number, number] {
  const defKey = NEWT[k];
  return toGameCost(TURRETS[defKey].cost);
}

export function newJobs(S: Record<string, number>): number {
  let n = 0;
  for (const k in NEWT) {
    n += (S[k] || 0) * 3;
  }
  return n;
}

export function turInfo(k: string): [string, string, [number, number]] {
  if (k === 't1') return ['🔫', 'Turret đa năng', [35, 10]];
  if (k === 't2') return ['💥', 'Pháo phòng không', [60, 25]];
  const d = TURRETS[NEWT[k]];
  return [NEWI[k], d.name.split(/[ /]/)[0], newCost(k)];
}

export function newInfo(k: string): string {
  const d = TURRETS[NEWT[k]];
  return (
    d.name +
    ': ' +
    (NOPWR.has(k) ? 'không cần điện' : 'cần nối điện (dây điện từ tuabin gió)') +
    ', tầm ' +
    d.range +
    ' ô, ' +
    (d.cls === 'antiair' ? 'ưu tiên địch bay' : 'bắn cả đất và không')
  );
}

export function isTurretTile(z: string | null | undefined): z is string {
  return z === 't1' || z === 't2' || (!!z && !!NEWT[z]);
}

export function rgbTuple(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${n >> 16},${(n >> 8) & 255},${n & 255}`;
}

export const VARIANTS: Record<string, { hp: number; sp: number; col: string; sz: number; alt?: 'high' }> = {
  tank: { hp: 3, sp: 0.6, col: '#c77d4a', sz: 1.6 },
  runner: { hp: 0.5, sp: 1.6, col: '#ff9ecb', sz: 0.8 },
  bomber: { hp: 2.2, sp: 0.6, col: '#ff9f1c', sz: 1.4, alt: 'high' },
};

export function createAttackUnitDefs(): Record<string, UnitDef> {
  return {
    bront: {
      name: 'Bront',
      race: 0,
      group: 'ground',
      icon: '🤖',
      hp: 260,
      damage: 32,
      range: 6.5,
      speed: 100,
      build: 12,
      cost: { copper: 120, lead: 80, iron: 70, power: 45 },
      role: 'pierce + blast',
      attackEvery: 6,
      shots: 5,
      blind: 3,
    },
    varkon: {
      name: 'Varkon',
      race: 0,
      group: 'ground',
      icon: '⚔️',
      hp: 190,
      damage: 18,
      range: 4.8,
      speed: 165,
      build: 12,
      cost: { copper: 85, lead: 45, iron: 35, power: 30 },
      role: '4-shot burst',
      attackEvery: 3,
      shots: 4,
    },
    ferron: {
      name: 'Ferron',
      race: 0,
      group: 'ground',
      icon: '⛏️',
      hp: 160,
      damage: 8,
      range: 2.4,
      speed: 60,
      build: 12,
      cost: { copper: 70, lead: 35, iron: 25, power: 25 },
      role: 'auto mining',
      mineRate: 10000,
    },
    neroth: {
      name: 'Neroth',
      race: 1,
      group: 'naval',
      icon: '🚢',
      hp: 420,
      damage: 0,
      range: 0,
      speed: 300,
      build: 30,
      cost: { copper: 220, lead: 120, iron: 180, power: 90 },
      role: 'carrier',
      capacity: 15,
      heal: 8,
    },
    daryon: {
      name: 'Daryon',
      race: 1,
      group: 'naval',
      icon: '🚤',
      hp: 360,
      damage: 44,
      range: 8.5,
      speed: 290,
      build: 30,
      cost: { copper: 180, lead: 160, iron: 140, power: 75 },
      role: 'land / sea / air',
      attackEvery: 2.2,
      blast: 2.2,
    },
    pelagos: {
      name: 'Pelagos',
      race: 1,
      group: 'naval',
      icon: '🛥️',
      hp: 280,
      damage: 52,
      range: 7.2,
      speed: 300,
      build: 30,
      cost: { copper: 160, lead: 190, iron: 130, power: 70 },
      role: 'ground strike + lock jam',
      attackEvery: 2.8,
      blast: 1.8,
    },
  };
}

export const FACTORY_DEFS: Record<'gf' | 'nf', { name: string; icon: string; group: 'ground' | 'naval'; hp: number; cost: [number, number] }> = {
  gf: { name: 'Ground Factory', icon: '🏭', group: 'ground', hp: 700, cost: [15, 8] },
  nf: { name: 'Naval Factory', icon: '⚓', group: 'naval', hp: 900, cost: [15, 8] },
};

export const UNIT_MAX = 15;
export const UNIT_FACTORY_Z = new Set<string>(['gf', 'nf']);

import { DIFFICULTY, VARIANTS } from './config.ts';
import type { DifficultyKey, Enemy, WaveQueueItem } from './types.ts';

export function waveDuration(wave: number): number {
  return wave <= 10 ? 60 : wave <= 30 ? 45 : 40;
}

export function pickVariant(wave: number, kind: 'g' | 'a' | 's', rng: () => number = Math.random): string | undefined {
  if (wave < 20) return undefined;
  const r = rng();
  if (kind === 'a') return wave >= 24 && r < 0.35 ? 'bomber' : undefined;
  if (kind === 'g') return r < 0.2 ? 'tank' : r < 0.4 ? 'runner' : undefined;
  return undefined;
}

export function createWaveSchedule(wave: number, difficulty: DifficultyKey, rng: () => number = Math.random): WaveQueueItem[] {
  if (wave < 11) return [];
  const totalWaves = DIFFICULTY[difficulty].totalWaves;
  const n = Math.floor(2 + (wave - 10) * 0.7);
  const kinds: Array<'g' | 'a' | 's'> = wave < 15 ? ['g'] : wave < 20 ? ['g', 'a'] : ['g', 'a', 's'];
  const interval = (waveDuration(wave) - 6) / n;
  const items: WaveQueueItem[] = [];
  for (let i = 0; i < n; i++) {
    const k = kinds[i % kinds.length];
    items.push({ t: i * interval + 1, k, v: pickVariant(wave, k, rng) });
  }
  if (wave === totalWaves) {
    items.push({ t: 3, k: 'g', b: 1 });
  }
  return items;
}

export function createEnemy(
  kind: 'g' | 'a' | 's',
  isBoss: boolean,
  variant: string | undefined,
  wave: number,
  N: number,
  difficulty: DifficultyKey,
  rng: () => number = Math.random,
): Enemy {
  const edge = Math.floor(rng() * N);
  let x = edge;
  let y = -1;
  if (kind === 's') {
    x = N - 1;
    y = N - 1;
  } else if (kind === 'a') {
    const corners: Array<[number, number]> = [
      [edge, -1],
      [-1, edge],
      [N, edge],
      [edge, N],
    ];
    [x, y] = corners[Math.floor(rng() * 4)];
  }
  const diff = DIFFICULTY[difficulty];
  const baseHp = isBoss ? diff.bossHp : (12 + wave * 2.5) * diff.statMult;
  const e: Enemy = {
    x,
    y,
    hp: baseHp,
    mh: baseHp,
    k: kind,
    sp: isBoss ? 0.2 : kind === 'a' ? 0.65 : 0.42,
    b: isBoss ? 1 : 0,
    alive: true,
    flying: kind === 'a',
    altitude: kind === 'a' ? 'low' : null,
    boss: !!isBoss,
  };
  const d = variant ? VARIANTS[variant] : undefined;
  if (d && !e.boss) {
    e.v = variant;
    e.hp *= d.hp;
    e.mh = e.hp;
    e.sp *= d.sp;
    e.col = d.col;
    e.sz = d.sz;
    if (d.alt) e.altitude = d.alt;
  }
  return e;
}

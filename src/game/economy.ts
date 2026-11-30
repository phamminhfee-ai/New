import { NEWT, newCost, newJobs } from './config.ts';
import type { Tile, TribeStats } from './types.ts';

export function buildingCost(z: string): [number, number] {
  if (NEWT[z]) return newCost(z);
  if (z === 'ho') return [60, 25];
  if (z === 'dr') return [30, 0];
  if (z === 'p') return [35, 5];
  if (z === 't1') return [35, 10];
  if (z === 't2') return [60, 25];
  if (z === 'w') return [3, 0];
  if (z === 'gf' || z === 'nf') return [15, 8];
  return [15, 0];
}

export function demolishRefund(z: string): [number, number] {
  const [c, p] = buildingCost(z);
  return [Math.floor(c * 0.6), Math.floor(p * 0.6)];
}

export function classicUpgradeCost(z: 't1' | 't2', currentLevel: number): [number, number] {
  const b = z === 't1' ? [35, 10] : [60, 25];
  const lv = Math.max(1, (currentLevel | 0) || 1);
  return [Math.ceil(b[0] * 0.6 * lv), Math.ceil(b[1] * 0.6 * lv)];
}

export function stepEconomyAndTribes(
  G: Tile[][],
  N: number,
  TR: TribeStats[],
  S: Record<string, number>,
  PWR: boolean[][],
  avgH: number,
  dt: number,
): {
  dCu: number;
  dPb: number;
  rc: number;
  rl: number;
  eff: number;
} {
  const P = TR[0].pop + TR[1].pop;
  const windBase = Math.min(1, (S.pOn || 0) / 6);
  const marivexWind = TR[1].k > 0 ? 1.25 : 1;
  const pw = 0.6 + 0.4 * windBase * marivexWind;
  const totalJobs = S.dr * 2 + S.t1 * 2 + S.t2 * 3 + S.p * 2 + S.u * 2 + newJobs(S) + 0.01;
  const stf = Math.min(1, P / totalJobs);
  const hFactor = Math.max(0.15, avgH / 100);
  const eff = hFactor * stf * pw;
  const deff = pw * (0.5 + 0.5 * Math.min(1, stf * hFactor));

  let bc = 0;
  let bl = 0;
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      const t = G[x][y];
      if (t.b > 0) t.b = Math.max(0, t.b - dt);
      if (t.z === 'dr' && PWR && PWR[x] && PWR[x][y]) {
        const m = t.b > 0 ? 1.6 : 1;
        if (t.o === 1) bc += m * 0.9;
        else if (t.o === 2) bl += m * 0.55;
      }
    }
  }

  const rc = bc * deff;
  const rl = bl * deff;

  TR.forEach((r) => {
    if (!r.k) {
      r.pop = 0;
      return;
    }
    if (r.pop === 0 && r.h >= 50) r.pop = 3;
    const cap = r.k * 6;
    if (r.no > r.tN) r.pop *= 1 - 0.02 * dt * (1 + r.no / r.tN);
    if (r.po > r.tP) r.pop *= 1 - 0.05 * dt;
    if (r.h < 30) r.pop *= 1 - 0.01 * dt;
    if (r.pw < 0.5) r.pop *= 1 - 0.02 * dt * (1 - r.pw);
    else if (r.h >= 50 && r.pop < cap) r.pop = Math.min(cap, r.pop + (r.r * r.k * dt * r.h) / 100);
    if (r.pop < 0.5 && r.k) r.pop = 0;
  });

  return {
    dCu: rc * dt,
    dPb: rl * dt,
    rc,
    rl,
    eff,
  };
}

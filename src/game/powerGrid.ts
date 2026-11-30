import { NEWT, NEWZERO, SRC, newJobs } from './config.ts';
import type { CitySummary, Tile, TribeStats } from './types.ts';

const DIR4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function computePoweredMap(G: Tile[][], N: number): boolean[][] {
  const P: boolean[][] = Array.from({ length: N }, () => Array<boolean>(N).fill(false));
  const q: Array<[number, number]> = [];

  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      if (G[x][y].z === 'p') {
        P[x][y] = true;
        q.push([x, y]);
      }
    }
  }

  for (let h = 0; h < q.length; h++) {
    const [x, y] = q[h];
    for (const [dx, dy] of DIR4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || P[nx][ny]) continue;
      if (G[nx][ny].z === 'w') {
        P[nx][ny] = true;
        q.push([nx, ny]);
      }
    }
  }

  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      const z = G[x][y].z;
      if (!z) continue;
      if (z === 'h' || z === 'dr' || z === 'ho' || z === 'gf' || z === 'nf' || z === 't2' || NEWT[z]) {
        for (const [dx, dy] of DIR4) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < N && ny < N && P[nx][ny]) {
            P[x][y] = true;
            break;
          }
        }
      }
    }
  }

  return P;
}

export function computeCityStats(
  G: Tile[][],
  N: number,
  TR: TribeStats[],
  NZ: number[][],
  PO: number[][],
): { summary: CitySummary; work: number; avgH: number } {
  const S: Record<string, number> = {
    i: 0,
    u: 0,
    gf: 0,
    nf: 0,
    t1: 0,
    t2: 0,
    p: 0,
    pOn: 0,
    w: 0,
    dr: 0,
    ho: 0,
    ...NEWZERO,
  };
  const src: Array<[number, number, number, number, boolean]> = [];
  const PWR = computePoweredMap(G, N);

  TR.forEach((r) => {
    r.k = 0;
    r.no = 0;
    r.po = 0;
    r.kp = 0;
  });

  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      const t = G[x][y];
      if (!t.z) continue;
      if (t.z === 'h') {
        TR[t.r].k++;
        if (PWR[x][y]) TR[t.r].kp++;
      } else {
        const w = t.w && t.z === 'p' ? 1.5 : 1;
        S[t.z] = (S[t.z] || 0) + w;
        if (t.z === 'p' && PWR[x][y]) S.pOn = (S.pOn || 0) + w;
        if (SRC[t.z]) src.push([x, y, SRC[t.z][0], SRC[t.z][1], t.z === 'p']);
      }
    }
  }

  for (let x = 0; x < N; x++) {
    NZ[x] = [];
    PO[x] = [];
    for (let y = 0; y < N; y++) {
      const t = G[x][y];
      let n = 0;
      let p = 0;
      for (const s of src) {
        const f = Math.max(0, 1 - Math.hypot(x - s[0], y - s[1]) / 4.5);
        n += s[2] * f;
        p += s[3] * f;
      }
      n = Math.min(100, n);
      p = Math.min(100, p * (t.w ? 1.25 : 1));
      NZ[x][y] = n;
      PO[x][y] = p;
      if (t.z === 'h') {
        const r = TR[t.r];
        r.no += n;
        r.po += p;
      }
    }
  }

  const P = TR[0].pop + TR[1].pop;
  const jobs = S.i * 4 + S.dr * 2 + S.t1 * 2 + S.t2 * 3 + S.p * 2 + S.u * 2 + newJobs(S);
  const work = P > 0 ? Math.min(1, jobs / P) : 1;

  const HP: Array<[number, number]> = [];
  let hoN = 0;
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      if (G[x][y].z === 'ho') {
        hoN++;
        if (PWR[x][y]) HP.push([x, y]);
      }
    }
  }

  TR.forEach((r) => {
    r.hc = 0;
  });
  if (HP.length) {
    for (let x = 0; x < N; x++) {
      for (let y = 0; y < N; y++) {
        const t = G[x][y];
        if (t.z === 'h' && HP.some((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 <= 36)) {
          TR[t.r].hc++;
        }
      }
    }
  }

  TR.forEach((r) => {
    if (r.k) {
      r.no /= r.k;
      r.po /= r.k;
    }
    r.pw = r.k ? r.kp / r.k : 1;
    r.h = r.k
      ? Math.max(
          0,
          100 -
            (1 - work) * 40 -
            (1 - r.pw) * 75 -
            Math.min(1, r.no / r.tN) * 35 -
            Math.min(1, r.po / r.tP) * 35,
        )
      : 0;
    r.hb = r.k ? r.hc / r.k : 0;
    r.h = Math.min(100, r.h * (1 + 0.3 * r.hb));
  });

  const avgH = P > 0 ? (TR[0].h * TR[0].pop + TR[1].h * TR[1].pop) / P : 0;

  return {
    summary: { S, jobs, PWR, hoN, rc: 0, rl: 0 },
    work,
    avgH,
  };
}

export function computeDisabledTurretIds(
  turrets: Array<{ id: number; x: number; y: number; z: string }>,
  PWR: boolean[][],
  pOn: number,
  noPwrSet: Set<string>,
): { enabledIds: Set<number>; disabledIds: Set<number>; cap: number } {
  const cap = Math.max(0, Math.floor((pOn || 0) * 3));
  const powered: Array<{ id: number; x: number; y: number; z: string }> = [];
  const enabledIds = new Set<number>();
  const disabledIds = new Set<number>();

  for (const t of turrets) {
    if (noPwrSet.has(t.z)) {
      enabledIds.add(t.id);
      continue;
    }
    const wired = !!(PWR[t.x] && PWR[t.x][t.y]);
    if (!wired) {
      disabledIds.add(t.id);
    } else {
      powered.push(t);
    }
  }

  powered.sort((a, b) => a.id - b.id);
  for (let i = 0; i < powered.length; i++) {
    if (i < cap) enabledIds.add(powered[i].id);
    else disabledIds.add(powered[i].id);
  }

  return { enabledIds, disabledIds, cap };
}

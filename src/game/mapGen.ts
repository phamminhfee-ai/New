import type { GameMode, Tile, TribeStats } from './types.ts';

export function hash2d(x: number, y: number, q = 0): number {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 77, 668265263) ^ Math.imul(q + 13, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function isWaterTile(x: number, y: number): boolean {
  const a = Math.hypot(x - 46, y - 14) < 13;
  const b = Math.hypot(x - 14, y - 50) < 10;
  const r = x > 38 && y > 25 && y < 38;
  const s = y > 46 && y < 49 && x > 22 && x < 44;
  return a || b || r || s;
}

export function oreAt(x: number, y: number, cx: number, cy: number, mode: GameMode): number {
  if (isWaterTile(x, y) || Math.hypot(x - cx, y - cy) < 2) return 0;
  if (mode === 'survival') {
    const h = (((x >> 1) * 73856093 ^ (y >> 1) * 19349663) >>> 0) % 9;
    return h === 0 ? 1 : h === 1 ? 2 : 0;
  }
  const h = (((x >> 1) * 73856093 ^ (y >> 1) * 19349663) >>> 0) % 11;
  return h === 0 ? 1 : h === 1 ? 2 : h === 2 || h === 3 ? 3 : 0;
}

export function populateTerrain(G: Tile[][], N: number, cx: number, cy: number): void {
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      const t = G[x][y];
      const nb = [
        [x - 1, y],
        [x, y - 1],
        [x, y + 1],
        [x + 1, y],
      ].map(([a, b]) => (a >= 0 && b >= 0 && a < N && b < N ? G[a][b].w : t.w));
      const coast = nb.some((v) => v !== t.w);
      const m = Math.sin(x * 0.23) + Math.cos(y * 0.19) + Math.sin((x + y) * 0.11);
      t.m = m > 0.9 ? 2 : m < -0.9 ? 0 : 1;
      t.v = Math.floor(hash2d(x, y, 1) * 4);
      t.sh = 0;
      t.fm = 0;
      t.dc = 0;
      t.sd = 0;
      t.dt = 0;
      if (t.w) {
        t.sh = coast || hash2d(x, y, 2) < 0.1 ? 1 : 0;
        t.fm = (nb[0] ? 0 : 1) | (nb[1] ? 0 : 2) | (nb[2] ? 0 : 4) | (nb[3] ? 0 : 8);
        if (t.sh && hash2d(x, y, 7) < 0.22) t.dc = 6;
      } else {
        t.sd = coast ? 1 : 0;
        const r = hash2d(x, y, 3);
        if (!t.o && !coast && Math.hypot(x - cx, y - cy) > 3.5) {
          t.dc =
            r < 0.15
              ? 1 + Math.floor(hash2d(x, y, 4) * 3)
              : r < 0.21
                ? 4 + Math.floor(hash2d(x, y, 5) * 2)
                : 0;
        }
        if (!t.o && !coast && t.m === 0 && hash2d(x, y, 6) < 0.4) t.dt = 1;
      }
    }
  }
}

export function createGrid(N: number, cx: number, cy: number, mode: GameMode): Tile[][] {
  const G: Tile[][] = [];
  for (let x = 0; x < N; x++) {
    G[x] = [];
    for (let y = 0; y < N; y++) {
      G[x][y] = {
        w: mode === 'attack' ? false : isWaterTile(x, y),
        z: null,
        t: 1,
        b: 0,
        cd: 0,
        o: oreAt(x, y, cx, cy, mode),
        r: 0,
        ammo: '',
      };
    }
  }
  populateTerrain(G, N, cx, cy);
  return G;
}

export function createInitialTribes(): TribeStats[] {
  return [
    {
      n: 'Kharon',
      c: '#a7adb5',
      tN: 65,
      tP: 95,
      r: 0.05,
      pop: 0,
      h: 0,
      no: 0,
      po: 0,
      k: 0,
      kp: 0,
      pw: 1,
      hc: 0,
      hb: 0,
    },
    {
      n: 'Marivex',
      c: '#3d9be9',
      tN: 20,
      tP: 60,
      r: 0.2,
      pop: 0,
      h: 0,
      no: 0,
      po: 0,
      k: 0,
      kp: 0,
      pw: 1,
      hc: 0,
      hb: 0,
    },
  ];
}

import { FACTORY_DEFS } from './config.ts';
import type { Tile, Unit, UnitDef } from './types.ts';

export function unitCostPerSec(def: UnitDef): { copper: number; lead: number; iron: number; power: number } {
  const r = def.build || 30;
  return {
    copper: (def.cost.copper || 0) / r,
    lead: (def.cost.lead || 0) / r,
    iron: (def.cost.iron || 0) / r,
    power: (def.cost.power || 0) / r,
  };
}

export function unitGroupAllowed(
  factory: string,
  unitType: string,
  unitDefs: Record<string, UnitDef>,
): boolean {
  const f = FACTORY_DEFS[factory as 'gf' | 'nf'];
  const d = unitDefs[unitType];
  return !!f && !!d && f.group === d.group;
}

export function unitPassable(G: Tile[][], N: number, x: number, y: number, def: UnitDef): boolean {
  if (x < 0 || y < 0 || x >= N || y >= N) return false;
  const t = G[x][y];
  if (def.group === 'ground' && t.w) return false;
  if (def.group === 'naval' && !t.w) return false;
  if (t.z && t.z !== 'w' && t.z !== 'p' && t.z !== 'h') return false;
  return true;
}

export function findUnitPath(
  G: Tile[][],
  N: number,
  u: Pick<Unit, 'x' | 'y' | 'type'>,
  tx: number,
  ty: number,
  unitDefs: Record<string, UnitDef>,
): [number, number][] {
  const d = unitDefs[u.type];
  if (!d) return [];
  const sx = Math.max(0, Math.min(N - 1, Math.floor(u.x)));
  const sy = Math.max(0, Math.min(N - 1, Math.floor(u.y)));
  const gx = Math.max(0, Math.min(N - 1, Math.floor(tx)));
  const gy = Math.max(0, Math.min(N - 1, Math.floor(ty)));
  if (sx === gx && sy === gy) return [];

  const q: Array<[number, number]> = [[sx, sy]];
  const prev = new Map<string, [number, number] | null>([[`${sx},${sy}`, null]]);
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let i = 0; i < q.length; i++) {
    const [a, b] = q[i];
    if (a === gx && b === gy) break;
    for (const [dx, dy] of dirs) {
      const nx = a + dx;
      const ny = b + dy;
      const k = `${nx},${ny}`;
      if (prev.has(k) || !unitPassable(G, N, nx, ny, d)) continue;
      prev.set(k, [a, b]);
      q.push([nx, ny]);
    }
    if (q.length > 4096) break;
  }

  const endKey = `${gx},${gy}`;
  if (!prev.has(endKey)) return [];
  const path: [number, number][] = [];
  let cur: [number, number] | null = [gx, gy];
  while (cur) {
    path.push(cur);
    cur = prev.get(`${cur[0]},${cur[1]}`) ?? null;
  }
  path.reverse();
  return path.slice(1);
}

import { NEWCOL, NEWT, NOPWR, ZN } from './config.ts';
import type { TurretSystem } from './turretSystem.ts';
import type {
  Enemy,
  EnemyStructure,
  FXItem,
  GameMode,
  Tile,
  TribeStats,
  Unit,
  UnitDef,
} from './types.ts';

interface SpriteCanvas extends HTMLCanvasElement {
  _w: number;
  _h: number;
}

interface SpriteBank {
  g: SpriteCanvas[][];
  dirt: SpriteCanvas[];
  sand: SpriteCanvas[];
  ws: SpriteCanvas[];
  wd: SpriteCanvas[];
  tree: SpriteCanvas[];
  rock: SpriteCanvas[];
  cr: SpriteCanvas[];
  reed: SpriteCanvas;
}

function seededRng(q: number): () => number {
  return () => {
    q = (q + 0x6d2b79f5) | 0;
    let t = Math.imul(q ^ (q >>> 15), 1 | q);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shadeHex(c: string, f: number): string {
  const n = parseInt(c.slice(1), 16);
  const r = Math.min(255, Math.round((n >> 16) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export class IsometricRenderer2D {
  private SP: SpriteBank | null = null;
  private lastSprZ = -1;

  ensureSprites(tw: number, th: number, zoom: number): void {
    const zb = Math.round(zoom * 5) / 5;
    if (zb === this.lastSprZ && this.SP) return;
    this.lastSprZ = zb;
    this.buildSprites(tw, th);
  }

  private mkSprite(w: number, h: number, fn: (g: CanvasRenderingContext2D) => void): SpriteCanvas {
    const q = document.createElement('canvas') as SpriteCanvas;
    const rw = Math.max(1, Math.ceil(w));
    const rh = Math.max(1, Math.ceil(h));
    q.width = rw;
    q.height = rh;
    q._w = rw;
    q._h = rh;
    const g = q.getContext('2d')!;
    fn(g);
    return q;
  }

  private tileSpr(
    tw: number,
    th: number,
    top: string,
    c1: string,
    c2: string,
    seed: number,
    n: number,
    fn: ((g: CanvasRenderingContext2D, R: () => number, ex?: number) => void) | null = null,
    ex?: number,
  ): SpriteCanvas {
    const d = tw * 0.12;
    const h = tw / 2;
    return this.mkSprite(tw + 2, th + d + 2, (g) => {
      const x = 1;
      const y = 1;
      g.beginPath();
      g.moveTo(x, y + th / 2);
      g.lineTo(x + h, y + th);
      g.lineTo(x + h, y + th + d);
      g.lineTo(x, y + th / 2 + d);
      g.closePath();
      g.fillStyle = c1;
      g.fill();

      g.beginPath();
      g.moveTo(x + h, y + th);
      g.lineTo(x + tw, y + th / 2);
      g.lineTo(x + tw, y + th / 2 + d);
      g.lineTo(x + h, y + th + d);
      g.closePath();
      g.fillStyle = c2;
      g.fill();

      g.beginPath();
      g.moveTo(x + h, y);
      g.lineTo(x + tw, y + th / 2);
      g.lineTo(x + h, y + th);
      g.lineTo(x, y + th / 2);
      g.closePath();
      g.fillStyle = top;
      g.fill();

      const R = seededRng(seed);
      for (let i = 0; i < n; i++) {
        g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)';
        g.fillRect(
          x + R() * tw * 0.7 + tw * 0.15,
          y + R() * th * 0.6 + th * 0.2,
          Math.max(1.5, tw * 0.06),
          Math.max(1, tw * 0.03),
        );
      }
      if (fn) fn(g, R, ex);
      g.strokeStyle = 'rgba(0,0,0,.08)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x + h, y);
      g.lineTo(x + tw, y + th / 2);
      g.lineTo(x + h, y + th);
      g.lineTo(x, y + th / 2);
      g.closePath();
      g.stroke();
    });
  }

  private buildSprites(tw: number, v: number): void {
    const tuft = (g: CanvasRenderingContext2D, R: () => number) => {
      g.strokeStyle = 'rgba(130,210,130,.55)';
      g.lineWidth = Math.max(1, tw * 0.03);
      for (let k = 0; k < 4; k++) {
        const x = R() * tw * 0.6 + tw * 0.2;
        const y = R() * v * 0.5 + v * 0.25;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - tw * 0.04, y - tw * 0.08);
        g.moveTo(x, y);
        g.lineTo(x + tw * 0.04, y - tw * 0.07);
        g.stroke();
      }
    };
    const flw = (g: CanvasRenderingContext2D, R: () => number) => {
      for (let k = 0; k < 4; k++) {
        g.fillStyle = ['#ffd166', '#ff8fab', '#fff'][k % 3];
        g.fillRect(
          R() * tw * 0.6 + tw * 0.2,
          R() * v * 0.5 + v * 0.25,
          Math.max(1.5, tw * 0.05),
          Math.max(1.5, tw * 0.05),
        );
      }
    };
    const rip = (g: CanvasRenderingContext2D, _R: () => number, f = 0) => {
      g.strokeStyle = 'rgba(255,255,255,.24)';
      g.lineWidth = Math.max(1, tw * 0.03);
      for (let k = 0; k < 3; k++) {
        const y0 = v * (0.3 + 0.2 * k);
        const x0 = tw * (0.22 + 0.2 * ((k + f) % 3));
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(x0 + tw * 0.08, y0 - tw * 0.04, x0 + tw * 0.17, y0);
        g.stroke();
      }
    };

    this.SP = {
      g: [0, 1, 2].map((m) =>
        [0, 1, 2, 3].map((i) =>
          this.tileSpr(
            tw,
            v,
            ['#2f6858', '#3a7766', '#47886f'][m],
            '#24493f',
            '#2c5c50',
            m * 10 + i,
            10,
            i === 3 ? flw : i === 2 ? tuft : null,
          ),
        ),
      ),
      dirt: [0, 1].map((i) => this.tileSpr(tw, v, i ? '#6d5b46' : '#7a6850', '#4a3c2d', '#57473a', 50 + i, 16)),
      sand: [0, 1].map((i) => this.tileSpr(tw, v, i ? '#c2b07f' : '#b9a876', '#8a7a55', '#9a8963', 60 + i, 14)),
      ws: [0, 1, 2].map((f) => this.tileSpr(tw, v, '#3b92d2', '#1b4b7a', '#225c93', 70, 0, rip, f)),
      wd: [0, 1, 2].map((f) => this.tileSpr(tw, v, '#2a73b3', '#1b4b7a', '#225c93', 71, 0, rip, f)),
      tree: [0, 1, 2].map((i) => {
        const w = tw * (0.62 + i * 0.05);
        const hh = tw * (1 + i * 0.08);
        return this.mkSprite(w, hh, (g) => {
          g.fillStyle = 'rgba(0,0,0,.28)';
          g.beginPath();
          g.ellipse(w / 2, hh - tw * 0.06, w * 0.38, tw * 0.09, 0, 0, 7);
          g.fill();
          g.fillStyle = '#4b3524';
          g.fillRect(w / 2 - tw * 0.04, hh - tw * 0.2, tw * 0.08, tw * 0.16);
          if (i < 2) {
            ['#2a5f47', '#357552', '#43906a'].forEach((c, k) => {
              const bw = w * (1 - k * 0.2);
              const by = hh - tw * 0.18 - k * hh * 0.2;
              g.fillStyle = c;
              g.beginPath();
              g.moveTo(w / 2, by - hh * 0.34);
              g.lineTo(w / 2 + bw / 2, by);
              g.lineTo(w / 2 - bw / 2, by);
              g.fill();
            });
          } else {
            g.fillStyle = '#2f7550';
            g.beginPath();
            g.arc(w / 2, hh * 0.45, w * 0.42, 0, 7);
            g.fill();
            g.fillStyle = '#43906a';
            g.beginPath();
            g.arc(w / 2 - w * 0.1, hh * 0.38, w * 0.26, 0, 7);
            g.fill();
          }
        });
      }),
      rock: [0, 1].map((i) => {
        const w = tw * (0.34 + i * 0.1);
        const hh = tw * (0.28 + i * 0.06);
        return this.mkSprite(w, hh, (g) => {
          g.fillStyle = 'rgba(0,0,0,.28)';
          g.beginPath();
          g.ellipse(w / 2, hh - 1, w * 0.5, tw * 0.06, 0, 0, 7);
          g.fill();
          g.fillStyle = '#6f7480';
          g.beginPath();
          g.moveTo(0, hh - 2);
          g.lineTo(w * 0.18, hh * 0.3);
          g.lineTo(w * 0.55, 0);
          g.lineTo(w, hh * 0.45);
          g.lineTo(w * 0.9, hh - 2);
          g.fill();
          g.fillStyle = '#8f95a3';
          g.beginPath();
          g.moveTo(w * 0.18, hh * 0.3);
          g.lineTo(w * 0.55, 0);
          g.lineTo(w * 0.6, hh * 0.5);
          g.lineTo(w * 0.25, hh * 0.6);
          g.fill();
          g.fillStyle = '#565b66';
          g.beginPath();
          g.moveTo(w * 0.6, hh * 0.5);
          g.lineTo(w, hh * 0.45);
          g.lineTo(w * 0.9, hh - 2);
          g.lineTo(w * 0.5, hh - 2);
          g.fill();
        });
      }),
      cr: [
        ['#e08a4a', '#ffc58f', '#a85a26'],
        ['#b9c7e6', '#eef3ff', '#7886a8'],
      ].map((c) => {
        const w = tw * 0.6;
        const hh = tw * 0.6;
        return this.mkSprite(w, hh, (g) => {
          const gl = g.createRadialGradient(w / 2, hh * 0.7, 0, w / 2, hh * 0.7, w * 0.5);
          gl.addColorStop(0, c[0] + '88');
          gl.addColorStop(1, c[0] + '00');
          g.fillStyle = gl;
          g.fillRect(0, 0, w, hh);
          [
            [0.3, 0.9, 0.12, 0.5],
            [0.55, 0.95, 0.15, 0.75],
            [0.75, 0.9, 0.1, 0.42],
          ].forEach(([rx, ry, r, q]) => {
            const cx = w * rx;
            const by = hh * ry;
            const H = hh * q;
            const rw = w * r;
            g.fillStyle = c[2];
            g.beginPath();
            g.moveTo(cx - rw, by);
            g.lineTo(cx - rw, by - H * 0.7);
            g.lineTo(cx, by - H);
            g.lineTo(cx, by);
            g.fill();
            g.fillStyle = c[0];
            g.beginPath();
            g.moveTo(cx, by);
            g.lineTo(cx, by - H);
            g.lineTo(cx + rw, by - H * 0.7);
            g.lineTo(cx + rw, by);
            g.fill();
            g.fillStyle = c[1];
            g.beginPath();
            g.moveTo(cx - rw, by - H * 0.7);
            g.lineTo(cx, by - H);
            g.lineTo(cx + rw, by - H * 0.7);
            g.lineTo(cx, by - H * 0.55);
            g.fill();
          });
        });
      }),
      reed: this.mkSprite(tw * 0.4, tw * 0.4, (g) => {
        g.strokeStyle = '#5aa469';
        g.lineWidth = Math.max(1, tw * 0.03);
        for (let k = 0; k < 4; k++) {
          const x = tw * (0.08 + k * 0.08);
          g.beginPath();
          g.moveTo(x, tw * 0.4);
          g.quadraticCurveTo(
            x + tw * (k % 2 ? 0.04 : -0.04),
            tw * 0.2,
            x + tw * 0.02 * (k - 1.5),
            tw * 0.04 + k * tw * 0.03,
          );
          g.stroke();
        }
      }),
    };
  }

  private poly(ctx: CanvasRenderingContext2D, p: Array<[number, number]>, f: string): void {
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    ctx.closePath();
    ctx.fillStyle = f;
    ctx.fill();
  }

  private slab(ctx: CanvasRenderingContext2D, sx: number, sy: number, h: number, v: number, tw: number, c: string): void {
    const s = tw * 0.1;
    this.poly(
      ctx,
      [
        [sx - h, sy + v / 2 - s],
        [sx, sy + v - s],
        [sx, sy + v],
        [sx - h, sy + v / 2],
      ],
      shadeHex(c, 0.55),
    );
    this.poly(
      ctx,
      [
        [sx, sy + v - s],
        [sx + h, sy + v / 2 - s],
        [sx + h, sy + v / 2],
        [sx, sy + v],
      ],
      shadeHex(c, 0.75),
    );
    this.poly(
      ctx,
      [
        [sx, sy - s],
        [sx + h, sy + v / 2 - s],
        [sx, sy + v - s],
        [sx - h, sy + v / 2 - s],
      ],
      c,
    );
  }

  private skirt(ctx: CanvasRenderingContext2D, N: number, x: number, y: number, sx: number, sy: number, h: number, v: number, tw: number): void {
    const dep = tw * 0.5;
    const d = tw * 0.12;
    const C = ['#3d3226', '#4a3c2d', '#2f2620'];
    for (let k = 0; k < 3; k++) {
      const a = d + (k * dep) / 3;
      const b = d + ((k + 1) * dep) / 3;
      if (y === N - 1) {
        this.poly(
          ctx,
          [
            [sx - h, sy + v / 2 + a],
            [sx, sy + v + a],
            [sx, sy + v + b],
            [sx - h, sy + v / 2 + b],
          ],
          C[k],
        );
      }
      if (x === N - 1) {
        this.poly(
          ctx,
          [
            [sx, sy + v + a],
            [sx + h, sy + v / 2 + a],
            [sx + h, sy + v / 2 + b],
            [sx, sy + v + b],
          ],
          shadeHex(C[k], 1.3),
        );
      }
    }
  }

  private drawGround(
    ctx: CanvasRenderingContext2D,
    t: Tile,
    N: number,
    x: number,
    y: number,
    sx: number,
    sy: number,
    h: number,
    v: number,
    tw: number,
    now: number,
  ): void {
    const SP = this.SP;
    if (!SP) return;
    if (x === N - 1 || y === N - 1) this.skirt(ctx, N, x, y, sx, sy, h, v, tw);
    const dz = tw * 0.1;
    if (t.w) {
      const sp = (t.sh ? SP.ws : SP.wd)[(Math.floor(now / 520) + (t.v ?? 0)) % 3];
      ctx.drawImage(sp, sx - h, sy + dz, sp._w, sp._h);
      if (t.fm) {
        ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.2 * Math.sin(now / 400 + x + y)})`;
        ctx.lineWidth = Math.max(1, tw * 0.04);
        if (t.fm & 1) {
          ctx.beginPath();
          ctx.moveTo(sx, sy + dz);
          ctx.lineTo(sx - h, sy + v / 2 + dz);
          ctx.stroke();
        }
        if (t.fm & 2) {
          ctx.beginPath();
          ctx.moveTo(sx, sy + dz);
          ctx.lineTo(sx + h, sy + v / 2 + dz);
          ctx.stroke();
        }
        if (t.fm & 4) {
          ctx.beginPath();
          ctx.moveTo(sx - h, sy + v / 2 + dz);
          ctx.lineTo(sx, sy + v + dz);
          ctx.stroke();
        }
        if (t.fm & 8) {
          ctx.beginPath();
          ctx.moveTo(sx + h, sy + v / 2 + dz);
          ctx.lineTo(sx, sy + v + dz);
          ctx.stroke();
        }
      }
      if (t.dc === 6 && !t.z) {
        const spR = SP.reed;
        ctx.drawImage(spR, sx - spR._w / 2, sy + v * 0.65 - spR._h + dz, spR._w, spR._h);
      }
      return;
    }

    const sp = t.sd
      ? SP.sand[(t.v ?? 0) & 1]
      : t.dt
        ? SP.dirt[(t.v ?? 0) & 1]
        : SP.g[t.m ?? 0][t.v ?? 0];
    ctx.drawImage(sp, sx - h, sy, sp._w, sp._h);

    if (t.o && !t.z) {
      const oreIdx = t.o === 2 ? 1 : 0;
      const q = SP.cr[oreIdx];
      ctx.drawImage(q, sx - q._w / 2, sy + v * 0.56 - q._h * 0.72, q._w, q._h);
    } else if (t.dc && !t.z) {
      const q = t.dc < 4 ? SP.tree[t.dc - 1] : SP.rock[t.dc - 4];
      ctx.drawImage(q, sx - q._w / 2, sy + v * 0.6 - q._h * 0.85, q._w, q._h);
    }
  }

  private drawWireGuide(
    ctx: CanvasRenderingContext2D,
    G: Tile[][],
    N: number,
    CX: number,
    CY: number,
    wireA: [number, number] | null,
    tw: number,
    th: number,
    iso: (x: number, y: number) => [number, number],
  ): void {
    if (!wireA) return;
    const [ax, ay] = wireA;
    const v = th;
    const a = iso(ax, ay);
    const DIR4: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const arms: Array<Array<[number, number, number]>> = [];
    ctx.save();
    for (const [dx, dy] of DIR4) {
      const arm: Array<[number, number, number]> = [];
      for (let k = 1; ; k++) {
        const nx = ax + dx * k;
        const ny = ay + dy * k;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N || (nx === CX && ny === CY)) break;
        arm.push([nx, ny, k]);
        const z = G[nx][ny].z;
        if (z && z !== 'w') break;
      }
      arms.push(arm);
    }

    const trace = () => {
      ctx.beginPath();
      for (const arm of arms) {
        if (arm.length) {
          const e = arm[arm.length - 1];
          const q = iso(e[0], e[1]);
          ctx.moveTo(a[0], a[1] + v / 2);
          ctx.lineTo(q[0], q[1] + v / 2);
        }
      }
    };

    trace();
    ctx.lineWidth = Math.max(4, tw * 0.26);
    ctx.strokeStyle = 'rgba(57,255,85,.28)';
    ctx.stroke();

    trace();
    ctx.lineWidth = Math.max(3, tw * 0.14);
    ctx.strokeStyle = '#39ff55';
    ctx.stroke();

    trace();
    ctx.lineWidth = Math.max(1.5, tw * 0.07);
    ctx.setLineDash([tw * 0.11, tw * 0.11]);
    ctx.strokeStyle = 'rgba(8,36,16,.75)';
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = `700 ${Math.round(tw * 0.34)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,.75)';
    ctx.fillStyle = '#fff';
    for (const arm of arms) {
      for (const [x, y, k] of arm) {
        if (k % 2 === 0) {
          const p = iso(x, y);
          ctx.strokeText(String(k), p[0], p[1] + v / 2);
          ctx.fillText(String(k), p[0], p[1] + v / 2);
        }
      }
    }

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(a[0], a[1] + v / 2, tw * 0.2, tw * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffc857';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  drawFrame(params: {
    ctx: CanvasRenderingContext2D;
    G: Tile[][];
    N: number;
    CX: number;
    CY: number;
    W: number;
    H: number;
    dpr: number;
    tw: number;
    th: number;
    ox: number;
    oy: number;
    zoom: number;
    zv: number;
    scrollLeft: number;
    scrollTop: number;
    clientWidth: number;
    clientHeight: number;
    tool: string;
    wireA: [number, number] | null;
    ovl: 0 | 1 | 2;
    NZ: number[][];
    PO: number[][];
    PWR: boolean[][];
    TR: TribeStats[];
    threeReady: boolean;
    TS: TurretSystem;
    TSM: Map<string, any>;
    E: Enemy[];
    UNITS: Unit[];
    UNIT_DEFS: Record<string, UnitDef>;
    unitDragRect: [number, number, number, number] | null;
    FX: FXItem[];
    mode: GameMode;
    enemyCore: EnemyStructure | null;
    enemyTurrets: EnemyStructure[];
  }): void {
    const {
      ctx,
      G,
      N,
      CX,
      CY,
      W,
      H,
      dpr,
      tw,
      th,
      ox,
      oy,
      zoom,
      zv,
      scrollLeft,
      scrollTop,
      clientWidth,
      clientHeight,
      tool,
      wireA,
      ovl,
      NZ,
      PO,
      PWR,
      TR,
      threeReady,
      TS,
      TSM,
      E,
      UNITS,
      UNIT_DEFS,
      unitDragRect,
      FX,
      mode,
      enemyCore,
      enemyTurrets,
    } = params;

    this.ensureSprites(tw, th, zoom);
    const iso = (x: number, y: number): [number, number] => [ox + (x - y) * (tw / 2), oy + (x + y) * (th / 2)];

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const h = tw / 2;
    const v = th;
    const underground = tool === 'w';
    const invZv = Math.max(0.001, zv);
    const vx0 = scrollLeft / invZv - tw * 2;
    const vx1 = (scrollLeft + clientWidth) / invZv + tw * 2;
    const vy0 = scrollTop / invZv - tw * 3;
    const vy1 = (scrollTop + clientHeight) / invZv + tw * 2;
    const now = performance.now();

    for (let s = 0; s < 2 * N - 1; s++) {
      for (let x = 0; x < N; x++) {
        const y = s - x;
        if (y < 0 || y >= N) continue;
        const t = G[x][y];
        const [sx, sy] = iso(x, y);
        if (sx < vx0 || sx > vx1 || sy < vy0 || sy > vy1) continue;

        if (underground) ctx.globalAlpha = 0.42;
        this.drawGround(ctx, t, N, x, y, sx, sy, h, v, tw, now);
        ctx.globalAlpha = 1;

        if (ovl) {
          const a = (ovl === 1 ? NZ : PO)[x];
          if (a && a[y] > 1) {
            ctx.globalAlpha = Math.min(0.7, (a[y] / 100) * 1.2);
            this.poly(
              ctx,
              [
                [sx, sy],
                [sx + h, sy + v / 2],
                [sx, sy + v],
                [sx - h, sy + v / 2],
              ],
              ovl === 1 ? '#b04dff' : '#7a8f2a',
            );
            ctx.globalAlpha = 1;
          }
        }

        if (t.z) {
          if (t.z === 'w') {
            const wiredColor = PWR[x]?.[y] ? '#39ff55' : '#37a7ff';
            ctx.strokeStyle = wiredColor;
            ctx.lineWidth = Math.max(2, tw * 0.09);
            for (const [dx, dy] of [
              [1, 0],
              [0, 1],
              [-1, 0],
              [0, -1],
            ]) {
              const nx = x + dx;
              const ny = y + dy;
              if (
                nx >= 0 &&
                ny >= 0 &&
                nx < N &&
                ny < N &&
                (['w', 'p', 'h', 'dr', 'ho', 'gf', 'nf', 't2'].includes(G[nx][ny].z || '') ||
                  NEWT[G[nx][ny].z || ''])
              ) {
                const a = iso(x, y);
                const b = iso(nx, ny);
                ctx.beginPath();
                ctx.moveTo(a[0], a[1] + v / 2);
                ctx.lineTo(b[0], b[1] + v / 2);
                ctx.stroke();
              }
            }
            if (underground) {
              ctx.fillStyle = wiredColor;
              ctx.fillRect(sx - tw * 0.07, sy + v / 2 - tw * 0.07, tw * 0.14, tw * 0.14);
            }
          } else {
            if (t.z === 't1' || t.z === 't2') {
              this.slab(ctx, sx, sy, h, v, tw, '#454b50');
              ctx.fillStyle = 'rgba(0,0,0,.30)';
              ctx.beginPath();
              ctx.ellipse(sx, sy + v * 0.61, tw * 0.34, tw * 0.13, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(220,230,240,.24)';
              ctx.lineWidth = Math.max(1, tw * 0.022);
              ctx.beginPath();
              ctx.moveTo(sx - tw * 0.3, sy + v * 0.5);
              ctx.lineTo(sx, sy + v * 0.64);
              ctx.lineTo(sx + tw * 0.3, sy + v * 0.5);
              ctx.stroke();
            } else {
              const slabColor =
                t.z === 'h'
                  ? TR[t.r].c
                  : t.z === 'dr'
                    ? t.o === 2
                      ? '#6d7a99'
                      : '#b8743a'
                    : (ZN[t.z]?.[1] ?? '#454b50');
              this.slab(ctx, sx, sy, h, v, tw, slabColor);
              if (
                (t.z !== 'p' && t.z !== 'ho' && !NEWT[t.z]) ||
                !threeReady
              ) {
                ctx.font = `${Math.round(tw * 0.5)}px serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const bob = t.z === 'dr' && PWR[x]?.[y] ? Math.sin(now / 90) * tw * 0.04 : 0;
                ctx.fillText(ZN[t.z]?.[0] ?? '🏗️', sx, sy + v / 2 - tw * 0.1 + bob);
              }
            }

            if (t.z === 'gf' || t.z === 'nf') {
              const prog = t.building?.progress ?? 0;
              if (t.building) {
                const bw = tw * 0.72;
                ctx.fillStyle = '#0e1522';
                ctx.fillRect(sx - bw / 2, sy - tw * 0.45, bw, Math.max(3, tw * 0.08));
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(sx - bw / 2, sy - tw * 0.45, bw * prog, Math.max(3, tw * 0.08));
              }
            }

            if (t.z === 'dr') {
              ctx.fillStyle = PWR[x]?.[y] ? '#39ff55' : '#ff5a5a';
              ctx.beginPath();
              ctx.arc(sx + tw * 0.26, sy + v * 0.12, tw * 0.07, 0, Math.PI * 2);
              ctx.fill();
            }

            if (NEWT[t.z] || t.z === 't1' || t.z === 't2') {
              const st = NEWT[t.z] ? TSM.get(`${x},${y}`) : null;
              const noPwr = !NOPWR.has(t.z) && (!PWR[x]?.[y] || (st && st.disabled));
              if (noPwr) {
                const iy = sy - tw * 0.55;
                ctx.font = `700 ${Math.round(tw * 0.5)}px serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.lineWidth = Math.max(2, tw * 0.06);
                ctx.strokeStyle = '#000';
                ctx.fillStyle = '#ffe066';
                ctx.strokeText('⚡', sx, iy);
                ctx.fillText('⚡', sx, iy);
              }
            }

            if (t.z === 'h' && PWR[x]?.[y]) {
              ctx.font = `${Math.round(tw * 0.28)}px serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('⚡', sx + tw * 0.28, sy + v * 0.1);
            }

            if (t.b > 0) {
              ctx.strokeStyle = '#ffc857';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(sx, sy + v * 0.5, tw * 0.36, th * 0.36, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }

        if (x === CX && y === CY) {
          const u = tw * 0.5;
          this.poly(
            ctx,
            [
              [sx - h, sy + v / 2],
              [sx, sy + v],
              [sx, sy + v - u],
              [sx - h, sy + v / 2 - u],
            ],
            '#b88a2a',
          );
          this.poly(
            ctx,
            [
              [sx, sy + v],
              [sx + h, sy + v / 2],
              [sx + h, sy + v / 2 - u],
              [sx, sy + v - u],
            ],
            '#d9a93a',
          );
          this.poly(
            ctx,
            [
              [sx, sy - u],
              [sx + h, sy + v / 2 - u],
              [sx, sy + v - u],
              [sx - h, sy + v / 2 - u],
            ],
            '#ffd166',
          );
        }
      }
    }

    if (underground) {
      ctx.save();
      const lx = scrollLeft / invZv + 14;
      const ly = scrollTop / invZv + 14;
      const lw = Math.min(260, tw * 8.5);
      ctx.fillStyle = 'rgba(12,20,28,.92)';
      ctx.fillRect(lx, ly, lw, 72);
      ctx.strokeStyle = '#39ff55';
      ctx.lineWidth = 2;
      ctx.strokeRect(lx, ly, lw, 72);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.max(16, tw * 0.62)}px sans-serif`;
      ctx.fillText('⚡ Dây điện ngầm', lx + 12, ly + 26);
      ctx.font = `${Math.max(11, tw * 0.32)}px sans-serif`;
      ctx.fillStyle = '#39ff55';
      ctx.fillText('● Có điện', lx + 12, ly + 49);
      ctx.fillStyle = '#37a7ff';
      ctx.fillText('● Chưa cấp điện', lx + 98, ly + 49);
      ctx.restore();
    }

    if (tool === 'w') {
      this.drawWireGuide(ctx, G, N, CX, CY, wireA, tw, th, iso);
    }

    if (mode === 'attack') {
      for (const t of enemyTurrets) {
        if (!t.z || t.hp <= 0) continue;
        const [sx, sy] = iso(t.x, t.y);
        this.slab(ctx, sx, sy, h * 0.9, v * 0.9, tw, '#762b35');
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,.42)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + v * 0.57, tw * 0.34, tw * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4b202b';
        ctx.fillRect(sx - tw * 0.22, sy - tw * 0.44, tw * 0.44, tw * 0.55);
        this.poly(
          ctx,
          [
            [sx - tw * 0.3, sy - tw * 0.44],
            [sx, sy - tw * 0.61],
            [sx + tw * 0.3, sy - tw * 0.44],
            [sx, sy - tw * 0.28],
          ],
          '#bd5961',
        );
        ctx.strokeStyle = '#27151b';
        ctx.lineWidth = Math.max(3, tw * 0.13);
        ctx.beginPath();
        ctx.moveTo(sx - tw * 0.02, sy - tw * 0.48);
        ctx.lineTo(sx - tw * 0.48, sy - tw * 0.76);
        ctx.stroke();
        ctx.fillStyle = '#ff8585';
        ctx.beginPath();
        ctx.arc(sx - tw * 0.46, sy - tw * 0.75, tw * 0.08, 0, Math.PI * 2);
        ctx.fill();
        const bw = tw * 0.78;
        const bh = Math.max(3, tw * 0.09);
        const by = sy - tw * 0.91;
        ctx.fillStyle = '#1b1117';
        ctx.fillRect(sx - bw / 2, by, bw, bh);
        ctx.fillStyle = '#ff727a';
        ctx.fillRect(sx - bw / 2, by, bw * Math.max(0, t.hp / t.mh), bh);
        ctx.fillStyle = '#ffe1e1';
        ctx.font = `700 ${Math.max(9, tw * 0.27)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(t.label || 'T', sx, sy - tw * 1.03);
        ctx.restore();
      }

      if (enemyCore && enemyCore.z && enemyCore.hp > 0) {
        const [sx, sy] = iso(enemyCore.x, enemyCore.y);
        this.slab(ctx, sx, sy, h * 1.25, v * 1.3, tw, '#652331');
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + v * 0.65, tw * 0.52, tw * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4c1e2a';
        this.poly(
          ctx,
          [
            [sx - tw * 0.47, sy - tw * 0.42],
            [sx, sy - tw * 0.18],
            [sx + tw * 0.47, sy - tw * 0.42],
            [sx, sy - tw * 0.68],
          ],
          '#9d3a49',
        );
        ctx.fillRect(sx - tw * 0.33, sy - tw * 0.82, tw * 0.66, tw * 0.72);
        this.poly(
          ctx,
          [
            [sx - tw * 0.38, sy - tw * 0.82],
            [sx, sy - tw * 1.03],
            [sx + tw * 0.38, sy - tw * 0.82],
            [sx, sy - tw * 0.61],
          ],
          '#df5967',
        );
        ctx.fillStyle = '#ff5268';
        ctx.beginPath();
        ctx.arc(sx, sy - tw * 0.47, tw * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff9eaa';
        ctx.lineWidth = Math.max(2, tw * 0.06);
        ctx.beginPath();
        ctx.arc(sx, sy - tw * 0.47, tw * 0.29, 0, Math.PI * 2);
        ctx.stroke();
        const bw = tw * 1.15;
        const bh = Math.max(4, tw * 0.1);
        const by = sy - tw * 1.26;
        ctx.fillStyle = '#1b1117';
        ctx.fillRect(sx - bw / 2, by, bw, bh);
        ctx.fillStyle = '#ff536b';
        ctx.fillRect(sx - bw / 2, by, bw * Math.max(0, enemyCore.hp / enemyCore.mh), bh);
        ctx.fillStyle = '#ffe7eb';
        ctx.font = `700 ${Math.max(10, tw * 0.31)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('CORE ĐỊCH', sx, sy - tw * 1.42);
        ctx.restore();
      }
    }

    const aliveUnits = UNITS.filter((u) => u.alive);
    for (const u of aliveUnits) {
      const [ux, uy] = iso(u.x, u.y);
      const r = tw * 0.28;
      if (ux < vx0 - tw || ux > vx1 + tw || uy < vy0 - tw || uy > vy1 + tw) continue;
      ctx.fillStyle = 'rgba(0,0,0,.4)';
      ctx.beginPath();
      ctx.ellipse(ux, uy + th * 0.62, r * 1.15, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const fs = `${Math.round(tw * 0.78)}px serif`;
      ctx.font = `700 ${fs}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (aliveUnits.length <= 8) {
        ctx.lineWidth = Math.max(3, tw * 0.08);
        ctx.strokeStyle = '#000';
        ctx.strokeText(UNIT_DEFS[u.type]?.icon ?? '🤖', ux, uy + th * 0.22);
      }
      ctx.fillStyle = '#fff';
      ctx.fillText(UNIT_DEFS[u.type]?.icon ?? '🤖', ux, uy + th * 0.22);

      ctx.fillStyle = '#111';
      ctx.fillRect(ux - r, uy - r * 0.9, r * 2, Math.max(3, tw * 0.07));
      ctx.fillStyle = '#7bd88f';
      ctx.fillRect(ux - r, uy - r * 0.9, r * 2 * Math.max(0, u.hp / u.mh), Math.max(3, tw * 0.07));

      if (u.selected) {
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = Math.max(2.5, tw * 0.08);
        ctx.beginPath();
        ctx.ellipse(ux, uy + th * 0.5, r * 1.5, r * 0.7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (unitDragRect) {
      const a = iso(unitDragRect[0], unitDragRect[1]);
      const b = iso(unitDragRect[2], unitDragRect[3]);
      ctx.strokeStyle = '#ffe066';
      ctx.fillStyle = 'rgba(255,224,102,.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.fill();
      ctx.stroke();
    }

    for (const e of E) {
      if (!e.alive) continue;
      const [sx, sy] = iso(e.x, e.y);
      const r = tw * (e.b ? 0.3 : 0.14) * (e.sz || 1);
      const cy = sy + th / 2 - (e.k === 'a' ? tw * 0.3 : 0);
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + th / 2, r, r / 2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = e.col || (e.b ? '#9b5de5' : e.k === 'a' ? '#ffd166' : e.k === 's' ? '#4dabf7' : '#ff6b6b');
      ctx.beginPath();
      ctx.arc(sx, cy - r, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(sx - r, cy - r * 2.6, r * 2, 3);
      ctx.fillStyle = '#7bd88f';
      ctx.fillRect(sx - r, cy - r * 2.6, r * 2 * Math.max(0, e.hp / e.mh), 3);
    }

    for (const p of TS.pool.items) {
      if (!p.active) continue;
      const a = iso(p.x, p.y);
      const tot = Math.hypot(p.tx - p.sx, p.ty - p.sy) || 1;
      const arc =
        p.profile && p.profile.flightTime
          ? Math.sin(Math.min(1, Math.hypot(p.x - p.sx, p.y - p.sy) / tot) * Math.PI) * tw * 1.6
          : tw * 0.15;
      ctx.fillStyle = (p.turret && NEWCOL[p.turret.defId]) || '#fff';
      ctx.beginPath();
      ctx.arc(a[0], a[1] + th / 2 - arc - tw * 0.2, Math.max(2, tw * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const f of FX) {
      if (f.k === 'l') {
        const a = iso(f.x, f.y);
        const b = iso(f.x2 ?? f.x, f.y2 ?? f.y);
        ctx.strokeStyle = f.c || '#fff';
        ctx.lineWidth = f.w || 2;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1] + th / 2 - tw * 0.2);
        ctx.lineTo(b[0], b[1] + th / 2);
        ctx.stroke();
      } else {
        const a = iso(f.x, f.y);
        ctx.fillStyle = `rgba(${f.c || '255,160,60'},${Math.min(1, f.t * 1.8)})`;
        ctx.beginPath();
        ctx.ellipse(
          a[0],
          a[1] + th / 2,
          (f.r || 1.3) * tw * (1.2 - f.t),
          (f.r || 1.3) * th * (1.2 - f.t),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
}

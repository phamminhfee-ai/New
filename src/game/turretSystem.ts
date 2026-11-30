import {
  ALT_RANK,
  FREEZE_IMMUNITY,
  PROJECTILE_MAX_LIFE,
  RETARGET_INTERVAL,
  TURRETS,
  TURRET_MAX_LEVEL,
  clamp,
} from './turretRules.ts';
import type { Enemy, TurretDef, TurretInstance, TurretProfile } from './types.ts';

export interface PooledProjectile {
  idx: number;
  active: boolean;
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  speed: number;
  homing: boolean;
  target: Enemy | null;
  damage: number;
  profile: TurretProfile | null;
  def: TurretDef | null;
  turret: TurretInstance | null;
  life: number;
  hits: 'air' | 'ground' | 'both';
  maxAlt: number;
}

export class ProjectilePool {
  max: number;
  items: PooledProjectile[] = [];
  free: number[] = [];

  constructor(initial = 128, max = 1024) {
    this.max = max;
    for (let i = 0; i < initial; i++) this._grow();
  }

  private _grow(): void {
    const idx = this.items.length;
    this.items.push({
      idx,
      active: false,
      x: 0,
      y: 0,
      sx: 0,
      sy: 0,
      tx: 0,
      ty: 0,
      speed: 1,
      homing: false,
      target: null,
      damage: 0,
      profile: null,
      def: null,
      turret: null,
      life: 0,
      hits: 'both',
      maxAlt: 0,
    });
    this.free.push(idx);
  }

  acquire(): PooledProjectile | null {
    if (this.free.length === 0) {
      if (this.items.length >= this.max) return null;
      this._grow();
    }
    const idx = this.free.pop()!;
    const p = this.items[idx];
    p.active = true;
    return p;
  }

  release(p: PooledProjectile): void {
    if (!p.active) return;
    p.active = false;
    p.target = null;
    p.turret = null;
    p.profile = null;
    p.def = null;
    this.free.push(p.idx);
  }

  get activeCount(): number {
    return this.items.length - this.free.length;
  }
}

export type TurretEventCallback = (type: string, data: Record<string, any>) => void;

export class TurretSystem {
  getEnemies: () => Enemy[];
  onEvent: TurretEventCallback | null;
  rng: () => number;
  turrets = new Map<number, TurretInstance>();
  nextId = 1;
  time = 0;
  rateScale = 1;
  pool = new ProjectilePool();
  private _enemies: Enemy[] = [];
  private _air: Enemy[] = [];
  private _ground: Enemy[] = [];
  private _all: Enemy[] = [];

  constructor({
    getEnemies,
    onEvent,
    rng,
  }: {
    getEnemies: () => Enemy[];
    onEvent?: TurretEventCallback | null;
    rng?: () => number;
  }) {
    if (typeof getEnemies !== 'function') throw new Error('getEnemies là bắt buộc');
    this.getEnemies = getEnemies;
    this.onEvent = typeof onEvent === 'function' ? onEvent : null;
    this.rng = rng ?? Math.random;
  }

  private _emit(type: string, data: Record<string, any>): void {
    if (this.onEvent) this.onEvent(type, data);
  }

  place(defId: string, x: number, y: number, level = 1): TurretInstance | null {
    const def = TURRETS[defId];
    if (!def || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const t: TurretInstance = {
      id: this.nextId++,
      defId,
      x,
      y,
      level: clamp(Math.floor(Number(level)) || 1, 1, TURRET_MAX_LEVEL),
      cooldown: 0,
      retarget: 0,
      ramp: 1,
      _target: null,
      _beamTarget: null,
    };
    this.turrets.set(t.id, t);
    return t;
  }

  remove(id: number): TurretInstance | null {
    const t = this.turrets.get(id);
    if (!t) return null;
    this.turrets.delete(id);
    return t;
  }

  getCost(defId: string): Record<string, number> | null {
    const def = TURRETS[defId];
    return def ? { ...def.cost } : null;
  }

  upgradeCost(t: TurretInstance | null | undefined): Record<string, number> | null {
    if (!t || t.level >= TURRET_MAX_LEVEL) return null;
    const out: Record<string, number> = {};
    for (const [res, n] of Object.entries(TURRETS[t.defId].cost)) {
      out[res] = Math.ceil(n * 0.6 * t.level);
    }
    return out;
  }

  upgrade(t: TurretInstance | null | undefined): boolean {
    if (!t || t.level >= TURRET_MAX_LEVEL) return false;
    t.level += 1;
    return true;
  }

  private _mults(t: TurretInstance): { dm: number; rm: number; fm: number } {
    const l = t.level - 1;
    return { dm: 1 + 0.35 * l, rm: 1 + 0.08 * l, fm: 1 + 0.15 * l };
  }

  targetOf(t: TurretInstance | null | undefined): Enemy | null {
    return t && t._target && t._target.alive ? t._target : null;
  }

  effectiveRange(t: TurretInstance): number {
    return TURRETS[t.defId].range * this._mults(t).rm;
  }

  speedMultiplier(e: Enemy): number {
    const f = e.fx;
    if (!f) return 1;
    if ((f.stunUntil ?? 0) > this.time) return 0;
    if ((f.slowUntil ?? 0) > this.time) return f.slowFactor ?? 1;
    return 1;
  }

  canAttack(e: Enemy): boolean {
    const f = e.fx;
    if (!f) return true;
    return !((f.stunUntil ?? 0) > this.time || (f.disarmUntil ?? 0) > this.time);
  }

  isFrozen(e: Enemy): boolean {
    return !!e.fx && (e.fx.frozenUntil ?? 0) > this.time;
  }

  private _applyEffects(e: Enemy, fx: TurretProfile | undefined): void {
    if (!fx || !e.alive) return;
    const now = this.time;
    const f = e.fx || (e.fx = {});
    const boss = !!e.boss;
    if (fx.slow) {
      const factor = boss ? 1 - (1 - fx.slow.factor) * 0.5 : fx.slow.factor;
      const active = (f.slowUntil ?? 0) > now;
      if (!active || factor <= (f.slowFactor ?? 1)) {
        f.slowFactor = factor;
        f.slowUntil = Math.max(f.slowUntil ?? 0, now + fx.slow.duration);
      }
    }
    if (boss) return;
    if (fx.stun) f.stunUntil = Math.max(f.stunUntil ?? 0, now + fx.stun);
    if (fx.disarm) f.disarmUntil = Math.max(f.disarmUntil ?? 0, now + fx.disarm);
    if (fx.freeze && now >= (f.freezeImmuneUntil ?? 0)) {
      f.stunUntil = Math.max(f.stunUntil ?? 0, now + fx.freeze);
      f.frozenUntil = now + fx.freeze;
      f.freezeImmuneUntil = now + fx.freeze + FREEZE_IMMUNITY;
    }
  }

  private _hit(e: Enemy, amount: number, turret: TurretInstance, silent = false): void {
    if (!e.alive || !(amount > 0)) return;
    e.hp -= amount;
    if (!silent) this._emit('hit', { enemy: e, amount, turret });
    if (e.hp <= 0) {
      e.hp = 0;
      e.alive = false;
      this._emit('kill', { enemy: e, turret });
    }
  }

  private _profileFor(def: TurretDef, e: Enemy): TurretProfile | undefined {
    const prof = e.flying ? def.profiles.air : def.profiles.ground;
    if (!prof) return undefined;
    if (e.flying && prof.maxAltitude) {
      const alt = ALT_RANK[e.altitude ?? 'high'] ?? ALT_RANK.high;
      if (alt > ALT_RANK[prof.maxAltitude]) return undefined;
    }
    return prof;
  }

  private _inRange(t: TurretInstance, range: number, minR: number, e: Enemy): number {
    const dx = e.x - t.x;
    const dy = e.y - t.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > range * range || d2 < minR * minR) return -1;
    return d2;
  }

  private _pickTarget(t: TurretInstance, def: TurretDef, range: number): Enemy | null {
    const minR = def.minRange ?? 0;
    const buckets =
      def.prefer === 'air'
        ? [this._air, this._ground]
        : def.prefer === 'ground'
          ? [this._ground, this._air]
          : [this._all];
    for (const list of buckets) {
      if (list.length === 0) continue;
      let best: Enemy | null = null;
      let bestScore = -Infinity;
      for (const e of list) {
        if (!e.alive || !this._profileFor(def, e)) continue;
        const d2 = this._inRange(t, range, minR, e);
        if (d2 < 0) continue;
        const score = def.select === 'strongest' ? (e.hp ?? 0) * 1e6 - d2 : -d2;
        if (score > bestScore) {
          bestScore = score;
          best = e;
        }
      }
      if (best) return best;
    }
    return null;
  }

  private _validTarget(t: TurretInstance, def: TurretDef, range: number, e: Enemy | null): e is Enemy {
    return !!e && e.alive && !!this._profileFor(def, e) && this._inRange(t, range, def.minRange ?? 0, e) >= 0;
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    this.time += dt;

    const raw = this.getEnemies() || [];
    this._enemies = raw;
    this._air.length = 0;
    this._ground.length = 0;
    this._all.length = 0;
    for (const e of raw) {
      if (!e || !e.alive) continue;
      this._all.push(e);
      if (e.flying) this._air.push(e);
      else this._ground.push(e);
    }

    for (const t of this.turrets.values()) {
      const def = TURRETS[t.defId];
      if (!def) continue;
      if (t.disabled) {
        t._target = null;
        t._beamTarget = null;
        t.ramp = 1;
        continue;
      }
      const { dm, rm, fm } = this._mults(t);
      const range = def.range * rm;

      t.retarget -= dt;
      let target = t._target;
      const ok = this._validTarget(t, def, range, target);
      if (!ok || t.retarget <= 0) {
        if (!ok || def.prefer !== 'any' || def.select === 'strongest') {
          target = this._pickTarget(t, def, range);
          t._target = target;
        }
        t.retarget = RETARGET_INTERVAL;
      }

      if (!target) {
        t._beamTarget = null;
        t.ramp = 1;
        if (t.cooldown > 0) t.cooldown = Math.max(0, t.cooldown - dt * fm * this.rateScale);
        continue;
      }

      const profile = this._profileFor(def, target);
      if (!profile) continue;

      if (profile.kind === 'beam') {
        if (t._beamTarget !== target) {
          t._beamTarget = target;
          t.ramp = 1;
        } else {
          t.ramp = Math.min(profile.maxMult ?? 4, t.ramp + (profile.rampPerSec ?? 0) * dt);
        }
        this._hit(target, (profile.dps ?? 0) * dm * t.ramp * dt, t, true);
        this._emit('beam', { turret: t, target, ramp: t.ramp });
        continue;
      }

      t.cooldown -= dt * fm * this.rateScale;
      if (t.cooldown > 0) continue;
      t.cooldown = profile.cooldown ?? 1;

      switch (profile.kind) {
        case 'hitscan':
          this._hit(target, (profile.damage ?? 0) * dm, t);
          this._applyEffects(target, profile);
          this._emit('shot', { turret: t, target, kind: 'hitscan' });
          break;
        case 'burst':
          this._explode(
            target.x,
            target.y,
            profile.splash ?? 1,
            (profile.damage ?? 0) * dm,
            profile.splashHits ?? 'air',
            0,
            t,
            profile,
          );
          this._emit('shot', { turret: t, target, kind: 'burst' });
          break;
        case 'chain':
          this._chain(t, profile, target, dm);
          break;
        case 'pierce':
          this._pierce(t, profile, target, range, dm);
          break;
        case 'pulse':
          this._pulse(t, def, range, dm);
          break;
        case 'projectile':
          this._launch(t, def, profile, target, dm);
          break;
      }
    }

    this._updateProjectiles(dt);
  }

  private _chain(t: TurretInstance, profile: TurretProfile, first: Enemy, dm: number): void {
    let dmg = (profile.damage ?? 0) * dm;
    const hitSet = new Set<Enemy>([first]);
    const points = [{ x: t.x, y: t.y }, { x: first.x, y: first.y }];
    const targets = [first];
    this._hit(first, dmg, t);
    this._applyEffects(first, profile);

    let cur = first;
    const jr2 = (profile.jumpRange ?? 3) ** 2;
    const jumps = profile.jumps ?? 0;
    for (let i = 0; i < jumps; i++) {
      let best: Enemy | null = null;
      let bestD2 = jr2;
      for (const e of this._enemies) {
        if (!e.alive || hitSet.has(e)) continue;
        const dx = e.x - cur.x;
        const dy = e.y - cur.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestD2) {
          bestD2 = d2;
          best = e;
        }
      }
      if (!best) break;
      dmg *= profile.falloff ?? 0.8;
      hitSet.add(best);
      points.push({ x: best.x, y: best.y });
      targets.push(best);
      this._hit(best, dmg, t);
      this._applyEffects(best, profile);
      cur = best;
    }
    this._emit('chain', { turret: t, points, targets });
  }

  private _pierce(t: TurretInstance, profile: TurretProfile, primary: Enemy, range: number, dm: number): void {
    const dx = primary.x - t.x;
    const dy = primary.y - t.y;
    const len = Math.hypot(dx, dy);
    const ux = len > 1e-6 ? dx / len : 1;
    const uy = len > 1e-6 ? dy / len : 0;
    this._emit('pierce', {
      turret: t,
      from: { x: t.x, y: t.y },
      to: { x: t.x + ux * range, y: t.y + uy * range },
      target: primary,
    });
    const dmg = (profile.damage ?? 0) * dm;
    this._hit(primary, dmg, t);
    if (!profile.pierce || len < 1e-6) return;

    for (const e of this._enemies) {
      if (e === primary || !e.alive || e.flying) continue;
      const rx = e.x - t.x;
      const ry = e.y - t.y;
      const along = rx * ux + ry * uy;
      if (along <= 0 || along > range) continue;
      if (Math.abs(rx * uy - ry * ux) > (profile.width ?? 0.5)) continue;
      this._hit(e, dmg * (profile.pierceMult ?? 1), t);
    }
  }

  private _pulse(t: TurretInstance, def: TurretDef, range: number, dm: number): void {
    this._emit('pulse', { turret: t, radius: range });
    const r2 = range * range;
    for (const e of this._enemies) {
      if (!e.alive) continue;
      const prof = this._profileFor(def, e);
      if (!prof) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      this._hit(e, (prof.damage ?? 0) * dm, t);
      this._applyEffects(e, prof);
    }
  }

  private _explode(
    x: number,
    y: number,
    radius: number,
    damage: number,
    hits: 'air' | 'ground' | 'both',
    maxAltRank: number,
    turret: TurretInstance | null,
    profile: TurretProfile | null,
  ): void {
    this._emit('explosion', { x, y, radius, turret });
    for (const e of this._enemies) {
      if (!e.alive) continue;
      if (e.flying ? hits === 'ground' : hits === 'air') continue;
      if (e.flying && maxAltRank > 0 && (ALT_RANK[e.altitude ?? 'high'] ?? ALT_RANK.high) > maxAltRank) {
        continue;
      }
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > radius) continue;
      if (turret) this._hit(e, damage * (1 - 0.5 * (d / radius)), turret);
      this._applyEffects(e, profile ?? undefined);
    }
  }

  private _launch(t: TurretInstance, def: TurretDef, profile: TurretProfile, target: Enemy, dm: number): void {
    const count = Math.max(1, profile.salvo ?? 1);
    for (let i = 0; i < count; i++) {
      const p = this.pool.acquire();
      if (!p) break;
      let tx = target.x;
      let ty = target.y;
      if (!profile.homing) {
        const dist0 = Math.hypot(tx - t.x, ty - t.y);
        const flight = profile.flightTime ?? ((profile.speed ?? 0) > 0 ? dist0 / (profile.speed ?? 1) : 0);
        if (Number.isFinite(target.vx) && Number.isFinite(target.vy)) {
          tx += (target.vx ?? 0) * flight;
          ty += (target.vy ?? 0) * flight;
        }
      }
      if (profile.spread) {
        const a = this.rng() * Math.PI * 2;
        const r = Math.sqrt(this.rng()) * profile.spread;
        tx += Math.cos(a) * r;
        ty += Math.sin(a) * r;
      }
      const dist = Math.hypot(tx - t.x, ty - t.y);
      p.x = p.sx = t.x;
      p.y = p.sy = t.y;
      p.tx = tx;
      p.ty = ty;
      p.speed = profile.flightTime ? Math.max(dist / profile.flightTime, 0.5) : (profile.speed ?? 8);
      p.homing = !!profile.homing;
      p.target = target;
      p.damage = (profile.damage ?? 0) * dm;
      p.profile = profile;
      p.def = def;
      p.turret = t;
      p.life = PROJECTILE_MAX_LIFE;
      p.hits = profile.splashHits ?? 'both';
      p.maxAlt = profile.maxAltitude ? ALT_RANK[profile.maxAltitude] : 0;
      this._emit('projectile', { projectile: p });
    }
    this._emit('shot', { turret: t, target, kind: 'projectile' });
  }

  private _updateProjectiles(dt: number): void {
    for (const p of this.pool.items) {
      if (!p.active) continue;
      if (!p.profile || !Number.isFinite(p.speed) || p.speed <= 0) {
        this.pool.release(p);
        continue;
      }
      if (p.homing && p.target && p.target.alive) {
        p.tx = p.target.x;
        p.ty = p.target.y;
      }
      p.life -= dt;
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (dist <= step || dist < 1e-6 || p.life <= 0) {
        if (dist <= step || dist < 1e-6) {
          p.x = p.tx;
          p.y = p.ty;
        }
        this._explode(p.x, p.y, p.profile.splash ?? 1, p.damage, p.hits, p.maxAlt, p.turret, p.profile);
        this.pool.release(p);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }
  }

  serialize(): { time: number; nextId: number; turrets: Array<{ id: number; defId: string; x: number; y: number; level: number }> } {
    return {
      time: this.time,
      nextId: this.nextId,
      turrets: [...this.turrets.values()].map((t) => ({
        id: t.id,
        defId: t.defId,
        x: t.x,
        y: t.y,
        level: t.level,
      })),
    };
  }

  restore(data: { time?: number; nextId?: number; turrets?: Array<{ id: number; defId: string; x: number; y: number; level: number }> } | null | undefined): void {
    this.turrets.clear();
    for (const p of this.pool.items) this.pool.release(p);
    this.time = Number.isFinite(data?.time) ? (data!.time as number) : 0;
    let maxId = 0;
    for (const s of Array.isArray(data?.turrets) ? data!.turrets : []) {
      const def = TURRETS[s?.defId];
      if (!def || !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isInteger(s.id) || this.turrets.has(s.id)) {
        continue;
      }
      this.turrets.set(s.id, {
        id: s.id,
        defId: s.defId,
        x: s.x,
        y: s.y,
        level: clamp(Math.floor(Number(s.level)) || 1, 1, TURRET_MAX_LEVEL),
        cooldown: 0,
        retarget: 0,
        ramp: 1,
        _target: null,
        _beamTarget: null,
      });
      maxId = Math.max(maxId, s.id);
    }
    this.nextId = Math.max(Number.isInteger(data?.nextId) ? (data!.nextId as number) : 1, maxId + 1);
  }
}

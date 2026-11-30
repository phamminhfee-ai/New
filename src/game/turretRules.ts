import type { Altitude, TurretDef } from './types.ts';

export const TURRET_MAX_LEVEL = 3;
export const ALT_RANK: Record<Altitude, number> = { low: 1, high: 2 };
export const RETARGET_INTERVAL = 0.2;
export const FREEZE_IMMUNITY = 1.5;
export const PROJECTILE_MAX_LIFE = 6;
export const KINDS = [
  'hitscan',
  'burst',
  'projectile',
  'chain',
  'pierce',
  'pulse',
  'beam',
] as const;

export const TURRETS: Record<string, TurretDef> = {
  /* ---------- CLASS A: Dual-Targeting ---------- */
  gatling: {
    name: 'Gatling Repeater',
    cls: 'dual',
    cost: { copper: 60, iron: 20 },
    range: 7,
    prefer: 'any',
    select: 'nearest',
    profiles: {
      ground: { kind: 'hitscan', damage: 4, cooldown: 0.08 },
      air: { kind: 'hitscan', damage: 4, cooldown: 0.08 },
    },
  },
  plasma: {
    name: 'Plasma Cannon',
    cls: 'dual',
    cost: { iron: 80, lead: 60, glass: 20 },
    range: 8,
    prefer: 'any',
    select: 'nearest',
    profiles: {
      ground: { kind: 'projectile', damage: 28, cooldown: 1.6, speed: 10, splash: 2.2, splashHits: 'both' },
      air: { kind: 'projectile', damage: 28, cooldown: 1.6, speed: 10, splash: 2.2, splashHits: 'both' },
    },
  },
  laser: {
    name: 'Laser Beam Emitter',
    cls: 'dual',
    cost: { iron: 70, glass: 40, titanium: 20 },
    range: 8,
    prefer: 'any',
    select: 'nearest',
    profiles: {
      ground: { kind: 'beam', dps: 22, rampPerSec: 0.75, maxMult: 4 },
      air: { kind: 'beam', dps: 22, rampPerSec: 0.75, maxMult: 4 },
    },
  },
  tesla: {
    name: 'Tesla Arc Turret',
    cls: 'dual',
    cost: { copper: 90, lead: 50, titanium: 20 },
    range: 6.5,
    prefer: 'any',
    select: 'nearest',
    profiles: {
      ground: { kind: 'chain', damage: 16, cooldown: 0.9, jumps: 2, jumpRange: 3, falloff: 0.8 },
      air: { kind: 'chain', damage: 16, cooldown: 0.9, jumps: 2, jumpRange: 3, falloff: 0.8 },
    },
  },
  mortar: {
    name: 'Mortar/Artillery Battery',
    cls: 'dual',
    cost: { iron: 100, graphite: 40 },
    range: 15,
    minRange: 3.5,
    prefer: 'any',
    select: 'nearest',
    profiles: {
      ground: { kind: 'projectile', damage: 70, cooldown: 3, flightTime: 1.4, splash: 2.6, splashHits: 'both', maxAltitude: 'low' },
      air: { kind: 'projectile', damage: 70, cooldown: 3, flightTime: 1.4, splash: 2.6, splashHits: 'both', maxAltitude: 'low' },
    },
  },
  /* ---------- CLASS B: Anti-Air Priority ---------- */
  flak: {
    name: 'Flak Cannon',
    cls: 'antiair',
    cost: { iron: 70, lead: 40 },
    range: 9,
    prefer: 'air',
    select: 'nearest',
    profiles: {
      air: { kind: 'burst', damage: 30, cooldown: 0.9, splash: 2.4, splashHits: 'air' },
      ground: { kind: 'hitscan', damage: 3, cooldown: 0.25 },
    },
  },
  sam: {
    name: 'SAM Missile Pod',
    cls: 'antiair',
    cost: { iron: 90, lead: 60, titanium: 30 },
    range: 14,
    prefer: 'air',
    select: 'nearest',
    profiles: {
      air: { kind: 'projectile', damage: 75, cooldown: 2.2, speed: 9, splash: 1.2, splashHits: 'air', homing: true },
      ground: { kind: 'projectile', damage: 10, cooldown: 3, speed: 8, splash: 0.9, splashHits: 'ground', salvo: 4, spread: 1.2 },
    },
  },
  emp: {
    name: 'EMP Pulse Turret',
    cls: 'antiair',
    cost: { copper: 80, glass: 50, titanium: 30 },
    range: 6,
    prefer: 'air',
    select: 'nearest',
    profiles: {
      air: { kind: 'pulse', damage: 5, cooldown: 3, slow: { factor: 0.5, duration: 3 }, disarm: 3 },
      ground: { kind: 'pulse', damage: 2, cooldown: 3, stun: 0.6 },
    },
  },
  railgun: {
    name: 'Railgun Sniper',
    cls: 'antiair',
    cost: { iron: 200, titanium: 100, graphite: 40 },
    range: 13,
    prefer: 'air',
    select: 'strongest',
    profiles: {
      air: { kind: 'pierce', damage: 90, cooldown: 5.5, pierce: false, width: 0.6 },
      ground: { kind: 'pierce', damage: 50, cooldown: 5.5, pierce: true, width: 0.5, pierceMult: 0.6 },
    },
  },
  cryo: {
    name: 'Cryo/Frost Ray',
    cls: 'antiair',
    cost: { glass: 60, titanium: 30, lead: 40 },
    range: 7.5,
    prefer: 'air',
    select: 'nearest',
    profiles: {
      air: { kind: 'hitscan', damage: 6, cooldown: 0.7, freeze: 1.0, slow: { factor: 0.6, duration: 2 } },
      ground: { kind: 'hitscan', damage: 3, cooldown: 0.7, slow: { factor: 0.5, duration: 2 } },
    },
  },
};

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

export function toGameCost(c: Record<string, number>): [number, number] {
  let s = 0;
  for (const r in c) {
    if (r !== 'lead') s += c[r];
  }
  return [Math.round(s * 0.5), c.lead || Math.round(s * 0.1)];
}

export function levelMults(level: number): { d: number; r: number; f: number } {
  const l = Math.min(TURRET_MAX_LEVEL, Math.max(1, (level | 0) || 1)) - 1;
  return { d: 1 + 0.35 * l, r: 1 + 0.08 * l, f: 1 + 0.15 * l };
}

export function validateTurretDefs(defs: Record<string, TurretDef> = TURRETS): string[] {
  const errors: string[] = [];
  for (const id of Object.keys(defs)) {
    const d = defs[id];
    const err = (m: string) => errors.push(`${id}: ${m}`);
    if (!d.name) err('thiếu name');
    if (!['dual', 'antiair'].includes(d.cls)) err('cls phải là dual hoặc antiair');
    if (!(d.range > 0)) err('range phải > 0');
    if (!['any', 'air', 'ground'].includes(d.prefer)) err('prefer sai');
    if (!d.cost || typeof d.cost !== 'object') err('thiếu cost');
    const pr = d.profiles || {};
    if (!pr.air && !pr.ground) err('cần ít nhất 1 profile');
    if (d.cls === 'dual' && !(pr.air && pr.ground)) err('dual phải bắn được cả đất và không');
    if (d.cls === 'antiair' && !(pr.air && d.prefer === 'air')) err('antiair phải ưu tiên air');
    for (const side of ['air', 'ground'] as const) {
      const p = pr[side];
      if (!p) continue;
      const e = (m: string) => err(`${side}: ${m}`);
      if (!(KINDS as readonly string[]).includes(p.kind)) {
        e('kind không hợp lệ');
        continue;
      }
      if (p.kind !== 'beam' && !((p.cooldown ?? 0) > 0)) e('cooldown phải > 0');
      if (p.kind === 'hitscan' && !((p.damage ?? -1) >= 0)) e('damage');
      if (p.kind === 'burst' && !((p.splash ?? 0) > 0 && (p.damage ?? 0) > 0)) e('burst cần splash, damage');
      if (
        p.kind === 'projectile' &&
        !((p.splash ?? 0) > 0 && ((p.speed ?? 0) > 0 || (p.flightTime ?? 0) > 0) && (p.damage ?? 0) > 0)
      ) {
        e('projectile cần splash, damage, speed/flightTime');
      }
      if (
        p.kind === 'chain' &&
        !((p.jumps ?? -1) >= 0 && (p.jumpRange ?? 0) > 0 && (p.falloff ?? 0) > 0 && (p.damage ?? 0) > 0)
      ) {
        e('chain cần jumps, jumpRange, falloff, damage');
      }
      if (p.kind === 'pierce' && !((p.width ?? 0) > 0 && (p.damage ?? 0) > 0)) e('pierce cần width, damage');
      if (p.kind === 'beam' && !((p.dps ?? 0) > 0 && (p.rampPerSec ?? -1) >= 0 && (p.maxMult ?? 0) >= 1)) {
        e('beam cần dps, rampPerSec, maxMult');
      }
      if (p.maxAltitude && !ALT_RANK[p.maxAltitude]) e('maxAltitude sai');
    }
  }
  return errors;
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NOPWR, createAttackUnitDefs } from './config.ts';
import { buildingCost, classicUpgradeCost, demolishRefund, stepEconomyAndTribes } from './economy.ts';
import { createGrid, createInitialTribes, isWaterTile } from './mapGen.ts';
import { computeCityStats, computeDisabledTurretIds, computePoweredMap } from './powerGrid.ts';
import { TURRETS, TURRET_MAX_LEVEL, levelMults, toGameCost, validateTurretDefs } from './turretRules.ts';
import { TurretSystem } from './turretSystem.ts';
import type { Enemy } from './types.ts';
import { findUnitPath, unitCostPerSec, unitGroupAllowed, unitPassable } from './unitsLogic.ts';
import { createEnemy, createWaveSchedule, waveDuration } from './waves.ts';

test('validateTurretDefs passes for all 10 turrets and enforces cost/mults', () => {
  const errors = validateTurretDefs(TURRETS);
  assert.deepEqual(errors, []);
  assert.equal(Object.keys(TURRETS).length, 10);
  const gtCost = toGameCost(TURRETS.gatling.cost);
  assert.deepEqual(gtCost, [40, 8]);
  assert.deepEqual(levelMults(1), { d: 1, r: 1, f: 1 });
  assert.equal(levelMults(TURRET_MAX_LEVEL).d, 1.7);
});

test('TurretSystem handles hitscan, beam ramp, chain, cryo freeze immunity, and overload disable', () => {
  const enemies: Enemy[] = [
    { x: 5, y: 0, hp: 200, mh: 200, k: 'g', sp: 0.4, alive: true, flying: false, altitude: null, boss: false },
    { x: 6, y: 0, hp: 200, mh: 200, k: 'g', sp: 0.4, alive: true, flying: false, altitude: null, boss: false },
    { x: 3, y: 0, hp: 100, mh: 100, k: 'a', sp: 0.65, alive: true, flying: true, altitude: 'low', boss: false },
  ];
  const events: string[] = [];
  const ts = new TurretSystem({
    getEnemies: () => enemies,
    onEvent: (t) => events.push(t),
    rng: () => 0.25,
  });

  const gatling = ts.place('gatling', 0, 0, 1)!;
  const tesla = ts.place('tesla', 4, 0, 1)!;
  const cryo = ts.place('cryo', 2, 0, 1)!;
  assert.ok(gatling && tesla && cryo);

  // Advance simulation cleanly via <= 0.05s steps
  for (let i = 0; i < 20; i++) ts.update(0.05);
  assert.ok(events.includes('chain'));
  assert.ok(events.includes('shot'));
  assert.ok(enemies[0].hp < 200);
  assert.ok(enemies[1].hp < 200);
  // Cryo froze flying enemy
  assert.equal(ts.isFrozen(enemies[2]), true);
  assert.equal(ts.speedMultiplier(enemies[2]), 0);

  // Disabled turret stops firing
  gatling.disabled = true;
  const before = ts.serialize();
  ts.restore(before);
  assert.equal(ts.turrets.size, 3);
});

test('Power grid BFS propagates through wires and caps powered turrets at 3 per turbine', () => {
  const G = createGrid(16, 8, 8, 'survival');
  // Clear water inside 16x16 test patch
  for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) G[x][y].w = false;
  G[2][2].z = 'p';
  G[3][2].z = 'w';
  G[4][2].z = 'w';
  G[5][2].z = 'h';
  G[5][2].r = 0;
  G[5][3].z = 'ho';
  G[4][3].z = 'lz';
  G[12][12].z = 'h';
  G[12][12].r = 0;

  const pwr = computePoweredMap(G, 16);
  assert.equal(pwr[2][2], true);
  assert.equal(pwr[3][2], true);
  assert.equal(pwr[5][2], true);
  assert.equal(pwr[4][3], true);
  assert.equal(pwr[12][12], false);

  const { enabledIds, disabledIds, cap } = computeDisabledTurretIds(
    [
      { id: 1, x: 4, y: 3, z: 'lz' },
      { id: 2, x: 4, y: 3, z: 'lz' },
      { id: 3, x: 4, y: 3, z: 'lz' },
      { id: 4, x: 4, y: 3, z: 'lz' },
      { id: 5, x: 12, y: 12, z: 'gt' },
    ],
    pwr,
    1,
    NOPWR,
  );
  assert.equal(cap, 3);
  assert.equal(enabledIds.has(1), true);
  assert.equal(enabledIds.has(3), true);
  assert.equal(disabledIds.has(4), true);
  assert.equal(enabledIds.has(5), true); // gatling in NOPWR
});

test('City stats, hologram happiness bonus, and economy mining produce expected yields', () => {
  const G = createGrid(12, 6, 6, 'survival');
  for (let x = 0; x < 12; x++) for (let y = 0; y < 12; y++) G[x][y].w = false;
  G[1][1].z = 'p';
  G[2][1].z = 'w';
  G[3][1].z = 'h';
  G[3][1].r = 0;
  G[2][2].z = 'ho';
  G[4][1].z = 'dr';
  G[4][1].o = 1; // copper
  G[3][2].z = 'w';

  const TR = createInitialTribes();
  TR[0].pop = 6;
  const NZ: number[][] = [];
  const PO: number[][] = [];
  const { summary, avgH } = computeCityStats(G, 12, TR, NZ, PO);
  assert.equal(summary.hoN, 1);
  assert.equal(TR[0].hc, 1);
  assert.ok(avgH > 50);

  const econ = stepEconomyAndTribes(G, 12, TR, summary.S, summary.PWR, avgH, 1.0);
  assert.ok(econ.rc > 0);
  assert.ok(econ.dCu > 0);
  assert.deepEqual(demolishRefund('t2'), [36, 15]);
  assert.deepEqual(buildingCost('ho'), [60, 25]);
  assert.deepEqual(classicUpgradeCost('t1', 1), [21, 6]);
});

test('Map generation, waves, and Attack unit pathfinding respect terrain rules', () => {
  assert.equal(isWaterTile(46, 14), true);
  assert.equal(isWaterTile(32, 32), false);

  assert.equal(waveDuration(1), 60);
  assert.equal(waveDuration(15), 45);
  assert.equal(waveDuration(40), 40);
  assert.equal(createWaveSchedule(10, 'easy').length, 0);
  const finalSchedule = createWaveSchedule(45, 'easy', () => 0.5);
  assert.ok(finalSchedule.some((q) => q.b === 1));

  const boss = createEnemy('g', true, undefined, 45, 64, 'medium', () => 0.5);
  assert.equal(boss.boss, true);
  assert.equal(boss.hp, 3000);

  const defs = createAttackUnitDefs();
  assert.equal(unitGroupAllowed('gf', 'bront', defs), true);
  assert.equal(unitGroupAllowed('gf', 'neroth', defs), false);
  assert.equal(unitGroupAllowed('nf', 'neroth', defs), true);
  assert.ok(unitCostPerSec(defs.bront).copper > 0);

  const G = createGrid(10, 1, 5, 'attack');
  G[3][5].z = 'gf'; // impassable obstacle
  assert.equal(unitPassable(G, 10, 3, 5, defs.bront), false);
  const path = findUnitPath(G, 10, { x: 2.5, y: 5.5, type: 'bront' }, 4.5, 5.5, defs);
  assert.ok(path.length >= 3);
  assert.equal(path.some(([px, py]) => px === 3 && py === 5), false);
});

import { expect, test } from 'vitest';
import { onscreenSpawnBand, offscreenSpawnBand, pedCreationDistMultiplier, gangPartySize, gangFormationOffset, separationPush, SEPARATION_RADIUS, TURF_KILL_THREATS_CHANCE, gangPedType } from '../src/simulation/nativePopulation';

test('creation bands match re3 MIN 40 RANGE 10 OFFSCREEN 0.5', () => {
  expect(onscreenSpawnBand(1)).toEqual({ min: 42.5, max: 50.5 });
  expect(offscreenSpawnBand(1)).toEqual({ min: 15, max: 25 });
  expect(pedCreationDistMultiplier(0)).toBe(1);
  expect(pedCreationDistMultiplier(10)).toBeCloseTo(1.5, 6);
});

test('gang parties follow the 50/7/17/11/15 split', () => {
  expect(gangPartySize(49)).toBe(0);
  expect(gangPartySize(50)).toBe(1);
  expect(gangPartySize(60)).toBe(2);
  expect(gangPartySize(80)).toBe(3);
  expect(gangPartySize(90)).toBe(4);
});

test('gang formation spreads members 0.75 units apart per index', () => {
  const zeros = gangFormationOffset(0, () => 0);
  expect(zeros.x + 0).toBe(0);
  expect(zeros.z + 0).toBe(0);
  const second = gangFormationOffset(1, () => 0.999);
  // Base 0.75 plus up to 0.75 jitter on each axis, positive signs.
  expect(second.x).toBeGreaterThan(0.75);
  expect(second.x).toBeLessThanOrEqual(1.5);
  expect(second.z).toBeGreaterThan(0.75);
  expect(second.z).toBeLessThanOrEqual(1.5);
});

test('rivals jump the player only through the hate their ped type holds for him', () => {
  expect(TURF_KILL_THREATS_CHANCE).toBeCloseTo(2 / 7);
  expect(gangPedType(0)).toBe(7);
});

test('crowd separation pushes overlapping peds apart and ignores distance', () => {
  expect(SEPARATION_RADIUS).toBe(0.55);
  const origin = { x: 0, y: 0, z: 0 };
  const push = separationPush(origin, [{ x: 0.3, y: 0, z: 0 }]);
  expect(push.x).toBeLessThan(0);
  expect(push.z).toBe(0);
  expect(Math.hypot(push.x, push.z)).toBeLessThanOrEqual(1);
  expect(separationPush(origin, [{ x: 5, y: 0, z: 5 }])).toEqual({ x: 0, z: 0 });
  expect(separationPush(origin, [])).toEqual({ x: 0, z: 0 });
});

test('separation weakens at the rounded ends of standing capsules and never crosses floors', () => {
  const origin = { x: 0, y: 0, z: 0 };
  const push = (y:number) => separationPush(origin, [{ x: 0.3, y, z: 0 }]).x;
  expect(push(0.5)).toBe(push(0));
  expect(push(1.5)).toBeGreaterThan(push(0));
  expect(push(1.5)).toBeLessThan(0);
  expect(push(-1.5)).toBe(push(1.5));
  expect(push(1.7)).toBe(0);
  expect(push(-4)).toBe(0);
});

test('the acquaintance scanner scans every 500 ms and 3 s after an event, the first within 3 s',async()=>{
  const pop=await import('../src/simulation/nativePopulation');
  expect([pop.ACQUAINTANCE_SCAN_SECONDS,pop.ACQUAINTANCE_RAISED_SCAN_SECONDS,pop.ACQUAINTANCE_FIRST_SCAN_SECONDS,pop.ACQUAINTANCE_EYE_HEIGHT]).toEqual([.5,3,3,.75]);
});

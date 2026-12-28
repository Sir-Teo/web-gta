import { expect, test } from 'vitest';
import { Group } from 'three';
import { PICKUP_SLOTS } from '../src/assets/pickupTypes';
import { WeaponDrops, deadPedWeaponDrops } from '../src/simulation/WeaponDrops';

const fakeModel = () => ({ geometries: [{ positions: new Float32Array([0, 0, 0]), uvs: [], indices: new Uint32Array([]), materials: [], materialIds: new Uint8Array([]), flags: 0 }], frames: [], atomics: [] }) as any;
const setup = () => {
  const added: Group[] = [];
  const drops = new WeaponDrops({ add: (o: Group) => { added.push(o); } }, { load: async () => ({ asset: { model: fakeModel(), textures: [] } }) }, () => 0);
  return { drops, added };
};
const player = { position: { x: 0, y: 0, z: 0 }, alive: true, onFoot: true };

test('a failed weapon model releases its pickup slot exactly once', async () => {
  let releases=0;
  const drops=new WeaponDrops({add:()=>{}},{load:async()=>({})},()=>0,
    position=>({slot:0,position,visible:true,due:true,release:()=>{releases++;}}));
  expect(await drops.report({x:0,y:0,z:0},22,7)).toBe(false);
  expect(releases).toBe(1);
  drops.dispose();
  expect(releases).toBe(1);
});

test('a placement exception cannot strand a protected pickup slot',async()=>{
  let releases=0;
  const drops=new WeaponDrops({add:()=>{}},{load:async()=>({asset:{model:fakeModel(),textures:[]}})},
    ()=>{throw new Error('ground unavailable');},position=>({slot:0,position,visible:true,due:true,release:()=>{releases++;}}));
  await expect(drops.report(player.position,22,7,true)).rejects.toThrow('ground unavailable');
  expect(releases).toBe(1);
  drops.dispose();
  expect(releases).toBe(1);
});

test('dropped guns ground themselves, hand over rounds once, then retire', async () => {
  const { drops, added } = setup();
  expect(await drops.report({ x: 0, y: 5, z: 0 }, 22, 9)).toBe(true);
  expect(added).toHaveLength(1);
  expect(drops.snapshot()).toMatchObject([{ weapon: 22, rounds: 9 }]);
  let collected: [number, number][] = [];
  drops.step(1, { ...player, position: { x: 0, y: 0, z: 10 } }, () => { throw new Error('out of reach'); });
  drops.step(1, player, (w, r) => { collected.push([w, r.rounds]); return 'Pistol'; });
  expect(collected).toEqual([[22, 9]]);
  expect(drops.snapshot()).toEqual([]);
});

test('Android caps death pickups at half the street ammo, rounded down, and skips empty guns', () => {
  expect(deadPedWeaponDrops([{ type: 22, totalAmmo: 1000 }, { type: 3, totalAmmo: 1000 }])).toEqual([{ weapon: 22, ammo: 15 }, { weapon: 3, ammo: 0 }]);
  expect(deadPedWeaponDrops([{ type: 31, totalAmmo: 25001 }, { type: 25, totalAmmo: 15 }])).toEqual([{ weapon: 31, ammo: 40 }, { weapon: 25, ammo: 7 }]);
  expect(deadPedWeaponDrops([{ type: 22, totalAmmo: 7 }])).toEqual([{ weapon: 22, ammo: 7 }]);
  // An empty gun stays with the body; a melee weapon drops even with nothing counted.
  expect(deadPedWeaponDrops([{ type: 22, totalAmmo: 0 }, { type: 4, totalAmmo: 0 }, { type: 0, totalAmmo: 0 }, { type: 40, totalAmmo: 1 }])).toEqual([{ weapon: 4, ammo: 0 }]);
});

test('same-weapon drops merge strictly below 5.5 units and keep both ammo contributions', async () => {
  const { drops, added } = setup();
  await Promise.all([drops.report({ x: 0, y: 0, z: 0 }, 22, 15), drops.report({ x: 5.375, y: 0, z: 0 }, 22, 15)]);
  expect(added).toHaveLength(1);
  expect(drops.snapshot()).toMatchObject([{ weapon: 22, rounds: 30 }]);
  const { y } = drops.snapshot()[0].position;
  await drops.report({ x: 3, y, z: 0 }, 31, 40);
  await drops.report({ x: 5.5, y, z: 0 }, 22, 7);
  expect(drops.snapshot().map(d => [d.weapon, d.rounds])).toEqual([[22, 30], [31, 40], [22, 7]]);
});

test('drops stay while the player is away, time out after 20 s, and are taken on foot within √1.8 across and 2 up', async () => {
  const { drops } = setup();
  await drops.report({ x: 0, y: 0, z: 0 }, 22, 5);
  drops.step(1, { ...player, position: { x: 500, y: 0, z: 0 } }, () => 'Pistol');
  expect(drops.snapshot()).toHaveLength(1);
  let calls = 0;
  drops.step(1, { ...player, onFoot: false }, () => { calls++; return 'Pistol'; });
  drops.step(1, { ...player, position: { x: 1.2, y: 0, z: .6 } }, () => { calls++; return 'Pistol'; });
  drops.step(1, { ...player, position: { x: 0, y: 2.2, z: 0 } }, () => { calls++; return 'Pistol'; });
  expect(calls).toBe(0);
  drops.step(1, { ...player, position: { x: 1, y: .8, z: .5 } }, () => { calls++; return 'Pistol'; });
  expect(calls).toBe(1);
  await drops.report({ x: 0, y: 0, z: 0 }, 22, 5);
  drops.step(21, { ...player, position: { x: 500, y: 0, z: 0 } }, () => 'Pistol');
  expect(drops.snapshot()).toEqual([]);
  drops.dispose();
});

test('a fixed 60 Hz update cannot expire a drop on the exact 20-second deadline',async()=>{
  const {drops}=setup();
  const away={...player,onFoot:false};
  await drops.report({x:0,y:0,z:0},22,7);
  for(let frame=0;frame<1200;frame++)drops.step(1/60,away,()=>undefined);
  expect(drops.snapshot()).toHaveLength(1);
  drops.step(1/60,away,()=>undefined);
  expect(drops.snapshot()).toEqual([]);
});

test('without a shared scheduler drops can fill all native slots and never displace persistent gear',async()=>{
  const {drops}=setup();
  for(let n=0;n<PICKUP_SLOTS;n++)expect(await drops.report({x:n,y:0,z:0},22,1,true)).toBe(true);
  expect(await drops.report({x:PICKUP_SLOTS,y:0,z:0},22,1)).toBe(false);
  drops.step(21,{...player,onFoot:false},()=>undefined);
  expect(drops.snapshot()).toHaveLength(PICKUP_SLOTS);
  drops.dispose();
});

test('merging ammunition leaves the original timed pickup deadline in force',async()=>{
  const {drops}=setup();
  const away={...player,onFoot:false};
  await drops.report({x:0,y:0,z:0},22,7);
  drops.step(19,away,()=>undefined);
  await drops.report({x:1,y:0,z:0},22,15,true);
  drops.step(1,away,()=>undefined);
  expect(drops.snapshot()).toMatchObject([{weapon:22,rounds:22}]);
  drops.step(.001,away,()=>undefined);
  expect(drops.snapshot()).toEqual([]);
});

test('a script ped whose death weapons persist drops PICKUP_ONCE_FOR_MISSION: no timeout, never merged into, but merged into a timed drop',async()=>{
  const { drops } = setup();
  await drops.report({ x: 0, y: 0, z: 0 }, 22, 60, true);
  await drops.report({ x: 1, y: 0, z: 0 }, 22, 60);
  expect(drops.snapshot().map(d => d.rounds)).toEqual([60, 60]);
  // CreateDeadPedWeaponPickups tries TryToMerge_WeaponType (PICKUP_ONCE_TIMEOUT) first whatever the ped's flag.
  await drops.report({ x: 2, y: 0, z: 0 }, 22, 60, true);
  expect(drops.snapshot().map(d => d.rounds)).toEqual([60, 120]);
  drops.step(500, { ...player, position: { x: 500, y: 0, z: 0 } }, () => 'Pistol');
  expect(drops.snapshot()).toMatchObject([{ weapon: 22, rounds: 60 }]);
  drops.dispose();
});
test('a placed drop keeps the compressed height over the floor and faces -π/2', async () => {
  const { drops, added } = setup();
  await drops.report({ x: 0, y: 3.8, z: 0 }, 22, 9, false, true);
  expect(added[0].position.y).toBe(3.75);expect(added[0].rotation.y).toBeCloseTo(-Math.PI / 2);
  expect(drops.snapshot()[0].position.y).toBe(3.75);
});

test('a persistent parachute compares both vertical limits to the ped origin, one unit above the feet',async()=>{
  const {drops}=setup();
  await drops.report({x:0,y:1960.28,z:0},46,0,true,true);
  const take=(feet:number)=>drops.step(1/60,{...player,position:{x:0,y:feet,z:0}},()=>'Parachute');
  take(1961.25); // origin exactly two metres above the object, feet only one above
  take(1957.25); // exactly two metres below
  expect(drops.snapshot()).toHaveLength(1);
  take(1957.375);
  expect(drops.snapshot()).toEqual([]);
});

test('the merge check uses the incoming location before committing it to signed eighths',async()=>{
  const {drops}=setup();
  await drops.report({x:6,y:0,z:0},22,2,false,true);
  await drops.report({x:.501,y:0,z:0},22,3,false,true);
  expect(drops.snapshot()).toMatchObject([{rounds:5,position:{x:6}}]);
});

// CWorld::ClearExcitingStuffFromArea's CPickups::RemoveUnnecessaryPickups takes the PICKUP_ONCE_TIMEOUT drops in the
// sphere; CPickups::PassTime runs their timeouts on (a passed minute is a second), so a long wait clears them.
test('area clearing spares guns exactly on the radius, and passed time ages them out', async () => {
  const { drops } = setup();
  await drops.report({ x: 9.875, y: 0, z: 0 }, 22, 9, false, true);
  await drops.report({ x: 6, y: 8, z: 0 }, 24, 3, false, true);
  await drops.report({ x: 50, y: 0, z: 0 }, 31, 40);
  drops.removeInSphere({ x: 0, y: 0, z: 0 }, 10);
  expect(drops.snapshot().map(d => d.weapon)).toEqual([24, 31]);
  drops.passTime(360);drops.step(0, { ...player, position: { x: 0, y: 0, z: 100 } }, () => undefined);
  expect(drops.snapshot()).toEqual([]);
});

import { expect, test } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { WorldPolice } from '../src/simulation/WorldPolice';
import { NativeWanted } from '../src/simulation/nativeWanted';
import {helisRequired,policeSearchlight,policeSearchlightBeam} from '../src/simulation/policeHeli';

test('heli backup follows the native star schedule', () => {
  expect(helisRequired(0)).toBe(0);
  expect(helisRequired(2)).toBe(0);
  expect(helisRequired(3)).toBe(1);
  expect(helisRequired(4)).toBe(2);
  expect(helisRequired(6)).toBe(2);
});

test('news eligibility stays cleared through three to six stars and rearms when police back off',()=>{
 const wanted=new NativeWanted();
 wanted.update(1/50,false);
 expect(wanted.useNewsHeli).toBe(true);
 wanted.setWantedLevel(4);
 wanted.useNewsHeli=false; // BlowUpCar on a VCN Maverick.
 for(const stars of [3,4,5,6]){
  wanted.setWantedLevel(stars);
  wanted.update(1/50,false);
  expect(wanted.useNewsHeli).toBe(false);
 }
 wanted.policeBackOff=true;
 wanted.update(1/50,false);
 expect(wanted.helisRequired).toBe(0);
 expect(wanted.useNewsHeli).toBe(true);
});

test('the searchlight keeps tracking by day, with a lamp from 19:00 through 05:59',()=>{
 const p={x:30,y:24,z:42},target={x:30,y:24,z:12};
 const at=(minutes:number,intensity=1)=>policeSearchlight({target,intensity},p,target,minutes);
 expect(at(359)).toMatchObject({locked:true,illuminated:true,distance:30});
 expect(at(360)).toMatchObject({locked:true,illuminated:false});
 expect(at(1139).illuminated).toBe(false);
 expect(at(1140).illuminated).toBe(true);
 expect(at(1200,0).illuminated).toBe(false);
 expect(at(1200,.4)).toMatchObject({locked:false,illuminated:true});
});

test('the bulb rotates with the aircraft and the cone terminates at the first building',()=>{
 const body={rotation:()=>({x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}),translation:()=>({x:20,y:40,z:-4})};
 const target={x:10,y:4,z:2},wall={x:12,y:4,z:14};
 const light=policeSearchlight({target,intensity:.5},{x:20,y:4,z:40},target,0);
 const beam=policeSearchlightBeam(body,light,()=>wall);
 expect(beam.origin.x).toBeCloseTo(16.5);
 expect(beam.origin.y).toBeCloseTo(4);
 expect(beam.origin.z).toBeCloseTo(39.7);
 expect(beam.cone.spot).toEqual(wall);
 expect(beam.intensity).toBe(.5);
 expect(beam.cone.near).toHaveLength(41);
 const n=beam.cone.near[0],o=beam.origin;
 expect(Math.hypot(n.x-o.x,n.y-o.y,n.z-o.z)).toBeCloseTo(.05,6);
});
test('a police helicopter freed by a vehicle clear-out is never read again', async () => {
  await RAPIER.init();
  const sim = { player: { position: { x: 0, y: 0, z: 0 } }, world: { castRay: () => null }, playerCollider: {} } as any;
  // A freed Rapier body panics when read.
  const freed = { modelId: 497, policeHeli: true, disposed: true, health: 1000, occupied: false, body: { isValid: () => { throw new Error('freed body'); } } } as any;
  const fleet = { planes: new Set([freed]), cars: new Set(), bikes: new Set(), spawnPlane: async () => { throw new Error('no pad'); } } as any;
  const police = new WorldPolice(sim, fleet, { level: 4, native: { helisRequired: 2 } } as any, {} as any, 'http://invalid/', () => 0);
  police.helis.push(freed);
  expect(police.heliActive).toBe(false);
  expect(police.presence({ x: 0, y: 0, z: 0 }, 1000)).toBe(0);
});
test('a helicopter the police let go of takes its searchlight with it', async () => {
  await RAPIER.init();
  const sim = { player: { position: { x: 0, y: 0, z: 0 } }, world: { castRay: () => null }, playerCollider: {} } as any;
  const freed = { disposed: true, health: 1000, occupied: false } as any;
  const fleet = { planes: new Set(), spawnPlane: async () => { throw new Error('no pad'); } } as any;
  const police = new WorldPolice(sim, fleet, { level: 4, native: { helisRequired: 2 } } as any, {} as any, 'http://invalid/', () => 0);
  police.helis.push(freed);police.searchlights.set(freed, { locked: true, illuminated: true, distance: 10, intensity:1, target:{x:0,y:0,z:0} });
  police.dropLostHelis();
  expect(police.helis).toHaveLength(0);
  expect(police.searchlights.size).toBe(0);
});
test('a spare police helicopter the player flies is not dismissed under him', async () => {
  await RAPIER.init();
  const sim = { player: { position: { x: 0, y: 0, z: 0 } }, world: { castRay: () => null }, playerCollider: {} } as any;
  const body = { translation: () => ({ x: 0, y: 30, z: 0 }), linvel: () => ({ x: 0, y: 0, z: 0 }), rotation: () => ({ x: 0, y: 0, z: 0, w: 1 }) };
  const flown = { disposed: false, health: 1000, occupied: true, entryBusy: false, body, dispose() { this.disposed = true; } } as any;
  const spare = { disposed: false, health: 1000, occupied: false, entryBusy: false, body, cancelEntry() {}, dispose() { this.disposed = true; } } as any;
  const fleet = { planes: new Set([flown, spare]), spawnPlane: async () => { throw new Error('no pad'); }, removePlane(p: any) { p.dispose(); this.planes.delete(p); } } as any;
  const police = new WorldPolice(sim, fleet, { level: 0, native: { helisRequired: 0 } } as any, {} as any, 'http://invalid/', () => 0);
  police.helis.push(flown, spare);
  (police as any).updateHelis(undefined);
  expect(police.isRetiringHeli(flown)).toBe(false);
  expect(police.isRetiringHeli(spare)).toBe(true);
  expect(spare.disposed).toBe(false);
  body.translation=()=>({x:200,y:30,z:0});
  (police as any).updateHelis(undefined);
  expect(flown.disposed).toBe(false);
  expect(spare.disposed).toBe(true);
});

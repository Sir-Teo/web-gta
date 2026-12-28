import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';
import {BRAIN_ATTRACTOR,BRAIN_CODE,BRAIN_OBJECT,BRAIN_PED_GENERATOR,BRAIN_RANDOM_PED} from '../src/engine/ScmScriptBrains';
import {closestSpherePed,type RandomPedCandidate} from '../src/simulation/randomPedQueries';
import {prepareWorldZones,readZones} from '../src/assets/worldZones';
import {PedScanIndex} from '../src/simulation/PedScanIndex';

const file=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
const main=file('main.scm'),img=file('script.img');
const actor=(x:number,y=0,z=0):RandomPedCandidate=>({ped:{},pedType:4,model:7,position:{x,y,z},heading:0,health:100});
const all=()=>true;
function setup(...people:RandomPedCandidate[]){
 const adopt=vi.fn(),release=vi.fn();
 const zones=prepareWorldZones(readZones('zone\nTEST1,0,-100,-100,-100,100,100,100,0,TEST\nend','test'));
 const m=new ScmMission(main,zones,{
  playerPed:()=>({position:{x:0,y:0,z:0}}),
  randomStreetPeds:()=>people,adoptStreetPed:adopt,releaseScriptPed:release,
  scriptPedAlive:()=>true,scriptPedPosition:()=>people[0].position,scriptPedHeading:()=>0,scriptPedHealth:()=>100,
  scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>people[0].position,scriptVehicleHeading:()=>0,
  pedModelBuysDrugs:(model:number)=>model===7,playerCameraState:()=>({inVehicle:false,enteringCar:false,exitingCar:false}),
 } as unknown as ScmMissionWorld);
 const r=m.runtime,w=r.world!;
 return {m,r,w,adopt,release,query:()=>w.randomPedWithoutBrainInSphere!(0,0,0,20)};
}
test('sphere selection uses strict 3D range and a truncated best so far in descending slot order',()=>{
 const pick=(...actors:RandomPedCandidate[])=>closestSpherePed(actors,0,0,0,5,all);
 const old=actor(2.1),recent=actor(2.9),near=actor(1.99);
 expect(pick(recent,old)).toBe(recent);
 expect(pick(recent,old,near)).toBe(near);
 expect(pick(actor(0,3,4),actor(5),actor(0,0,-6))).toBeUndefined();
 expect(pick(actor(5-1e-8))).toBeUndefined(); // rounded to float before the comparison
 expect(pick(actor(0,0,-4.999))).toBeDefined();
 expect(closestSpherePed([actor(9999)],0,0,0,10000,all)).toBeUndefined();
 expect(closestSpherePed([actor(0)],0,0,-101,5,all)).toBeUndefined();
 expect(closestSpherePed([actor(0)],0,0,0,-5,all)).toBeUndefined();
});
test('CPed pool ordering survives moving-list changes and a slot whose body is swapped',()=>{
 const index=new PedScanIndex<string>(()=>({x:0,y:0,z:0}));
 for(const p of ['CJ','first','last'])index.add(p);
 index.teleport('first');index.refresh('CJ');index.step();
 expect([...index.poolDescending()]).toEqual(['last','first','CJ']);
 index.delete('last');index.clear();
 expect([...index.poolDescending()]).toEqual([]);
});
test.each([BRAIN_RANDOM_PED,BRAIN_ATTRACTOR,BRAIN_CODE,BRAIN_PED_GENERATOR])('08E5 excludes an active brain of type %i and reuses its handle when released',type=>{
 const a=actor(1),b=actor(3),{m,r,w,query,adopt}=setup(a,b);
 const handle=m.peds.adoptPopulationReference(a.ped,a.pedType,a.model,a.position,a.heading);
 const owner=r.startStreamed(Uint8Array.of(0x4e,0),type,[handle]).thread;
 const other=query();
 expect(m.peds.entity(other)).toBe(b.ped);
 expect(query()).toBe(-1);
 owner.run(0);
 expect(query()).toBe(handle);
 expect(query()).toBe(-1);
 expect(adopt).toHaveBeenCalledTimes(2);
 w.markPedNoLongerNeeded!(handle);
 expect(query()).toBe(handle);
});
test('089E checks the model buyer flag while 08E5 ignores model, registration and an object script sharing a numeric handle',()=>{
 const a=actor(1),b=actor(2);
 a.model=55;a.pedType=6;
 const {m,r,w,query}=setup(a,b);
 const h=m.peds.adoptPopulationReference(a.ped,a.pedType,a.model,a.position,0);
 r.game.scriptBrains.addRandomPedBrain(37,a.model,100);
 r.startStreamed(Uint8Array.of(0x4e,0),BRAIN_OBJECT,[h]);
 expect(m.peds.entity(w.randomDrugsBuyerInSphere!(0,0,0,20))).toBe(b.ped);
 expect(query()).toBe(h);
});
test('a borrowed driver retains the same seat, handle and population exit route through a script claim',()=>{
 const a=actor(1),car={};a.ride={car,model:492,seat:'driver'};
 const {m,query,w}=setup(a),vehicle=m.vehicles.handleFor(car,492);
 const h=m.peds.borrowDriver(a.ped,4,7,vehicle);
 expect(m.peds.protectedOccupant(vehicle)).toBe(false);
 expect(query()).toBe(h);
 expect(m.peds.rideOf(h)).toEqual({vehicle,seat:'driver'});
 expect(m.peds.protectedOccupant(vehicle)).toBe(true);
 expect(query()).toBe(-1);
 w.markPedNoLongerNeeded!(h);
 expect(m.peds.protectedOccupant(vehicle)).toBe(false);
 expect(query()).toBe(h);
 m.peds.beginPopulationExit(h);
 expect(m.peds.rideOf(h)).toBeUndefined();
});
test('073F uses the full distance, accepts seated actors and does not exclude a running brain',()=>{
 const a=actor(2.9),b=actor(2.1),cop=actor(1),car={};
 b.ride={car,model:492,seat:0,populationExit:true};cop.pedType=6;
 const {m,r,w}=setup(cop,a,b);
 const h=m.peds.adoptPopulationReference(b.ped,4,7,b.position,0);
 r.startStreamed(Uint8Array.of(0x4e,0),BRAIN_RANDOM_PED,[h]);
 expect(w.randomPedInSphere!(0,0,0,3,true,true,true)).toBe(h);
 expect(m.peds.rideOf(h)).toEqual({vehicle:m.vehicles.handleFor(car,492),seat:0});
 m.peds.beginPopulationExit(h);
 expect(m.peds.rideOf(h)).toBeUndefined();
 expect(m.peds.entity(w.randomPedInSphere!(0,0,0,3,true,false,false))).toBe(a.ped);
 expect(w.randomPedInSphere!(0,0,0,3,true,true,true)).toBe(-1);
 const far=actor(9999.5);
 expect(closestSpherePed([far],0,0,0,10000,all,'float')).toBe(far);
});
test('02DD uses the navigation label, retained vehicle pointer, height and roof, then skips the last identity',()=>{
 const seat=actor(0),former=actor(1),outside=actor(101),above=actor(2,0,5.01),under=actor(3),first=actor(4,0,-5),second=actor(1,0,5);
 seat.ride={car:{},seat:'driver',model:492};
 former.hasVehicleReference=true;under.roofed=vi.fn(()=>true);
 const {m,w}=setup(seat,former,outside,above,under,first,second);
 const take=(label='TEST')=>w.randomPedInZone!(label,true,false,false);
 expect(take('TEST1')).toBe(-1);
 expect(take('test')).toBe(m.peds.handleOf(first.ped));
 expect(under.roofed).toHaveBeenCalledOnce();
 const h=m.peds.handleOf(first.ped)!;
 w.markPedNoLongerNeeded!(h);
 expect(m.peds.entity(take())).toBe(second.ped);
 expect(take()).toBe(h);
});
test('0A3E matches a rounded box face in pool order and keeps the retained-vehicle walker available',()=>{
 const seat=actor(.1),former=actor(Math.fround(.3)),other=actor(.1);
 seat.ride={car:{},seat:0,model:492};former.hasVehicleReference=true;
 const {m,w,adopt}=setup(seat,former,other);
 const box=()=>w.randomPedInBox!(.1,0,0,.2,0,0);
 const h=box();
 expect(m.peds.entity(h)).toBe(former.ped);
 expect(box()).toBe(h);
 expect(adopt).not.toHaveBeenCalled();
 expect(w.randomPedInSphere!(.3,0,0,.001,true,false,false)).toBe(h);
 expect(m.peds.entity(box())).toBe(other.ped);
});
test('all random searches exclude a script group leader and members before adoption',()=>{
 const a=actor(1),b=actor(2),{m,w,query,adopt}=setup(a,b);
 const group=w.createGroup!(0);
 const handles=[a,b].map(c=>m.peds.adoptPopulationReference(c.ped,4,7,c.position,0));
 w.setGroupLeader!(group,handles[0]);w.setGroupMember!(group,handles[1]);
 expect(query()).toBe(-1);
 expect(w.randomDrugsBuyerInSphere!(0,0,0,3)).toBe(-1);
 expect(w.randomPedInBox!(0,0,0,3,3,3)).toBe(-1);
 expect(w.randomPedInZone!('TEST',true,true,true)).toBe(-1);
 expect(w.randomPedInSphere!(0,0,0,3,true,true,true)).toBe(-1);
 expect(adopt).not.toHaveBeenCalled();
});
const sites=[
 [27,2085,27,0,50],[28,2080,12,0,50],[29,814,3,1,20],[30,596,11,0,20],[31,2043,19,0,50],[34,450,2,0,20],
];
test.each(sites)('published streamed script %i at byte %i passes the selected customer and ordinal to FFPNC', (index,ip,center,output,radius)=>{
 const c=actor(13+radius-.5,17,1001),{m,r,w}=setup(c);
 m.loadStreamedScripts(img);
 const scripts=r.game.streamedScripts;
 const source=scripts.properIndexFromScriptIndex(index),worker=scripts.properIndexFromScriptIndex(37);
 w.requestStreamedScript!(source);w.requestStreamedScript!(worker);
 const code=scripts.at(source).memory!.slice();
 expect([...code.subarray(ip,ip+2)]).toEqual([0xe5,8]);
 // Stop after the script's own STREAM_SCRIPT 37, before its next loop.
 code.set([0x4e,0],ip+59);
 const {thread}=r.start(ip,[],{space:code});
 [13,17,1001].forEach((n,j)=>thread.locals.setFloat32((center+j)*4,n,true));
 thread.locals.setInt32((output+1)*4,8,true);
 thread.run(0);
 const h=thread.locals.getInt32(output*4,true);
 expect(m.peds.entity(h)).toBe(c.ped);
 const child=r.active.find(slot=>slot.thread.scriptSpace===scripts.at(worker).memory)?.thread;
 expect(child?.locals.getInt32(0,true)).toBe(h);
 expect(child?.locals.getInt32(4,true)).toBe(9);
 expect(r.hasPedBrain(h)).toBe(false);
 expect(w.randomPedWithoutBrainInSphere!(13,17,1001,radius)).toBe(-1);
});
test('only a thread using mission cleanup releases a selected customer on termination',()=>{
 for(const mission of [false,true]){
  const {m,w,r,release}=setup(actor(0));
  m.loadStreamedScripts(img);
  const scripts=r.game.streamedScripts,i=scripts.properIndexFromScriptIndex(29);
  w.requestStreamedScript!(i);
  const bytes=scripts.at(i).memory!.slice(814,833);
  const t=r.start(0,[],{space:Uint8Array.of(...bytes,0x4e,0),mission}).thread;
  r.process(33,33);
  expect(t.terminated).toBe(true);
  expect(release).toHaveBeenCalledTimes(mission?1:0);
  if(!mission)w.markPedNoLongerNeeded!(t.locals.getInt32(4,true));
  expect(release).toHaveBeenCalledOnce();
 }
});

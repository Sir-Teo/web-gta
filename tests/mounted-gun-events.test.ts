import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../src/core/math';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldBoat} from '../src/simulation/WorldBoat';
import type {WorldCar} from '../src/simulation/WorldCar';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const mountedGunShot=vi.fn<(start:Vec3,end:Vec3,body:RAPIER.RigidBody)=>void>();
const gunShot=vi.fn(),trace=vi.fn(),sound=vi.fn();
const planes=new Set<WorldPlane>();
let sim:Simulation,weapons:WeaponSystem,body:RAPIER.RigidBody;
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{
 vi.clearAllMocks();planes.clear();
 sim=new Simulation();sim.playerCollider.setEnabled(false);
 body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(5,10,12));
 const crowd={targets:()=>[],frighten:vi.fn(),damageCollider:()=>false,gunShot,mountedGunShot};
 weapons=new WeaponSystem(sim,()=>crowd,()=>({cars:new Set(),boats:new Set(),planes}));
 weapons.installNative(data);weapons.vehicleGunRandom=()=>.5;weapons.tick(1);
 weapons.onTrace=trace;weapons.onSound=sound;
 sim.world.step();
});
afterEach(()=>{weapons.dispose();sim.dispose();});

test.each(['player','AI'])('%s Rustler posts a separate vehicle ray for each clear barrel but one sound',pilot=>{
 const plane={body,modelId:476,occupied:pilot==='player',health:1000,armed:true,scriptStatus:3,
  planePilot:{mission:63},weaponSelection:0,assets:{collision:{bounds:{radius:6}}}} as unknown as WorldPlane;
 planes.add(plane);
 sim.player.position={x:5,y:8.42,z:-38};sim.player.previous={...sim.player.position};
 weapons.tick(.02);
 if(plane.occupied){
  expect(weapons.fireAircraft(plane)).toBe(true);
  expect(weapons.fireAircraft(plane)).toBe(false);
 }
 expect(trace).toHaveBeenCalledTimes(2);expect(sound).toHaveBeenCalledOnce();
 expect(mountedGunShot).toHaveBeenCalledTimes(2);expect(gunShot).not.toHaveBeenCalled();
 for(const [i,[start,end,source]] of mountedGunShot.mock.calls.entries()){
  expect(source).toBe(body);
  expect(start.x).toBeCloseTo(5+(i===0?2.19:-2.19),5);
  expect(start).toEqual(trace.mock.calls[i][0]);expect(start).not.toBe(trace.mock.calls[i][0]);
  expect(end).toEqual(trace.mock.calls[i][1]);expect(end.z).toBeCloseTo(start.z-90,5);
 }
});

test('0541 NPC minigun keeps the full dispersed hearing line beyond a wall hit',()=>{
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(8,8,.5).setTranslation(5,10,0));sim.world.step();
 const owner={modelId:425,body,helicopter:true};
 const matrix={position:{x:5,y:-12,z:10},right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
 const draws=[0,.25,1-2**-31];
 weapons.vehicleGunRandom=()=>draws.shift()!;
 expect(weapons.fireHunterGun(owner,body,matrix,151,1.5,false)).toBe(true);
 expect(trace.mock.calls[0][1].z).toBeCloseTo(.5,4);
 expect(mountedGunShot).toHaveBeenCalledOnce();expect(gunShot).not.toHaveBeenCalled();
 const [a,b,source]=mountedGunShot.mock.calls[0];
 expect(source).toBe(body);expect(a).toEqual(trace.mock.calls[0][0]);
 // AI spread scales native offsets by .6 before normalization.
 const scale=75/Math.hypot(-.12,.06,-.94);
 expect(b.x-a.x).toBeCloseTo(-.12*scale,4);expect(b.y-a.y).toBeCloseTo(.06*scale,4);
 expect(b.z-a.z).toBeCloseTo(-.94*scale,4);
 expect(mountedGunShot.mock.invocationCallOrder[0]).toBeLessThan(trace.mock.invocationCallOrder[0]);
});

test('remote Tiger emits even on a dark minigun round, but never during cooldown',()=>{
 const tiger={modelId:564,car:{body},remoteControlled:true,health:1000,assets:{}} as WorldCar;
 const fire=(ms:number)=>weapons.fireTigerGun(tiger,ms,1/30);
 expect(fire(60)).toBe(false);expect(fire(61)).toBe(true);expect(fire(121)).toBe(false);
 expect(weapons.pointLights).toHaveLength(0);
 expect(mountedGunShot).toHaveBeenCalledOnce();expect(gunShot).not.toHaveBeenCalled();
 const [start,end,source]=mountedGunShot.mock.calls[0];
 expect(source).toBe(body);expect(start.y).toBeCloseTo(10.2);expect(start.z).toBeCloseTo(11.5);
 expect(end.z).toBeCloseTo(-63.5);
});

test('06BC and police single bullets, Predator barrels and driver drive-by stay separate',()=>{
 weapons.fireInstantHitRound({x:0,y:2,z:0},{x:0,y:2,z:-20},20);
 const boat={body,modelId:430,occupied:true,assets:{collision:{bounds:{max:[1,.6,1],radius:4}}}} as unknown as WorldBoat;
 expect(weapons.fireBoatFixedGuns(boat,true,true,false,151)).toBe(true);
 expect(trace).toHaveBeenCalledTimes(3);expect(gunShot).not.toHaveBeenCalled();
 weapons.inventory.give(28,10);weapons.inventory.select(28);
 expect(weapons.fireDrivebyBoat(boat,{origin:{x:0,y:2,z:0},direction:{x:1,y:0,z:0}})).toBe(true);
 expect(gunShot).toHaveBeenCalledOnce();expect(mountedGunShot).not.toHaveBeenCalled();
});

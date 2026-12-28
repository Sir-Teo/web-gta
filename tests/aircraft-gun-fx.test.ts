import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {PerspectiveCamera,Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readFxProject} from '../src/assets/fxProject';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {FX_KILL,NativeFxManager} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import {WorldFx} from '../src/simulation/fx/WorldFx';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8'));
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
beforeAll(async()=>{await RAPIER.init();});

function setup(){
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const host=new WorldFx(new Scene(),sim,new PerspectiveCamera()),manager=new NativeFxManager(project,{random:()=>.5});
 host.manager=manager;host.effects=new NativeFxEffects(manager,()=>[0,0,0]);
 weapons.fx=host;weapons.installNative(data);weapons.tick(1);
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,0,-4));
 const systems=(name:string)=>manager.systems.filter(s=>s.name===name);
 const shells=manager.prims.find(p=>p.system.name==='prt_gunshell')!.particles;
 onTestFinished(()=>{host.dispose();weapons.dispose();sim.dispose();});
 return {sim,body,weapons,host,systems,shells,manager};
}

test.each([[520,2],[476,6],[425,1]])('model %i replays %i attached flashes without smoke or casings',(modelId,count)=>{
 const {body,weapons,host,systems,shells}=setup();
 const plane={modelId,body,occupied:true,health:1000,armed:true,helicopter:modelId===425,splashes:[],
  assets:{collision:{bounds:{radius:6}}}} as unknown as WorldPlane;
 body.setLinvel({x:6,y:3,z:-9},true);
 for(let i=0;i<4;i++){
  weapons.tick(.1);expect(weapons.fireAircraft(plane)).toBe(true);
  const first=systems('gunflash')[0];
  if(!i){
   // The light is a step ahead. The emitter stays at the body's local hard point.
   expect(weapons.pointLights[0].position[0]-first.composite()[9]).toBeCloseTo(.6,5);
   if(modelId===520)expect(systems('gunflash').map(s=>s.local[9])).toEqual([Math.fround(1.48),-Math.fround(1.48)]);
  }
  if(i===3)expect(first.currentTime).toBe(0);
  host.step(1/30,[],[],[plane]);
 }
 const flashes=systems('gunflash');
 expect(flashes).toHaveLength(count);expect(systems('gunsmoke')).toHaveLength(0);expect(shells).toHaveLength(0);
 expect(flashes.every(s=>s.killStatus===FX_KILL.alive)).toBe(true);
 body.setTranslation({x:3,y:2,z:-5},true);body.setRotation({x:0,y:1,z:0,w:0},true);
 host.step(1/30,[],[],[plane]);
 const emitter=flashes[0],local=emitter.local;
 expect(Array.from(emitter.composite().slice(9))).toEqual([3-local[9],5-local[10],2+local[11]]);
 host.step(1/30,[],[]);
 expect(flashes.every(s=>s.killStatus!==FX_KILL.alive)).toBe(true);
});

test('0541 ejects the script casing every shot and a regular casing only with the minigun flash',()=>{
 const {body,weapons,systems,shells}=setup();
 // Tilt the vehicle so the regular shell travels along native right, .65 behind the muzzle.
 const matrix={position:{x:0,y:4,z:0},right:{x:0,y:1,z:0},forward:{x:-.8,y:0,z:.6},up:{x:.6,y:0,z:.8}};
 const owner={body,modelId:425},fire=(ms:number)=>weapons.fireHunterGun(owner,body,matrix,ms,1,false);
 expect(fire(151)).toBe(true);expect(fire(301)).toBe(false);
 expect(systems('gunflash')).toHaveLength(0);expect(systems('gunsmoke')).toHaveLength(0);
 expect(shells).toHaveLength(1);expect(shells[0].vel.slice(0,2)).toEqual([0,Math.fround(.1)]);
 expect(shells[0].multSize).toBe(6/255);
 expect(fire(302)).toBe(true);
 expect(systems('gunflash')).toHaveLength(1);expect(systems('gunsmoke')).toHaveLength(1);
 expect(shells).toHaveLength(3);expect(shells[2].pos).toEqual(shells[0].pos);
 expect(shells[2].pos).toEqual([expect.closeTo(-4.62,5),4,expect.closeTo(1.84,5)]);
 expect(shells[1].pos).toEqual([expect.closeTo(-4.1,5),4,expect.closeTo(1.45,5)]);
 expect(shells[1].vel.slice(0,2)).toEqual([0,1]);expect(shells[1].multSize).toBe(63/255);
});

test('0541 keeps the stepped muzzle on the moving body while old smoke drifts independently',()=>{
 const {sim,body,weapons,host,systems,manager}=setup();
 // Keep both muzzle positions inside gunsmoke's full-rate 5 m LOD.
 const owner={body},matrix={position:{x:0,y:-1,z:0},right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
 body.setTranslation({x:0,y:0,z:1},true);
 body.setLinvel({x:10,y:0,z:-20},true);
 for(const ms of [151,302])expect(weapons.fireHunterGun(owner,body,matrix,ms,1,false)).toBe(true);
 const [flash]=systems('gunflash'),[smoke]=systems('gunsmoke');
 expect(flash.parent).toBe(smoke.parent);
 expect(Array.from(smoke.local.slice(9))).toEqual([expect.closeTo(.2),expect.closeTo(5.2),expect.closeTo(-1.3)]);
 const step=()=>host.step(1/30,[],[]);
 step();
 const particles=manager.prims.find(p=>p.system.name==='gunsmoke')!.particles;
 const old=particles[0];expect(old.local).toBe(false);
 body.setTranslation({x:3,y:2,z:-7},true);body.setRotation({x:0,y:1,z:0,w:0},true);
 step();
 for(const s of [flash,smoke])expect(Array.from(s.composite().slice(9))).toEqual([expect.closeTo(2.8),expect.closeTo(1.8),expect.closeTo(.7)]);
 expect(old.pos[0]).toBeLessThan(.5);expect(particles.at(-1)!.pos[0]).toBeGreaterThan(2.5);
 sim.world.removeRigidBody(body);step();
 expect(smoke.killStatus).not.toBe(FX_KILL.playAndKill);expect(particles).toContain(old);
 for(let i=0;i<36;i++)step();
 expect(smoke.destroyed).toBe(true);expect(flash.destroyed).toBe(true);
});

test.each([10.001,-4])('0541 rejects both casings when creator is too far away or behind the camera (y=%s)',y=>{
 const {body,weapons,shells}=setup();
 const matrix={position:{x:0,y,z:0},right:{x:1,y:0,z:0},forward:{x:0,y:-1,z:0},up:{x:0,y:0,z:-1}};
 const owner={body};
 for(const ms of [151,302])expect(weapons.fireHunterGun(owner,body,matrix,ms,1,false)).toBe(true);
 expect(shells).toHaveLength(0);
});

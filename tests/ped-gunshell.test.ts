import {readFileSync} from 'node:fs';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {PerspectiveCamera,Scene} from 'three';
import {readFxProject} from '../src/assets/fxProject';
import {Simulation} from '../src/simulation/Simulation';
import {NativeFxManager} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import {WorldFx} from '../src/simulation/fx/WorldFx';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8'));
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
beforeAll(async()=>{await RAPIER.init();});

function setup(){
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const camera=new PerspectiveCamera(60,1,.1,100);
 camera.position.set(0,1,0);
 const host=new WorldFx(new Scene(),sim,camera),manager=new NativeFxManager(project,{random:()=>.25});
 const effects=new NativeFxEffects(manager,()=>[camera.position.x,-camera.position.z,camera.position.y]);
 host.manager=manager;host.effects=effects;
 onTestFinished(()=>{host.dispose();weapons.dispose();sim.dispose();});
 const shell=vi.spyOn(effects,'gunshell'),smoke=vi.spyOn(effects,'gunshot');
 weapons.fx=host;weapons.installNative(data);weapons.tick(1);
 const particles=manager.prims.find(p=>p.system.name==='prt_gunshell')!.particles;
 return {sim,camera,weapons,shell,smoke,particles,host,manager};
}

function shoot(id:number,distance=4,muzzleAhead=.65,offscreen=false){
 const {sim,camera,weapons,shell,smoke,particles,host,manager}=setup();
 if(offscreen)camera.rotation.y=Math.PI;
 sim.player.position={x:0,y:0,z:-distance};sim.player.heading=Math.PI/2;
 weapons.inventory.give(id,50);weapons.inventory.select(id);weapons.aiming=true;
 const info=weapons.inventory.info()!;
 // The adjusted hand start is (.4,1.5,-distance). Camera, hand and muzzle
 // are deliberately distinct so a setback along the impact ray fails.
 weapons.handPosition=()=>({x:.4,y:1.5-.15-info.fireOffset[2],z:-distance});
 weapons.muzzle=()=>({x:.8,y:1.4,z:-distance-muzzleAhead});
 expect(weapons.fire({origin:camera.position,direction:{x:0,y:0,z:-1}})).toBe(true);
 return {shell,smoke,particles,range:info.weaponRange,sim,host,manager,weapons};
}

test.each([
 [22,.2,.25,false],[25,.3,.45,true],[26,.3,.45,false],[27,.3,.45,true],
 [28,.2,.3,false],[30,.65,.25,false],
] as const)('weapon %i ejects once behind the muzzle along the hand aim, with velocity along the creator right', (id,back,size,red)=>{
 const {shell,smoke,particles,range}=shoot(id);
 const length=Math.hypot(.4,.5,3*range),direction=[-.4/length,3*range/length,-.5/length];
 const muzzle=[.8,4.65,1.4],close=(x:number)=>expect.closeTo(x,5);
 expect(smoke).toHaveBeenCalledExactlyOnceWith(muzzle.map(close),direction.map(close),false,expect.any(Float64Array));
 expect(shell).toHaveBeenCalledExactlyOnceWith(muzzle.map((x,i)=>close(x-back*direction[i])),
  [close(0),close(-1)],close(size),red,[0,4,1]);
 expect(particles).toHaveLength(1);
 expect(particles[0].multColor).toEqual(red?[153,25,25,255]:[127,127,127,255]);
 expect(particles[0].multSize).toBe(Math.trunc(255*size)/255);
});

test('the ten metre shell cutoff follows the creator, independent of the nearby muzzle smoke',()=>{
 const edge=shoot(22,10,.65),outside=shoot(22,10.01,-.65);
 expect(edge.particles).toHaveLength(1);
 expect(outside.particles).toHaveLength(0);
 expect(edge.smoke).toHaveBeenCalledOnce();
 expect(outside.smoke).toHaveBeenCalledOnce();
});

test('AddGunshell rejects an offscreen shooter even inside ten metres',()=>{
 const {shell,smoke,particles}=shoot(22,4,.65,true);
 expect(smoke).toHaveBeenCalledOnce();
 expect(shell).not.toHaveBeenCalled();
 expect(particles).toHaveLength(0);
});

test('an NPC shell follows the actor pose and aim before spread even when the tracer stops elsewhere',()=>{
 const {weapons,shell,smoke,particles}=setup();
 const pose={origin:{x:0,y:1,z:-6},right:{x:.8,y:0,z:.6},start:{x:.2,y:1,z:-6},aim:{x:.2,y:4,z:-10}};
 weapons.npcShot({x:.4,y:1.5,z:-6.5},{x:.1,y:1.6,z:-7},31,true,pose);
 const close=(n:number)=>expect.closeTo(n,5);
 expect(smoke).toHaveBeenCalledExactlyOnceWith([.4,6.5,1.5],[close(0),close(.8),close(.6)],false);
 expect(shell).toHaveBeenCalledExactlyOnceWith([close(.4),close(5.98),close(1.11)],[.8,-.6],.25,false,[0,6,1]);
 expect(particles).toHaveLength(1);
});

test('new smoke follows a moving shooter while existing particles and shot lights stay in world space',()=>{
 const {sim,host,manager,weapons}=shoot(22);
 const smoke=manager.systems.find(s=>s.name==='gunsmoke')!;
 const origin=()=>Array.from(smoke.composite().slice(9));
 const close=(n:number)=>expect.closeTo(n,5);
 expect(origin()).toEqual([.8,4.65,1.4].map(close));
 host.step(1/60,[],[]);
 const particles=smoke.emitters[0].prim.particles;
 expect(particles.length).toBeGreaterThan(0);
 const first=particles[0];
 expect(first.local).toBe(false);
 sim.player.position.x=1;sim.player.heading=0;
 weapons.tick(1/60);
 host.step(1/60,[],[]);
 expect(origin()).toEqual([1.65,3.2,1.4].map(close));
 expect(first.pos[0]).toBeLessThan(1.2);
 expect(weapons.pointLights[0].position).toEqual([.8,4.65,1.4]);
});

import {readFileSync} from 'node:fs';
import {PerspectiveCamera,Scene} from 'three';
import {expect,test,vi} from 'vitest';
import {readFxProject} from '../src/assets/fxProject';
import type {Simulation} from '../src/simulation/Simulation';
import {NativeFxManager,fxPrtMult} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import {WorldFx,toNative} from '../src/simulation/fx/WorldFx';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8'));
const point={x:13,y:26,z:20},normal={x:.5,y:.5,z:-.70710677};
const f=Math.fround;
function setup(){
 const camera=new PerspectiveCamera();
 camera.position.set(4,6,8); // 9² + 20² + 12² = 25². Contact is behind the camera.
 const view=new WorldFx(new Scene(),{} as Simulation,camera);
 const manager=new NativeFxManager(project,{random:()=>.25});
 const effects=view.effects=new NativeFxEffects(manager,()=>toNative(camera.position));
 const smoke=effects.statics.prt_smokeII_3_expand!;
 return {view,manager,emit:vi.spyOn(smoke,'addParticle'),particles:smoke.emitters[0].prim.particles};
}

test('FightHitCar emits only the two AddPunchImpact smoke samples at the contact in native axes',()=>{
 const {view,emit,particles,manager}=setup();
 view.meleeCarImpact(point,normal);
 const mult=fxPrtMult(1,1,1,f(.4),f(.1),0,f(.1));
 expect(emit.mock.calls).toEqual([0,f(.05)].map(age=>
  [[13,-20,26],[.5,.70710677,.5],age,mult,-1,f(1.2),f(.6),false]));
 expect(particles).toHaveLength(2);
 expect(particles.map(p=>p.currentLife).sort()).toEqual([0,f(.05)]);
 expect(particles[0].multColor).toEqual([255,255,255,102]);
 expect(manager.prims.reduce((n,p)=>n+p.particles.length,0)).toBe(2);
});

test('the 25 m contact limit uses all three camera coordinates and includes float32 equality',()=>{
 const {view,emit}=setup();
 view.meleeCarImpact({...point,y:26.001},normal);
 expect(emit).not.toHaveBeenCalled();
 view.meleeCarImpact({...point,y:26.0000001},normal);
 expect(emit).toHaveBeenCalledTimes(2);
});

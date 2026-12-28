import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {rootMotion} from '../src/animation/rootMotion';
import {sampleTrack,type TrackPose} from '../src/animation/sample';
import {readDff} from '../src/assets/dff';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {pedCombatMovement} from '../src/assets/worldPedestrians';
import {NativeCharacter,type CharacterSource} from '../src/render/NativeCharacter';
import {Simulation} from '../src/simulation/Simulation';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
const animations=Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),c]));
const idle={x:0,y:0,cameraYaw:0,sprint:false,jump:false};
let source:CharacterSource,sim:Simulation,view:NativeCharacter;
beforeAll(async()=>{
 await RAPIER.init();
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('swat')!); // peds.ide model 287
 source={model:readDff(await publishedArchiveEntry('army.dff')),textures:[],convention:'san-andreas-ped',
  clip:loco.walk.clip,track:loco.walk.track!,...loco,...pedCombatMovement(animations)};
});
beforeEach(()=>{
 sim=new Simulation();sim.player.grounded=true;sim.player.crouched=true;
 view=new NativeCharacter(source);
});
afterEach(()=>{view.dispose();sim.dispose();});

test.each([['fwd','crouchWalk'],['bwd','crouchWalkBack']] as const)(
 '%s blends the guard into the base pose in 250 ms and into the moving pose in 125 ms',(clip,action)=>{
 const frame=source.model.frames.findIndex(f=>f.hanim?.id===0);
 const root=view.root.getObjectsByProperty('type','Bone').find(o=>o.userData.nativeFrame===frame)!;
 const height=()=>{view.update(sim,1);return root.matrix.elements[14];};
 const expected=(name:'crouchIdle'|typeof action,time:number)=>{
  const track=source[name]!.clip.tracks.find(t=>t.boneId===0)!;
  const pose:TrackPose={rotation:new Quaternion(),translation:null};
  sampleTrack(track,time,pose);
  return pose.translation!.z;
 };
 const standing=height(),stop={...idle,duck:{clip:'stop' as const,speed:0}};
 expect(view.step(.125,stop,sim).animationMotion).toEqual({x:0,z:0});
 expect(height()).toBeCloseTo((standing+expected('crouchIdle',.125))/2,6);
 view.step(.125,stop,sim);
 const crouched=height();
 expect(crouched).toBeCloseTo(expected('crouchIdle',.25),6);
 expect(Math.abs(standing-crouched)).toBeGreaterThan(.1);
 const walk={...idle,duck:{clip,speed:1}},dt=1/16,moving=source[action]!;
 const motion=rootMotion(moving.clip,{track:moving.track!});
 for(const step of [1,2]){
  const d=motion.delta((step-1)*dt,step*dt,false,new Vector3());
  const shift=view.step(dt,walk,sim).animationMotion!;
  // Integrating the linear blend over the two halves gives weights .25 and .75.
  const weight=step===1?.25:.75;
  expect(shift.x).toBeCloseTo(-d.x*weight,6);
  expect(shift.z).toBeCloseTo(d.y*weight,6);
  expect(height()).toBeCloseTo(crouched+(expected(action,step*dt)-crouched)*step/2,6);
 }
});

test.each([
 ['rollL','crouchRollL',2.514832,.065613],
 ['rollR','crouchRollR',-2.676257,.052380],
] as const)('%s starts at the first key, moves the guard and ends on the last key', (clip,action,dx,dz)=>{
 expect(view.canDuckRoll).toBe(true);
 view.startFirstCycleAt(.735);
 const input={...idle,duck:{clip,speed:1}};
 let x=0,z=0;
 for(let tick=0;tick<56;tick++){
  expect(view.duckRollDone).toBe(false);
  const step=view.step(1/60,input,sim);
  expect(step.animationMotionSpace).toBe('actor');
  x+=step.animationMotion!.x;z+=step.animationMotion!.z;
 }
 expect(view.snapshot().action).toBe(action);
 expect(view.duckRollDone).toBe(true);
 // The 8/s blend reduces full root travel. Heading zero faces +Z, with the guard's right along -X.
 expect(x).toBeCloseTo(dx,5);expect(z).toBeCloseTo(dz,5);
 view.update(sim,1);
 const track=source[action]!.clip.tracks[source[action]!.track!];
 const frame=source.model.frames.findIndex(f=>f.hanim?.id===0);
 const root=view.root.getObjectsByProperty('type','Bone').find(o=>o.userData.nativeFrame===frame);
 expect(root?.matrix.elements[14]).toBe(track.translations!.at(-1));
 view.step(1/60,idle,sim);
 expect(view.duckRollDone).toBe(false);expect(view.snapshot().action).toBe('crouchIdle');
});

test('a backward crouch walk carries its velocity into the first half of the roll blend',()=>{
 const walking={...idle,duck:{clip:'bwd' as const,speed:1}};
 view.step(.25,walking,sim);
 const back=view.step(.25,walking,sim).animationMotion!;
 expect(back.z).toBeLessThan(0);
 const dt=1/16,roll=source.crouchRollR!;
 const delta=rootMotion(roll.clip,{track:roll.track!}).delta(0,dt,false,new Vector3());
 const mixed=view.step(dt,{...idle,duck:{clip:'rollR',speed:1}},sim).animationMotion!;
 // Linear blend from 0 to 1/2 gives the incoming velocity 1/4 of the interval.
 expect(mixed.x).toBeCloseTo(.75*back.x*dt/.25-.25*delta.x,6);
 expect(mixed.z).toBeCloseTo(.75*back.z*dt/.25+.25*delta.y,6);
});

test.each([-1,1])('upright gun strafe %i uses the corresponding lateral root track',x=>{
 sim.player.crouched=false;
 const gunMove={aimWithArm:false,moveAim:true,moveFire:true,firing:false,moveSpeed:1};
 let travel=0;
 for(let i=0;i<60;i++)travel+=view.step(1/60,{...idle,x,gunMove},sim).animationMotion!.x;
 expect(view.snapshot().action).toBe('gunMove');
 expect(-x*travel).toBeCloseTo(1.506,2);
});

test('a custom pack with only one roll keeps the normal crouch without offering rolls',()=>{
 const partial={...animations};delete partial.crouch_roll_l;
 const actor=new NativeCharacter({...source,...pedCombatMovement(partial)});
 try{
  expect(actor.canDuckRoll).toBe(false);
  actor.step(1/60,idle,sim);expect(actor.snapshot().action).toBe('crouchIdle');
 }finally{actor.dispose();}
});

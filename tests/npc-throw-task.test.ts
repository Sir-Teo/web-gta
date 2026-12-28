import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {fadingNpcThrowPose,stepNpcThrow,type NpcThrowTask} from '../src/simulation/npcThrowTask';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

const weapons=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','latin1'));
const origin={x:10,y:5,z:0},near={x:16,y:13,z:0},far={...near,z:.01};
const duration=()=>undefined;
function setup(type=16,target=near){
 const task:NpcThrowTask={};
 const tick=(dt:number,options:Parameters<typeof stepNpcThrow>[6]={})=>
  stepNpcThrow(task,dt,nativeWeaponInfo(weapons,type),origin,target,duration,options);
 expect(tick(1/60)).toMatchObject({clip:'weapon_start_throw',blend:16,start:true,elapsed:0,fire:false,finished:false});
 return {task,tick};
}

test.each([
 // Float32 accumulation reaches frame 8 exactly, but passes frame 10 by one ULP.
 [16,17],[17,20],[18,17],
])('NPC weapon %i uses loop 2 and releases once at 60 Hz', (type,frame)=>{
 const {task,tick}=setup(type);
 expect(tick(.1)).toMatchObject({clip:'weapon_start_throw',start:false});
 expect(tick(.1)).toMatchObject({clip:'weapon_throw',blend:1000,elapsed:0,start:true});
 const releases:number[]=[];
 for(let i=1;i<=60;i++)if(tick(1/60).fire)releases.push(i);
 expect(releases).toEqual([frame]);
 expect(task).toMatchObject({fired:true,finished:true});
 expect(tick(1)).toMatchObject({fire:false,start:false,finished:true});
});

test('at 10 metres a satchel uses loop 1, strictly after frame 6, then waits for the clip to end',()=>{
 const {tick}=setup(39);
 expect(tick(.2)).toMatchObject({clip:'weapon_throwu',elapsed:0});
 expect(tick(6/30)).toMatchObject({fire:false,finished:false});
 expect(tick(.01)).toMatchObject({fire:true,finished:false});
 expect(tick(.45)).toMatchObject({fire:false,finished:false});
 expect(tick(.01)).toMatchObject({fire:false,finished:true});
});

test('the handoff samples both live ranges in 3D and ignores a null point',()=>{
 const moving={...near},a=setup(39,moving);
 moving.z=.01;
 expect(a.tick(.2).clip).toBe('weapon_throw');
 expect(setup(39).tick(.2,{point:far}).clip).toBe('weapon_throw');
 expect(setup(39).tick(.2,{point:{x:0,y:0,z:0}}).clip).toBe('weapon_throwu');
 expect(setup(39,far).tick(.2,{point:near}).clip).toBe('weapon_throw');
});

test('weapon changes read the active marker while losing the throw flag ends the task',()=>{
 const {task,tick}=setup(17);
 tick(.2);
 expect(tick(.26).fire).toBe(false);
 expect(stepNpcThrow(task,.02,nativeWeaponInfo(weapons,16),origin,near,duration).fire).toBe(true);
 const switched=setup();switched.tick(.2);
 expect(stepNpcThrow(switched.task,.3,undefined,origin,near,duration)).toMatchObject({finished:true,fire:false});
});

test.each(['immediate','fallen','dead'])('%s interruption detaches the release callback',flag=>{
 const {tick}=setup();
 tick(.2);
 expect(tick(.3,{[flag]:true})).toMatchObject({finished:true,fire:false});
 expect(tick(.3)).toMatchObject({finished:true,start:false,fire:false});
});

test('a fading windup hands over to the throw, but fading the release clip can cancel the marker',()=>{
 const a=setup(),hit={hit:true};
 a.tick(.04);a.tick(.05,hit);
 const pose=fadingNpcThrowPose(a.task)!;
 expect(pose.name).toBe('weapon_start_throw');
 expect(pose.time).toBeCloseTo(.09);
 expect(pose.initialBlend).toBeCloseTo(.64);
 expect(pose.remaining).toBeCloseTo(.6);
 expect(a.tick(.08,hit)).toMatchObject({clip:'weapon_throw',start:true});
 expect(fadingNpcThrowPose(a.task)).toBeUndefined();
 expect(a.tick(.3,hit).fire).toBe(true);
 const b=setup();b.tick(.2);b.tick(.15);
 expect(b.tick(.13,hit)).toMatchObject({finished:true,fire:false});
 expect(fadingNpcThrowPose(b.task)).toBeUndefined();
 const c=setup();c.tick(.2);c.tick(.24);
 expect(c.tick(.04,hit)).toMatchObject({fire:true,finished:false});
 expect(c.tick(.09,hit)).toMatchObject({fire:false,finished:true});
});

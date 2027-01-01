import {readFileSync} from 'node:fs';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Scene} from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {readDff} from '../src/assets/dff';
import {readIfp} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {NativeCharacter} from '../src/render/NativeCharacter';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {EVENT} from '../src/ped/nativeDecisionMaker';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
function cycle(group:string){
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 return pedLocomotion(pack,groups.get(group)!);
}
async function character(){
 const loco=cycle('man');
 return {model:readDff(await publishedArchiveEntry('male01.dff')),textures:[],
  convention:'san-andreas-ped' as const,clip:loco.walk.clip,track:loco.walk.track!,...loco};
}

vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const assets=await character();
 return {character:()=>assets,characterSpeeds:()=>assets.speeds,characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  walkcycleLocomotion:cycle,animations:{},stealth:{},decisionMakers:[],acquaintances:new Map(),areas:new Map()};
}}));

test('SMOKE2 changes the active gang run clock and its physical stride together',async()=>{
 const sim=new Simulation(),crowd=new WorldPedestrians(sim,new Scene(),'',()=>undefined);
 onTestFinished(()=>{crowd.dispose();sim.dispose();});
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(4,.5,30).setTranslation(0,-1.425,0));
 const p=(await crowd.spawnScripted('MALE01',{x:0,y:-.9,z:-4},Math.PI))!;
 sim.world.step();
 p.collisionWait=undefined;
 const dt=1/60,tick=()=>{crowd.beforeStep(dt,[]);sim.world.step();crowd.afterStep();};
 const go=(moveState:number)=>crowd.giveOrder(p,{kind:'goToPoint',x:0,y:25,z:-.9,moveState,radius:.5,moveStateRadius:2,seconds:10});
 go(6);
 for(let i=0;i<60;i++)tick();
 expect(crowd.isPlayingAnim(p,'RUN_civi')).toBe(true);
 expect(crowd.setAnimGroup(p,'gang1')).toBe(true);
 expect(crowd.isPlayingAnim(p,'RUN_civi')).toBe(false);
 expect(crowd.isPlayingAnim(p,'RUN_GANG1')).toBe(true);
 const duration=cycle('gang1').run.clip.duration;
 expect(crowd.animTotalTime(p,'run_gang1')).toBeCloseTo(duration*1000);
 expect(crowd.animProgress(p,'run_gang1')).toBe(0);
 for(const speed of [1.5,1.2,0,1]){
  crowd.setAnim(p,'RUN_gang1',{speed});
  crowd.setAnim(p,'SPRINT_CIVI',{speed:3});
  const time=p.view.snapshot().seconds,z=p.body.translation().z;
  for(let i=0;i<6;i++)tick();
  expect(p.view.snapshot().seconds-time).toBeCloseTo(.1*speed,6);
  expect(z-p.body.translation().z).toBeCloseTo(.1*p.gait*speed,2);
 }
 crowd.setAnim(p,'run_gang1',{progress:.95,speed:1.5,playing:false});
 tick();
 expect(crowd.animProgress(p,'run_gang1')).toBeCloseTo(.95);
 crowd.setAnim(p,'run_gang1',{playing:true});
 for(let i=0;i<4;i++)tick();
 expect(crowd.animProgress(p,'run_gang1')).toBeCloseTo(.95+.1/duration-1);
 go(7);tick();
 expect(crowd.isPlayingAnim(p,'sprint_panic')).toBe(true);
 expect(crowd.animProgress(p,'run_gang1')).toBeUndefined();
 go(6);tick();
 expect(crowd.isPlayingAnim(p,'run_gang1')).toBe(true);
 expect(p.view.snapshot().playbackSpeed).toBe(1);
});

test('a paired WALK rate advances only that association and expires before a new action',async()=>{
 const view=new NativeCharacter(await character());
 const sim=new Simulation();
 try{
  sim.player.grounded=true;
  const walk={x:0,y:-1,cameraYaw:0,sprint:false,jump:false,walk:true},dt=1/60;
  view.step(dt,walk,sim);
  expect(view.hasWalkAssociation).toBe(true);
  const start=view.snapshot();
  view.paceWalk(1.25);
  view.step(dt,walk,sim);
  const paired=view.snapshot();
  expect(paired.seconds-start.seconds).toBeCloseTo(dt*1.25,6);
  expect(paired.transition).toBeCloseTo(start.transition*2,6);
  view.step(dt,walk,sim);
  expect(view.snapshot().seconds-paired.seconds).toBeCloseTo(dt,6);
  view.paceWalk(.85);
  view.step(dt,{...walk,y:0},sim);
  expect(view.hasWalkAssociation).toBe(false);
  expect(view.snapshot().seconds).toBeCloseTo(dt,6);
 }finally{view.dispose();sim.dispose();}
});

test.each(['duck','collision'] as const)('0859 stops pacing the leader when its follower pauses for %s',async reason=>{
 const view=new NativeCharacter(await character()),sim=new Simulation();
 const crowd=new WorldPedestrians(sim,new Scene(),'',()=>view);
 onTestFinished(()=>{crowd.dispose();view.dispose();sim.dispose();});
 const leader=sim.player.position;
 sim.player.grounded=true;
 sim.player.heading=0;
 const p=(await crowd.spawnScripted('MALE01',{...leader,z:leader.z-1},0))!;
 p.collisionWait=undefined;
 crowd.playerOnGoTo=()=>true;
 crowd.resolveScriptPed=()=>'player';
 crowd.giveOrder(p,{kind:'gotoPed',target:1,radius:.5,seconds:Infinity,alongside:true});
 const order=p.order;
 if(order?.kind!=='gotoPed'||!order.alongside)throw Error('Missing alongside task');
 // Begin in the direct seek, with walk associations on both actors.
 const walk={x:0,y:-1,cameraYaw:0,sprint:false,jump:false,walk:true},dt=1/60;
 view.step(dt,walk,sim);p.view.step(dt,walk,p.actor);
 const from=p.actor.player.position;
 order.alongside.update(0,from,leader,0);
 order.alongside.update(1,from,leader,0,{leaderGoTo:true,leaderWalking:true,followerWalking:true,frameDue:true});
 const tick=()=>{
  crowd.beforeStep(dt,[]);view.step(dt,walk,sim);sim.world.step();crowd.afterStep();
  return view.snapshot().playbackSpeed;
 };
 expect(tick()).toBeCloseTo(.9875,6);
 expect(order.alongside.leaderRate).toBeCloseTo(.9875,6);
 if(reason==='duck')crowd['startEventDuck'](p,undefined,EVENT.shotFiredWhizzedBy,{durationMs:2000,whizzMs:0});
 else{sim.collisionLoaded=()=>false;crowd.waitForCollision(p);}
 expect(tick()).toBe(1);
 expect(tick()).toBe(1);
 expect(p.order).toBe(order);
 expect(order.alongside).toMatchObject({leaderRate:1,followerRate:1});
 expect(reason==='duck'?p.eventDuck:p.collisionWait).toBeDefined();
});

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
async function character(){
 const pack=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp')));
 const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
 const loco=pedLocomotion(pack,groups.get('man')!);
 return {model:readDff(await publishedArchiveEntry('male01.dff')),textures:[],
  convention:'san-andreas-ped' as const,clip:loco.walk.clip,track:loco.walk.track!,...loco};
}

vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>{
 const assets=await character();
 return {character:()=>assets,characterSpeeds:()=>assets.speeds,characterStats:()=>({attack:1,defend:1,pedType:'CIVMALE'}),
  animations:{},stealth:{},decisionMakers:[],acquaintances:new Map(),areas:new Map()};
}}));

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

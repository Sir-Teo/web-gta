import RAPIER from '@dimforge/rapier3d-compat';
import {readFileSync} from 'node:fs';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readDff} from '../src/assets/dff';
import {readIfp,resolveTrackBones} from '../src/assets/ifp';
import {pedLocomotion,readPedAnimGroups} from '../src/assets/pedAnimGroups';
import {readPedStats} from '../src/assets/pedGroups';
import {readDecisionMaker} from '../src/ped/nativeDecisionMaker';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {scriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const bytes=(path:string)=>new Uint8Array(readFileSync('public/play/world/files/'+path));
const main=bytes('scripts/main.scm'),archive=bytes('scripts/script.img');
const HANDS=1476,DUCK=1477;

// Supply one published civilian instead of streaming a whole population.
vi.mock('../src/assets/worldPedestrians',async importActual=>{
 const actual=await importActual<typeof import('../src/assets/worldPedestrians')>();
 return {...actual,openWorldPedestrians:async()=>{
  const model=readDff(await publishedArchiveEntry('male01.dff'));
  const pack=readIfp(bytes('animations/ped.ifp'));
  const groups=readPedAnimGroups(readFileSync('public/play/world/files/data/animgrp.dat','utf8'));
  const loco=pedLocomotion(pack,groups.get('man')!);
  const stats=readPedStats(readFileSync('public/play/world/files/data/pedstats.dat','utf8')).get('STAT_SENSIBLE_GUY')!;
  const pedModelStats=()=>({...stats,pedType:'CIVMALE'});
  const animations=Object.fromEntries(pack.animations.map(c=>[c.name.toLowerCase(),/^(duck_cower|handsup)$/i.test(c.name)?resolveTrackBones(c,pack):c]));
  return {
   character:()=>({model,textures:[],convention:'san-andreas-ped',clip:loco.walk.clip,track:loco.walk.track!,...loco,...actual.pedCombatMovement(animations)}),
   characterSpeeds:()=>loco.speeds,characterStats:pedModelStats,pedModelStats,
   animations,stealth:{},decisionMakers:[],acquaintances:new Map(),areas:new Map(),
  };
 }};
});

type Ped=Parameters<WorldPedestrians['giveOrder']>[0];
async function scene(){
 const sim=new Simulation(),crowd=new WorldPedestrians(sim,new Scene(),'',()=>undefined);
 onTestFinished(()=>{crowd.dispose();sim.dispose();});
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(30,.5,30).setTranslation(0,-.5,0));
 sim.world.step();
 const player={areaCode:1};
 const host={
  playerPed:()=>player,playerCameraState:()=>({inVehicle:false,enteringCar:false,exitingCar:false}),
  scriptPedAlive:(p:Ped)=>crowd.holdsScripted(p),scriptPedHealth:(p:Ped)=>p.health,
  defaultDecisionMaker:(index:number)=>index===7?readDecisionMaker(readFileSync('public/play/world/files/data/decision/allowed/Indoors.ped','utf8')):undefined,
  setScriptPedDecisionMaker:(p:Ped,index:number)=>{p.decisionMaker=index;},
  giveScriptPedOrder:crowd.giveOrder.bind(crowd),scriptPedHasOrder:crowd.hasScriptTask.bind(crowd),
  releaseScriptPed:crowd.releaseScripted.bind(crowd),clearScriptPedTasks:crowd.clearTasks.bind(crowd),
 };
 const m=new ScmMission(main,{infoLabels:['TEST'],population:[],navigation:[],map:[]},host as unknown as ScmMissionWorld);
 const {runtime}=m,w=runtime.world!,vars=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset);
 vars.setInt32(12,1,true);
 // MAIN 157752–157775 copies Indoors and removes its two attractor events.
 const {handle,from}=runtime.game.decisionMakers.copy(65543,false);
 w.seedDecisionMaker!(handle,from);
 for(const event of [27,48])w.clearPedDecisionMakerEventResponse!(handle,event);
 vars.setInt32(5024,handle,true);
 crowd.scriptDecisionMaker=slot=>m.decisionMaker(slot);
 const actor=async(x:number,y=0,z=0)=>{
  const p=await crowd.spawnScripted('MALE01',{x,y,z},0);
  if(!p)throw Error(crowd['error']);
  p.collisionWait=undefined;
  return {p,h:m.peds.adopt(p,4,'MALE01',{x,y,z},0,100)};
 };
 const tick=(count=1)=>{
  for(let i=0;i<count;i++){crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();}
 };
 const process=(now:number)=>{runtime.process(now,33);m['processTaskRecords']();};
 return {sim,m,w,runtime,actor,crowd,player,tick,process,decisionMaker:runtime.game.decisionMakers.actualIndex(handle)};
}

async function fallingCustomer(y:number,x=0,z=0){
 const {sim,actor,tick}=await scene();
 const {p}=await actor(x,y,z);
 p.air={vz:0,minVz:0,seconds:0};
 return {sim,p,tick,actor};
}

test.each(['CJ','another customer'])('a customer pressed against %s can descend to the floor without storing a damaging fall',async(blocker)=>{
 // Cluckin’ Bell capture. At this height and angle the controller repeatedly
 // hits the other capsule at time zero, even with a tiny lateral impulse.
 const {sim,p,tick,actor}=await fallingCustomer(1001.24136,368.4252,6.97469);
 const floor=1000.85155;
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(8,.5,8).setTranslation(368,floor-.5,7));
 const x=368.789,z=6.857;
 const other=blocker==='CJ'?undefined:(await actor(x,floor+.025,z)).p;
 if(other)other.frozen=true;
 else sim.placePlayerFeet(x,floor+.025,z);
 p.impulse={x:.006,z:.006};
 sim.world.step();
 tick(120);
 expect(p.actor.player.position.y).toBeCloseTo(floor+.025,2);
 expect(p.air).toBeUndefined();
 if(other)other.collider.setEnabled(false);
 else sim.placePlayerFeet(x+2,floor+.025,z);
 tick(3);
 expect(p.health).toBe(100);
});

test('a glide uses the speed at contact after an earlier, faster descent',async()=>{
 const {p,tick}=await fallingCustomer(.35);
 p.air!.minVz=-22;
 tick(30);
 expect(p.air).toBeUndefined();
 expect(p.health).toBe(100);
});

test('holding a customer still in midair delays the drop and its impact until released',async()=>{
 const {p,tick}=await fallingCustomer(3);
 p.air!.vz=p.air!.minVz=-21;
 p.frozen=true;
 tick(10);
 expect(p.actor.player.position.y).toBeCloseTo(3);
 expect(p.health).toBe(100);
 expect(p.air?.vz).toBe(-21);
 p.frozen=false;
 tick(15);
 expect(p.air).toBeUndefined();
 expect(p.health).toBeLessThan(100);
});

test('a genuine high fall still injures a customer on impact',async()=>{
 const {p,tick}=await fallingCustomer(12);
 tick(90);
 expect(p.health).toBeLessThan(100);
});

test('published FFPNC assigns alternating panic poses once, then releases only its customers',async()=>{
 const {m,w,runtime,actor,player,tick,process,decisionMaker}=await scene();
 const odd=await actor(5),even=await actor(8),other=await actor(11);
 w.givePedScriptedTask!(other.h,{kind:'pause',time:-1},0x5b9);
 const prior=other.p.order;
 m.loadStreamedScripts(archive);
 const scripts=runtime.game.streamedScripts,index=scripts.properIndexFromScriptIndex(37);
 w.requestStreamedScript!(index);
 for(const [i,{h}] of [odd,even].entries())expect(runtime.startNewStreamedScript(index,[h,i+1])).toBeDefined();
 process(0);
 expect(odd.p.decisionMaker).toBe(decisionMaker);
 expect(even.p.decisionMaker).toBe(decisionMaker);
 process(33);tick(2);
 const held=[odd.p.order,even.p.order];
 expect(held[0]).toMatchObject({kind:'duckFor'});
 expect(held[1]).toMatchObject({kind:'playAnim',clip:'handsup',release:true});
 for(const [customer,opcode] of [[odd,DUCK],[even,HANDS]] as const){
  expect(w.scriptTaskStatus!(customer.h,opcode)).toBe(1);
  expect(w.scriptTaskStatus!(customer.h,opcode===DUCK?HANDS:DUCK)).toBe(7);
 }
 tick(120);process(2067);
 expect(odd.p.order).toBe(held[0]);expect(even.p.order).toBe(held[1]);
 expect(odd.p.actor.player.crouched).toBe(true);
 expect(odd.p.view.reactionName).toBe('duck_cower');
 expect(even.p.view.reactionName).toBe('handsup');
 expect(odd.p.view.reactionProgress).toBe(1);
 expect(even.p.view.reactionProgress).toBe(1);
 player.areaCode=0;process(2200);
 expect(scripts.at(index).users).toBe(0);
 for(const {p,h} of [odd,even]){
  expect(m.peds.entity(h)).toBe(p);
  expect(p.mission).toBe(false);
  expect(p.decisionMaker).toBe(4);
  expect(p.actor.player.crouched).toBe(false);
  expect(p.view.reactionName).toBeUndefined();
  expect(w.scriptTaskStatus!(h,-1)).toBe(7);
 }
 expect(other.p.order).toBe(prior);
 expect(w.scriptTaskStatus!(other.h,0x5b9)).toBe(1);
 expect(m.snapshot()).toMatchObject({gaveUp:[],skipped:[]});
});

test('continued gunfire cannot replace a scripted DUCK_cower with the indoor event duck',async()=>{
 const {w,runtime,actor,crowd,tick,process,decisionMaker}=await scene();
 const {p,h}=await actor(5);
 p.decisionMaker=decisionMaker;
 const fire=()=>crowd.gunShot({x:0,y:1,z:0},false,undefined,{x:15,y:1,z:0});
 fire();
 expect(p.eventDuck?.owner.type).toBe(15);
 w.givePedScriptedTask!(h,{kind:'duck',time:-2},DUCK);
 expect(w.scriptTaskStatus!(h,DUCK)).toBe(0);
 const order=p.order;
 for(let i=0;i<3;i++){
  fire();tick(10);process(167*(i+1));
  expect(p.order).toBe(order);
  expect(p.view.reactionName).toBe('duck_cower');
  expect(p.eventDuck).toBeUndefined();
  expect(w.scriptTaskStatus!(h,DUCK)).toBe(1);
 }
 // Losing the association itself ends the script task and preserves the other reaction.
 p.view.playReaction('hit_front');
 tick();process(518);
 expect(p.view.reactionName).toBe('hit_front');
 expect(p.actor.player.crouched).toBe(false);
 expect(w.scriptTaskStatus!(h,DUCK)).toBe(7);
 expect(runtime.active).toHaveLength(0);
});

test('mission cleanup releases the listed customers, honors KEEP_TASK and leaves unrelated actors alone',async()=>{
 const {m,w,actor,tick,process,decisionMaker}=await scene();
 const first=await actor(5),second=await actor(8),kept=await actor(11),other=await actor(14);
 for(const a of [first,second,kept])m['cleanupPeds'].add(a.h);
 kept.p.decisionMaker=decisionMaker;
 w.setPedKeepTask!(kept.h,true);
 for(const a of [first,kept])w.givePedScriptedTask!(a.h,{kind:'duck',time:-2},DUCK);
 for(const a of [second,other])w.givePedScriptedTask!(a.h,{kind:'handsUp',time:-2},HANDS);
 tick(20);process(333);
 const previous=other.p.order;
 w.missionCleanUp!();process(367);
 for(const {p,h} of [first,second]){
  expect(p.mission).toBe(false);
  expect(p.actor.player.crouched).toBe(false);
  expect(p.view.reactionName).toBeUndefined();
  expect(w.scriptTaskStatus!(h,-1)).toBe(7);
 }
 expect(kept.p.mission).toBe(false);
 expect(kept.p.decisionMaker).toBe(4);
 expect(kept.p.view.reactionName).toBe('duck_cower');
 expect(kept.p.actor.player.crouched).toBe(true);
 expect(other.p.order).toBe(previous);
 expect(other.p.view.reactionName).toBe('handsup');
 expect(w.scriptTaskStatus!(other.h,HANDS)).toBe(1);
});

test('05C5 expires strictly after its deadline, 05C4 at the deadline starting when the clip begins',async()=>{
 const {w,actor,tick,process}=await scene();
 const {p,h}=await actor(5);
 w.givePedScriptedTask!(h,{kind:'duck',time:500},DUCK);
 tick(30);
 expect(p.view['reaction']?.finishBlend).toBeUndefined();
 tick();
 expect(p.view['reaction']?.finishBlend).toBeCloseTo(1-4/60);
 tick(16);process(783);
 expect(p.actor.player.crouched).toBe(false);
 expect(w.scriptTaskStatus!(h,DUCK)).toBe(7);
 w.givePedScriptedTask!(h,{kind:'handsUp',time:500},HANDS);
 tick(30);
 expect(p.view['reaction']?.finishBlend).toBeUndefined();
 tick();
 expect(p.view['reaction']?.finishBlend).toBeCloseTo(1-4/60);
 tick(16);process(1567);
 expect(p.view.reactionName).toBeUndefined();
 expect(w.scriptTaskStatus!(h,HANDS)).toBe(7);
});

test('a replacement or clear releases the scripted pose',async()=>{
 const {w,actor,tick}=await scene();
 const {h,p}=await actor(5);
 w.givePedScriptedTask!(h,{kind:'duck',time:-2},DUCK);
 w.givePedScriptedTask!(h,{kind:'handsUp',time:-2},HANDS);
 tick(2);
 expect(p.actor.player.crouched).toBe(false);
 expect(p.view.reactionName).toBe('handsup');
 w.clearPedTasks!(h);
 expect(p.view.reactionName).toBeUndefined();
 w.givePedScriptedTask!(h,{kind:'duck',time:-2},DUCK);
 w.clearPedTasksImmediately!(h);
 expect(p.actor.player.crouched).toBe(false);
 expect(p.view.reactionName).toBeUndefined();
});

test('05C4 uses signed milliseconds and 05C5 stores an unsigned short with zero meaning no timeout',()=>{
 const seconds=(kind:'handsUp'|'duck',time:number)=>scriptedPedOrder({kind,time},{self:()=>({x:0,y:0,z:0}),ped:()=>undefined});
 for(const [time,hands,duck] of [[-1,20,20],[-2,999.999,Infinity],[0,0,Infinity],[65537,65.537,.001],[-3,-.003,65.533]]){
  expect(seconds('handsUp',time)).toMatchObject({seconds:hands});
  expect(seconds('duck',time)).toMatchObject({seconds:duck});
 }
});

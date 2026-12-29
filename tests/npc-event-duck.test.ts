import {Scene} from 'three';
import {afterEach,expect,test,vi} from 'vitest';
import {EVENT,TASK,type DecisionChoice} from '../src/ped/nativeDecisionMaker';
import type {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

// The controller and its event history run normally. The test supplies script decisions
// directly, so it doesn't need to stream a civilian model catalogue.
vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>({decisionMakers:[]})}));
afterEach(()=>vi.restoreAllMocks());

type Ped=Parameters<WorldPedestrians['giveOrder']>[0];
function encounter(){
 const origin={x:0,y:0,z:0},sim={player:{position:origin,health:100}} as Simulation;
 const crowd=new WorldPedestrians(sim,new Scene(),'',()=>undefined);
 const ped=(id:number,x:number,z:number)=>({
  id,decisionMaker:id,pedType:'CIVMALE',mission:true,health:100,down:0,retaliate:0,flee:0,
  actor:{player:{position:{x,y:0,z},heading:0,crouched:false}},view:{},
  order:{kind:'standStill',remaining:Infinity,isDefault:true},
 }) as Ped;
 const guard=ped(1,8,1),shooter=ped(2,0,0);
 crowd['people'].push(guard,shooter);
 const decisions=new Map<number,DecisionChoice[]>();
 const respond=(event:number,task:number)=>decisions.set(event,[{task,chances:[100,100,100,100],onFoot:true,inVehicle:false}]);
 respond(EVENT.shotFired,TASK.duck);
 respond(EVENT.shotFiredWhizzedBy,TASK.duckWhileShotsWhizzing);
 crowd.scriptDecisionMaker=id=>id===guard.id?decisions:new Map();
 const at=(ms:number,due=true)=>{
  crowd['clock']=ms/1000;crowd['frameDue']=due;crowd['stepEventDuck'](guard,1/60);
 };
 const shot=(source?:Ped,whizz=false)=>crowd.gunShot({x:0,y:1,z:0},false,source?.id,whizz?{x:20,y:1,z:0}:undefined);
 at(1000);
 return {crowd,guard,shooter,respond,at,shot};
}

test('a route fades through a sequenced duck and turn but a replacement order stops it',()=>{
 const {crowd,guard}=encounter();
 const stop={x:-1.42456,z:-.52734,remaining:.10833};
 guard.routeStop=stop;
 crowd.giveOrder(guard,{kind:'duck',crouch:true},true);
 expect(guard.routeStop).toBe(stop);
 crowd.giveOrder(guard,{kind:'achieveHeading',degrees:79},true);
 expect(guard.routeStop).toBe(stop);
 crowd.giveOrder(guard,{kind:'achieveHeading',degrees:90});
 expect(guard.routeStop).toBeUndefined();
 guard.routeStop=stop;
 crowd.giveOrder(guard,{kind:'duck',crouch:true,seconds:1.5},true);
 expect(guard.order?.kind).toBe('duckFor');
 expect(guard.routeStop).toBeUndefined();
});

test('074F can detect a guard ducking for a passing shot until the response ends',()=>{
 const {crowd,guard,at,shot}=encounter();
 shot(undefined,true);
 expect(guard.actor.player.crouched).toBe(true);
 crowd.clearMissionEvents();
 expect(crowd.isRespondingToEvent(guard,EVENT.shotFiredWhizzedBy)).toBe(true);
 expect(crowd.isRespondingToEvent(guard,EVENT.shotFired)).toBe(false);
 expect(crowd.isRespondingToEvent(guard,-1)).toBe(true);
 const fade=guard.eventDuck!.untilMs+1;
 at(fade);at(fade+250);
 expect(crowd.isRespondingToEvent(guard,-1)).toBe(false);
});

test('the three-second hearing duck expires strictly after the deadline, then fades for 250 ms',()=>{
 const {crowd,guard,at,shot}=encounter(),standing=guard.order;
 shot();
 expect(guard.eventDuck).toMatchObject({owner:{type:EVENT.shotFired},untilMs:4000,whizzMs:-1});
 at(4000);expect(guard.eventDuck?.fadeMs).toBeUndefined();
 at(4001);expect(guard.eventDuck?.fadeMs).toBe(4001);
 at(4250);expect(guard.actor.player.crouched).toBe(true);
 at(4251);
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.duckTimer).toBeUndefined();
 expect(guard.actor.player.crouched).toBe(false);
 expect(guard.order).toBe(standing);
 expect(crowd['currentResponse'](guard)).toBeUndefined();
});

test('only a player whizz can restart an NPC whizz, keeping duration and cancelling the old fade',()=>{
 const {guard,shooter,at,shot}=encounter();
 const random=vi.spyOn(Math,'random').mockReturnValueOnce(0).mockReturnValue(.5);
 shot(shooter,true);
 expect(guard.event?.source).toBe(shooter);
 expect(guard.eventDuck).toMatchObject({owner:{type:EVENT.shotFiredWhizzedBy},untilMs:4000,whizzMs:1000});
 at(1017,false);expect(guard.eventDuck?.whizzMs).toBe(1000);
 at(1033);expect(guard.eventDuck?.whizzMs).toBe(2967);
 shot(shooter,true);shot();
 expect(guard.eventDuck?.untilMs).toBe(4000);
 at(4100);shot(undefined,true);
 expect(guard.event?.source).toBeUndefined();
 expect(guard.eventDuck).toMatchObject({owner:{type:EVENT.shotFiredWhizzedBy},durationMs:3000,untilMs:7100,whizzMs:1750});
 expect(guard.eventDuck?.fadeMs).toBeUndefined();
 at(4500);shot(undefined,true);shot(shooter,true);
 expect(guard.eventDuck?.untilMs).toBe(7100);
 expect(random).toHaveBeenCalledTimes(2);
});

test('a hearing duck leaves an active secondary intact, but duck forever can replace it',()=>{
 const {guard,shot,respond}=encounter();
 const secondary=guard.armedDuck={startMs:100,untilMs:2500,missedFrames:0};
 guard.actor.player.crouched=true;
 shot();
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.armedDuck).toBe(secondary);
 expect(guard.event).toBeUndefined();
 respond(EVENT.shotFired,TASK.duckForever);shot();
 expect(guard.armedDuck).toBeUndefined();
 expect(guard.eventDuck).toMatchObject({owner:{type:EVENT.shotFired},durationMs:65535});
 expect(guard.actor.player.crouched).toBe(true);
});

test('a script duck replaces a reaction and owns the pose through later shots and expiry',()=>{
 const {crowd,guard,shot,at}=encounter();
 shot();at(2000);
 crowd.giveOrder(guard,{kind:'duck',crouch:true,seconds:10});
 expect(guard.eventDuck).toBeUndefined();
 expect(crowd['currentResponse'](guard)).toBeUndefined();
 shot(undefined,true);at(5000);
 expect(guard.highestEvent?.type).toBe(EVENT.shotFiredWhizzedBy);
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.order?.kind).toBe('duckFor');
 expect(guard.actor.player.crouched).toBe(true);
});

test('higher-priority damage replaces a whizz and its new deadline survives later gunfire',()=>{
 const {crowd,guard,shot,respond,at}=encounter();
 shot(undefined,true);at(2000);
 respond(EVENT.damage,TASK.duckForever);
 crowd['damageResponse'](guard,22);
 expect(guard.event).toMatchObject({type:EVENT.damage,weapon:22,playerSource:true});
 expect(guard.eventDuck).toMatchObject({owner:{type:EVENT.damage},untilMs:67535,whizzMs:-1});
 at(7500);shot(undefined,true);
 expect(guard.eventDuck?.untilMs).toBe(67535);
 expect(guard.actor.player.crouched).toBe(true);
});

test('a replacement kill order cannot carry the cancelled duck’s event priority into the fight',()=>{
 const {crowd,guard,shot}=encounter();
 shot(undefined,true);
 crowd.resolveScriptPed=()=> 'player';
 crowd.giveOrder(guard,{kind:'killPed',target:1,seconds:Infinity});
 expect(guard.order?.kind).toBe('killPed');
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.actor.player.crouched).toBe(false);
 expect(crowd['currentResponse'](guard)).toBeUndefined();
 shot(undefined,true);
 expect(guard.eventDuck?.owner.type).toBe(EVENT.shotFiredWhizzedBy);
});

test('a new player-shot response survives cleanup of the NPC-shot duck with the same event ID',()=>{
 const {guard,shooter,crowd,respond,shot,at}=encounter();
 shot(shooter);
 expect(guard.eventDuck?.owner.source).toBe(shooter);
 respond(EVENT.shotFired,TASK.turnToFaceEntity);
 shot();at(1017);
 expect(guard.eventDuck).toBeUndefined();
 expect(crowd['currentResponse'](guard)).toMatchObject({type:EVENT.shotFired,source:undefined});
 expect(guard.turnToFace).toBeDefined();
});

test('retiring an interrupted duck leaves a new damage response and its attacker intact',()=>{
 const {guard,shooter,crowd,respond,shot,at}=encounter();
 shot(undefined,true);
 respond(EVENT.damage,TASK.killPedOnFoot);
 crowd['damageResponse'](guard,22,shooter);
 at(1017);
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.actor.player.crouched).toBe(false);
 expect(crowd['currentResponse'](guard)?.type).toBe(EVENT.damage);
 expect(guard.foe).toBe(shooter);
 shot(undefined,true);
 expect(guard.eventDuck).toBeUndefined();
});

test.each(['ordinary','immediate'] as const)('%s task clearing releases the event and its pose',mode=>{
 const {guard,crowd,shot}=encounter();
 shot();expect(guard.actor.player.crouched).toBe(true);
 crowd.clearTasks(guard,mode);
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.actor.player.crouched).toBe(false);
 expect(crowd['currentResponse'](guard)).toBeUndefined();
});

test.each(['health','down','onFire','drowning','flee','retaliate'] as const)('%s interrupts a duck without leaving its pose or timer active',field=>{
 const {guard,shot,at}=encounter();
 shot();expect(guard.actor.player.crouched).toBe(true);
 Object.assign(guard,{[field]:field==='health'?0:1});
 at(1017);
 expect(guard.eventDuck).toBeUndefined();
 expect(guard.duckTimer).toBeUndefined();
 expect(guard.actor.player.crouched).toBe(false);
});

import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {afterEach,beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {EVENT,TASK,type DecisionChoice} from '../src/ped/nativeDecisionMaker';
import {hearsMountedGun,type MountedGunSignal} from '../src/ped/mountedGunListener';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';
import {Simulation} from '../src/simulation/Simulation';
import type {WantedSystem} from '../src/simulation/WantedSystem';

vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>({decisionMakers:[]})}));
beforeAll(async()=>{await RAPIER.init();});
afterEach(()=>vi.restoreAllMocks());

const muzzle={x:104,y:1,z:0},end={x:194,y:1,z:0};
const hearing=EVENT.shotFired,whizz=EVENT.shotFiredWhizzedBy;
const answer=(task:number):DecisionChoice=>({task,chances:[0,0,0,100],onFoot:true,inVehicle:false});

function scenario(){
 const sim=new Simulation();
 sim.player.position={x:0,y:0,z:0};
 onTestFinished(()=>sim.dispose());
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(100,1,0));
 const law={level:0,native:{maxCopsInPursuit:1,backOff:false}};
 const people=new WorldPedestrians(sim,new Scene(),'',()=>undefined,law as WantedSystem);
 const listener=(x:number,z=5,extra:Partial<Pedestrian>={})=>{
  const p={id:people['people'].length+1,decisionMaker:2,pedType:'CIVMALE',health:100,down:0,retaliate:0,flee:0,
   actor:{player:{position:{x,y:0,z},heading:0,crouched:false}},view:{},...extra} as Pedestrian;
  people['people'].push(p);return p;
 };
 const decisions=new Map<number,DecisionChoice[]>();
 people.scriptDecisionMaker=()=>decisions;
 const heard=vi.fn();people.onGunShot=heard;
 const post=()=>people.mountedGunShot(muzzle,end,body);
 const fire=()=>{post();people.flushSoundEvents();};
 return {sim,body,law,people,listener,decisions,heard,post,fire};
}

test('hearing samples the current car at dispatch while the ray keeps its original coordinates',()=>{
 const {body,listener,people,heard,post}=scenario();
 const boundary=listener(165,0),behind=listener(75,0),outside=listener(74.99,0),byCJ=listener(0,1);
 const farAlong=listener(225,1.999),edge=listener(225,2),dead=listener(110,1,{health:0});
 post();expect(heard).not.toHaveBeenCalled();expect(farAlong.highestEvent).toBeUndefined();
 body.setTranslation({x:120,y:1,z:0},true);
 people.flushSoundEvents();people.flushSoundEvents();
 expect(heard).toHaveBeenCalledOnce();
 const shot=heard.mock.calls[0][0];
 expect(shot.sourceBody).toBe(body);
 expect(shot).toMatchObject({muzzle,origin:{x:120,y:1,z:0},sourceVehicle:true,byPlayer:false,silent:false});
 expect([boundary,behind,outside,byCJ,farAlong,edge,dead].map(p=>p.highestEvent?.type)).toEqual([49,15,undefined,undefined,49,undefined,undefined]);
 expect(farAlong.eventDuck).toBeUndefined();
});

test('mission range override and pursuing cop exclusions affect only hearing, even for recruits',()=>{
 const {law,people,listener,fire}=scenario();
 law.level=2;people.gunshotSenseRangeForRiot2=()=>10;
 const actors=[listener(100,10,{follow:true,mission:true}),listener(100,11,{mission:true,ranges:{sense:30}}),
  listener(100,11),listener(100,3,{officer:true,pedType:'COP'}),listener(110,1,{officer:true,pedType:'COP'}),listener(110,1,{attackWave:true}),
  listener(100,3,{mission:true,scriptPedType:6,officer:false}),listener(110,1,{mission:true,scriptPedType:6,officer:false})];
 fire();
 expect(actors.map(p=>p.highestEvent?.type)).toEqual([15,undefined,15,undefined,49,49,undefined,49]);
 expect(people['pursuers'].size).toBe(0);
 law.native.backOff=true;fire();expect(actors[3].highestEvent?.type).toBe(15);expect(actors[6].highestEvent?.type).toBe(15);
});

test('deletion cancels hearing without erasing the passing ray, while a transfer drops both',()=>{
 const {sim,body,people,listener,heard,post}=scenario();
 const near=listener(100),onLine=listener(110,0);
 post();people.soundEvents.clear();people.flushSoundEvents();
 expect(onLine.highestEvent).toBeUndefined();expect(near.highestEvent).toBeUndefined();
 post();sim.world.removeRigidBody(body);people.flushSoundEvents();
 expect(onLine.highestEvent?.type).toBe(49);expect(near.highestEvent).toBeUndefined();
 expect(heard).not.toHaveBeenCalled();
});

test('the script records a whizz while event 15 drives a neutral, vehicle-tracking flee',()=>{
 const {people,body,listener,decisions,fire,sim}=scenario();
 decisions.set(hearing,[answer(TASK.smartFleeEntity)]);
 const p=listener(110,1,{mission:true});fire();
 expect(p.highestEvent?.type).toBe(49);
 expect(p.event?.type).toBe(15);expect(p.event?.source).toBeUndefined();
 expect(people['currentEventPosition'](p.event)?.()).toMatchObject({x:100,y:1,z:0});
 expect(p.fleeFrom).toEqual({x:100,z:0});expect(p.flee).toBe(1000);
 const flee=p.fleePlayer!,tracked=flee.tracked!;
 expect(flee.safe).toBe(60);expect(flee.check).toBe(1);
 body.setTranslation({x:101,y:1,z:0},true);people['stepTrackedFlee'](p,flee,tracked,1);
 expect(p.fleeFrom?.x).toBe(100);
 body.setTranslation({x:102,y:1,z:-4},true);people['stepTrackedFlee'](p,flee,tracked,.01);
 expect(p.fleeFrom).toEqual({x:102,z:-4});
 people.clearMissionEvents();expect(p.highestEvent).toBeUndefined();
 sim.world.removeRigidBody(body);people['stepTrackedFlee'](p,flee,tracked,.1);
 expect(p.flee).toBe(0);expect(p.event?.vehicleSource?.()).toBeUndefined();
});

test('a script whizz response wins over hearing, and incoming damage keeps priority',()=>{
 const {listener,decisions,fire,people}=scenario();
 decisions.set(hearing,[answer(TASK.smartFleeEntity)]);decisions.set(whizz,[answer(TASK.duckWhileShotsWhizzing)]);
 const p=listener(111,1),hurt=listener(115,1);
 hurt.event={type:EVENT.damage};hurt.retaliate=1;people.noteEvent(hurt,EVENT.damage);
 fire();
 expect(p.highestEvent?.type).toBe(49);expect(p.eventDuck?.owner.type).toBe(49);
 expect(p.eventDuck?.whizzMs).toBe(1000);expect(p.flee).toBe(0);
 expect(hurt.highestEvent?.type).toBe(EVENT.damage);expect(hurt.eventDuck).toBeUndefined();
});

test('only CJ can replace an active mounted gunshot with a second event of the same kind',()=>{
 const {listener,decisions,fire,people,sim}=scenario();
 const p=listener(106,4);
 decisions.set(hearing,[{...answer(TASK.duck),chances:[0,0,100,100]}]);
 fire();const first=p.eventDuck;expect(first?.owner.vehicleSource).toBeDefined();
 fire();expect(p.eventDuck).toBe(first);
 sim.player.position.x=100;
 people.gunShot(muzzle,false);expect(p.eventDuck).not.toBe(first);
 expect(p.eventDuck?.owner.vehicleSource).toBeUndefined();
 const player=p.eventDuck;fire();expect(p.eventDuck).toBe(player);
});

test.each([TASK.killPedOnFoot,TASK.killPedOnFootStealth,TASK.killCriminal,TASK.informGroup])(
 'task %s cannot turn a vehicle into a pedestrian target or direct a party against CJ',task=>{
  const {listener,decisions,fire}=scenario();
  const p=listener(99);
  p.party={members:[p]} as Pedestrian['party'];
  decisions.set(hearing,[answer(task)]);
  fire();expect(p.highestEvent?.type).toBe(15);expect(p.retaliate).toBe(0);expect(p.flee).toBe(0);
  expect(p.event).toBeUndefined();expect(p.party?.response).toBeUndefined();
 });

test.each([TASK.lookAt,TASK.turnToFaceEntity])('task %s follows the vehicle, even when the player is remote',task=>{
 const {listener,decisions,fire,body,sim}=scenario();
 const p=listener(99);
 decisions.set(hearing,[answer(task)]);
 fire();
 const target=task===TASK.lookAt?p.trackedLook?.position:p.turnToFace?.vehicleSource;
 expect(target?.()?.x).toBe(100);
 body.setTranslation({x:105,y:5,z:-6},true);expect(target?.()).toMatchObject({x:105,y:5,z:-6});
 sim.world.removeRigidBody(body);expect(target?.()).toBeUndefined();
});

test('a default mission standstill allows turning toward the car and an explicit order stops the turn',()=>{
 const {people,listener,decisions,fire}=scenario();
 const p=listener(95,0,{mission:true,headingChange:7.5,order:{kind:'standStill',remaining:Infinity,isDefault:true}});
 decisions.set(hearing,[answer(TASK.turnToFaceEntity)]);
 fire();
 expect(people['stepTurnToFace'](p,1/30)).toBe(true);
 expect(p.actor.player.heading).toBeGreaterThan(0);
 p.order={kind:'standStill',remaining:2};
 expect(people['stepTurnToFace'](p,1/30)).toBe(false);
 expect(p.turnToFace).toBeUndefined();
});

test('hearing excludes passengers with a driver, whizzing still considers the passenger',()=>{
 const shot:MountedGunSignal={type:hearing,origin:{x:0,y:0,z:1}};
 const line:MountedGunSignal={type:whizz,start:shot.origin,end:{x:20,y:0,z:1}};
 const seat={x:10,y:1,z:1};
 expect(hearsMountedGun(shot,seat,true,-1,15,true)).toBe(false);
 expect(hearsMountedGun(shot,seat,true,-1,15,false)).toBe(true);
 expect(hearsMountedGun(line,seat,true,-1,15,true,true)).toBe(true);
});

test('ordinary fire shares the hearing and whizz limit in both directions with vehicle fire',()=>{
 const {people,post,listener,heard,sim}=scenario();
 const p=listener(110,1);
 for(let i=0;i<15;i++)people.gunShot(muzzle,true);
 post();people.flushSoundEvents();
 expect(p.highestEvent?.type).toBe(hearing);
 expect(heard).toHaveBeenCalledTimes(16);
 expect(heard.mock.lastCall?.[0].sourceVehicle).toBe(true);
 people.clearMissionEvents();heard.mockClear();
 sim.player.position.x=100;
 for(let i=0;i<7;i++)post();
 people.gunShot(muzzle,false);
 people.gunShot(muzzle,false,undefined,end);
 people.gunShot(muzzle,false,undefined,end);
 expect(p.highestEvent?.type).toBe(hearing);
 expect(heard).toHaveBeenCalledTimes(2);
 people.flushSoundEvents();
 expect(p.highestEvent?.type).toBe(whizz);
 expect(heard).toHaveBeenCalledTimes(9);
});

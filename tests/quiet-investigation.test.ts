import {expect,test} from 'vitest';
import {GlobalSoundEvents} from '../src/ped/globalSoundEvents';
import {globalSoundLevel} from '../src/ped/nativeSoundEvents';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';
import {EVENT,RELATIONSHIP} from '../src/ped/nativeDecisionMaker';
import {missionDecisionTemplate} from '../src/ped/missionDecisions';

function scene(heading=0){
 const player={position:{x:0,y:0,z:0},heading,crouched:false};
 const p={actor:{player},view:{},decisionMaker:2,health:100,down:0,runSpeed:3,walkSpeed:1,headingChange:7.5,retaliate:0,flee:0} as Pedestrian;
 const emitter={actor:{player:{position:{x:0,y:0,z:8}}},health:100} as Pedestrian;
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player:emitter.actor.player},clock:0,people:[p],damageRandom:{next:()=>0},
  relationshipTo:()=>RELATIONSHIP.threat,scriptDecisionMaker:()=>missionDecisionTemplate('m_steal.ped'),
 }) as WorldPedestrians;
 const report=(forward:number,right=0,up=0,level=55,source:unknown='player')=>{
  p.highestEvent=undefined;
  world.hearSoundQuiet({source,level,position:{x:right,y:-forward,z:up+1}});
  return p.highestEvent;
 };
 const tick=(dt=.01)=>world['stepDisturbance'](p,dt);
 return {world,player,p,report,tick,emitter};
}

test.each([
 [0,.5,0,0,true],[0,1,6,0,false],[0,1,0,2,false],[0,-.2,0,0,false],
 [0,1,1.0001,0,true],[0,1,1.001,0,false],[Math.PI/2,0,.5,0,true],
 [Math.PI/2,0,0,0,true],[0,0,0,0,false],[Math.PI/2,0,0,1,false],
] as const)('quiet response facing %s with displacement %s,%s,%s', (heading,forward,right,up,duck)=>{
 const {p,player,report,tick}=scene(heading);
 report(forward,right,up);
 expect(p.highestEvent?.type).toBe(EVENT.soundQuiet);
 expect(p.disturbance?.duckUntil).toBe(duck?5:0);
 if(!duck)expect(p.trackedLook?.position()).toEqual({x:right,y:1+up,z:forward});
 tick();expect(player.crouched).toBe(duck);
});

test('a louder sample retargets a seeking guard, a small change stays filtered',()=>{
 const {world,p,player,report,tick}=scene();
 report(4);tick();expect(p.disturbance?.phase).toBe('seek');
 const old=p.disturbance;
 report(3);expect(p.highestEvent).toBeUndefined();expect(p.disturbance).toBe(old);
 report(2);expect(p.disturbance?.target.z).toBe(2);expect(p.disturbance?.phase).toBe('face');
 tick();
 report(0,1);expect(p.disturbance?.target.x).toBe(1);
 expect(p.trackedLook?.position()).toEqual({x:1,y:1,z:0});
 world['clock']=5.1;tick();expect(player.crouched).toBe(false);
});

test('one sweep selects the last audible quiet response per guard before starting any turn or duck',()=>{
 const {world,p}=scene(),other=scene().p;
 other.actor.player.position.z=8;
 world['people'].push(other);
 // At 45 dB the first sound reaches both listeners and the second only the first.
 // Equal levels at the origin should not trip the repeat filter within this batch.
 const post=(x:number,forward:number)=>world.soundEvents.postQuiet({source:'player',level:45,position:{x,y:-forward,z:1}});
 post(0,4);post(4,0);post(40,0);
 world.flushSoundEvents();
 expect(p.disturbance?.target).toEqual({x:4,y:1,z:0});
 expect(p.disturbance?.duckUntil).toBe(0);
 expect(p.trackedLook?.position()).toEqual(p.disturbance?.target);
 expect(other.disturbance?.target).toEqual({x:0,y:1,z:4});
 post(0,1);world.flushSoundEvents();
 expect(p.disturbance?.target.x).toBe(4); // already turning from the preceding sweep
});

test('the same source can be heard again after two seconds and a metre of travel',()=>{
 const {world,p,report,tick}=scene();
 report(3);tick();
 world['clock']=1.999;report(4);expect(p.highestEvent).toBeUndefined();
 world['clock']=2;report(3.999);expect(p.highestEvent).toBeUndefined();
 report(4);expect(p.disturbance?.target.z).toBe(4);
});

test('a different source can redirect a search but cannot replace damage',()=>{
 const {world,p,emitter,report,tick}=scene();
 report(3);tick();
 world['people'].push(emitter);emitter.health=0;
 report(-3,0,0,55,emitter);expect(p.disturbance?.target.z).toBe(-3);
 expect(p.event?.source).toBe(emitter);
 p.event={type:EVENT.damage};p.retaliate=1;
 report(1);expect(p.event?.type).toBe(EVENT.damage);
});

test.each([false,true])('only deletion clears a pending NPC sound reference (boarding = %s)',boarding=>{
 const {world,p,emitter}=scene();
 Object.assign(world,{newStreetPeds:new Set(),bodyHandles:new Set(),playerPedScanner:{forget(){}}});
 Object.assign(world['sim'],{world:{removeCharacterController(){},removeRigidBody(){}}});
 Object.assign(emitter,{id:2,body:{handle:7},view:{dispose(){}}});
 world['people'].push(emitter);
 const group=world.soundEvents,position={x:0,y:-8,z:1};
 world['npcStrikeSound'](emitter);
 if(boarding)expect(world.boardOfficer(emitter.id,()=>{})).toBe(true);
 else expect(world.removeScripted(emitter)).toBe(true);
 // 0855 can still sample the captured location. The event occupies its
 // slot through the sweep, even if there is no longer an actor to hear.
 expect(globalSoundLevel(group.events,undefined,position)).toBe(Math.fround(54.99));
 expect(globalSoundLevel(group.events,emitter,position)).toBe(boarding?Math.fround(54.99):0);
 for(let i=0;i<16;i++)group.postQuiet({source:'player',position:{x:100,y:0,z:0},level:40});
 expect(group.events.filter(e=>e.source==='player')).toHaveLength(15);
 world.flushSoundEvents();
 expect(p.highestEvent?.type).toBe(boarding?EVENT.soundQuiet:undefined);
 expect(group.events).toHaveLength(0);
});

test('a deleted source leaves the guard walking to within half a metre of the recorded sound',()=>{
 const {world,p,emitter,report,tick,player}=scene();
 world['people'].push(emitter);emitter.health=0;
 report(5,0,0,55,emitter);
 world['people'].pop();tick();
 player.position.z=4;
 expect(tick()).toMatchObject({speed:1,z:1});
 player.position.z=4.5;world['playRoadCross']=()=>1;
 tick();expect(p.disturbance?.phase).toBe('cross');
});

test('losing a source during a turn leaves the heading intact before the search',()=>{
 const {world,p,player,report,tick,emitter}=scene(.8);
 world['people'].push(emitter);emitter.health=0;
 report(-2,3,0,55,emitter);
 world['people'].pop();tick();
 expect(player.heading).toBe(.8);
 expect(p.disturbance?.phase).toBe('seek');
 expect(tick()).toEqual({x:3,z:-2,speed:1});
});

test('queued sounds use their posting clock across uint32 wrap and the first turn retains priority',()=>{
 const {world,p,tick}=scene();
 let time=0xfffffff0;
 const queue=new GlobalSoundEvents(()=>time);
 const post=(y:number,level=55)=>{
  queue.postQuiet({source:'player',level,position:{x:0,y:-y,z:1}});
  queue.drain(()=>{},event=>world.hearSoundQuiet(event));
 };
 post(3);post(1,60);expect(p.disturbance?.target.z).toBe(3);
 tick();time=1983;post(4);expect(p.disturbance?.target.z).toBe(3);
 time=1984;post(4);expect(p.disturbance?.target.z).toBe(4);
});

test('a guard hearing a door faces the boarded passenger but seeks the original sound',()=>{
 const {world,p,tick}=scene(),walker={},where={x:0,y:-2,z:1};
 const passenger={pedType:'CIVMALE',origin:()=>where};
 let who:unknown;
 Object.assign(world,{relationshipTo:(_:unknown,source:unknown)=>{who=source;return RELATIONSHIP.threat;}});
 world.soundEvents.postQuiet({source:walker,level:60,position:{x:0,y:-4,z:1},actor:passenger});
 world.flushSoundEvents();
 expect(who).toBe(passenger);
 expect(p.disturbance?.target).toEqual({x:0,y:1,z:4});
 where.x=2;
 expect(p.disturbance?.source()).toEqual({x:2,y:1,z:2});
 tick();
 expect(p.actor.player.heading).toBeGreaterThan(0);
 expect(p.disturbance?.target.z).toBe(4);
});

import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {EVENT,readDecisionMaker} from '../src/ped/nativeDecisionMaker';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

const dm=readDecisionMaker(readFileSync('public/play/world/files/data/decision/allowed/R_Norm.ped','utf8'));
function scene(){
 const ped=(z:number,sexiness=60)=>({
  health:100,down:0,mission:false,scriptPedType:5,sexiness,
  actor:{player:{position:{x:0,y:0,z},heading:0}},
  view:{inVehiclePose:false,headPosition:()=>({x:0,y:1.6,z})},
 });
 const observer=Object.assign(ped(0,20),{scriptPedType:4,pedScanner:{entities:[] as unknown[]}});
 const candidate=ped(4);observer.pedScanner.entities=[candidate];
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[observer,candidate],clock:0,canSpawn:()=>false,hangoutRandom:()=>0,wanderSightClear:()=>true,scriptDecisionMaker:()=>dm,
 });
 const scan=(ms:number)=>{crowd.clock=ms/1000;crowd.scanForSexyPed(observer,observer.sexiness);};
 scan(0);
 return {crowd,ped,observer,candidate,scan};
}

test('event 20 selects the nearest visible candidate ahead and follows the head for two seconds',()=>{
 const {crowd,ped,observer,candidate,scan}=scene();
 const behind=ped(-1),equal=ped(1,20),blocked=ped(2),otherType=ped(3),inCar=ped(1);
 otherType.scriptPedType=26;inCar.view.inVehiclePose=true;
 observer.pedScanner.entities=['player',undefined,behind,equal,inCar,blocked,otherType,ped(6),candidate];
 crowd.wanderSightClear=(_:unknown,to:{z:number})=>to.z!==2;
 scan(499);
 expect(observer).not.toHaveProperty('highestEvent');
 scan(500);
 expect(observer).toMatchObject({highestEvent:{type:EVENT.sexyPed,priority:4},look:{endTime:2500,blendMs:500}});
 expect((observer as any).lookTarget).toBe(candidate);
 const look=(observer as any).trackedLook;
 expect(look.position()).toEqual(candidate.view.headPosition());
 crowd.people.pop();
 expect(look.position()).toBeUndefined();
 expect(crowd.isRespondingToEvent(observer,20)).toBe(false);
});

test('misses retry after 500 ms, a successful scan waits three seconds and rejects a repeated look at the same target',()=>{
 const {observer,candidate,scan}=scene();
 candidate.actor.player.position.z=100;scan(500);
 candidate.actor.player.position.z=4;scan(999);
 expect(observer).not.toHaveProperty('highestEvent');
 scan(1000);expect(observer).toHaveProperty('highestEvent.type',20);
 Reflect.deleteProperty(observer,'highestEvent');
 scan(3999);scan(4000);expect(observer).not.toHaveProperty('highestEvent');
 Reflect.deleteProperty(observer,'look');
 scan(6999);expect(observer).not.toHaveProperty('highestEvent');
 scan(7000);expect(observer).toHaveProperty('highestEvent.type',20);
});

test('street occupants skip the scan and a mission-created observer can use a vehicle row',()=>{
 const {observer,scan}=scene();
 observer.view.inVehiclePose=true;scan(500);
 expect(observer).not.toHaveProperty('highestEvent');
 observer.mission=true;scan(1000);
 expect(observer).toMatchObject({highestEvent:{type:20},look:{endTime:3000}});
});

test('receipt is independent of camera visibility and of the decision row',()=>{
 for(const reason of ['offscreen','far','cleared']){
  const {crowd,observer,scan}=scene();
  if(reason==='offscreen')crowd.canSpawn=()=>true;
  if(reason==='far')crowd.lookAtCamera=()=>({x:21,y:0,z:0});
  if(reason==='cleared')crowd.scriptDecisionMaker=()=>new Map();
  scan(500);
  expect(observer).toHaveProperty('highestEvent.type',20);
  expect(observer).not.toHaveProperty('look');
 }
});

test('task 1212 independently approaches for 10 to 30 seconds and stops when time expires',()=>{
 const {crowd,observer,candidate,scan}=scene();
 Object.assign(observer,{runSpeed:4,headingChange:10});
 crowd.hangoutRandom=()=>.99;crowd.canSpawn=()=>true;
 candidate.actor.player.position.z=7;
 crowd.seekStep=(_:unknown,point:{z:number})=>({dx:0,dz:point.z});
 scan(500);
 expect(crowd.isRespondingToEvent(observer,20)).toBe(true);
 expect(observer).not.toHaveProperty('look');
 expect(observer).toMatchObject({event:{hassle:{radius:4.98,until:30300}}});
 expect(crowd.stepHassle(observer,1/30)).toEqual({dx:0,dz:7,speed:4});
 candidate.actor.player.position.z=4;
 expect(crowd.stepHassle(observer,1)).toEqual({dx:0,dz:0,speed:0});
 crowd.hangoutRandom=()=>.5;
 crowd.stepHassle(observer,1/30);
 expect(observer).toMatchObject({event:{hassle:{radius:4}}});
 crowd.clock=30.3;
 expect(crowd.stepHassle(observer,1/30)).toBeUndefined();
 expect(crowd.isRespondingToEvent(observer,20)).toBe(false);
});

test('an active script task, seat or threat prevents the approach without blocking the glance',()=>{
 for(const setting of [{order:{kind:'standStill'}},{event:{type:9},retaliate:1},{mission:true,view:{inVehiclePose:true}}]){
  const {crowd,observer,scan}=scene();Object.assign(observer,setting);
  crowd.hangoutRandom=()=>.99;scan(500);
  expect(observer).toHaveProperty('look');
  expect(crowd.isRespondingToEvent(observer,20)).toBe(false);
 }
});

test('a new order or a removed target ends the approach',()=>{
 for(const order of [true,false]){
  const {crowd,observer,scan}=scene();crowd.hangoutRandom=()=>.99;scan(500);
  expect(crowd.isRespondingToEvent(observer,20)).toBe(true);
  if(order)Object.assign(observer,{order:{kind:'standStill'}});
  else crowd.people.pop();
  expect(crowd.stepHassle(observer,1/30)).toBeUndefined();
  expect(crowd.isRespondingToEvent(observer,20)).toBe(false);
 }
});

test('a temporary dodge suspends the approach and a stronger alert replaces it',()=>{
 const {crowd,observer,scan}=scene();crowd.hangoutRandom=()=>.99;scan(500);
 const a=observer as any;
 a.event={type:EVENT.potentialGetRunOver,stored:a.event};a.evade={};
 expect(crowd.isRespondingToEvent(a,20)).toBe(true);
 expect(crowd.stepHassle(a,1/30)).toBeUndefined();
 a.evade=undefined;
 expect(crowd.currentResponse(a).type).toBe(20);
 expect(crowd.takesPriority(a,EVENT.shotFired)).toBe(true);
 crowd.replaceResponse(a,{type:EVENT.shotFired});a.flee=2;
 expect(crowd.isRespondingToEvent(a,20)).toBe(false);
 expect(crowd.stepHassle(a,1/30)).toBeUndefined();
 expect(crowd.isRespondingToEvent(a,EVENT.shotFired)).toBe(true);
});

import {expect,test} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {missionDecisionTemplate} from '../src/ped/missionDecisions';
import {EVENT,TASK} from '../src/ped/nativeDecisionMaker';

const ped=(x:number,y:number,z:number,heading:number,extra:object={})=>({actor:{player:{position:{x,y,z},heading}},health:100,down:0,decisionMaker:2,...extra} as any);
const event=(dead:any,people:any[],task?:number)=>
 Object.assign(Object.create(WorldPedestrians.prototype),{people,
  scriptDecisionMaker:()=>task===undefined?undefined:new Map([[EVENT.deadPed,[{task,chances:[100,100,100,100],onFoot:true,inVehicle:false}]]]),
  relationshipTo:()=>3,deadPedRandom:()=>.5,takesPriority:(o:any)=>!o.busy,playerView:()=>undefined}).deadPedEvent(dead);

test('CEventDeadPed reaches a ped within 8 units in 3D with the body ahead, cops too, but not a body under water',()=>{
 const body=ped(0,0,0,0),level=ped(0,0,-5,0),above=ped(0,7,-5,0),cop=ped(0,0,5,Math.PI,{officer:true});
 event(body,[body,level,above,cop]);
 expect(level.investigate?.phase).toBe('stand');
 // √(49+25) > 8: a ped on a ledge above never sees it, though 5 away across the ground.
 expect(above.investigate).toBeUndefined();
 // A cop hears the event; without a script decision maker the Cop one answers nothing.
 expect(cop.investigate?.phase).toBe('stand');
 const plainCop=ped(0,0,5,Math.PI,{officer:true,decisionMaker:1});
 event(body,[body,plainCop]);
 expect(plainCop.investigate).toBeUndefined();
 const drowned=ped(0,0,0,0,{drowned:true}),near=ped(0,0,-3,0);
 event(drowned,[drowned,near]);
 expect(near.investigate).toBeUndefined();
});

test('a ped answering a stronger event than CEventDeadPed (priority 15) ignores the body',()=>{
 const body=ped(0,0,0,0),fighting=ped(0,0,-5,0,{busy:true}),idle=ped(1,0,-5,0);
 event(body,[body,fighting,idle]);
 expect(fighting.investigate).toBeUndefined();expect(idle.investigate).toBeDefined();
});

test('a witness already looking at the body does not start another response',()=>{
 const body=ped(0,0,0,0),looking=ped(0,0,-5,0,{look:{},lookTarget:body}),idle=ped(1,0,-5,0);
 event(body,[body,looking,idle]);
 expect(looking.investigate).toBeUndefined();
 expect(idle.investigate).toBeDefined();
});

test('a decision maker can choose a timed standalone duck rather than investigate or flee',()=>{
 const body=ped(0,0,0,0),witness=ped(0,0,-5,0);
 event(body,[body,witness],TASK.duckForever);
 expect(witness).toMatchObject({duckTimer:65.535,actor:{player:{crouched:true}}});
 expect(witness.investigate).toBeUndefined();
});

test('the player only starts a corpse glance when nearby, facing it and free to look',()=>{
 const body=ped(0,0,0,0,{health:0});
 const player={position:{x:0,y:0,z:0},heading:0,health:100};
 const view={aimLooking:false};
 let blocked=false;
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people:[body],sim:{player},clock:0,playerView:()=>view,playerCorpseLookBlocked:()=>blocked});
 player.position.z=-.75;crowd.deadPedEvent(body);
 expect(crowd.playerLookTarget).toBeUndefined();
 player.position.z=.74;crowd.deadPedEvent(body);
 expect(crowd.playerLookTarget).toBeUndefined();
 player.position.z=-.74;blocked=true;crowd.deadPedEvent(body);
 expect(crowd.playerLookTarget).toBeUndefined();
 blocked=false;view.aimLooking=true;crowd.deadPedEvent(body);
 expect(crowd.playerLookTarget).toBeUndefined();
 view.aimLooking=false;crowd.playerLookAtPoint({x:2,y:0,z:3},1);crowd.deadPedEvent(body);
 expect(crowd.playerLookTarget).toBeUndefined();
 crowd.clearPlayerLookAt();crowd.deadPedEvent(body);
 expect(crowd.playerLookTarget).toBe(body);
});

test('a gang witness tracks a fallen neutral for two seconds without starting a primary response',()=>{
 const head={x:0,y:.3,z:0};
 const body=ped(0,0,0,0,{health:0,view:{headPosition:()=>head}});
 const gang=ped(0,0,-4,0,{decisionMaker:0}),busy=ped(0,0,-5,0,{decisionMaker:0,look:{endTime:9000}});
 const seated=ped(0,0,-6,0,{decisionMaker:0,view:{inVehiclePose:true}});
 const passenger=ped(0,0,-3,0,{view:{inVehiclePose:true}});
 const people=[body,gang,busy,seated,passenger];
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people,clock:3,relationshipTo:()=>3,deadPedRandom:()=>.1,playerView:()=>undefined});
 crowd.deadPedEvent(body);
 expect(gang.look?.endTime).toBe(5000);
 expect(gang.trackedLook.position()).toBe(head);
 expect(gang.highestEvent).toEqual({type:11,priority:15});
 expect(gang.event).toBeUndefined();
 expect(gang.investigate).toBeUndefined();
 expect(busy.look.endTime).toBe(9000);
 expect(seated.look).toBeUndefined();
 expect(passenger.investigate).toBeUndefined();
 people.shift();
 expect(gang.trackedLook.position()).toBeUndefined();
});

test('an empty script table records a visible body without inheriting a gang glance',()=>{
 const body=ped(0,0,0,0,{health:0}),guard=ped(0,0,-4,0,{decisionMaker:0});
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people:[body,guard],relationshipTo:()=>3,scriptDecisionMaker:()=>new Map(),playerView:()=>undefined});
 crowd.deadPedEvent(body);
 expect(guard.highestEvent?.type).toBe(11);
 expect(guard.look).toBeUndefined();
 expect(guard.event).toBeUndefined();
});

// VCRASH1 +1466/+1580 uses type MISSION1 for both the target and his guards.
// The target's normal mission table has a 4% investigation chance for a friend.
test('a mission witness can investigate a fallen peer even without an explicit respect row',()=>{
 const body=ped(0,0,0,0,{health:0,scriptPedType:24,pedType:'COP'});
 const peer=ped(0,0,-3,0,{scriptPedType:24,pedType:'CIVMALE'});
 const other=ped(1,0,-3,0,{scriptPedType:25,pedType:'COP'});
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people:[body,peer,other],playerView:()=>undefined,
  scriptDecisionMaker:()=>missionDecisionTemplate('m_norm.ped'),deadPedRandom:()=>.02});
 crowd.deadPedEvent(body);
 expect(peer.investigate?.body).toBe(body);
 expect(other.highestEvent?.type).toBe(EVENT.deadPed);
 expect(other.investigate).toBeUndefined();
});

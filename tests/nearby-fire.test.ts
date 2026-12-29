import {expect,test,vi} from 'vitest';
import {fireAvoidanceRadius,fireDetour} from '../src/ped/nativeWalkRoundFire';
import {NativeFire} from '../src/combat/nativeFire';
import {EVENT,TASK} from '../src/ped/nativeDecisionMaker';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

function fire(x:number,z=0){
 return Object.assign(new NativeFire(),{active:true,script:true,position:{x,y:0,z}});
}
function scene(...fires:NativeFire[]){
 const ped:any={health:100,walkSpeed:1,runSpeed:4,actor:{player:{position:{x:0,y:0,z:0}}}};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  clock:0,nextFireScan:0,fires,people:[ped],decide:vi.fn(()=>TASK.extinguishFires),
  nativeOrigin:()=>({x:0,y:0,z:0}),
 });
 const scan=(time:number)=>{crowd.clock=time;crowd.scanNearbyFires();};
 return {ped,crowd,scan,step:(dt:number)=>crowd.stepExtinguish(ped,dt)};
}

test('a nearby fire enters the script history before a response is selected',()=>{
 const {crowd,ped,scan}=scene(fire(3));
 crowd.decide.mockReturnValue(TASK.none);
 scan(0);
 expect(ped.highestEvent).toEqual({type:59,priority:17});
 expect(crowd.isRespondingToEvent(ped,EVENT.fireNearby)).toBe(false);
 scan(.099);expect(crowd.decide).toHaveBeenCalledTimes(1);
 scan(.1);expect(crowd.decide).toHaveBeenCalledTimes(2);
});

test('nearest in XY wins before the strict height and 3D scanner limits',()=>{
 const upstairs=fire(1,2),near=fire(3),onPed=fire(.5);
 onPed.target={kind:'ped',key:1};
 const {ped,scan}=scene(onPed,upstairs,near);
 scan(0);expect(ped.highestEvent).toBeUndefined();
 upstairs.active=false;
 near.position.x=20;scan(.2);expect(ped.highestEvent).toBeUndefined();
 near.position.x=19.99;near.position.z=1;scan(.4);expect(ped.highestEvent).toBeUndefined();
 near.position.z=0;scan(.6);expect(ped.highestEvent).toEqual({type:59,priority:17});
});

test('an unarmed responder approaches, waits two seconds and only puts out the same fire',()=>{
 const first=fire(4),second=fire(6),{crowd,ped,step,scan}=scene(first,second);
 scan(0);
 expect(step(.01)).toMatchObject({x:4,speed:4});
 first.position.x=1.5;
 expect(step(1)).toMatchObject({speed:0});
 expect(first.active).toBe(true);
 second.position.x=1;
 expect(step(1)).toMatchObject({speed:0});
 expect(crowd.isRespondingToEvent(ped,59)).toBe(true);
 expect(first.active&&second.active).toBe(true);
 step(1);expect(first.active).toBe(true);expect(second.active).toBe(false);
 expect(crowd.isRespondingToEvent(ped,59)).toBe(false);
});

test('a lost target ends the response without extinguishing a distant fire',()=>{
 const target=fire(1),{crowd,ped,step,scan}=scene(target);
 scan(0);step(1);target.position.x=21;step(1);
 expect(target.active).toBe(true);expect(crowd.isRespondingToEvent(ped,59)).toBe(false);
});

test('potential fire uses the short range, strength and the finite go-to segment',()=>{
 const hazard=fire(4),{crowd,ped,scan}=scene(hazard);
 crowd.decide.mockReturnValue(TASK.none);
 ped.order={kind:'goToPoint',moveState:4,x:8,z:0};
 scan(0);expect(ped.highestEvent.type).toBe(59);
 hazard.position.x=3.9;hazard.position.y=1.1;
 scan(.2);expect(ped.highestEvent.type).toBe(59);
 hazard.position.x=3;hazard.strength=.99;
 scan(.4);expect(ped.highestEvent.type).toBe(59);
 hazard.strength=1;
 scan(.6);expect(ped.highestEvent).toEqual({type:46,priority:31});
 expect(ped.walkRoundFire).toBeUndefined();
 expect([.99,1,1.99,2].map(fireAvoidanceRadius)).toEqual([1.05,1.35,1.35,1.85]);
 const at={x:0,y:0,z:0},to={x:4,y:0,z:0};
 expect(fireDetour(at,to,{x:6,y:0,z:0},1)).toBeUndefined();
 expect(fireDetour(at,to,{x:2,y:0,z:2},1)).toBeUndefined();
 expect(fireDetour(at,to,{x:2,y:.2,z:0},1)).toEqual({x:2,y:-.8});
});

test('a wanderer checks fire against the active node and ignores a parked or replaced leg',()=>{
 const {crowd,ped,scan}=scene(fire(3));
 crowd.decide.mockImplementation((_:unknown,event:number)=>event===46?TASK.walkRoundFire:TASK.none);
 const node={position:[8,-1,0]};
 Object.assign(ped,{target:node,down:0,flee:0,retaliate:0,stagger:0,scratch:0,
  wanderLeg:{kind:'wander',node,target:{x:8,y:8,z:1},moveState:4}});
 scan(0);expect(ped.highestEvent.type).toBe(59);
 ped.wanderLeg.target.y=0;ped.crossing={phase:'stand'};
 scan(.2);expect(ped.highestEvent.type).toBe(59);
 ped.crossing=undefined;ped.target={};
 scan(.4);expect(ped.highestEvent.type).toBe(59);
 ped.target=node;
 scan(.6);expect(ped.highestEvent).toEqual({type:46,priority:31});
 expect(ped.walkRoundFire.order).toBe(ped.wanderLeg);
 expect(ped.walkRoundFire.target).toEqual({x:8,y:-1,z:0});
});

import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {crossesVehicle} from '../src/ped/nativeWalkRoundCar';

const footprint={center:{x:0,z:0},forward:{x:0,z:-1},halfWidth:1,halfLength:2};
function fixture(){
 const center={x:0,y:1,z:0};
 const body={handle:8,translation:()=>center,rotation:()=>({x:0,y:0,z:0,w:1})};
 const car={car:{body},boundRadius:3,nativeBody:{boundsMin:{z:-.5},boundsMax:{z:1}},
  worldPoint:()=>({...center,y:center.y+1})};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  clock:0,sim:{},fixedBetween:()=>false,fixedAcrossWalk:()=>false,
  carFootprint:()=>footprint,decide:vi.fn(()=>508),
 });
 const q={x:-4,y:0,z:0};
 const target={kind:'goToPoint',moveState:4,x:5,z:0};
 const walker:any={mission:true,health:100,vehicleScanner:{entities:[car]},actor:{player:{position:q}},order:target};
 const step=(time:number)=>{crowd.clock=time;return crowd.roundCars(walker,target,[car]);};
 return {q,center,crowd,walker,car,step};
}

test('only the closest vehicle is eligible, at half-second intervals and before contact',()=>{
 const {crowd,walker,car,step}=fixture();
 expect(step(0)).toEqual({x:9,z:0});
 expect(step(.499)).toEqual({x:9,z:0});
 walker.vehicleScanner.entities=[{},car];
 expect(step(.5)).toEqual({x:9,z:0});
 walker.vehicleScanner.entities=[car];
 expect(step(.999)).toEqual({x:9,z:0});
 expect(walker.highestEvent).toBeUndefined();
 crowd.noteEvent(walker,13);
 expect(step(1).z).not.toBe(0);
 expect(walker.highestEvent).toEqual({type:56,priority:29});
 expect(walker.order.carRoute.car).toBe(car);
 crowd.noteEvent(walker,0);
 step(1.5);
 expect(walker.highestEvent).toBeUndefined();
 expect(crowd.decide).toHaveBeenCalledTimes(1);
});

test('a car five metres away or half a metre below the ped origin is rejected',()=>{
 const {q,center,crowd,walker,step}=fixture();
 step(0);
 q.x=-5;step(.5);
 q.x=-4;center.y=-.5;step(1);
 center.y=2;step(1.5);
 expect(crowd.decide).not.toHaveBeenCalled();
 center.y=1.99;
 crowd.noteEvent(walker,9);step(2);
 expect(crowd.decide).toHaveBeenCalledOnce();
 expect(walker.highestEvent).toEqual({type:9,priority:65});
});

test('the vehicle scanner rejects destinations on the same side and glancing routes',()=>{
 const from={x:-4,z:0};
 expect(crossesVehicle(from,{x:4,z:0},footprint)).toBe(true);
 expect(crossesVehicle(from,{x:-.5,z:0},footprint)).toBe(false);
 expect(crossesVehicle({x:-4,z:2.36},{x:4,z:2.36},footprint)).toBe(false);
 expect(crossesVehicle({x:-2,z:1.5},{x:0,z:3.5},footprint)).toBe(false);
});

test('actual contact on a crossing leg reports event 1 once and overrides the earlier warning',()=>{
 const {crowd,walker,step}=fixture();
 crowd.noteEvent(walker,56);
 walker.walkCarContact=8;
 step(0);
 expect(walker.highestEvent).toEqual({type:1,priority:58});
 expect(crowd.decide).not.toHaveBeenCalled();
 crowd.noteEvent(walker,0);step(.1);
 expect(walker.highestEvent).toBeUndefined();
});

test('a contact on the destination side of the vehicle leaves the original task untouched',()=>{
 const {walker,step}=fixture();
 walker.walkCarContact=8;
 walker.order.x=-2;
 expect(step(0)).toEqual({x:2,z:0});
 expect(walker.highestEvent).toBeUndefined();
 expect(walker.order.carRoute).toBeUndefined();
});

test('a wandering pedestrian keeps the car route between scans and drops it when the car moves',()=>{
 const {q,center,car,crowd,walker}=fixture();
 walker.order=undefined;
 const target={x:5,z:0},wander={kind:'wander',moveState:4,node:{},target,carRoute:undefined};
 const step=(time:number)=>{crowd.clock=time;return crowd.roundCarsFrom(q,target,[car],undefined,wander,0,walker);};
 const footprint=vi.spyOn(crowd,'carFootprint');
 expect(step(0)).toEqual({x:9,z:0});
 expect(step(.499)).toEqual({x:9,z:0});
 expect(footprint).not.toHaveBeenCalled();
 const first=step(.5);
 expect(first.z).not.toBe(0);
 expect(wander.carRoute).toMatchObject({car});
 expect(walker.highestEvent).toEqual({type:56,priority:29});
 expect(step(.51)).toEqual(first);
 expect(footprint).toHaveBeenCalledOnce();
 car.car.body.translation=()=>({...center,z:12});
 expect(step(.52)).toEqual({x:9,z:0});
 expect(wander.carRoute).toBeUndefined();
});

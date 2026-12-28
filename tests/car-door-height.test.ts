import {expect,test} from 'vitest';
import {inArea} from '../src/engine/areaCode';
import {WorldPedestrians,type NodeCarRoute} from '../src/simulation/WorldPedestrians';
import type {WorldCar} from '../src/simulation/WorldCar';

// A fallen rider on a platform can end up directly above the parked Greenwood
// on Grove Street. Door approaches do not supply a point order to roundCarsFrom.
const from={x:2489.31,y:30.025,z:1677.015},door={x:2487.82,z:1676.22};
function street(y:number){
 const position={x:2490.9993,y,z:1680.151},rotation={x:0,y:0,z:0,w:1};
 const car={boundRadius:3.4,areaCode:0,car:{body:{translation:()=>position,rotation:()=>rotation}}} as WorldCar&{areaCode:number};
 const crowd=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 Object.assign(crowd,{clock:0,sim:{vehicleInArea:(c:typeof car)=>inArea(c.areaCode,0)},carFootprint:()=>({center:position,forward:{x:0,z:-1},halfWidth:1.17283,halfLength:2.93752}),fixedBetween:()=>false});
 return {crowd,car,position,rotation};
}
function approach(y:number){
 const {crowd,car}=street(y);
 return crowd.roundCarsFrom(from,door,[car]);
}
test('a vehicle on a different floor cannot deflect a rider returning to the bike',()=>{
 for(const y of [13.0623,48])expect(approach(y)).toEqual({x:door.x-from.x,z:door.z-from.z});
});
test('a parked car next to the rider still requires a detour at the same height',()=>{
 const {x,z}=approach(30.6);
 expect(from.x+x).toBeCloseTo(2489.0264,3);
 expect(from.z+z).toBeCloseTo(from.z,3);
});
test('moving a car to an interior removes both its cached detour and its footprint outdoors',()=>{
 const {crowd,car,position,rotation}=street(30.6);
 const corner={x:from.x+1,z:from.z+1};
 const route:NodeCarRoute={car,position,rotation,target:door,points:[corner],at:0,until:10};
 const order={kind:'goToPoint' as const,...door,moveState:4,radius:.5,moveStateRadius:2,remaining:10,targetSides:0,carRoute:route};
 const step=()=>crowd.roundCarsFrom(from,order,[car],undefined,order);
 expect(step()).toEqual({x:1,z:1});
 car.areaCode=5;
 const straight={x:door.x-from.x,z:door.z-from.z};
 expect(step()).toEqual(straight);
 expect(order.carRoute).toBeUndefined();
 expect(step()).toEqual(straight);
 car.areaCode=13;
 expect(step()).not.toEqual(straight);
});

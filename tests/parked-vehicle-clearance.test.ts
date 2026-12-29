import {expect,test} from 'vitest';
import {WorldFleet} from '../src/simulation/WorldFleet';

function occupiedSpot(){
 const body={translation:()=>({x:10,y:0,z:-20}),
  rotation:()=>({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2})};
 const bounds={center:[0,1,0],radius:2,min:[-1,-1,-.5],max:[1,3,.5]};
 const car={assets:{collision:{bounds}},car:{body}};
 const fleet=Object.assign(Object.create(WorldFleet.prototype),{
  sim:{player:{position:{x:100,y:0,z:0}}},cars:[car],bikes:[],boats:[],planes:[],pedCentres:()=>[],
 });
 // Native XY centre (11,20), one metre ahead of the body origin.
 return (x:number,y=20,z=0)=>fleet.blocked([x,y,z],{radius:1,min:[-1,-1,-.5],max:[1,1,.5]});
}

test('a parked car cannot spawn into the front of a turned vehicle with an offset sphere',()=>{
 const blocked=occupiedSpot();
 expect(blocked(13.5)).toBe(true);
 expect(blocked(14)).toBe(false);
 expect(blocked(11,22.5)).toBe(true);
});

test('parking behind an offset sphere or on a separate floor stays clear',()=>{
 const blocked=occupiedSpot();
 expect(blocked(7.5)).toBe(false);
 expect(blocked(11,20,2)).toBe(false);
 expect(blocked(11,20,1.9)).toBe(true);
});

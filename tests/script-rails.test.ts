import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test,vi} from 'vitest';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldTraffic,type ScriptRailDriver} from '../src/simulation/WorldTraffic';
import type {TrafficLink} from '../src/simulation/trafficRoute';
import {parkedCarEntry} from './carEntryFixture';

function road(index:number){
 const node=(id:number)=>({position:[0,id*10,0],address:{area:0,node:id}});
 return {from:node(index),to:node(index+1),navigationAddress:{area:0,node:index},
  navigation:{position:[0,index*10+5],direction:[0,1],width:0,oppositeLanes:0,sameLanes:1}} as TrafficLink;
}

async function fixture(){
 const {car,sim}=await parkedCarEntry(567,1);
 const fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'script-rails:');
 const traffic=new WorldTraffic(sim,fleet,'script-rails:');
 onTestFinished(()=>{traffic.dispose();fleet.dispose();});
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.body.setLinvel({x:0,y:0,z:-5},true);
 car.scriptStatus=2;
 const route:ScriptRailDriver={car,current:road(0),next:road(1),currentLane:0,nextLane:0};
 return {route,traffic,car};
}

test('a linked SIMPLE script car keeps its own curve clock and advances without adopting a traffic driver',async()=>{
 const {route,traffic,car}=await fixture();
 const pick=vi.fn((d:ScriptRailDriver)=>{d.next=road(2);});
 const step=(now:number,hold=false)=>traffic.stepScriptRails(route,now,1/30,5,false,pick,hold);
 const start=route.current,next=route.next;
 step(100);
 expect(car.body.translation().z).toBeCloseTo(0);
 const clock=route.rails!;
 step(clock.enteredMs+clock.spendMs); // Finish the transition onto the first link.
 expect(pick).not.toHaveBeenCalled();
 expect(car.body.translation().z).toBeLessThan(-1);
 step(clock.enteredMs+clock.spendMs);
 expect(pick).toHaveBeenCalledTimes(1);
 expect(route.previous).toBe(start);
 expect(route.current).toBe(next);
 expect(route.next?.navigationAddress.node).toBe(2);
 expect(car.body.linvel().z).toBeLessThan(0);
 expect(traffic.scriptDriverInSeat(car)).toBeUndefined();
 const before=car.body.translation();
 step(clock.enteredMs+33,true);
 expect(car.body.translation()).toEqual(before);
 expect(car.body.linvel()).toMatchObject({x:0,y:0,z:0});
});

test('a node pick that promotes SIMPLE to physics stops placement at that instant',async()=>{
 const {route,traffic,car}=await fixture();
 const step=(now:number)=>traffic.stepScriptRails(route,now,1/30,5,false,d=>{
  d.car.scriptStatus=3;
  d.next=road(2);
 });
 step(0);
 const clock=route.rails!;
 step(clock.spendMs);
 const before=car.body.translation(),velocity=car.body.linvel();
 step(clock.enteredMs+clock.spendMs);
 expect(car.scriptStatus).toBe(3);
 expect(car.body.translation()).toEqual(before);
 expect(car.body.linvel()).toEqual(velocity);
});

import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldTraffic} from '../src/simulation/WorldTraffic';
import {newCarAIJamState} from '../src/vehicle/nativeCarCtrl';
import {parkedCarEntry} from './carEntryFixture';

async function trafficCar(){
 const {car,sim}=await parkedCarEntry(492,.7);
 const fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'aircraft-driver-test:');
 const traffic=new WorldTraffic(sim,fleet,'aircraft-driver-test:');
 onTestFinished(()=>{fleet.cars.delete(car);traffic.dispose();fleet.dispose();});
 fleet.cars.add(car);
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.trafficOrigin=true;car.activeRadius=50;
 car.autopilot={throttle:0,brake:0,steering:0,handbrake:false};
 sim.streamingFocus=()=>({x:80,y:0,z:0});
 sim.collisionLoaded=()=>true;
 const node=(y:number)=>({position:[0,y,0],address:{area:0,node:y}});
 const link=(y:number)=>({from:node(y-20),to:node(y+20),navigationAddress:{area:0,node:y},
  navigation:{position:[0,y],direction:[0,1],width:0,oppositeLanes:0,sameLanes:1}});
 const driver={...newCarAIJamState(0),car,health:100,avoidCars:false,cruiseSpeed:14,current:link(20),next:link(60),
  currentLane:0,nextLane:0,speedCode:0,speedMult:1,distance:0,last:{x:0,z:0},stopped:null};
 (traffic as unknown as {drivers:unknown[]}).drivers.push(driver);
 return {traffic,sim,car,driver,fleet};
}

test('a mission-39 helicopter puts a distant car under physics and it accelerates on its road',async()=>{
 const {traffic,sim,car}=await trafficCar();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,100).setTranslation(0,-.5,0));
 const tick=()=>{
  traffic.beforeStep(1/60);car.beforeStep(1/60,{x:0,y:0},false);
  sim.world.step();car.afterStep();
 };
 tick();
 expect(traffic.isOnRails(car)).toBe(true);
 expect(car.body.isEnabled()).toBe(false);
 traffic.helicopterApproach(car);
 expect(traffic.snapshot().cars[0]).toMatchObject({cruiseSpeed:100,avoidCars:true,rails:null});
 for(let i=0;i<30;i++)tick();
 expect(car.body.isEnabled()).toBe(true);
 expect(traffic.isOnRails(car)).toBe(false);
 expect(car.gasPedal).toBeGreaterThan(0);
 expect(car.body.linvel().z).toBeLessThan(-.5);
 sim.collisionLoaded=()=>false;
 expect(car.inActiveRange()).toBe(false);
});

test('physics traffic switches from a chase to cruise without losing its route',async()=>{
 const {traffic,driver,car}=await trafficCar();
 car.activeRadius=100;
 const next=driver.next;
 Object.assign(driver,{chase:{until:40}});
 traffic.helicopterApproach(car);
 expect(driver).toMatchObject({cruiseSpeed:100,avoidCars:true,chase:undefined,next});
});

test('the pursuit does not pin a car after CJ takes it and gets out',async()=>{
 const {traffic,car}=await trafficCar();
 traffic.helicopterApproach(car);
 expect(car.inActiveRange()).toBe(true);
 car.setPedInAsDriver();
 car.setPedOut({x:2,y:0,z:0});
 expect(car.inActiveRange()).toBe(false);
 expect(car.helicopterPursuit).toBe(false);
});

test.each(['player','mission','gone','dead','removed','leaving'] as const)('a delayed approach skips a %s target',async reason=>{
 const {traffic,car,driver,fleet}=await trafficCar();
 switch(reason){
  case 'player':car.occupied=true;break;
  case 'mission':car.missionCar=true;break;
  case 'gone':traffic.removeScriptDriver(car);break;
  case 'dead':traffic.setScriptDriverHealth(car,0);break;
  case 'removed':fleet.cars.delete(car);break;
  case 'leaving':car.driverLeaving=true;break;
 }
 traffic.helicopterApproach(car);
 expect(driver).toMatchObject({cruiseSpeed:14,avoidCars:false});
 expect(car.helicopterPursuit).toBe(false);
});

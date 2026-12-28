import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {ScriptCarMissions,TEMPACT} from '../src/simulation/ScriptCarMissions';
import {parkedCarEntry} from './carEntryFixture';

test('an unlinked SIMPLE car keeps its pose, both speeds and controls until the driver takes over',async()=>{
 const {sim,car}=await parkedCarEntry(567,10);
 const body=car.body;
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.missionCar=true;car.driverless=true;
 car.scriptStatus=2;
 const linear={x:2,y:-1,z:3},turn={x:.25,y:-.125,z:.625};
 body.setLinvel(linear,true);body.setAngvel(turn,true);
 const position=body.translation(),rotation=body.rotation();
 const pedals={...car['input'].pedals},engine=car.engineRunning;
 car.scriptGhostRoad=8;
 sim.collisionLoaded=()=>false;
 expect(car.needsGhostRoad()).toBe(false);
 for(let i=0;i<12;i++){
  car.beforeStep(1/60,{x:1,y:1},true);
  sim.world.step();
  car.afterStep();
  expect(body.isEnabled()).toBe(true);
  expect(body.isDynamic()).toBe(true);
  expect(body.translation()).toEqual(position);
  expect(body.rotation()).toEqual(rotation);
  expect({...body.linvel()}).toEqual(linear);
  expect({...body.angvel()}).toEqual(turn);
  expect(car['input'].pedals).toEqual(pedals);
  expect(car.engineRunning).toBe(engine);
 }
 car.setScriptDriverPresent(true);
 expect(car.scriptStatus).toBe(3);
 expect(body.isSleeping()).toBe(false);
 expect({...body.linvel()}).toEqual(linear);
 expect({...body.angvel()}).toEqual(turn);
});

test('driver cleanup keeps the programmed speed, driving style, temporary action and engine state',async()=>{
 const {car}=await parkedCarEntry(534,10);
 const missions=new ScriptCarMissions(()=>undefined);
 car.missionCar=false;
 car.autopilotFields={cruiseSpeed:22,drivingStyle:4};
 car.engineRunning=false;
 car.scriptStatus=2;
 const task=missions.tempAction(car,TEMPACT.wait,1);
 missions.releaseDriver(car);
 const before=car.autopilot;
 missions.step(.02,undefined,20);
 expect(missions.autopilotSettings(car)).toEqual({cruiseSpeed:22,drivingStyle:4});
 expect(missions.mission(car)).toBe('cruise');
 expect(task.running()).toBe(true);
 expect(car.scriptStatus).toBe(2);
 expect(car.engineRunning).toBe(false);
 expect(car.autopilot).toBe(before);
 missions.switchToRealPhysics(car);
 expect(task.running()).toBe(false);
 expect(missions.mission(car)).toBe('cruise');
});

test('a blocked released driver preserves the reverse order on the AI switch to physics',async()=>{
 const {car}=await parkedCarEntry(534,10);
 const missions=new ScriptCarMissions(()=>undefined);
 car.missionCar=false;
 car.autopilotFields={drivingStyle:1};
 car.scriptStatus=2;
 car.collisionAge=0;
 missions.releaseDriver(car);
 expect(missions.autopilotSettings(car)).toEqual({cruiseSpeed:13,drivingStyle:1});
 missions.step(.02,undefined,5000);
 missions.step(.02,undefined,6000);
 expect(car.scriptStatus).toBe(2);
 missions.step(.02,undefined,6001);
 expect(car.scriptStatus).toBe(3);
 expect(missions.inTempAction(car)).toBe(true);
 missions.step(.02,undefined,6021);
 expect(car.autopilot?.native?.gas).toBeLessThan(0);
});

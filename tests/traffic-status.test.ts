import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {expect,onTestFinished,test,vi} from 'vitest';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldTraffic} from '../src/simulation/WorldTraffic';
import {parkedCarEntry} from './carEntryFixture';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

async function fixture(ground=false){
 const {car,entry,sim}=await parkedCarEntry(492,.7);
 if(ground){
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.5,0));
  sim.world.step();
 }
 sim.streamingFocus=()=>({x:200,y:0,z:0});
 sim.collisionLoaded=()=>true;
 const fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'traffic-status:');
 const traffic=new WorldTraffic(sim,fleet,'traffic-status:');
 onTestFinished(()=>{traffic['drivers'].length=0;traffic.dispose();fleet.dispose();});
 car.trafficOrigin=true;
 car.autopilot={steering:0,throttle:0,brake:0,handbrake:false};
 const wait={action:'wait',from:'node',until:10000};
 const driver={car,temp:wait,timeToStartMission:1,timeSwitchedToRealPhysics:2,rails:{entry:{}},railsLimit:7};
 traffic['drivers'].push(driver as never);
 const host={
  scriptVehicleAlive:()=>true,scriptVehicleHeading:()=>car.heading(),scriptVehiclePosition:()=>car.body.translation(),
  scriptVehicleOnRails:()=>traffic.isOnRails(car),
  scriptVehicleStatus:(_car:unknown,_status:number,leavingSimple:boolean)=>{if(leavingSimple)traffic.switchToRealPhysics(car);},
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},host as unknown as ScmMissionWorld);
 const id=m.vehicles.handleFor(car,car.modelId);
 const status=(value:number)=>m.runtime.world!.setVehicleStatus!(id,value);
 return {car,entry,sim,traffic,driver,status,wait};
}

test('03A2 leaves ambient rails once, including the wrapped two-second jam delay',async()=>{
 const {car,sim,traffic,driver,status,wait}=await fixture();
 traffic['elapsed']=0xffffff00/1000;
 expect(car.inActiveRange()).toBe(false);
 status(3);
 expect(traffic.isOnRails(car)).toBe(false);
 expect(driver.railsLimit).toBeUndefined();
 expect(driver.temp).toBeUndefined();
 expect(driver.timeSwitchedToRealPhysics).toBe(0xffffff00);
 expect(driver.timeToStartMission).toBe(1744);
 expect(car.inActiveRange()).toBe(true);
 sim.collisionLoaded=()=>false;
 expect(car.inActiveRange()).toBe(false);
 driver.temp=wait;
 traffic['elapsed']+=1;
 status(3);
 expect(driver.temp).toBe(wait);
 expect(driver.timeToStartMission).toBe(1744);
});

test('03A2 compares the full operand before storing the low five bits',async()=>{
 const {car,sim,traffic,driver,status,wait}=await fixture();
 sim.streamingFocus=()=>car.body.translation();
 status(2);
 expect(driver.temp).toBe(wait);
 expect(traffic.isOnRails(car)).toBe(true);
 expect(car.inActiveRange()).toBe(false);
 status(34);
 expect(driver.temp).toBeUndefined();
 expect(traffic.isOnRails(car)).toBe(false);
 expect(car.scriptStatus).toBe(2);
 status(3);
 expect(car.inActiveRange()).toBe(true);
});

for(const requested of [2,3])test('removing the ambient driver immediately clears rails and status '+requested,async()=>{
 const {car,traffic,status}=await fixture();
 status(requested);
 traffic.removeScriptDriver(car);
 expect(traffic.hasDriver(car)).toBe(false);
 expect(traffic.isOnRails(car)).toBe(false);
 expect(car.scriptStatus).toBe(4);
 expect(car.autopilot).toBeUndefined();
});

test('a passenger exit preserves the override until the actual driver finishes leaving',async()=>{
 const {car,entry,status}=await fixture(true);
 status(3);
 const step=()=>entry.step(1/60,{moving:false,pedal:false});
 const passenger=vi.fn();
 expect(entry.evictPassenger(car,{model:7},passenger)).toBe(true);
 for(let i=0;i<240&&!passenger.mock.calls.length;i++)step();
 expect(passenger).toHaveBeenCalledOnce();
 expect(car.inActiveRange()).toBe(true);
 const released=vi.fn(()=>car.scriptStatus);
 expect(entry.evictDriver(car,released)).toBe(true);
 expect(car.driverLeaving).toBe(true);
 expect(car.inActiveRange()).toBe(true);
 expect(car.scriptStatus).toBe(3);
 for(let i=0;i<240&&!released.mock.calls.length;i++)step();
 expect(released).toHaveReturnedWith(4);
 expect(car.driverLeaving).toBe(false);
 expect(car.scriptStatus).toBe(4);
 expect(car.inActiveRange()).toBe(false);
});

test('an immediate set-out without supported doors also releases the status',async()=>{
 const {car,entry,status}=await fixture();
 status(3);
 const released=vi.fn(()=>car.scriptStatus);
 expect(entry.evictDriver(car,released)).toBe(true);
 expect(released).toHaveReturnedWith(4);
});

test('a cancelled driver exit does not discard the status of the retained driver',async()=>{
 const {car,entry,status}=await fixture(true);
 status(3);
 const place=vi.fn(()=>true);
 const exit=entry.exitScriptOccupant(car,'driver',{model:7,scriptExit:{begin(){},place}},
  {stillSeated:()=>true,cancel(){car.driverOut=false;}});
 expect(car.driverLeaving).toBe(true);
 exit!.cancel();
 expect(place).not.toHaveBeenCalled();
 expect(car.driverLeaving).toBe(false);
 expect(car.inActiveRange()).toBe(true);
});

test('a jacked driver releases the override when the pullout starts',async()=>{
 const {car,entry,status}=await fixture(true);
 status(3);
 const released=vi.fn();
 const running=entry.dragAmbientDriver(car,{model:7},released);
 expect(running?.()).toBe(true);
 expect(car.scriptStatus).toBe(4);
 expect(released).not.toHaveBeenCalled();
});

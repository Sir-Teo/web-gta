import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {prepareWorldZones,readZones} from '../src/assets/worldZones';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const zones=prepareWorldZones(readZones('zone\nTEST1,0,-100,-100,-100,100,100,100,0,TEST\nend','test'));
function passenger(noBrain=true){
 const car={},ped={seated:true},position={x:1,y:0,z:0};
 const state={still:false,exiting:false};
 const order=vi.fn(),request=vi.fn((_passenger:unknown)=>{
  state.exiting=true;
  return {running:()=>state.exiting,cancel:()=>{state.exiting=false;}};
 });
 const m=new ScmMission(script,zones,{
  playerPed:()=>({position}),randomStreetPeds:()=>[{ped,position,pedType:4,model:7,heading:0,health:100,
   ride:{car,model:492,seat:0,populationExit:true}}],
  scriptPedArea:()=>0,setScriptPedArea:vi.fn(),scriptPedAlive:()=>true,scriptPedHealth:()=>100,scriptPedHeading:()=>0,scriptPedPosition:()=>position,
  scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>position,scriptVehicleHeading:()=>0,
  scriptVehicleStill:()=>state.still,streetPassengerExiting:()=>state.exiting,requestStreetPassengerExit:request,
  releaseScriptPed:vi.fn(),removeScriptPed:vi.fn(),clearScriptPedTasks:vi.fn(),giveScriptPedOrder:order,
 } as unknown as ScmMissionWorld);
 const w=m.runtime.world!;
 // Claim the passenger without first borrowing a handle via the passenger query.
 const h=noBrain?w.randomPedWithoutBrainInSphere!(0,0,0,3):w.randomPedInSphere!(0,0,0,3,true,false,false);
 const vehicle=m.vehicles.handleFor(car,492);
 expect(m.peds.rideOf(h)).toEqual({vehicle,seat:0});
 const tick=()=>m['processRunners'](1/30);
 return {m,w,h,vehicle,ped,position,state,order,request,tick};
}

test('08E5 release waits for the car to stop and keeps the handle through the walking body handoff',async()=>{
 const {m,w,h,vehicle,ped,position,state,order,request,tick}=passenger();
 w.markPedNoLongerNeeded!(h);
 tick();tick();
 expect(m.peds.isMissionRider(h)).toBe(false);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(h);
 expect(request).not.toHaveBeenCalled();
 state.still=true;
 tick();tick();
 expect(request).toHaveBeenCalledExactlyOnceWith(ped);
 expect(order).not.toHaveBeenCalled();
 const walker={seated:false};
 expect(m.peds.leavePopulationSeat(h,position,async()=>walker)).toBe(true);
 state.exiting=false;
 tick();
 await vi.waitFor(()=>expect(m.peds.entity(h)).toBe(walker),{interval:1});
 tick();
 expect(m.peds.rideOf(h)).toBeUndefined();
 expect(order).toHaveBeenCalledExactlyOnceWith(walker,{kind:'wander'});
});

test('canceling a population exit while still seated does not force a second exit from a moving car',()=>{
 const {m,w,h,vehicle,state,request,order,tick}=passenger();
 state.still=true;
 w.markPedNoLongerNeeded!(h);
 tick();
 expect(request).toHaveBeenCalledOnce();
 // A canceled CarEntry exit releases the door, but the original passenger still owns the seat.
 state.exiting=false;
 state.still=false;
 tick();tick();
 expect(request).toHaveBeenCalledOnce();
 expect(order).not.toHaveBeenCalled();
 expect(m.peds.rideOf(h)).toEqual({vehicle,seat:0});
});

test.each(['active','queued'])('073F release preserves the %s sequence instead of scheduling a passenger exit',phase=>{
 const {m,w,h,vehicle,state,request,tick}=passenger(false);
 state.still=true;
 // A same-seat 072B posts the next sequence behind a real pending seat command.
 if(phase==='queued')w.givePedScriptedTask!(h,{kind:'warpIntoCar',vehicle,seat:0},0x72b);
 w.givePedSequence!(h,[{kind:'pause',time:200},{kind:'pause',time:1000}],false,scmOpcode('PERFORM_SEQUENCE_TASK'));
 expect(w.pedSequenceProgress!(h)).toBe(phase==='active'?0:-1);
 w.markPedNoLongerNeeded!(h);
 for(let i=0;i<12;i++)tick();
 expect(w.pedSequenceProgress!(h)).toBe(1);
 expect(request).not.toHaveBeenCalled();
 expect(m.peds.isMissionRider(h)).toBe(false);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(h);
});

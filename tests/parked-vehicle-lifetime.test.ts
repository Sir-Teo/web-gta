import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';

beforeAll(async()=>{await RAPIER.init();});

function parking(){
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'parked-range-test:');
 let now=0;
 const put=(modelId:number,distance:number,height=0)=>{
  const kind=modelId===521?WorldBike:modelId===473?WorldBoat:WorldPlane;
  const p=sim.worldFocus,at={x:p.x+distance,y:p.y+height,z:p.z},body={translation:()=>at};
  const v=Object.assign(Object.create(kind.prototype),{modelId,body,car:{body},occupied:false,missionCar:false,disposed:false,
   playerAboardOrTouching:()=>false,cancelEntry(){},dispose(){this.disposed=true;}});
  if(v instanceof WorldBike)fleet.bikes.add(v);
  else if(v instanceof WorldBoat)fleet.boats.add(v);
  else fleet.planes.add(v);
  (fleet as any).generated.set(v,'parked:'+modelId);
  return v;
 };
 return {sim,fleet,put,tick(){fleet.update(now+=134);},dispose(){fleet.dispose();sim.dispose();}};
}

test('parked bikes and aircraft retire at 170 m, boats and water aircraft at 255 m, ignoring altitude',()=>{
 const p=parking();
 try{
  const models=[521,520,487,473,417,447,460];
  const pairs=models.map(id=>{
   const range=[521,520,487].includes(id)?170:255;
   return [p.put(id,range,400),p.put(id,range+1)];
  });
  p.tick();
  for(const [stay,go] of pairs){
   expect(stay.disposed, String(stay.modelId)).toBe(false);
   expect(go.disposed, String(go.modelId)).toBe(true);
  }
  expect((p.fleet as any).generated.size).toBe(models.length);
 }finally{p.dispose();}
});

test('the fixed abandonment radius cannot override a parked vehicle safeguard',()=>{
 const p=parking(),f=p.fleet;
 try{
  const mission=p.put(520,380),interest=p.put(521,380),occupied=p.put(473,380);
  const passenger=p.put(487,380),boarding=p.put(447,380),visible=p.put(417,380);
  const convoy=p.put(521,380),garage=p.put(521,381),deck=p.put(473,380);
  mission.missionCar=true;f.vehiclesOfInterest.register(interest,1);occupied.occupied=true;
  passenger.playerPassengerSeat={};boarding.entry={};f.vehicleOnScreen=v=>v===visible;
  f.keepConvoyVehicle=v=>v===convoy;f.insideHideOutGarage=at=>at.x>p.sim.worldFocus.x+380.5;
  deck.playerAboardOrTouching=()=>true;
  const kept=[mission,interest,occupied,passenger,boarding,visible,convoy,garage,deck];
  p.tick();expect(kept.every(v=>!v.disposed)).toBe(true);
  mission.missionCar=false;f.clearInterestingVehicleList();occupied.occupied=false;
  passenger.playerPassengerSeat=undefined;boarding.entry=undefined;f.vehicleOnScreen=undefined;
  f.keepConvoyVehicle=undefined;f.insideHideOutGarage=undefined;deck.playerAboardOrTouching=()=>false;
  p.tick();expect(kept.every(v=>v.disposed)).toBe(true);
 }finally{p.dispose();}
});

test.each([521,520,473,417,447])('vehicle %i survives mission release until the exterior interest prune',modelId=>{
 const p=parking(),f=p.fleet;
 try{
  const v=p.put(modelId,400);
  v.occupied=true;v.missionCar=true;
  f.tickFrame(18,100);
  expect(f.isVehicleOfInterest(v)).toBe(true);
  v.occupied=false;v.missionCar=false;
  f.tickFrame(19,180100);
  expect(v.disposed).toBe(false);
  p.sim.player.position.y=1000;
  f.tickFrame(83,181100);
  expect(v.disposed).toBe(false);
  p.sim.player.position.y=16;
  f.tickFrame(146,182900);
  expect(v.disposed).toBe(false);
  f.tickFrame(147,183100);
  expect(f.isVehicleOfInterest(v)).toBe(false);
  expect(v.disposed).toBe(true);
 }finally{p.dispose();}
});

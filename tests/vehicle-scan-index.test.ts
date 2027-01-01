import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import {NativeEntityScanner} from '../src/ped/nativePedScanner';
import {Simulation} from '../src/simulation/Simulation';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldTrain} from '../src/simulation/WorldTrain';
import {WorldFleet,type FleetVehicle} from '../src/simulation/WorldFleet';
import {vehicleSectorCenter} from '../src/simulation/VehicleScanIndex';

let sim:Simulation,fleet:WorldFleet;
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{
 sim=new Simulation();
 fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'vehicle-index-test:');
});
afterEach(()=>{
 fleet.cars.clear();fleet.bikes.clear();fleet.trains.clear();
 fleet.dispose();sim.dispose();
});

// Keep real Rapier handles and the fleet's VehiclePool/VehicleMembers callbacks.
// Only the rendering, handling and train route are absent.
const body=(x=25,z=-25)=>sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,4,z));
const asset=(center=[0,0,0])=>({collision:{bounds:{center,radius:.5}}});
function car(modelId:number,center?:number[]):WorldCar{
 return Object.assign(Object.create(WorldCar.prototype),{modelId,car:{body:body()},assets:asset(center)});
}
function train(modelId:number):WorldTrain{
 const chassis=body();
 return Object.assign(Object.create(WorldTrain.prototype),{modelId,body:chassis,car:{body:chassis},asset:asset(),carriage:{notOnARailRoad:false}});
}
const scan=(x=25,y=25)=>fleet.vehicleSectors.scan({x,y},1).map(v=>v.modelId);

test('mixed moving list distinguishes initial Add, on-rail control and the ordinary collision pass',()=>{
 const first=car(400),engine=train(538),last=car(431),coach=train(570);
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),{modelId:522,car:{body:body()},assets:asset()});
 first.body.sleep();last.frozen=true;last.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,false);
 fleet.cars.add(first);fleet.trains.add(engine);fleet.bikes.add(bike);fleet.cars.add(last);fleet.trains.add(coach);
 fleet.cars.add(first);fleet.trains.add(engine);
 expect(scan()).toEqual([570,431,522,538,400]);
 fleet.vehicleSectors.step();
 expect(scan()).toEqual([400,522,431,538,570]);
 // A derailed train joins the ordinary pass at its original moving-list position.
 engine.carriage.notOnARailRoad=true;
 fleet.vehicleSectors.step();
 expect(scan()).toEqual([400,538,522,431,570]);
 expect(first.body.isSleeping()).toBe(true);
 expect([first,engine,bike,last,coach].map(v=>fleet.vehicleSlot(v))).toEqual([0,1,2,3,4]);
});

test('teleport changes list order immediately without invalidating a cached scanner reference or a driver',()=>{
 const a=car(400),b=car(431),c=car(437),removed:number[]=[];
 const scanner=new NativeEntityScanner<FleetVehicle>();
 fleet.onVehicleRemoved=v=>{removed.push(v.modelId);scanner.forget(v);};
 fleet.cars.add(a).add(b).add(c);b.occupied=true;
 fleet.vehicleSectors.step();
 scanner.scan(()=>({x:25,y:25,z:4}),10,(o,r)=>fleet.vehicleSectors.scan(o,r),v=>{
  const p=v.car.body.translation();return {x:p.x,y:-p.z,z:p.y};
 });
 expect(scanner.entities[1]).toBe(b);
 fleet.vehicleSectors.teleport(b);
 expect(scan()).toEqual([431,400,437]);
 fleet.vehicleSectors.step();
 expect(scan()).toEqual([400,437,431]);
 b.body.setTranslation({x:75,y:4,z:-25},true);
 fleet.vehicleSectors.teleport(b);
 expect(scan()).toEqual([400,437]);expect(scan(75)).toEqual([431]);
 expect(fleet.occupied).toBe(b);expect(fleet.vehicleSlot(b)).toBe(1);
 expect(removed).toEqual([]);expect(scanner.entities[1]).toBe(b);
 fleet.cars.delete(b);fleet.cars.delete(b);fleet.vehicleSectors.teleport(b);
 expect(fleet.occupied).toBeUndefined();expect(fleet.vehicleSlot(b)).toBeUndefined();
 expect(removed).toEqual([431]);expect(scanner.entities).toEqual([a,undefined,c]);
 expect(scan(75)).toEqual([]);
});

test('clear releases every membership exactly once, even with a disposed car or a removed Rapier body',()=>{
 const a=car(400),b=car(431),engine=train(538),coach=train(570),removed:number[]=[];
 fleet.onVehicleRemoved=v=>removed.push(v.modelId);
 fleet.cars.add(a).add(b);fleet.trains.add(engine).add(coach);
 a.disposed=true;sim.world.removeRigidBody(engine.body);
 fleet.vehicleSectors.step();
 expect(scan()).toEqual([431,570]);
 expect(removed).toEqual([]);
 fleet.cars.clear();fleet.trains.clear();fleet.trains.clear();
 fleet.vehicleSectors.step();
 expect(scan()).toEqual([]);
 expect(removed).toEqual([400,431,538,570]);
 expect([a,b,engine,coach].every(v=>fleet.vehicleSlot(v)===undefined)).toBe(true);
 fleet.trains.add(coach);fleet.cars.add(b);
 expect(scan()).toEqual([431,570]);
});

test('a static vehicle rotates its offset bound through both sector edges only when physics reinserts it',()=>{
 const v=car(466,[2,1,0]);
 v.body.setTranslation({x:49,y:5,z:-49},false);
 v.body.setBodyType(RAPIER.RigidBodyType.Fixed,false);
 fleet.cars.add(v);
 // The centre starts at (51,50), so the radius spans two Y sectors.
 expect(scan(75,25)).toEqual([466]);expect(scan(75,75)).toEqual([466]);
 expect(scan(25,75)).toEqual([]);
 const h=Math.SQRT1_2,yaw={x:0,y:h,z:0,w:h};
 v.body.setRotation(yaw,false);
 // SET_CAR_HEADING changes the pose without a World Remove/Add.
 expect(scan(75,25)).toEqual([466]);
 fleet.vehicleSectors.step();
 expect(scan(75,25)).toEqual([]);expect(scan(75,75)).toEqual([]);
 expect(scan(25,75)).toEqual([466]);expect(scan(25,25)).toEqual([]);
 expect(vehicleSectorCenter(v.body.translation(),yaw,[2,1,0])).toEqual({x:48,y:51});
 // Rotating about browser X sends the native up offset towards negative native Y.
 expect(vehicleSectorCenter(v.body.translation(),{x:h,y:0,z:0,w:h},[2,1,3])).toEqual({x:51,y:46});
});

// Park the hitch on the sector boundary. Use the real scan and bodies,
// replacing only the model-specific attachment frames and link physics.
function towingYard(){
 const trailer=car(584),hitch={x:50,y:25,z:4};
 const place=(v:WorldCar,x:number)=>{
  v.body.setTranslation({x,y:4,z:-25},true);
  fleet.cars.add(v);
  return v;
 };
 Object.assign(trailer,{
  driverless:true,recordingSlot:-1,assets:{...asset(),vehicle:{type:'trailer'}},trailerLegs:{extension:1},
  towHitchPos:()=>hitch,setTowLink:(cab:WorldCar,move:boolean)=>{expect(move).toBe(false);linked=cab;return true;}
 });
 let linked:WorldCar|undefined;
 const rig=(x:number)=>place(Object.assign(car(514),{towBarPos:()=>hitch}),x);
 const scan=()=>{
  linked=undefined;
  trailer.scanForTowLink(fleet.vehicleSectors);
  return linked;
 };
 return {trailer,place,rig,scan};
}

test('a free trailer searches by sector before fleet insertion order',()=>{
 const {trailer,place,rig,scan}=towingYard();
 const east=rig(52),west=rig(48);
 place(trailer,51);
 fleet.vehicleSectors.step();
 expect(scan()).toBe(west);
 west.body.setTranslation({x:40,y:4,z:-25},true);
 fleet.vehicleSectors.step();
 expect(scan()).toBe(east); // strict 10-unit radius
});

test('the trailer and nearby bikes consume entries in the 16 vehicle tow search',()=>{
 const {trailer,place,rig,scan}=towingYard();
 const cab=rig(48);
 place(trailer,51);
 for(let i=0;i<14;i++)place(Object.assign(car(400),{towBarPos:()=>undefined}),46);
 const bike:WorldBike=Object.assign(Object.create(WorldBike.prototype),{modelId:522,car:{body:body(47)},assets:asset()});
 fleet.bikes.add(bike);
 // Move the trailer to the western sector and put the tractor last.
 trailer.body.setTranslation({x:49,y:4,z:-25},true);
 fleet.vehicleSectors.teleport(trailer);
 expect(scan()).toBeUndefined();
 fleet.bikes.delete(bike);
 expect(scan()).toBe(cab);
 fleet.bikes.add(bike);
 fleet.vehicleSectors.step();
 expect(scan()).toBe(cab);
});

test('only an abandoned trailer scans for a new tow vehicle',()=>{
 const {trailer,place,rig,scan}=towingYard();
 const cab=rig(48);
 place(trailer,51);
 trailer.driverless=false;
 expect(scan()).toBeUndefined();
 trailer.driverless=true;
 expect(scan()).toBe(cab);
});

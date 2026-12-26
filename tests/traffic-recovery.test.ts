import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {recoveryLimit} from '../src/simulation/WorldTraffic';

beforeAll(async()=>{await RAPIER.init();});

test('traffic recovery waits at lights, clears dead ends fast and jams slowly',()=>{
  expect(recoveryLimit(null)).toBe(0);
  expect(recoveryLimit('traffic light')).toBe(0);
  expect(recoveryLimit('end of route')).toBe(8);
  expect(recoveryLimit('off route')).toBe(8);
  expect(recoveryLimit('unloaded road')).toBe(8);
  expect(recoveryLimit('obstacle')).toBeGreaterThan(30.4); // The 30 s recovery can finish its 400 ms reverse.
});

test('traffic models cycle the fixed trio without zones or catalog',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'traffic-model-test:');
  try{
    expect([fleet.trafficModel(),fleet.trafficModel(),fleet.trafficModel(),fleet.trafficModel()]).toEqual([492,404,551,492]);
    expect(fleet.pedLimits()).toBeUndefined();
    expect(fleet.trafficDrivers()).toBeUndefined();
    fleet.carDensity=()=>0;
    expect(fleet.trafficDrivers()).toBe(0);
  }finally{fleet.dispose();sim.dispose();}
});

test('defending cars release to parked cleanup or stay with CJ when taken',async()=>{
  const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'defending-car-test:');
  try{
    const point={x:sim.worldFocus.x+200,y:0,z:sim.worldFocus.z};
    const cars:WorldCar[]=[];
    fleet.spawnTrafficCar=async()=>{
      const car=Object.assign(Object.create(WorldCar.prototype),{trafficOrigin:true,occupied:false,disposed:false,
        car:{body:{translation:()=>point}},dispose(){this.disposed=true;}});
      cars.push(car);fleet.cars.add(car);return car;
    };
    for(let i=0;i<3;i++)await fleet.spawnDefendingCar(492,point,0,()=>true);
    const [parked,taken,removed]=cars;
    expect(parked).toMatchObject({driverless:true,missionCar:true,trafficOrigin:false});
    fleet.update(1000);
    expect(fleet.cars.size).toBe(3);
    expect(fleet.numRandomCars).toBe(0);
    taken.occupied=true;
    fleet.removeVehicle(removed);
    fleet.releaseDefendingCars();
    expect(fleet.numRandomCars).toBe(2);
    expect(taken.missionCar).toBe(false);
    fleet.canChangePopulation=()=>false;fleet.update(2000);
    expect(fleet.cars.size).toBe(2);
    expect(fleet.numRandomCars).toBe(1);
    fleet.canChangePopulation=()=>true;fleet.update(3000);
    expect(parked.disposed).toBe(true);
    expect(fleet.occupied).toBe(taken);
    expect(fleet.numRandomCars).toBe(0);
    taken.occupied=false;fleet.update(4000);
    expect(taken.disposed).toBe(false);
    fleet.update(184000);
    expect(fleet.cars.size).toBe(0);
    // The war can end after the underlying spawn resolves but before the fleet adopts the car.
    let active=true;
    const pending=fleet.spawnDefendingCar(492,point,0,()=>active);
    active=false;await pending;
    expect(fleet.cars.size).toBe(0);
  }finally{fleet.dispose();sim.dispose();}
});

test('an aircraft cleared out of the world frees its generator to make another',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'plane-generator-test:');
  try{
    const plane={occupied:false,missionCar:false,disposed:false,policeHeli:false,car:{body:{translation:()=>({x:0,y:0,z:0})}},cancelEntry(){},dispose(){this.disposed=true;}} as any;
    Object.setPrototypeOf(plane,WorldPlane.prototype);
    fleet.planes.add(plane);(fleet as any).generated.set(plane,'airport-1');
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(1);
    expect(plane.disposed).toBe(true);
    expect(fleet.planes.has(plane)).toBe(false);
    expect((fleet as any).pendingGenerators.has('airport-1')).toBe(false);
    expect((fleet as any).generated.size).toBe(0);
  }finally{fleet.dispose();sim.dispose();}
});

test('an aircraft the player is still climbing out of is left to him, and removing it sets him down first',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'plane-getout-test:');
  try{
    let finished=0;
    const plane={occupied:false,missionCar:false,disposed:false,entryBusy:true,car:{body:{translation:()=>({x:0,y:0,z:0})}},cancelEntry(){finished++;this.entryBusy=false;},dispose(){this.disposed=true;}} as any;
    Object.setPrototypeOf(plane,WorldPlane.prototype);
    fleet.planes.add(plane);
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(0);
    expect(plane.disposed).toBe(false);
    fleet.removePlane(plane);
    expect(finished).toBe(1);expect(plane.disposed).toBe(true);
  }finally{fleet.dispose();sim.dispose();}
});

test('a car inside a safehouse garage is left alone by the clear (CGarages::IsPointWithinHideOutGarage)',()=>{
  const sim=new Simulation(),scene=new Scene();
  const fleet=new WorldFleet(sim,scene,{} as never,undefined,'hideout-clear-test:');
  try{
    const car=(x:number)=>({occupied:false,locked:false,missionCar:false,disposed:false,car:{body:{translation:()=>({x,y:0,z:0})}},cancelEntry(){},dispose(){this.disposed=true;}} as any);
    const kept=car(5),gone=car(-5);
    for(const vehicle of [kept,gone]){Object.setPrototypeOf(vehicle,WorldCar.prototype);fleet.cars.add(vehicle);}
    fleet.insideHideOutGarage=at=>at.x>0;
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(1);
    expect(kept.disposed).toBe(false);expect(gone.disposed).toBe(true);expect(fleet.cars.has(kept)).toBe(true);
  }finally{fleet.dispose();sim.dispose();}
});

test('a safehouse protects bikes and pending vehicles during CLEAR_AREA, but not CLEAR_AREA_OF_CARS',()=>{
  const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'garage-bike-clear-test:');
  try{
    const bike=(x:number)=>{
      const item=Object.assign(Object.create(WorldBike.prototype),{occupied:false,missionCar:false,disposed:false,
        car:{body:{translation:()=>({x,y:2,z:3})}},dispose(){this.disposed=true;}});
      fleet.bikes.add(item);
      return item;
    };
    const kept=bike(5),gone=bike(-5);
    const pending=[5,-5].map(x=>({record:{position:[x,-3,2]},cleared:false}));
    pending.forEach((p,i)=>(fleet as any).pendingGenerators.set(i,p));
    fleet.insideHideOutGarage=at=>at.x>0&&at.y===2&&at.z===3;
    expect(fleet.clearCarsInArea({x:0,z:0},50)).toBe(1);
    expect([kept.disposed,gone.disposed]).toEqual([false,true]);
    expect(pending.map(p=>p.cleared)).toEqual([false,true]);
    expect(fleet.clearCarsInBox({x:0,y:0,z:0},{x:10,y:4,z:6})).toBe(1);
    expect(kept.disposed&&pending[0].cleared).toBe(true);
  }finally{fleet.dispose();sim.dispose();}
});

test('both area clears preserve the boat beneath CJ until he leaves its deck',()=>{
  const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'boat-clear-test:');
  try{
    const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,-.25,0));
    sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2,.25,3),body);
    sim.world.step();
    sim.placePlayerFeet(0,0,0);
    const boat=Object.assign(Object.create(WorldBoat.prototype),{sim,body,car:{body},occupied:false,missionCar:false,
      disposed:false,dispose(){this.disposed=true;}});
    fleet.boats.add(boat);
    expect(fleet.clearCarsInArea({x:0,z:0},10)).toBe(0);
    expect(fleet.clearCarsInBox({x:-5,y:-5,z:-5},{x:5,y:5,z:5})).toBe(0);
    expect(boat.disposed).toBe(false);
    sim.placePlayerFeet(8,0,0);
    expect(fleet.clearCarsInArea({x:0,z:0},10)).toBe(1);
    expect(boat.disposed).toBe(true);
  }finally{fleet.dispose();sim.dispose();}
});

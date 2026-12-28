import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCol} from '../src/assets/col';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {readVehiclePairs} from '../src/simulation/vehiclePropContacts';
import {WorldCar} from '../src/simulation/WorldCar';

beforeAll(async()=>{await RAPIER.init();});
const handling=prepareHandling(readHandling('TEST 2000 4000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 1 12345 0 0 1 2 3').records[0],0);
const zero={x:0,y:0,z:0};

function contact(kind:'car'|'object'|'ground'|'sensor'|'disabled'|'gap'|'floorPair',first=2,second=2){
 const world=new RAPIER.World(zero);
 onTestFinished(()=>world.free());
 const col=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 col.boxes=[];col.mesh.indices=new Uint32Array();
 col.spheres=[{center:[0,0,0],radius:.5,surface:col.spheres[0].surface}];
 const promoted:WorldCar[]=[];
 let objectHandle:number|undefined;
 const sim={world,playerCollider:{handle:-1},isObjectCollider:(handle:number)=>objectHandle===handle,promoteSimpleVehicle:(car:WorldCar)=>{
  expect(car.scriptStatus).toBe(3);
  promoted.push(car);
 }};
 const cars=new Map<number,WorldCar>();
 function create(x:number,status:number){
  const car=installNativeVehicleBody(world,col,handling,{position:{x,y:0,z:0},rotation:{...zero,w:1}},{friction:0,restitution:0});
  const vehicle:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
   sim,car,statusOverride:status,health:1000,alarmArmed:true,alarm:0,stepPairs:[],touchedScratch:new Set(),
   stepBodyContacts:new Set(),audio:{contactWheels:0},otherCar:(id:number)=>cars.get(id),
  });
  cars.set(car.body.handle,vehicle);
  return vehicle;
 }
 const a=create(0,first);
 const b=kind==='car'||kind==='gap'||kind==='disabled'||kind==='floorPair'?create(kind==='gap'?1.0005:1,second):undefined;
 if(b){
  if(kind==='disabled')b.car.body.collider(0).setSolverGroups(0);
  if(kind==='floorPair'){
   world.createCollider(RAPIER.ColliderDesc.cuboid(4,.5,4).setTranslation(0,-1,0));
   for(const vehicle of cars.values()){
    const body=vehicle.car.body;
    vehicle['simplePose']={position:body.translation(),rotation:body.rotation()};
    vehicle['stepVelocity']={...zero,z:2};vehicle['stepTurn']=zero;
    body.sleep();body.setLinvel(vehicle['stepVelocity'],false);
   }
  }
 }else{
  const solid=world.createCollider(RAPIER.ColliderDesc.ball(.5).setTranslation(0,-1,0).setSensor(kind==='sensor'));
  if(kind!=='ground')objectHandle=solid.handle;
 }
 world.step();
 for(const car of cars.values()){
  readVehiclePairs(world,car.car.body,car['stepPairs']);
  if(kind!=='sensor')expect(car['stepPairs']).toHaveLength(kind==='floorPair'?2:1);
  if(kind!=='floorPair')car.car.body.sleep();
 }
 // No impulse or active solver required. Read the same pair from both
 // ends to check that controller clocks reset just once per vehicle.
 expect(a['collisions'](undefined)).toBeUndefined();
 const firstPass=promoted.length;
 if(b)b['collisions'](undefined);
 return {a,b,promoted,firstPass};
}

test.each([[2,2],[2,3],[3,2],[3,3]])('vehicle contact promotes SIMPLE participants once and preserves alarms (%i, %i)',(first,second)=>{
 const {a,b,promoted,firstPass}=contact('car',first,second);
 expect(firstPass).toBe(Number(first===2)+Number(second===2));
 expect(promoted).toHaveLength(firstPass);
 expect(a.scriptStatus).toBe(3);
 expect(b!.scriptStatus).toBe(3);
 expect(a.alarm).toBeGreaterThan(0);
 expect(b!.alarm).toBeGreaterThan(0);
});

test('a fixed object promotes a sleeping SIMPLE vehicle without sounding an alarm',()=>{
 const {a,promoted}=contact('object');
 expect(promoted).toHaveLength(1);
 expect(promoted[0]).toBe(a);
 expect(a.car.body.isSleeping()).toBe(false);
 expect(a.alarmArmed).toBe(true);
});

test('two SIMPLE cars touching on a level floor keep their common speed on promotion',()=>{
 const {a,b,promoted}=contact('floorPair');
 expect(promoted).toHaveLength(2);
 for(const car of [a,b!]){
  expect(car.car.body.linvel()).toMatchObject({...zero,z:2});
  expect(car.car.body.angvel()).toMatchObject(zero);
 }
});

test.each(['ground','disabled','sensor','gap'] as const)('%s does not promote SIMPLE vehicles or trigger alarms',kind=>{
 const {a,b,promoted}=contact(kind);
 expect(promoted).toHaveLength(0);
 for(const car of b?[a,b]:[a]){
  expect(car.scriptStatus).toBe(2);
  expect(car.alarmArmed).toBe(true);
 }
});

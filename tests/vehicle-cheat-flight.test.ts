import {readFileSync} from 'node:fs';
import {Scene} from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {readHandling} from '../src/assets/handling';
import {indexFlyingHandling} from '../src/assets/flyingHandling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldCar} from '../src/simulation/WorldCar';
import {CHEATS,NativeCheats} from '../src/simulation/nativeCheats';
import {cheatFlightPad} from '../src/simulation/nativeCheatFlight';
import {parkedCarEntry} from './carEntryFixture';
import {aircraftAssets} from './impactAircraft';

const {supplements}=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));
const flight=indexFlyingHandling(supplements).get('SEAPLANE')!.values;
async function sample(id:number,enabled:boolean){
 const make=async()=>{
  const a=await aircraftAssets(id);
  const sim=new Simulation(),scene=new Scene(),at={x:0,y:10,z:0};
  const car=id===430?new WorldBoat(sim,scene,{...a,supplements},at):
   new WorldBike(sim,scene,{...a,handling:prepareHandling(a.handling,FIXED_BIKE_HANDLING_IDS[a.handling.name]),
    wheelFrames:resolveBikeWheelFrames(a.model),bike:readBikeHandling(supplements).get(a.handling.name)!},at);
  onTestFinished(()=>{car.dispose();sim.dispose();});
  return {car,sim};
 };
 const {car,sim}=id===492||id===539?await parkedCarEntry(id,10):await make();
 const {body}=car;
 sim.world.timestep=.02;sim.player.position={x:0,y:10,z:0};
 body.setEnabled(true);car.occupied=true;
 // The bike checks for streamed ground or water even while airborne.
 if(car instanceof WorldBoat||car instanceof WorldBike)car.waterLevel=()=>0;
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 body.setLinvel({x:0,y:0,z:-40},true);
 const cheat=id===430?'boatsFly':'carsFly';
 if(enabled){
  const keys=new NativeCheats();
  const match=[...(id===430?'FLYINGFISH':'CHITTYCHITTYBANGBANG')].map(k=>keys.add(k)).at(-1);
  expect(match).toBe(cheat);
  CHEATS.toggle(match!);
 }
 sim.cheatFlight={flight,pad:cheatFlightPad(0,0,0,{accelerate:1,reverse:0})};
 try{
  if(car instanceof WorldCar)car.beforeStep(.02,{x:0,y:1},false);
  else car.beforeStep(.02,{throttle:1,steer:0,brake:false});
  expect(body.isEnabled()).toBe(true);
  return {up:body.linvel().y,forward:-body.linvel().z};
 }finally{CHEATS.disable(cheat);}
}

test.each([492,471,430,461,539])('published model %i applies cheat lift only to a car, quad or boat',async id=>{
 const off=await sample(id,false),on=await sample(id,true);
 if(id===461||id===539)expect(on).toEqual(off);
 else{
  expect(off.up).toBeCloseTo(-.4,2);
  expect(on.up).toBeCloseTo(.287,2);
  expect(on.forward-off.forward).toBeCloseTo(id===430?.018:.179,2);
 }
});

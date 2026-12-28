import {readFileSync} from 'node:fs';
import {Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {readHandling} from '../src/assets/handling';
import {meleeCarContact,meleeCarContacts} from '../src/combat/meleeContact';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import type {TrainTrack} from '../src/simulation/nativeTrainTracks';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {trainCarriageModel,WorldTrain} from '../src/simulation/WorldTrain';
import {parkedCarEntry} from './carEntryFixture';
import {aircraftAssets} from './impactAircraft';

const {supplements}=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));
async function parked(id:number){
 if([492,556,435,539].includes(id))return (await parkedCarEntry(id,5)).car;
 const a=await aircraftAssets(id),sim=new Simulation(),scene=new Scene(),at={x:0,y:5,z:0};
 const create=()=>{
  switch(a.vehicle.type){
   case 'plane':case 'heli':return new WorldPlane(sim,scene,a,at);
   case 'boat':return new WorldBoat(sim,scene,{...a,supplements},at);
   case 'train':return new WorldTrain(sim.world,scene,a,new NativeTrainCarriage(trainCarriageModel(a)),{} as TrainTrack);
   case 'quad':case 'bike':case 'bmx':return new WorldBike(sim,scene,{...a,
    handling:prepareHandling(a.handling,FIXED_BIKE_HANDLING_IDS[a.handling.name]),
    wheelFrames:resolveBikeWheelFrames(a.model),bike:readBikeHandling(supplements).get(a.handling.name)!},at);
   default:throw new Error('Unexpected vehicle '+id);
  }
 };
 const vehicle=create();
 onTestFinished(()=>{vehicle.dispose();sim.dispose();});
 return vehicle;
}

async function scan(id:number){
 const vehicle=await parked(id),body=vehicle.body;
 // Project onto an actual COL surface so even the excluded classes overlap the bat.
 const probe=body.collider(0).projectPoint({x:50,y:5,z:0},false)!.point;
 expect(meleeCarContact(body,probe,.5)).toBeDefined();
 return [...meleeCarContacts([undefined,vehicle],probe,.5)];
}

// FightStrike tests the vehicle base class, not the vehicles.ide label.
// Expected HP uses the prepared handling multiplier and an 18-point bat swing.
test.each([
 [492,991.1326293945312], // Greenwood
 [556,993.881103515625], // Monster
 [435,995.6688232421875], // trailer
 [539,991.666259765625], // Vortex dispatches to CAutomobile at 0x6cf2fc
 [487,986.8881225585938], // Maverick
 [471,994.130859375], // quad
 [476,1000], // Rustler makes contact but CPlane rejects the pedestrian impact
])('a pedestrian bat strike contacts model %i once and leaves %f HP',async(id,health)=>{
 const contacts=await scan(id);
 expect(contacts).toHaveLength(1);
 const [{car,hit}]=contacts,ped={};
 expect(hit.collider.parent()?.handle).toBe(car.body.handle);
 const strike=()=>car.fightHit(hit.collider.handle,hit.point,hit.normal,18,5,{ped});
 car.proofs={melee:true,fire:false,bullet:false,collision:false,explosion:false};
 strike();
 expect(car.health).toBe(1000);
 expect(car.lastWeaponDamage).toBe(-1);
 expect(car.lastDamagedBy).toBeUndefined();
 car.proofs.melee=false;
 strike();
 expect(car.health).toBe(health);
 expect(car.lastWeaponDamage).toBe(health===1000?-1:5);
 if(health===1000)expect(car.lastDamagedBy).toBeUndefined();
 else expect(car.lastDamagedBy?.ped).toBe(ped);
});

test.each([461,481,473,538])('the scanner skips model %i even with overlapping collision',async id=>{
 expect(await scan(id)).toHaveLength(0);
});

test('the model sphere must overlap strictly in 3D before testing the door geometry',async()=>{
 const {car,sim}=await parkedCarEntry(492,5);
 sim.world.step();
 const probe={x:-1,y:5,z:0},radius=.5;
 expect(meleeCarContact(car.body,probe,radius)).toBeDefined();
 // Stage a tighter broad phase around the actual Greenwood shapes.
 const bounds=car.assets.collision.bounds;
 bounds.center=[0,0,0];bounds.radius=.5;
 const count=()=>Array.from(meleeCarContacts([car],probe,radius)).length;
 expect(count()).toBe(0);
 bounds.center=[-.001,0,0];expect(count()).toBe(1);
 bounds.center=[-1,0,1];expect(count()).toBe(0);
 bounds.center=[-1,0,.999];expect(count()).toBe(1);
});

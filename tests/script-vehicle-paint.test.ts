import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCarColors} from '../src/assets/carColors';
import {readHandling} from '../src/assets/handling';
import {nativeCarPaintSlot} from '../src/render/nativeCarPaint';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBoat} from '../src/simulation/WorldBoat';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const vehicleFile=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
const colors=readCarColors(vehicleFile('carcols.dat'));
const {supplements}=readHandling(vehicleFile('handling.cfg'));

// SYN6 and DES3 repaint Mavericks. BOAT repaints the Coastguard and Dinghy.
test.each([[487,10,125],[487,0,0],[472,1,114],[473,114,1]])('script paint on model %i sets %i and %i on that instance alone',async(model,a,b)=>{
 const assets={...await aircraftAssets(model),supplements};
 const catalog={colors,colourRotation:{choose:()=>0},load:async()=>assets};
 const sim=new Simulation(),planes=new Set(),boats=new Set();
 const fleet=Object.assign(Object.create(WorldFleet.prototype),{
  catalog,catalogReady:Promise.resolve(catalog),slots:{hasSpace:()=>true},planes,boats,sim,scene:new Scene(),
 }) as WorldFleet;
 const spawn=(x:number)=>model===487?fleet.spawnPlane(model,x,0,0,undefined,50):fleet.spawnBoat(model,x,0,0);
 const first=await spawn(0);onTestFinished(()=>{first.dispose();sim.dispose();});
 const second=await spawn(40);onTestFinished(()=>second.dispose());
 const other=[...second.assets.colourIndices!];
 expect(fleet.recolourCar(first,a,b)).toBe(true);
 expect(first.assets.colourIndices).toEqual([a,b,...other.slice(2)]);
 expect(fleet.recolourCar(first,13,8,2)).toBe(true);
 const indices=[a,b,13,8];
 expect(first.assets.colourIndices).toEqual(indices);
 const slots=new Set<number>();
 const visual=first instanceof WorldBoat?first['visual']!:first['visual'];
 for(const binding of visual.materialBindings){
  const slot=nativeCarPaintSlot(binding.source.color);
  if(slot===undefined||!(binding.geometryFlags&64))continue;
  slots.add(slot);
  expect(binding.material.userData.nativeFadeColor).toEqual(colors.palette[indices[slot]].rgb!.map(v=>v/255));
 }
 expect(slots).toEqual(new Set(model===473?[0,1,2,3]:[0,1]));
 expect(second.assets.colourIndices).toEqual(other);
});

import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {readCarColors} from '../src/assets/carColors';
import {STORED_CAR,type StoredCar} from '../src/engine/ScmGarages';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {restoreStoredParts,storedPlacement,storeVehicle} from '../src/simulation/storedVehicles';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const colors=readCarColors(readFileSync('public/play/world/files/vehicles/carcols.dat','utf8'));

test.each([593,487])('the desert hangar restores aircraft %i at its stored pose with its paint and proofs',async model=>{
 const assets=await aircraftAssets(model);
 const catalog={definitions:[assets.vehicle],colors,colourRotation:{choose:()=>0},load:async()=>assets};
 const sim=new Simulation(),planes=new Set<WorldPlane>();
 const fleet=Object.assign(Object.create(WorldFleet.prototype),{
  catalogReady:Promise.resolve(catalog),slots:{hasSpace:()=>true},planes,sim,scene:new Scene(),
 }) as WorldFleet;
 onTestFinished(()=>{for(const plane of planes)plane.dispose();sim.dispose();});
 const stored:StoredCar={model,position:[405,2454,17],forward:[80,60,0],colours:[58,8,13,1],
  flags:STORED_CAR.bulletProof|STORED_CAR.meleeProof,nitroBoosts:0};
 const {position,rotation}=storedPlacement(stored);
 const plane=await fleet.restoreStoredVehicle(stored,position,rotation);
 expect(plane).toBeInstanceOf(WorldPlane);
 expect(planes.size).toBe(1);
 if(!(plane instanceof WorldPlane))throw new Error('Expected a restored aircraft');
 restoreStoredParts(plane,stored);
 const again=storeVehicle(plane);
 expect(again).toMatchObject({model,position:stored.position,colours:stored.colours,flags:stored.flags});
 for(let i=0;i<3;i++)expect(Math.abs(again.forward[i]-stored.forward[i])).toBeLessThanOrEqual(1);
 expect(plane.occupied).toBe(false);
 expect(plane.missionCar).toBe(false);
});

import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,onTestFinished} from 'vitest';
import type {ModelTexture} from '../src/assets/modelTextures';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {aircraftAssets} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});

export async function aircraft(id:number,textures:ModelTexture[]=[]){
 const assets=await aircraftAssets(id);
 const sim=new Simulation();
 onTestFinished(()=>sim.dispose());
 const plane=new WorldPlane(sim,new Scene(),{...assets,textures},{x:40,y:25,z:11});
 onTestFinished(()=>plane.dispose());
 plane.rotorSpeed=.22;
 return plane;
}

import {vehicleSectorCenter} from './VehicleScanIndex';
import {nativeVehicleSector} from './nativeVehicleSectors';
import type {ColModel} from '../assets/col';
type Sphere=Pick<ColModel['bounds'],'radius'|'center'>;

// levelxre.col, packed COL2 sphere at offset 56. A script may create
// and move cargo before its asynchronous DFF and collision reads finish.
const radius=4.164210796356201;
const containers:Record<number,Sphere>={
 2932:{center:[.0048941969871521,.013077735900878906,.0007477998733520508],radius},
 2934:{center:[.005522668361663818,.013077497482299805,.0007477998733520508],radius},
 2935:{center:[.011423051357269287,.013077497482299805,.0007477998733520508],radius},
};
export function cargoSphere(model:number):Sphere|undefined{return containers[model];}

export interface TrainScanWindow{minX:number;maxX:number;minY:number;maxY:number}

/** MarkSurroundingEntitiesForCollisionWithTrain (6d5df8–5f28). First
 * and last carriages mark ±3. SET_OBJECT_COORDINATES_AND_VELOCITY marks
 * ±25 around the destination, before moving the initiating object. */
export function trainScanWindow(x:number,y:number,extent:number):TrainScanWindow|undefined{
 const minX=Math.max(0,nativeVehicleSector(x-extent)),maxX=Math.min(119,nativeVehicleSector(x+extent));
 const minY=Math.max(0,nativeVehicleSector(y-extent)),maxY=Math.min(119,nativeVehicleSector(y+extent));
 if(minX<=maxX&&minY<=maxY)return {minX,maxX,minY,maxY};
}

/** CPhysical::GetBoundRect uses the transformed COL sphere. A window
 * includes the whole sector, regardless of height or contact distance. */
export function trainScanContains(windows:readonly TrainScanWindow[],bounds:Sphere,
 at:{x:number;z:number},rotation:{x:number;y:number;z:number;w:number}){
 if(!windows.length)return false;
 const {center,radius}=bounds;
 const {x,y}=vehicleSectorCenter(at,rotation,center);
 const left=nativeVehicleSector(x-radius),right=nativeVehicleSector(x+radius);
 const bottom=nativeVehicleSector(y-radius),top=nativeVehicleSector(y+radius);
 return windows.some(w=>left<=w.maxX&&right>=w.minX&&bottom<=w.maxY&&top>=w.minY);
}

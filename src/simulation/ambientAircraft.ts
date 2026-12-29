import {cameraGenerationMultiplier} from '../render/cameraProjection';
import type {NativeVec} from './nativeFlyingControl';
import {noBigPlaneZone,noPlaneZone} from './ambientAircraftPosition';
import {WEATHER_REGION} from '../world/weatherRegion';
import {MISSION_PLANE_ATTACK_PLAYER_POLICE} from './nativePlaneAI';

const ruralModels=[476,476,476,512,512,511,511,476] as const;
export interface AircraftConditions {
 area:number;cutsceneRunning:boolean;cutsceneProcessing:boolean;dontCreateCivilians:boolean;
 camera:NativeVec;region:number;oldWeather:number;newWeather:number;
 wanted:number;aircraftModel?:number;vehicleAppearance?:number;gangArea:boolean;onMission:boolean;riots:boolean;
}
export interface AircraftPopulation extends AircraftConditions {
 count:number;interceptors:number;
}
const passed=(now:number,start:number,delay:number)=>(now>>>0)>((start+delay)>>>0);

/** CPlane::DoPlaneGenerationAndRemoval, Android 0x6d055c. Interceptors
 * share the same timer and pool as civil flights but have priority. */
export function nextAmbientAircraft(s:AircraftPopulation,now:number,last:number,rand:()=>number){
 if(s.wanted>=4&&s.aircraftModel!==undefined&&s.aircraftModel!==577&&s.aircraftModel!==592&&
    passed(now,last,60000)&&s.interceptors<(s.wanted>=5?2:1))return 520;
 if(s.count)return;
 const rural=s.region===WEATHER_REGION.default||s.region===WEATHER_REGION.desert;
 const clear=s.oldWeather!==19&&s.newWeather!==19&&s.vehicleAppearance!==3&&s.vehicleAppearance!==5;
 if(rural&&clear&&passed(now,last,120000))return ruralModels[rand()&7];
 if(s.riots||s.gangArea&&!s.onMission&&passed(now,last,350000))return 497;
 if(!rural&&!s.gangArea&&clear&&passed(now,last,200000)&&!noBigPlaneZone(s.camera))return rand()&1?592:577;
}

/** The pending model survives a switch off. Selection, model request and
 * publication are separate passes. A request is never published by an
 * asynchronous load callback while a mission has stopped generation. */
export class AmbientAircraft {
 lastGeneration=0;
 pendingModel?:number;
 constructor(readonly rand=()=>Math.floor(Math.random()*0x80000000)){}
 step(frame:number,now:number,enabled:boolean,s:AircraftPopulation){
  // GenerateRandomCars (0x3c8a54) skips the whole manager in interiors.
  if(!enabled||(frame&31)!==30||s.area||s.cutsceneRunning||s.dontCreateCivilians)return;
  if(this.pendingModel!==undefined)return this.pendingModel;
  if(s.count>4||s.cutsceneProcessing||noPlaneZone(s.camera)){
   this.lastGeneration=now>>>0;
   return;
  }
  this.pendingModel=nextAmbientAircraft(s,now,this.lastGeneration,this.rand);
 }
 published(now:number){this.pendingModel=undefined;this.lastGeneration=now>>>0;}
}

/** PossiblyRemoveVehicle (0x3cd280–370, 0x3cd6cc). Flying traffic keeps
 * its full removal range off screen, even at a high altitude. */
export function ambientAircraftBeyondRange(x:number,y:number,range:number,mission:number|undefined,frontZ:number,fov:number){
 if(mission===MISSION_PLANE_ATTACK_PLAYER_POLICE)return false;
 return beyondVehicleRange(x,y,range,frontZ,cameraGenerationMultiplier(fov));
}

/** Parked vehicles (created by 3) also skip the short 45-unit traffic
 * branch in PossiblyRemoveVehicle at 0x3cd2dc. Only planar distance counts. */
export function beyondVehicleRange(x:number,y:number,range:number,frontZ:number,generation:number){
 const f=Math.fround;
 const normal=frontZ<f(-.9)?70:f(170*generation);
 return f(Math.sqrt(f(x*x+f(y*y))))>f(normal*f(Math.max(170,range)/170));
}

/** FindUnsuspectingTargetPed / Car (0x4d31f0–3458). Each pool is
 * scanned backwards. Distance ignores height, facing uses all three axes. */
export interface FlyoverCandidate<T> {entity:T;slot:number;position:NativeVec;forward:NativeVec}
export function flyoverTarget<T>(candidates:Iterable<FlyoverCandidate<T>>,from:NativeVec,player:NativeVec){
 const f=Math.fround,ox=f(from[0]),oy=f(from[1]),px=f(player[0]),py=f(player[1]),pz=f(player[2]);
 let best:T|undefined,limit=f(9999.9),slot=-1;
 for(const c of candidates){
  const x=f(c.position[0]),y=f(c.position[1]),dx=f(ox-x),dy=f(oy-y);
  // Both searches round the Y product before the fused X and Z additions.
  const d=f(Math.sqrt(f(dx*dx+f(dy*dy))));
  if(!(d<limit||d===limit&&slot>=0&&c.slot>slot))continue;
  const [u,v,w]=c.forward;
  const xy=f(f(px-x)*f(u)+f(f(py-y)*f(v)));
  if(f(f(pz-f(c.position[2]))*f(w)+xy)>0){best=c.entity;limit=d;slot=c.slot;}
 }
 return best;
}

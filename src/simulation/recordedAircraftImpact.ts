import type RAPIER from '@dimforge/rapier3d-compat';
import type {AircraftImpactMotion} from './nativeAircraftImpact';
import {usesRecordingMotion} from './recordingBody';

/** Pre-solver motion for an aircraft or the vehicle it hits. Direct playback
 * disables collision force (Android 0x4087fc–0x408818), but ApplyCollision
 * still uses both vehicles' finite mass and turn mass (0x4a6238, 0x4a6c70).
 * RestoreInfoForCar resets turn and the recording supplies move speed even
 * on pause (0x409bf8, 0x409ec0). Read those speeds directly from the body. */
export function sampleAircraftImpactMotion(body:RAPIER.RigidBody,handling:{mass:number;turnMass:number},
 recordingSlot=-1,heavy=false,boat=false,hitWall=false):AircraftImpactMotion|undefined{
 if(!body.isValid()||!body.isEnabled())return;
 const recorded=!body.isDynamic();
 if(recorded&&!usesRecordingMotion(body,recordingSlot))return;
 return {center:body.worldCom(),move:body.linvel(),turn:body.angvel(),heavy,hitWall,recorded,
  mass:handling.mass,turnMass:boat?Math.fround(handling.turnMass*.5):handling.turnMass,elasticity:boat?.1:undefined};
}

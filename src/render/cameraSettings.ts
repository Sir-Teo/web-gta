export type CameraDistanceMode = 'near' | 'medium' | 'far';
/** A vehicle's zooms end in the bumper view (CCam::Process_1stPerson, MODE_1STPERSON in a car). */
export type VehicleCameraMode = CameraDistanceMode | 'bumper';
export interface CameraSettings { foot: CameraDistanceMode; vehicle: VehicleCameraMode }
export const CAMERA_MODES: readonly CameraDistanceMode[] = ['near', 'medium', 'far'];
export const VEHICLE_CAMERA_MODES: readonly VehicleCameraMode[] = ['near', 'medium', 'far', 'bumper'];
export const DEFAULT_CAMERA: CameraSettings = { foot: 'medium', vehicle: 'medium' };
// Native-informed framing from gta-reversed Camera.cpp Init + SetZoomValueFollowPedScript:
// CCamera::Init sets TargetZoomGroundOne -0.55 / Two 1.5 / Three 3.6 with
// TargetCloseInDist 0.234 and MinRealGroundDist 1.85; script ped zooms are
// 0.25 / 1.50 / 2.90. The former authored 2.8/4.8/6.4 sat ~2x too far, making
// gait and street scale feel wrong and forcing extra scenery to render.
// Road vehicles use the class offsets in nativeVehicleCamera.ts.
const FOOT_DISTANCES = { near: 1.5, medium: 2.9, far: 3.6 };
export function cameraNominalDistance(mode: CameraDistanceMode,scriptZoom?:number) { return scriptZoom??FOOT_DISTANCES[mode]; }
/** The renderer uses the scripted vehicle offset on its existing model-dependent chase distance. */
export function vehicleCameraDistance(distance:number,mode:VehicleCameraMode,scriptZoom?:number){
 return scriptZoom===undefined?distance*vehicleZoomScale(mode):Math.max(.25,distance+scriptZoom);
}
/** Authored fallback for aircraft, trains, boats and vehicles without a road-camera profile. */
export function vehicleZoomScale(mode: VehicleCameraMode) { return mode === 'near' ? .75 : mode === 'far' ? 1.35 : 1; }
export function parseCameraSettings(value: unknown): CameraSettings {
  const data = value && typeof value === 'object' ? value as Partial<CameraSettings> : {};
  const foot = CAMERA_MODES.includes(data.foot as CameraDistanceMode) ? data.foot as CameraDistanceMode : DEFAULT_CAMERA.foot;
  const vehicle = VEHICLE_CAMERA_MODES.includes(data.vehicle as VehicleCameraMode) ? data.vehicle as VehicleCameraMode : DEFAULT_CAMERA.vehicle;
  return { foot, vehicle };
}
export function nextCameraMode(mode: CameraDistanceMode): CameraDistanceMode;
export function nextCameraMode(mode: VehicleCameraMode, vehicle: boolean, bumperAllowed?: boolean): VehicleCameraMode;
/** The next zoom: on foot the three, in a vehicle the three then the bumper view, unless the script disabled it
 * (SET_FIRST_PERSON_IN_CAR_CAMERA_MODE off). */
export function nextCameraMode(mode: VehicleCameraMode, vehicle = false, bumperAllowed = true): VehicleCameraMode {
  const modes = vehicle && bumperAllowed ? VEHICLE_CAMERA_MODES : CAMERA_MODES;
  const at = modes.indexOf(mode);
  return modes[(at + 1) % modes.length];
}
export function readCameraSettings(): CameraSettings {
  try { return parseCameraSettings(JSON.parse(localStorage.getItem('grove-camera-v1') ?? 'null')); }
  catch { return { ...DEFAULT_CAMERA }; }
}
export function saveCameraSettings(settings: CameraSettings) {
  try { localStorage.setItem('grove-camera-v1', JSON.stringify(settings)); } catch { /* Session controls still work without storage. */ }
}

// CCamera::m_nCarZoom. Zero is first person, four is the excluded cinema mode.
const nativeModes:readonly VehicleCameraMode[]=['bumper','near','medium','far'];

/** The host and the script VM share a live zoom. A script change lasts until another
 * command or camera key, but only a key press writes the chosen axis to storage. */
export class LiveCameraSettings implements CameraSettings {
  private readonly saved=readCameraSettings();
  private zoom={carZoom:nativeModes.indexOf(this.saved.vehicle)};
  foot=this.saved.foot;
  bind(camera:{carZoom:number}){
    camera.carZoom=this.zoom.carZoom;
    this.zoom=camera;
  }
  get vehicle(){return nativeModes[this.zoom.carZoom]??'medium';}
  set vehicle(mode:VehicleCameraMode){this.zoom.carZoom=nativeModes.indexOf(mode);}
  cycle(inVehicle:boolean,bumperAllowed:boolean){
    if(inVehicle)this.saved.vehicle=this.vehicle=nextCameraMode(this.vehicle,true,bumperAllowed);
    else this.saved.foot=this.foot=nextCameraMode(this.foot);
    saveCameraSettings(this.saved);
    return inVehicle?this.vehicle:this.foot;
  }
}

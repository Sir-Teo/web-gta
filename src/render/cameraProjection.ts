import type {PerspectiveCamera} from 'three';

// Chosen baseline, not a reconstruction of the unreversed follow-ped/vehicle modes.
export const GAME_CAMERA_FOV = 70;

/** CDraw::SetFOV (Android 0x5d2568) uses the screen aspect for distance
 * calculations. Take the blended lens before browser letterboxing. */
export function mobileDrawFov(lens:number,aspect:number){
  const f=Math.fround;
  return f(f(lens)+f(f(f(f(aspect)-f(4/3))*11)/f(.44444)));
}

// CCamera::Process (Android 0x471c1c–94) stores this separately from
// draw distance. Its input is CDraw::ms_fFOV, including the aspect correction.
export function cameraGenerationMultiplier(drawFov:number){
  const f=Math.fround;
  // A narrow portrait viewport can take the adjusted value below
  // the camera's 3 degree zoom stop. Keep a positive denominator.
  return f(.875*f(70/f(Math.max(3,drawFov))));
}

/** CDraw::CalculateAspectRatio uses 5:4 for the original letterboxed camera.
 * Keep that shot's height on wider displays by showing more to either side. */
export function letterboxedCameraFov(sourceFov:number,aspect:number){
  const reference=5/4;
  if(aspect<=reference)return sourceFov;
  return Math.atan(Math.tan(sourceFov*Math.PI/360)*aspect/reference)*360/Math.PI;
}

/** CameraSize's non-exclusive viewport branch. The source FOV belongs to the
 * larger viewport axis; Three.js expects a vertical angle instead. */
export function windowedCameraProjection(width:number,height:number,sourceFov:number){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||
    !Number.isFinite(sourceFov)||sourceFov<=0||sourceFov>=180){
    throw new Error('Camera projection requires positive viewport dimensions and FOV between 0 and 180 degrees');
  }
  const aspect=width/height,window=Math.tan(sourceFov*Math.PI/360);
  const viewWindowX=window*Math.min(1,aspect),viewWindowY=window*Math.min(1,1/aspect);
  return {aspect,viewWindowX,viewWindowY,verticalFov:Math.atan(viewWindowY)*360/Math.PI};
}

export function applyWindowedCameraProjection(camera:PerspectiveCamera,width:number,height:number,sourceFov:number){
  const projection=windowedCameraProjection(width,height,sourceFov);
  camera.aspect=projection.aspect;camera.fov=projection.verticalFov;camera.updateProjectionMatrix();
}

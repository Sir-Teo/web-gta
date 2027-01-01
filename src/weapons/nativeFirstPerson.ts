import type {Vec3} from '../core/math';
import {WEAPON_FLAG} from './weaponData';

/* First-person weapon modes include weapon.dat's b1stPerson (0x4) rows and the country rifle on Android.
 * - ProcessPlayerWeapon (0x6893ac–434, 0x689804–828 and 0x68a198–1fc) checks type 33 explicitly. Entering
 *   targeting requests mode 34 (M16) for that rifle, sets PEDSTATE_SNIPER_MODE and returns before firing.
 *   Outside the mode these weapons only get PlayerPassiveControlGun on foot.
 * - CamControl (0x46cb54–94) clears the weapon mode and restores the ped state on GetExitTargeting.
 * - CCamera turns the ped to the camera's heading in these modes, PlayerControlZeldaWeapon refuses to jump, and the
 *   walk keys still strafe through ControlGunMove: with a mouse, CPad::GetPedWalkUpDown(ped) reads the left stick.
 * - PC matching CPlayerPed::ProcessWeaponSwitch blocks manual cycling in these modes. Only the camera
 *   allows automatic empty-weapon replacement while looking through the sight. The
 *   default PC bindings give the wheel to PED_SNIPER_ZOOM_IN (up) and ZOOM_OUT (down), with PgUp and PgDn.
 * Cameras:
 * - Rockets: CCam::Process_Rocket (0x511B50): FOV 70, the head bone plus 0.1 up, ClipAlpha's −85.5° to 60°, and a
 *   0.15 near clip plane.
 * - The country rifle, sniper rifle and camera use CCam::Process_M16_1stPerson (Android 0x453a28).
 *   On foot the camera sits 0.1 up and 0.3 behind the head (ducked, 0.5 behind and 0.18 left).
 *   The country rifle stays at 70 (0x458a60–6c, 0x458bf8). The other two start at DefaultFOV 70.
 *   - A wheel notch scales the pending zoom target by 1.084, eased by WellBufferMe(0.5, 0.25) while more than 0.5 off.
 *   - A held zoom key scales the FOV by (255 × TimeStep + 10000) / 10000 per frame.
 *   - The FOV stays between 15 (3 for the camera) and 70.
 * - Mouse look turns by 3 × m_fMouseAccelHorzntl and 4 × m_fMouseAccelVertical per count, times FOV / 80. The Vice City
 *   third-person mouse camera turns by 2.5 and 4 at FOV 70 (SA's Process_FollowPedWithMouse is a stub). So first person
 *   runs at 1.2 × FOV / 70 and FOV / 70 of the browser's third-person rates. */

export type FirstPersonMode='sniper'|'rocket'|'rocketHs'|'camera'|'m16'|'heliCannon';
export const FIRST_PERSON_DEFAULT_FOV=70;
const DEG=Math.PI/180;

/** ProcessPlayerWeapon's on-foot camera selection for the equipped weapon. */
export function firstPersonMode(type:number,info?:{flags:number}):FirstPersonMode|undefined{
 if(!info||type!==33&&!(info.flags&WEAPON_FLAG.firstPerson))return undefined;
 return type===35?'rocket':type===36?'rocketHs':type===34?'sniper':type===43?'camera':'m16';
}
export const isRocketMode=(mode:FirstPersonMode)=>mode==='rocket'||mode==='rocketHs';
export const hasZoom=(mode:FirstPersonMode)=>mode==='sniper'||mode==='camera';

/** Scoped rows of CPad::GetWeapon's WeaponUsesTargetingButton mask
 * 0x381e00000000 (0x49dfb8–e048). Both fire widgets need a fresh press. */
export const usesTargetingButton=(type:number)=>type>=33&&type<=36||type===43;

/** CanPedDuck (0x6978d8–990) checks the active mode. PlayerControlDucked
 * repeats this check before continuing a crouch (0x68b590–594, 0x68b664).
 * Only touch input (no HID) forces a stand in sniper and camera views. */
export function scopeCanDuck(info:{type:number;flags:number},activeMode:FirstPersonMode|undefined,touch:boolean){
 if(touch&&(info.type===34&&activeMode==='sniper'||info.type===43&&activeMode==='camera'))return false;
 return info.type===43||!!(info.flags&WEAPON_FLAG.crouchFire);
}

/** FireM16_1stPerson (Android 0x6fbfe4–6fc0d8) tests the hit after resolving
 * occupants. A non-bike vehicle, its occupants and peds attached to it
 * retain the full triple-range ray, as does every target in mode 45. */
export function firstPersonHitWithinRange(mode:FirstPersonMode|undefined,weaponRange:number,source:Vec3,point:Vec3,nonBikeVehicle:boolean):boolean{
 const f=Math.fround,dx=f(f(point.x)-f(source.x)),dz=f(f(point.z)-f(source.z));
 // Native horizontal Y maps to renderer Z. ARM64 squares Y before FMADD.
 const distance=f(Math.sqrt(f(dx*dx+f(dz*dz))));
 return distance<=f(f(weaponRange)*(nonBikeVehicle||mode==='heliCannon'?3:1));
}

/** The camera source relative to the head bone, in the ped's frame: up, forward and right. */
export function firstPersonSourceOffset(mode:FirstPersonMode,ducked:boolean,bikeMount=false){
 if(isRocketMode(mode))return {up:.1,forward:0,right:0};
 if(bikeMount)return {up:0,forward:0,right:0};
 return ducked?{up:.1,forward:-.5,right:-.18}:{up:.1,forward:-.3,right:0};
}
/** The camera's vertical angle range (radians, up positive). */
export function firstPersonAlphaRange(mode:FirstPersonMode){
 return isRocketMode(mode)?{min:-85.5*DEG,max:60*DEG}:{min:-1.2,max:60*DEG};
}

export interface AttachedAim {yaw:number;pitch:number;limit:number;verticalLimit?:number}

/** CCam::Process_M16_1stPerson. The outer quarter of each arc eases
 * back toward its centre. A large input still stops at the hard edge. */
function softLimit(delta:number,limit:number,timeStep:number){
 const excess=Math.abs(delta)-.75*limit;
 if(excess<=0)return delta;
 const correction=Math.max(excess*.05*timeStep,Math.abs(delta)-limit);
 return delta-Math.sign(delta)*correction;
}

export function limitAttachedAim(view:{yaw:number;pitch:number},mount:AttachedAim,timeStep:number){
 const d=view.yaw-mount.yaw;
 const yaw=Math.atan2(Math.sin(d),Math.cos(d));
 view.yaw+=softLimit(yaw,mount.limit,timeStep)-yaw;
 const pitch=view.pitch-mount.pitch;
 const arc=mount.verticalLimit??(pitch<0?60:85.5)*DEG;
 const corrected=mount.pitch+softLimit(pitch,arc,timeStep);
 view.pitch=Math.max(-1.2,Math.min(1.2,corrected));
}

/** Mouse look per count as multiples of the third-person yaw (0.003) and pitch (0.002) rates. The absolute speed is the
 * port's own; CCam::Process_Rocket fixes the proportion: yaw 3 × 0.0025 and pitch 4 × 0.0015 per count, both × FOV / 80,
 * so the vertical turns at 0.8 of the horizontal rate at any FOV (1.44 × 0.002 = 0.8 × 1.2 × 0.003). */

/** CCam::WellBufferMe for a non-angle value. */
export function wellBufferMe(target:number,value:{current:number;speed:number},maxSpeed:number,acceleration:number,timeStep:number){
 const targetSpeed=(target-value.current)*maxSpeed;
 value.speed+=acceleration*(targetSpeed-value.speed)*timeStep;
 if(targetSpeed<0&&value.speed<targetSpeed||targetSpeed>0&&value.speed>targetSpeed)value.speed=targetSpeed;
 value.current+=value.speed*Math.min(10,timeStep);
}

/** Process_M16_1stPerson's FOV, TargetFOV and FOVSpeed. */
export class FirstPersonZoom{
 fov=FIRST_PERSON_DEFAULT_FOV;target=FIRST_PERSON_DEFAULT_FOV;speed=0;
 reset(){this.fov=this.target=FIRST_PERSON_DEFAULT_FOV;this.speed=0;}
 /** One camera frame. `notch` is +1 for a wheel notch in and −1 out; `held` is +1 while zoom in is held, −1 out;
  * `pinch` is how far two fingers on a touch screen have spread (above 1) or closed (below) since the last frame, as the
  * mobile ports' scope zooms: what lies under them grows or shrinks with them. */
 update(mode:FirstPersonMode,timeStep:number,notch=0,held=0,pinch=1){
  if(!hasZoom(mode)){this.fov=this.target=FIRST_PERSON_DEFAULT_FOV;this.speed=0;return this.fov;}
  if(pinch>0&&pinch!==1){
   const fov=Math.atan(Math.tan(this.fov*Math.PI/360)/pinch)*360/Math.PI;
   this.fov=this.target=Math.max(mode==='camera'?3:15,Math.min(FIRST_PERSON_DEFAULT_FOV,fov));this.speed=0;
  }
  // PC DirectInput reports 120 counts per wheel detent. Successive
  // notches adjust the target even while the lens is still moving.
  if(notch){
   const scale=1+Math.abs(notch)*120*7/10000;
   this.target=notch>0?this.target/scale:this.target*scale;
  }
  else if(held){
   const scale=(255*timeStep+10000)/10000;
   this.fov=held<0?this.fov*scale:this.fov/scale;this.target=this.fov;this.speed=0;
  }
  if(!held||notch){
   if(Math.abs(this.target-this.fov)>.5){const v={current:this.fov,speed:this.speed};wellBufferMe(this.target,v,.5,.25,timeStep);this.fov=v.current;this.speed=v.speed;}
   else this.speed=0;
  }
  const min=mode==='camera'?3:15;
  this.target=Math.max(min,Math.min(FIRST_PERSON_DEFAULT_FOV,this.target));
  this.fov=Math.max(min,Math.min(FIRST_PERSON_DEFAULT_FOV,this.fov));
  return this.fov;
 }
}

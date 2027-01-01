import {Vector3} from 'three';
import {nativeAtanOfXY,nativeRadianDelta} from '../core/nativeAtan';
import {MODE_CAM_ON_A_STRING,MODE_FIXED,MODE_FOLLOWPED,SWITCH_INTERPOLATION,type ScmCamera} from '../engine/ScmCamera';

export interface CameraSample {source:Vector3;target:Vector3;up:Vector3;fov:number}
const sample=():CameraSample=>({source:new Vector3(),target:new Vector3(),up:new Vector3(),fov:0});
function copy(to:CameraSample,from:CameraSample){
 to.source.copy(from.source);to.target.copy(from.target);to.up.copy(from.up);to.fov=from.fov;
}
const f=Math.fround;
const heading=({source,target}:CameraSample)=>nativeAtanOfXY(target.x-source.x,source.z-target.z);
const ease=(t:number)=>f(.5-.5*f(Math.cos(f(f(t)*f(Math.PI)))));
interface Timing {stop:number;catchUp:number;duration:number}

/** StartTransition (Android 0x46f354–618). Script parameters apply to
 * subsequent switches, including a new target in the same fixed mode.
 * Returning to the player has a separate, faster target clock. */
function timing(camera:ScmCamera,previous:number){
 const restore=camera.lookingAtPlayer;
 let source:Timing;
 if(!restore&&camera.scriptParametersSetForInterp){
  source={stop:camera.scriptPercentageInterToStopMoving,catchUp:camera.scriptPercentageInterToCatchUp,duration:camera.scriptTimeForInterpolation};
 }else if(previous===MODE_FOLLOWPED&&camera.modeToGoTo===MODE_CAM_ON_A_STRING){
  source={stop:f(.1),catchUp:f(.9),duration:750};
 }else if(previous===MODE_FOLLOWPED&&camera.modeToGoTo===MODE_FOLLOWPED){
  source={stop:f(.1),catchUp:f(.9),duration:350};
 }else if(previous===MODE_FIXED){
  source={stop:f(.05),catchUp:f(.95),duration:1350};
 }else{
  source={stop:.25,catchUp:.75,duration:1350};
 }
 return {source,target:restore?{stop:0,catchUp:1,duration:600}:source,restore};
}

function phase(elapsed:number,t:Timing){
 const fraction=t.duration?f(Math.min(elapsed,t.duration)/t.duration):1;
 return fraction<=t.stop
  ?{stopping:true,k:t.stop?ease(f(t.stop-fraction)/t.stop):0}
  :{stopping:false,k:t.catchUp?ease(f(fraction-t.stop)/t.catchUp):1};
}

function blend(out:Vector3,from:Vector3,speed:Vector3,stop:Vector3,to:Vector3,p:ReturnType<typeof phase>){
 if(p.stopping){
  out.copy(from).addScaledVector(speed,p.k);
  stop.copy(out);
 }else out.lerpVectors(stop,to,p.k);
}

/** CCamera::Process samples the active camera every update. It blends
 * two points in world space, not yaw and pitch or a pair of unit rays.
 * Recompute the destination as a tracked actor or vehicle moves. */
export class ScriptCameraTransition {
 private readonly previous=sample();
 private readonly speed=sample();
 private readonly cached=sample();
 private readonly front=new Vector3();
 private readonly viewUp=new Vector3();
 private readonly from=sample();
 private readonly initialSpeed=sample();
 private readonly stopped=sample();
 private readonly output=sample();
 private owner?:ScmCamera;
 private mode=MODE_FOLLOWPED;
 private sampledAt=-1;
 private transition?:ReturnType<typeof timing>&{start:number};
 private activeFov=70;
 private liveHeading=0;
 get running(){return !!this.transition;}
 get restoring(){return !!this.transition?.restore;}
 /** The result is borrowed until the next camera sample. Speeds are one
  * camera update's displacement, independent of the interval in ms. */
 step(camera:ScmCamera|undefined,now:number,live:CameraSample,vehicle=false,glancing=false){
  if(!camera){this.owner=undefined;this.transition=undefined;return live;}
  now=now>>>0;
  const first=this.owner!==camera,request=camera.startInterScript;
  // CCamera::CamControl consumes m_bRestoreByJumpCut independently of
  // the last switch type. MUSIC3 cuts out of the pier shot, then mission
  // cleanup requests an interpolated Restore before this camera update.
  const cut=request&&(camera.restoreByJumpCut||camera.typeOfSwitch!==SWITCH_INTERPOLATION);
  if(first){this.owner=camera;this.transition=undefined;}
  if(request){
   camera.acceptSwitch();
   if(first||cut)this.transition=undefined;
   else if(camera.lookingAtPlayer&&this.mode===camera.modeToGoTo){
    // CamControl (0x46b9c0) consumes a redundant restore without
    // starting or restarting a transition in the same follow mode.
    if(this.transition)this.transition.restore=true;
   }else{
    const settings=timing(camera,this.mode);
    // A second order during the move starts at the last interpolated
    // position, look point and raw up. The FOV comes from the active slot.
    copy(this.from,this.transition?this.cached:this.previous);
    // Except between ped and car follow, Init resets the live slot.
    // Interrupted shots already have their own cached up vector.
    const reuse=this.mode===MODE_FOLLOWPED&&camera.modeToGoTo===MODE_CAM_ON_A_STRING||
      this.mode===MODE_CAM_ON_A_STRING&&camera.modeToGoTo===MODE_FOLLOWPED;
    if(!reuse){
     this.liveHeading=0;
     if(!this.transition)this.from.up.set(0,1,0);
    }else if(!this.transition)this.liveHeading=heading(this.previous);
    this.from.fov=this.activeFov;
    copy(this.initialSpeed,this.speed);
    copy(this.stopped,this.from);
    copy(this.cached,this.from);
    this.transition=settings.source.duration?{...settings,start:now}:undefined;
   }
  }
  this.mode=camera.lookingAtPlayer?(vehicle?MODE_CAM_ON_A_STRING:MODE_FOLLOWPED):camera.modeToGoTo;
  this.activeFov=live.fov;
  const t=this.transition;
  if(t&&now>((t.start+t.source.duration)>>>0))this.transition=undefined;
  // CCam::Process (0x4538a4, 0x45391c, 0x453944) cancels the switch
  // when the player looks to the side or back in a vehicle.
  const cancel=!!this.transition&&this.mode===MODE_CAM_ON_A_STRING&&vehicle&&glancing;
  if(cancel)this.transition=undefined;
  const current=this.transition?this.interpolate(this.transition,now,live):live;
  if(first||request||cancel||this.sampledAt!==now){
   // KeepTrackOfTheSpeed (0x46443c). Repeated draws of a held frame
   // cannot advance the blend or erase its incoming motion.
   // A cut resets vector speed for one sample, but not the FOV delta.
   // During a transition the live heading check precedes speed sampling
   // (0x471244–284). A sharp turn suppresses prediction on interruption.
   let reset=first||cancel||cut;
   if(this.transition){
    const yaw=heading(live);
    reset=reset||Math.abs(nativeRadianDelta(yaw,this.liveHeading))>f(.3);
    this.liveHeading=yaw;
   }
   const old=reset?current:this.previous,s=this.speed;
   s.source.subVectors(current.source,old.source);
   s.target.subVectors(current.target,old.target);
   // KeepTrack samples the camera basis after orthogonalization. The
   // raw up stored for an interruption is independent of this delta.
   const up=this.viewUp.copy(current.up);
   if(this.transition){
    const front=this.front.subVectors(current.target,current.source).normalize();
    up.addScaledVector(front,-up.dot(front)).normalize();
   }
   s.up.subVectors(up,reset?up:old.up);
   s.fov=first?0:current.fov-this.previous.fov;
   copy(this.previous,current);
   this.previous.up.copy(up);
   this.sampledAt=now;
  }
  return current;
 }

 private interpolate(t:NonNullable<ScriptCameraTransition['transition']>,now:number,live:CameraSample){
  const elapsed=(now-t.start)>>>0;
  const source=phase(elapsed,t.source),target=t.source===t.target?source:phase(elapsed,t.target);
  const out=this.output,start=this.from,speed=this.initialSpeed,stop=this.stopped;
  blend(out.source,start.source,speed.source,stop.source,live.source,source);
  blend(out.target,start.target,speed.target,stop.target,live.target,target);
  blend(out.up,start.up,speed.up,stop.up,live.up,source);
  // CDraw::SetFOV receives the last stop sample during catch-up
  // (0x471820, 0x471bdc). FindCamFOV reads the live camera separately.
  if(source.stopping)stop.fov=start.fov+source.k*speed.fov||1;
  out.fov=stop.fov;
  if(t.restore){
   const dx=out.source.x-out.target.x,dz=out.source.z-out.target.z,d=Math.hypot(dx,dz);
   if(d<1.3){
    out.source.x=out.target.x+(d?dx/d:1)*1.3;
    out.source.z=out.target.z+(d?dz/d:0)*1.3;
    if(source.stopping)stop.source.copy(out.source);
   }
  }
  // During deceleration the interrupt target is the stop sample,
  // even when the shorter restore target clock is already catching up.
  copy(this.cached,out);
  if(source.stopping)this.cached.target.copy(stop.target);
  if(t.restore)out.up.set(0,1,0);
  return out;
 }
}

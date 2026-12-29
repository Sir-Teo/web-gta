import type {NativeAnimation} from '../assets/ifp';
import type {CabDriver,TrainCabEntry,TrainCabExit} from './nativeTrainCab';
import {TrainPassengerTurnover} from './nativeTrainPassengers';
import {NativeClumpAlpha} from './nativeClumpAlpha';
import {bindClumpAlpha} from '../render/nativeClumpAlpha';
import {bindNativeCarPaint,type NativeCarColors} from '../render/nativeCarPaint';
import RAPIER from '@dimforge/rapier3d-compat';
import {Group,type Scene} from 'three';
import {modelObject} from '../assets/ModelObjects';
import {nativePhysicalAmbientState,setNativePhysicalLighting} from '../assets/nativeMaterial';
import {nativeContactLightMultiplier} from './nativeContactLighting';
import type {NativePointLights} from '../world/nativePointLights';
import {NativeCarReflection} from '../assets/nativeCarEnvMap';
import {installNativeVehicleBody} from './nativeVehicleBody';
import {prepareHandling} from './nativeHandling';
import {modelDummy,nativeCarSeatPose,nativeSeatPosition} from '../vehicle/nativeSeatPosition';
import {syncFrozenVehicle} from './nativeFrozenVehicle';
import {recordingVehicle,rotationFromNativeRows,usesRecordingMotion,type RecordedVehicle} from './recordingBody';
import type {CarRecordingVehicle} from '../engine/carRecordingPlayback';
import {NativeTrainCarriage,type TrainCarriageModel} from './nativeTrain';
import {TRAIN_STATIONS,type TrainTrack} from './nativeTrainTracks';
import type {openStaticWorldVehicles} from '../assets/staticWorldVehicles';
/* A train carriage in the browser: its model, drawn where CTrain::ProcessControl puts it, and a kinematic body.
 * ProcessControl sets a carriage's matrix outright each frame and CPhysical's collision code moves nothing on the
 * rails, so the body is moved to the carriage's place and pushes what it meets. */
type Asset=Awaited<ReturnType<Awaited<ReturnType<typeof openStaticWorldVehicles>>['load']>>;
/** handling.cfg's rows for the train handlings (cHandlingDataMgr's VT_ indices). */
const TRAIN_HANDLING_IDS:Readonly<Record<string,number>>={TRAM:43,FREIGHT:98,STREAK:99,FREIFLAT:126,CSTREAK:127};

/** What ProcessControl reads of a carriage's model. */
export function trainCarriageModel(asset:Asset):TrainCarriageModel{
 const b=asset.collision!.bounds;
 return {model:asset.vehicle.id,boxLength:b.max[1]-b.min[1],boxMinZ:b.min[2],suspensionLowerLimit:asset.handling.values.suspensionLowerLimit};
}

export class WorldTrain {
 private readonly alphaBinding=bindClumpAlpha(()=>this.visual?.materialBindings??[]);
 private readonly clumpAlpha=new NativeClumpAlpha(this.alphaBinding);
 get alpha(){return this.clumpAlpha.value;}
 setClumpAlpha(value:number){this.clumpAlpha.set(value);}
 readonly root=new Group();readonly modelId:number;readonly body:RAPIER.RigidBody;
 readonly reflection=new NativeCarReflection();
 private readonly physical:ReturnType<typeof installNativeVehicleBody>;
 readonly maxFlatVelocity:number;
 private visual?:ReturnType<typeof modelObject>;private ambient=nativePhysicalAmbientState();
 disposed=false;
 /** What main's script-vehicle host reads of any vehicle: the body under `car`, the heading as WorldCar's (the body's
  * yaw turned half round), health and the burning and wrecked flags, which nothing here changes. */
 readonly car:{body:RAPIER.RigidBody;root:Group};
 locked=false;health=1000;wrecked=false;onFire=false;canBeDamaged=true;frozen=false;
 settleSpawnGround?:()=>boolean;
 recordingSlot=-1;recordingControls?:RecordedVehicle['recordingControls'];
 private playbackVehicle?:CarRecordingVehicle;
 get missionCar(){return this.carriage.missionTrain;}
 set missionCar(mission:boolean){this.carriage.missionTrain=mission;}
 occupied=false;readonly train=true;
 // The Streak coach uses the driver's seat to run TRAINS but receives no pedals.
 get passengerCoach(){return this.modelId===570;}
 /** The current NPC driver, including a script replacement. A right-side
  * shuffle can finish while that driver is still stepping out. */
 engineDriver?:CabDriver;
 cabEntry?:TrainCabEntry;
 cabExit?:TrainCabExit;
 readonly turnover=new TrainPassengerTurnover();
 // GetPositionToOpenCarDoor (ARM64 64d1d0–64d328) uses COACH_inL's
 // final root on both sides, and the collision floor for the height.
 coachDoorLocal(side=this.carriage.clockwise?1:-1){
  const seat=this.seatPose('driver').local;
  return {x:side*(Math.abs(seat.x)+this.asset.handling.values.seatOffset+1.462890625),
   y:seat.y-2.015625,z:this.carriage.model.boxMinZ+.95};
 }
 /** Line up around the same inL endpoint on both sides (64fe44–6500c8).
  * The live side-specific root contributes the rest. Only the height
  * interpolates to the sill during the outer half of the clip. */
 coachClipAnchor(clip:NativeAnimation,fractionOutside:number,side=this.carriage.clockwise?1:-1,outsideZ?:number){
  const seat=this.seatPose('driver').local,door=this.coachDoorLocal(side);
  const root=clip.tracks.find(t=>t.boneId===0&&t.translations)?.translations;
  if(!root?.length)return seat;
  const entry=clip.name.toLowerCase().includes('_in'),a=entry?root.length-3:0,b=entry?0:root.length-3;
  const f=Math.min(1,Math.max(0,fractionOutside)),inside=Math.min(1,2*(1-f));
  return {x:door.x-side*this.asset.handling.values.seatOffset*(1-f),y:door.y,
   z:(seat.z-root[a+2])*inside+((outsideZ??door.z)-root[b+2])*(1-inside)};
 }
 coachExitFoot(world:RAPIER.World,side?:number){
  return this.doorFoot(world,this.coachDoorLocal(side));
 }
 doorFoot(world:RAPIER.World,local:{x:number;y:number;z:number}){
  return this.doorSurface(world,local).foot;
 }
 doorSurface(world:RAPIER.World,local:{x:number;y:number;z:number}){
  const c=this.carriage;
  const at=(i:number)=>c.position[i]+c.right[i]*local.x+c.forward[i]*local.y+c.up[i]*local.z;
  const x=at(0),z=-at(1),from=at(2)+.5;
  const ray=new RAPIER.Ray({x,y:from,z},{x:0,y:-1,z:0});
  const hit=world.castRay(ray,5,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  return {foot:{x,y:hit?from-hit.timeOfImpact:at(2)-.95,z},supported:!!hit};
 }
 jumpSeconds?:number;
 // CTrain's constructor overrides the generic door count at +0x5ec (ARM64 0x6d3640–4c).
 readonly maximumPassengers=5;
 /** CPed::GetSeatPositionInVehicle treats trains as class 6. The front dummy
  * is mirrored for the driver. A missing dummy supplies a zero vector. */
 seatPose(seat:'driver'|number){
  const {model,handling}=this.asset;
  const local=nativeSeatPosition({front:modelDummy(model.frames,'ped_frontseat'),back:modelDummy(model.frames,'ped_backseat')},seat);
  return nativeCarSeatPose(local,seat,handling.values.animationGroup??0);
 }
 private doorAngles?:{left:number;right:number};
 /** CTrain::OpenDoor (6d6214–63b0) tests CDoor::IsClosed before moving.
  * The 570 starts at angle zero but compares against .25. CDoor::Open
  * stores ratio × 1.25 independently of the visible panel translation. */
 private moveDoor(side:'left'|'right',ratio:number,onSound?:(level:60|120)=>void){
  const angles=this.doorAngles??={left:0,right:0};
  const closed=this.passengerCoach ? .25 : 0;
  const open=this.passengerCoach?1.25:Math.fround((side==='left'?-1:1)*.4*Math.PI);
  const wasClosed=angles[side]===closed,request=Math.fround(ratio);
  angles[side]=Math.fround(Math.min(1,request)*open);
  if(wasClosed){
   if(angles[side]!==closed)onSound?.(60);
  }else if(request===0)onSound?.(120);
 }
 /** CTrain::OpenDoor (6d63d4–6440) preserves the native dummy position
  * and rotates around Z. The 570's sliding doors use a different branch. */
 setCabDoor(side:'left'|'right',ratio:number,onSound?:(level:60|120)=>void){
  if(this.modelId!==537&&this.modelId!==538)return;
  const left=side==='left',frame=this.visual?.root.getObjectByName(left?'door_lf_dummy':'door_rf_dummy');
  if(!frame)return;
  this.moveDoor(side,ratio,onSound);
  const e=frame.matrix.elements,x=e[12],y=e[13],z=e[14];
  const angle=(left?-1:1)*.4*Math.PI*Math.min(1,ratio);
  frame.matrix.makeRotationZ(angle).setPosition(x,y,z);
  frame.matrixWorldNeedsUpdate=true;
 }
 /** CTrain::OpenDoor 6d63dc–63f8. The passenger car translates along
  * native Y to the absolute position, preserving the dummy's X and Z. */
 setCoachDoor(side:'left'|'right',ratio:number,onSound?:(level:60|120)=>void){
  if(!this.passengerCoach)return;
  const frame=this.visual?.root.getObjectByName(side==='left'?'door_lf_dummy':'door_rf_dummy');
  if(!frame)return;
  this.moveDoor(side,ratio,onSound);
  frame.matrix.elements[13]=.25+Math.max(0,Math.min(1,ratio));
  frame.matrixWorldNeedsUpdate=true;
 }
 get name(){return this.asset.vehicle.gameName;}
 /** Transfer the velocity of the rail body to the collision solver on derailment. */
 derail(){
  const c=this.carriage;if(c.notOnARailRoad)return;
  c.notOnARailRoad=true;
  this.turnover.clear();
  this.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  this.body.setGravityScale(1,true);
  this.body.setLinvel({x:c.moveSpeed[0]*50,y:c.moveSpeed[2]*50,z:-c.moveSpeed[1]*50},true);
  this.body.setAngvel({x:0,y:c.turnSpeed*50,z:0},true);
 }
 private nativeBodyCache?:{mass:number;turnMass:number;boundsMin:{x:number;y:number;z:number};boundsMax:{x:number;y:number;z:number}};
 /** Handling mass and turn mass with the collision model's bounds (native units), as WorldCar gives the strike rules. */
 get nativeBody(){if(!this.nativeBodyCache){const b=this.asset.collision!.bounds,h=this.asset.handling.values;this.nativeBodyCache={mass:h.mass,turnMass:h.turnMass,boundsMin:{x:b.min[0],y:b.min[1],z:b.min[2]},boundsMax:{x:b.max[0],y:b.max[1],z:b.max[2]}};}return this.nativeBodyCache;}
 get modelFlags(){return this.asset.handling.values.modelFlags??0;}
 /** CTrain::FindSideStationIsOn (0x6F5EF0) selects by direction. The final
  * CTaskSimpleCarSetPedOut placement is unreversed. In the browser, a second
  * track can separate the open door from the walkable platform. */
 exitFoot(world:RAPIER.World,doorSide?:-1|1){
  const b=this.nativeBody,c=this.carriage,p=this.body.translation();
  const station=!c.notOnARailRoad&&TRAIN_STATIONS.some(([x,y,z])=>Math.hypot(x-p.x,y+p.z,z-p.y)<60);
  const side=doorSide??(station&&!c.clockwise?-1:1);
  const frame=this.asset.model.frames.find(f=>f.name.toLowerCase()===(side>0?'door_rf_dummy':'door_lf_dummy'));
  const along=frame?.matrix[13]??0;
  let edge=side>0?b.boundsMax.x:-b.boundsMin.x,rx=c.right[0]*side,ry=c.right[1]*side;
  if(c.notOnARailRoad){
   // A rolled carriage's local right can be vertical. Exit perpendicular to the
   // horizontal track of the body, clearing the projected roof or floor too.
   const [fx,fy]=c.forward,length=Math.hypot(fx,fy);
   rx=length?fy/length:1;ry=length?-fx/length:0;
   const width=rx*c.right[0]+ry*c.right[1],height=rx*c.up[0]+ry*c.up[1];
   edge=width*(width<0?b.boundsMin.x:b.boundsMax.x)+height*(height<0?b.boundsMin.z:b.boundsMax.z);
  }
  const point=(offset:number)=>{
   const x=p.x+c.forward[0]*along+rx*offset,z=p.z-c.forward[1]*along-ry*offset;
   const ray=new RAPIER.Ray({x,y:p.y+1,z},{x:0,y:-1,z:0});
   const hit=world.castRay(ray,5,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
   return {x,y:hit?p.y+1-hit.timeOfImpact:undefined,z};
  };
  const near=point(edge+1);
  if(station&&frame){
   const sill=p.y+frame.matrix[14],end=edge+2*(b.boundsMax.x-b.boundsMin.x);
   // Require two level samples near the sill height, past the rails and sloped lip.
   let last=near;
   for(let d=edge+1.5;d<=end;d+=.5){
    const next=point(d);
    if(last.y!==undefined&&next.y!==undefined&&next.y>=sill-.8&&next.y<=sill+.35&&Math.abs(next.y-last.y)<.1)
     return {x:next.x,y:next.y,z:next.z};
    last=next;
   }
  }
  return {x:near.x,y:near.y??p.y+b.boundsMin.z+.3,z:near.z};
 }
 get boundRadius(){const b=this.asset.collision!.bounds;return Math.hypot(Math.max(-b.min[0],b.max[0]),Math.max(-b.min[1],b.max[1]),Math.max(-b.min[2],b.max[2]));}
 heading(){const q=this.body.rotation();return Math.atan2(-2*(q.x*q.z+q.w*q.y),-(1-2*(q.x*q.x+q.y*q.y)));}
 /** `colors`: CVehicleModelInfo::ChooseVehicleColour's paint for the carriage's colour-coded materials (the engine's
  * livery; unpainted, those materials keep carcols' placeholder magenta and green). */
 constructor(world:RAPIER.World,scene:Scene,readonly asset:Asset,readonly carriage:NativeTrainCarriage,private readonly track:TrainTrack,colors?:NativeCarColors,readonly colourIndices:readonly number[]=[0,0,0,0]){
  this.modelId=asset.vehicle.id;
  const id=TRAIN_HANDLING_IDS[asset.vehicle.handling]??98;
  const handling=prepareHandling(asset.handling,id);
  this.maxFlatVelocity=handling.maxFlatVelocity;
  this.physical=installNativeVehicleBody(world,asset.collision!,handling,{position:{x:0,y:-1000,z:0},rotation:{x:0,y:0,z:0,w:1}},{friction:.5,restitution:.05});
  this.body=this.physical.body;this.car={body:this.body,root:this.root};
  this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  this.reflection.useModel(asset.model);
  try{this.visual=modelObject(asset.model,asset.textures,undefined,undefined,{worldLighting:true,ambient:this.ambient,carEnv:this.reflection.state});if(colors)bindNativeCarPaint(this.visual.materialBindings,asset.textures.find(t=>t.name==='vehiclelights128')).setColors(colors);this.root.add(this.visual.root);}
  catch{this.visual=undefined;}
  scene.add(this.root);
  this.applyPose(true);this.update();
 }
 /** The iOS playback update projects the new matrix and move speed onto the track after each sample. */
 get recordingVehicle():CarRecordingVehicle{
  if(this.playbackVehicle)return this.playbackVehicle;
  const body=recordingVehicle(this,RAPIER.RigidBodyType.KinematicPositionBased),c=this.carriage;
  const projectOntoTrack=()=>{
   const [x,y,z]=c.position;
   c.setPositionOnTrack(this.track,{x,y,z});
  };
  return this.playbackVehicle={...body,get renderScorched(){return body.renderScorched;},
   setMatrix:matrix=>{
    body.setMatrix(matrix);
    c.position=matrix.position;c.right=matrix.right;c.forward=matrix.forward;c.up=matrix.up;
   },
   getMoveSpeed:()=>c.moveSpeed,
   setMoveSpeed:speed=>{c.moveSpeed=speed;body.setMoveSpeed(speed);},
   onPlaybackMoved:projectOntoTrack,
  };
 }
 /** The carriage's matrix, native, onto the body: at once the first time, and as the next kinematic step after. */
 applyPose(now=false){
  if(this.carriage.notOnARailRoad)return;
  if(!now){
   if(this.frozen){syncFrozenVehicle(this.body,true);return;}
   if(usesRecordingMotion(this.body,this.recordingSlot))return;
  }
  const c=this.carriage,p=c.position,q=rotationFromNativeRows(c.right,c.forward),t={x:p[0],y:p[2],z:-p[1]};
  // Rapier skips the next kinematic step while another area is active.
  // Keep the carriage pose current so returning cannot sweep a whole route.
  if(now||!this.body.isEnabled()){this.body.setTranslation(t,true);this.body.setRotation(q,true);}
  else{this.body.setNextKinematicTranslation(t);this.body.setNextKinematicRotation(q);}
 }
 update(){const t=this.body.translation(),q=this.body.rotation();this.root.position.set(t.x,t.y,t.z);this.root.quaternion.set(q.x,q.y,q.z,q.w);}
 contactBrightness(_night:number){return this.carriage.contactSurfaceBrightness;}
 setLighting(rgb:readonly number[]|undefined,multiplier:number,night:number,lights?:NativePointLights,worldAmbient?:readonly number[]){
  const contact=worldAmbient?nativeContactLightMultiplier(worldAmbient,this.contactBrightness(night)):1;
  const darkening=setNativePhysicalLighting(this.ambient,rgb,multiplier*contact,contact,this.root,lights);
  this.reflection.update(contact*darkening,this.root.position,this.root.quaternion);
  this.visual?.setNight(night);
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;
  this.engineDriver?.discard();this.engineDriver=undefined;
  this.turnover.clear();
  this.root.removeFromParent();this.visual?.dispose();this.physical.dispose();
 }
}

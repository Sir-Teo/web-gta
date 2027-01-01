import {processNativeBuoyancy,type NativeVec} from './nativeBuoyancy';
import {applyHangingGravity,hangingCentre,hangingInertia} from './hangingObject';
import {cargoSphere,trainScanContains,trainScanWindow,type TrainScanWindow} from './nativeTrainScan';
import type {PropMotion} from './vehiclePropContacts';
import type {AimCandidate} from '../input/aimAssist';
import type {ResidentModel} from '../assets/residentModels';
import type {ScriptModel} from '../engine/ScmModelRequests';
import {inArea} from '../engine/areaCode';
import {registerObjectCamera} from './objectCamera';
import type {ObjectDataRecord} from '../assets/objectData';
import {blastObject,type ObjectBlast} from './objectBlast';
import {shootObject,type ObjectShot} from './objectGunfire';
import {COL_DAMAGE_EFFECT} from './nativeObjectDamage';
import {stepDoorHinge} from './doorHinge';
import RAPIER from '@dimforge/rapier3d-compat';
import {Group,Matrix4,Quaternion,Vector3,type Scene} from 'three';
import {installNativeCollisionMatrix} from './nativeCollision';
import {isGlassDefinition,newGlassState} from './nativeGlass';
import {rotationFromNativeRows} from './recordingBody';
import {nativePoolBallStep,type PoolPoint,type PoolTable} from './nativePoolBall';
import {nativePoolContactFriction,nativePoolControl,type PoolFrictionState} from './nativePoolFriction';
import {POOL_BALL_ROLLING_SOLVER_GROUPS,POOL_BALL_FALLING_SOLVER_GROUPS,SCRIPT_OBJECT_SOLVER_GROUPS,SCRIPT_OBJECT_MESH_SOLVER_GROUPS} from './solverGroups';
import {objectIntersectsObject,objectIntersectsWorld,objectQueryGeometry,type ObjectQueryGeometry,type ObjectClearance} from './nativeObjectIntersection';
import {isRoadBarrierModel,weaveObjectOffsets,type RoadBarrier,type WeaveObject} from '../vehicle/nativeCarCtrl';
import {objectWalkRoundFootprint} from '../ped/nativeWalkRoundObject';
import {colChunkNames,readCol,type ColModel} from '../assets/col';
import {readImgEntry,type ImgEntry} from '../assets/img';
import {readDff} from '../assets/dff';
import {orderedConcurrent} from '../assets/orderedConcurrent';
/** Native Z-up model space into the renderer's axes: the colliders are baked in the model's own frame, and the body
 * then carries the object's turn and position. */
const NATIVE_AXES=new Matrix4().makeRotationX(-Math.PI/2),FROM_RENDERER=new Matrix4().makeRotationX(Math.PI/2);
const POSE=new Quaternion();
/* Turning a record into a transform needs no new objects: the same few are reused every time, because this
 * runs once per script object per frame and the script's objects mostly stand still. */
const TURN=new Quaternion(),TILT=new Quaternion(),UP=new Vector3(0,1,0),EAST=new Vector3(1,0,0),NORTH=new Vector3(0,0,1);
const SEARCH_CENTRE=new Vector3();
const nonzero=(v:PoolPoint)=>v.x!==0||v.y!==0||v.z!==0;
/** Position, heading, three rotation angles, scale and the optional matrix's right and forward axes. */
const TRANSFORM_FIELDS=15;
type ObjectCollision='off'|'solid'|'attached-target';
import {buildingLightingState} from '../assets/buildingMaterial';
import {TexturePool} from '../assets/TexturePool';
import {nativeAmbientState,nativePhysicalAmbientState,setNativePhysicalLighting} from '../assets/nativeMaterial';
import {isMobileBuildingAtomic} from '../assets/buildingPipelines';
import type {NativePointLights} from '../world/nativePointLights';
import {DEFAULT_CONTACT_SURFACE_BRIGHTNESS} from '../world/nativePostEffects';
import {DEFAULT_COLLISION_LIGHT,nativeContactBrightness} from '../assets/collisionLighting';
import {nativeContactLightMultiplier} from './nativeContactLighting';
import {setNativeScorched} from '../assets/nativeScorched';
import {placementFade} from '../render/placementFade';
import {openStaticWorld} from '../assets/staticWorldArchive';
import {ModelReadCache,readModel} from '../assets/readModel';
import {modelObject} from '../assets/ModelObjects';
import type {IdeAssociation} from '../assets/ide';
import type {ScenePart} from '../assets/scene';
import type {WorldAttractor} from './nativeScene';
import type {ScmObject,ScmObjects} from '../engine/ScmObjects';
import type {NativeAnimation} from '../assets/ifp';
import {animationTime,sampleTrack,type TrackPose} from '../animation/sample';
/** How long a failed script-object read is remembered before it is tried again. */
const SCRIPT_OBJECT_RETRY_MS=2000;
const IDLE_OBJECT_MODELS=32;
/* The objects a script makes, drawn where the runtime says they are.
 *
 * ScmObjects already holds everything CObject carries for the script — position, heading, the full rotation,
 * the scale, whether it uses collision — and says in as many words that a host mirrors each record into the
 * world it draws. This is that host. It owns no state of its own beyond the models it has loaded and the group
 * each object is drawn in: every frame it is handed the runtime's own records and puts each one where it says.
 *
 * A model the archive does not carry draws nothing, as CStreaming renders nothing for a model it cannot load,
 * and the object still exists for every question the script asks about it. */
const UNIT=new Vector3(1,1,1);
/** An object clump's frames under a clip, as FrameUpdateCallBackNonSkinned poses them: each frame's matrix is
 * rebuilt from the key's rotation and, when the track has one, its translation (else the frame's own position),
 * with no scale. Tracks are matched to frames by name; one naming no frame is left out. Nothing when none match. */
function bindObjectAnimation(root:import('three').Object3D,clip:NativeAnimation){
 const frames=new Map<string,import('three').Object3D>();
 root.traverse(o=>{if(Number.isInteger(o.userData.nativeFrame)){const k=o.name.trim().toLowerCase();if(!frames.has(k))frames.set(k,o);}});
 const bindings=clip.tracks.flatMap(track=>{
  const target=track.times.length?frames.get(track.name.trim().toLowerCase()):undefined;if(!target)return [];
  const rest=target.matrix.clone(),pose:TrackPose={rotation:new Quaternion(),translation:null};
  return [{track,target,rest,position:new Vector3().setFromMatrixPosition(rest),pose}];
 });
 if(!bindings.length)return undefined;
 return {
  sample(seconds:number){
   const time=animationTime(clip,seconds,false);
   for(const b of bindings){sampleTrack(b.track,time,b.pose);b.target.matrix.compose(b.pose.translation??b.position,b.pose.rotation,UNIT);b.target.matrixWorldNeedsUpdate=true;}
   root.updateMatrixWorld(true);
  },
  restore(){for(const b of bindings){b.target.matrix.copy(b.rest);b.target.matrixWorldNeedsUpdate=true;}root.updateMatrixWorld(true);},
 };
}
type FloatingBuoy={modelId:number;percent:number;turnMass?:number;touching:boolean};
export class ScriptObjectViews{
 private readonly views=new Map<number,{group:Group;dispose:()=>void;model:number|string;object:ScmObject;applied:Float64Array;shown:boolean;
  physical?:ReturnType<typeof installNativeCollisionMatrix>;collision:ObjectCollision;col?:ColModel;poolGravity?:boolean;poolPending?:{move:PoolPoint;turn:PoolPoint};
  asset:ResidentModel;root:import('three').Object3D;
  /** The object's own materials, and the fade alpha last put on them. */
  materials:import('three').Material[];alpha?:number;ambient?:ReturnType<typeof nativePhysicalAmbientState>;
  renderPolicy?:ReturnType<typeof placementFade>;policyArea?:number;
  anim?:{name:string;binding?:ReturnType<typeof bindObjectAnimation>;time:number};
  /** While the object is a moving CPhysical: what was last written into its record from the body (to tell the
   * script's own writes apart) and CObject::ProcessControl's settling state. */
  waiting?:boolean;
  dyn?:{pos:{x:number;y:number;z:number};vel:{x:number;y:number;z:number};turn:{x:number;y:number;z:number};heading:number;rot:{x:number;y:number;z:number};
   releaseVehicleLoad?:()=>void;
   buoy?:FloatingBuoy;
   force:{x:number;y:number;z:number};torque:{x:number;y:number;z:number};still:number;clock:number;isStatic:boolean;staticRevision?:number;
   /** The matrix this host last wrote into the record: another one there was set by the runtime (a rope). */
   matrix?:ScmObject['matrix']}}>();
 /** OBJECT.DAT's turn mass, elasticity and air resistance (as damping) for a model; the mass is the record's. */
 /** CObject::ProcessControl reports nonzero closing displacement for moving lock doors. Native axes. */
 onDoorMovement?:(position:{x:number;y:number;z:number})=>void;
 poolTable?:()=>PoolTable|undefined;
 onPoolCushion?:(position:PoolPoint)=>void;
 /** A pool ball is on the move, so the resting ones have to answer to it. */
 private poolRolling=false;
 private readonly poolSteps=new Map<ScmObject,{position:PoolPoint;seconds:number}>();
 private readonly propMotions=new Map<ScmObject,PropMotion>();
 incomingMotion(object:ScmObject){return this.propMotions.get(object);}
 trainCollisionWindows?:()=>readonly TrainScanWindow[]|undefined;
 /** The object branch at 6d60bc–613c clears the static bit of the
  * three closed crane containers. No impulse or damage is applied. */
 private wakeCargo(object:ScmObject,windows:readonly TrainScanWindow[]){
  if(!object.isStatic||object.worldPlacement)return;
  const id=typeof object.model==='number'?object.model:this.modelId(object.model);
  const fallback=id===undefined?undefined:cargoSphere(id);
  if(!fallback)return;
  const view=this.views.get(object.handle);
  const installed=view?.object===object&&view.model===object.model;
  const bounds=installed&&view.col?view.col.bounds:fallback,p=object.position;
  // Earlier commands in the same thread can move a container before its body catches up.
  if(!trainScanContains(windows,bounds,{x:p.x,z:-p.y},ScriptObjectViews.orientation(object,POSE)))return;
  object.isStatic=false;
  if(!installed||!view.physical||!ScriptObjectViews.moves(object))return;
  if(!view.dyn)this.startMoving(object,view);
  else view.dyn.still=0;
  this.syncBodyArea(object,view);
 }
 wakeCargoNearObject(moved:ScmObject,to:{x:number;y:number},objects:readonly ScmObject[]){
  const window=trainScanWindow(to.x,to.y,25);
  if(!window||this.disposed)return;
  const windows=[window];
  for(const object of objects)if(object!==moved)this.wakeCargo(object,windows);
 }
 /** Snapshot moving script props and pool balls immediately before Rapier contacts. Scripts may have written a shot since rendering. */
 beforePhysics(objects:readonly ScmObject[],seconds:number){
  this.propMotions.clear();this.poolSteps.clear();if(this.disposed||seconds<=0)return;
  const windows=this.trainCollisionWindows?.();
  // POOL2 clears both speeds to end a roll. Its cue setup can also
  // stage nonzero speeds on a static ball that must stay put until 0392.
  this.poolRolling=false;
  for(const object of objects){
   if(!object.poolBall||object.isStatic||!ScriptObjectViews.moves(object))continue;
   const view=this.views.get(object.handle);
   if(view?.physical?.body.isEnabled()&&(nonzero(object.velocity)||nonzero(object.turnSpeed)||view.poolPending)){
    this.poolRolling=true;break;
   }
  }
  for(const object of objects){
   if(!object.poolBall){
    if(windows?.length)this.wakeCargo(object,windows);
    // The moving surface needs incoming motion even on breakable props.
    if(!object.isStatic&&object.usesCollision&&!object.carriedByRope&&!object.door&&ScriptObjectViews.moves(object)){
     const view=this.views.get(object.handle),body=view?.physical?.body;
     // DROP_OBJECT can enable collision and throw a held prop between
     // update() and this step. Test separation from the ignored carrier
     // at the release pose, never at the old kinematic body's position.
     if(view?.physical&&!view.dyn&&view.object===object&&view.model===object.model){
      this.updateCollision(object,view);
      this.startMoving(object,view);
      this.syncBodyArea(object,view);
     }
     if(body?.isEnabled()&&body.isDynamic()){
      if(view?.dyn?.buoy&&view.col&&!object.gravityDisabled)this.floatBuoy(object,body,view.col.bounds,seconds,view.dyn.buoy);
      if(object.hanging&&object.centreOfMass)applyHangingGravity(body,{x:0,y:object.centreOfMass.z,z:0},seconds);
      this.propMotions.set(object,{move:body.linvel(),turn:body.angvel()});
     }
    }
    continue;
   }
   const view=this.views.get(object.handle);if(!view?.physical)continue;
   this.poolCollision(view,object.poolBall.applyGravity);
   this.updateCollision(object,view);
   const moving=ScriptObjectViews.moves(object);
   if(!moving){if(view.dyn)this.stopMoving(object,view);this.syncBodyArea(object,view);continue;}
   if(!view.dyn)this.startMoving(object,view);
   if(!this.syncBodyArea(object,view))continue;
   this.syncMoving(object,view,0);
   const body=view.physical.body,p=body.translation();
   // Keep the rack responsive to contacts while any ball is rolling.
   // Rapier may otherwise freeze a slow roll. Idle physics sleep must
   // leave the script's static flag alone so later velocity writes work.
   // At the catch plane gravity would immediately zero both speeds.
   // Sleep there until the script moves the ball or changes its speed.
   const gravity=object.usesCollision&&object.poolBall.applyGravity;
   const catchZ=gravity?this.poolTable?.()?.min.z:undefined;
   const falling=gravity&&!object.isStatic&&(catchZ===undefined||p.y!==Math.fround(catchZ));
   if(this.poolRolling||falling)body.wakeUp();
   else if(!body.isSleeping()&&!nonzero(body.linvel())&&!nonzero(body.angvel()))body.sleep();
   body.setEnabledTranslations(true,object.poolBall.applyGravity||object.velocity.z!==0,true,false);
   if(!body.isSleeping()&&!object.isStatic){
    const info=this.physicsOf?.(object.model),mass=Math.min(object.mass,99999),turn=object.turnMass??info?.turnMass??mass;
    const s=nativePoolControl(this.poolFrictionState(view),{x:p.x,y:-p.z,z:p.y},view.col?.bounds.radius??0,
     seconds*50,mass,turn,gravity,info?.airResistance??.992);
    body.setLinvel({x:s.velocity.x*50,y:s.velocity.z*50,z:-s.velocity.y*50},false);body.setAngvel({x:s.turn.x*50,y:s.turn.z*50,z:-s.turn.y*50},false);view.poolPending=undefined;
   }
   this.poolSteps.set(object,{position:{x:p.x,y:-p.z,z:p.y},seconds});
  }
 }
 /** Native boundary decisions over the displacement Rapier actually integrated, preserving its ball contacts.
  * This is an authored post-contact correction; native physics splits the step before processing contacts. */
 afterPhysics(){
  const table=this.poolTable?.();
  for(const [object,step] of this.poolSteps){
   const view=this.views.get(object.handle),pool=object.poolBall;if(!view?.dyn||!view.physical||!pool)continue;
   const body=view.physical.body,p=body.translation(),dt=step.seconds*50;
   if(table&&!body.isSleeping()){
    const travel={x:(p.x-step.position.x)/dt,y:(-p.z-step.position.y)/dt,z:(p.y-step.position.z)/dt};
    const result=nativePoolBallStep(step.position,travel,pool.applyGravity,table,dt,view.col?.bounds.radius??0);
    if(result.impact){
     body.setTranslation({x:result.position.x,y:result.position.z,z:-result.position.y},true);
     const v=body.linvel(),axis=result.impact.axis;
     if(result.applyGravity){const limit=.03/step.seconds;if(axis==='x')v.x=Math.max(-limit,Math.min(limit,v.x));else v.z=Math.max(-limit,Math.min(limit,v.z));}
     else if(axis==='x'){if(v.x*result.impact.normal.x<0)v.x=-v.x;}else if(-v.z*result.impact.normal.y<0)v.z=-v.z;
     body.setLinvel(v,true);object.lastWeaponDamage=object.lastWeaponDamage===-1?54:50;
     const info=this.physicsOf?.(object.model),mass=Math.min(object.mass,99999),turn=object.turnMass??info?.turnMass??mass,hit=result.impact;
     const friction=nativePoolContactFriction(this.poolFrictionState(view),{x:Math.fround(hit.position.x-hit.center.x),y:Math.fround(hit.position.y-hit.center.y),z:Math.fround(hit.position.z-hit.center.z)},hit.normal,hit.friction,mass,turn);
     view.poolPending={move:friction.frictionMove,turn:friction.frictionTurn};
     this.onPoolCushion?.(result.impact.position);
    }else if(result.stopped){
     body.setTranslation({x:result.position.x,y:result.position.z,z:-result.position.y},false);
     body.setLinvel({x:0,y:0,z:0},false);body.setAngvel({x:0,y:0,z:0},false);body.sleep();
    }
    if(pool.applyGravity!==result.applyGravity){pool.applyGravity=result.applyGravity;this.poolCollision(view,pool.applyGravity);body.setEnabledTranslations(true,true,true,true);}
   }
   this.syncMoving(object,view,step.seconds);
  }
  this.poolSteps.clear();
 }
 private poolFrictionState(view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>):PoolFrictionState{
  const v=view.physical!.body.linvel(),w=view.physical!.body.angvel();return{velocity:{x:v.x/50,y:-v.z/50,z:v.y/50},turn:{x:w.x/50,y:-w.z/50,z:w.y/50},frictionMove:view.poolPending?.move??{x:0,y:0,z:0},frictionTurn:view.poolPending?.turn??{x:0,y:0,z:0}};
 }
 private poolCollision(view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>,applyGravity:boolean){
  if(!view.physical||view.poolGravity===applyGravity)return;
  const body=view.physical.body,sleeping=body.isSleeping();view.poolGravity=applyGravity;
  if(view.collision==='attached-target')return;
  for(let i=0;i<body.numColliders();i++)body.collider(i).setSolverGroups(applyGravity?POOL_BALL_FALLING_SOLVER_GROUPS:POOL_BALL_ROLLING_SOLVER_GROUPS);
  if(sleeping)body.sleep();
 }
 waterLevel?:(x:number,y:number,z:number)=>number|undefined;
 physicsOf?:(model:number|string)=>{percentSubmerged?:number;turnMass?:number;elasticity:number;damping:number;airResistance?:number}|undefined;
 objectData?:(model:number|string)=>ObjectDataRecord['values']|undefined;
 /** A clip from a script's animation block, which PLAY_OBJECT_ANIM names. */
 animation?:(block:string,name:string)=>Promise<NativeAnimation|undefined>;
 /** Which script object each of the colliders belongs to. */
 private readonly owners=new Map<number,number>();
 /** Which archive COL collection holds each model, and where in it: CColStore's files, read by their chunk headers. */
 private collisionIndex?:Promise<Map<string,{entry:ImgEntry;start:number;end:number}>>;
 private readonly collisions=new Map<string,Promise<ColModel|undefined>>();
 private readonly models=new Map<string,Promise<ResidentModel|undefined>>();
 private readonly decoded=new Set<string>();
 private readonly modelOwners=new Map<string,Set<object>>();
 /** Only full-detail terrain parts can supply a script prop. */
 worldModel?:(name:string)=>ResidentModel|undefined;
 private readonly loading=new Map<number,{object:ScmObject;model:ScmObject['model']}>();
 private readonly byId=new Map<number,IdeAssociation>();
 private readonly byName=new Map<string,IdeAssociation>();
 private source?:ReturnType<typeof openStaticWorld>;
 private cache?:ModelReadCache;
 private disposed=false;
 private readonly ambient=nativeAmbientState();
 // Fixed room furniture follows nativeScene's building lighting. Identical
 // shelf sections release their shared maps when the last instance leaves.
 private readonly fixtureLighting=buildingLightingState();
 private readonly fixtureAmbient=nativeAmbientState();
 private readonly fixtureTextures=new TexturePool();
 error?:string;
 /** `world` gives each object its model's collision (CObject is a CPhysical the world collides with): a kinematic
  * body the record moves, whose colliders are on while the object uses collision. */
 constructor(private readonly scene:Scene,private readonly base:string,associations:readonly IdeAssociation[],private readonly world?:RAPIER.World){
  for(const record of associations){
   if(!this.byId.has(record.id))this.byId.set(record.id,record);
   const name=record.model.toLowerCase();
   if(!this.byName.has(name))this.byName.set(name,record);
  }
 }
 get drawn(){return this.views.size;}
 setLighting(worldAmbient:readonly number[]|undefined,objectAmbient:readonly number[]|undefined,multiplier:number,night:number,lights:NativePointLights){
  if(!this.views.size)return;
  this.fixtureLighting.night.value=night;
  if(worldAmbient)this.fixtureLighting.ambient.value.fromArray(worldAmbient).multiplyScalar(multiplier);
  this.fixtureAmbient.enabled.value=!!objectAmbient;
  this.fixtureAmbient.directMultiplier.value=.5;
  if(objectAmbient)this.fixtureAmbient.color.value.fromArray(objectAmbient).multiplyScalar(.5*multiplier);
  const packedBrightness=nativeContactBrightness(DEFAULT_COLLISION_LIGHT,night);
  let packedContact:number|undefined;
  for(const {object,ambient,shown,group,dyn} of this.views.values())if(shown){
   // CObject::PreRender leaves the previous brightness on physical attachments. A ped's hold task only poses the object.
   if(!object.attachedTo&&!dyn?.releaseVehicleLoad)object.contactSurfaceBrightness=packedBrightness;
   if(!ambient)continue;
   const brightness=object.contactSurfaceBrightness??DEFAULT_CONTACT_SURFACE_BRIGHTNESS;
   let contact=1;
   if(worldAmbient){
    contact=brightness===packedBrightness?(packedContact??=nativeContactLightMultiplier(worldAmbient,brightness)):
     nativeContactLightMultiplier(worldAmbient,brightness);
   }
   setNativePhysicalLighting(ambient,objectAmbient,multiplier*contact,contact,group,lights);
  }
 }
 /** The script object a collider belongs to, for a shot or blast that met it. */
 objectForCollider(collider:number){return this.owners.get(collider);}
 /** The impact has already passed its damage effect, force flag and uproot tests.
  * A shot can also drive the existing door, pendulum or pool-ball constraints. */
 wakeForImpact(object:ScmObject,kind:'melee'|'shot'|'blast'):RAPIER.RigidBody|undefined{
  if(this.disposed||object.worldPlacement||object.interiorFixture||!object.usesCollision||object.attachedToEntity||
   object.carriedByRope||kind==='melee'&&(object.door||object.poolBall||object.hanging)||!ScriptObjectViews.moves({...object,isStatic:false}))return;
  const view=this.views.get(object.handle);
  if(!view?.physical||view.object!==object||view.model!==object.model||view.collision!=='solid'||view.dyn?.releaseVehicleLoad)return;
  const body=view.physical.body;
  if(!body.isValid()||!body.isEnabled())return;
  object.isStatic=false;
  if(!view.dyn)this.startMoving(object,view);
  else{view.dyn.still=0;this.setImpactMass(object,body);}
  if(!this.syncBodyArea(object,view))return;
  if(object.door&&object.door.startAngle < -1000)object.door.startAngle=object.heading;
  this.syncMoving(object,view,0,true);
  // Even an earlier SET_OBJECT_DYNAMIC this tick can leave the old collider
  // mass and inertia in effect until Rapier steps. The strike acts now.
  body.recomputeMassPropertiesFromColliders();
  body.wakeUp();
  return body;
 }
 /** Synchronize only an actual impulse. A damage-only hit must leave
  * pending SET_OBJECT_VELOCITY and SET_OBJECT_ROTATION_VELOCITY writes intact. */
 shoot(object:ScmObject,shot:ObjectShot,values:ObjectDataRecord['values']|undefined,damage:(amount:number)=>void){
  let pushed:RAPIER.RigidBody|undefined;
  const result=shootObject(shot,{
   state:object,isStatic:object.isStatic,damage,
   info:{effect:object.colDamageEffect,colDamageMultiplier:object.colDamageMultiplier,uprootLimit:values?.uprootLimit??0,
    mass:values?.mass??99999,collisionForceDisabled:object.collisionForceDisabled,specialCollisionResponse:values?.specialCollisionResponse,
    gunBreakMode:values?.gunBreakMode,smashMultiplier:object.smashMultiplier},
   wake:()=>pushed=this.wakeForImpact(object,'shot'),
  });
  this.finishImpact(object,pushed);
  return result;
 }
 blast(object:ScmObject,blast:ObjectBlast,values:ObjectDataRecord['values']|undefined,damage:(amount:number)=>void){
  const body=blastObject(blast,{
   model:object.model,isStatic:object.isStatic,collisionForceDisabled:object.collisionForceDisabled??(values?.mass??99999)>=99998,
   mass:object.mass,turnMass:object.turnMass??values?.turnMass??object.mass,uprootLimit:values?.uprootLimit??0,
   boundRadius:this.boundsRadius(object.handle)??0,response:values?.specialCollisionResponse,
   wake:()=>this.wakeForImpact(object,'blast'),damage,
  });
  this.finishImpact(object,body);
 }
 private finishImpact(object:ScmObject,pushed?:RAPIER.RigidBody){
  const view=this.views.get(object.handle);
  if(view?.object===object&&view.physical?.body.isValid()){
   if(!object.usesCollision){
    // A pellet may have broken a prop with multiple collision shapes.
    if(view.dyn&&object.isStatic)this.stopMoving(object,view);
    this.updateCollision(object,view);
   }else if(pushed&&view.dyn&&!object.isStatic)this.readSpeeds(object,view);
  }
 }
 /** Expose both speeds without advancing the hinge controller again. */
 private readSpeeds(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>){
  const body=view.physical!.body,d=view.dyn!,lv=body.linvel(),av=body.angvel();
  const stopped=object.isStatic||!!object.poolBall&&body.isSleeping();
  object.velocity=stopped?{x:0,y:0,z:0}:{x:lv.x/50,y:-lv.z/50,z:lv.y/50};
  object.turnSpeed=stopped?{x:0,y:0,z:0}:{x:av.x/50,y:-av.z/50,z:av.y/50};
  d.vel={...object.velocity};d.turn={...object.turnSpeed};d.isStatic=object.isStatic;
 }
 /** CObject::ProcessControl clears the still-frame count on upward
  * moving-component contact, even before the load settles on its carrier. */
 supportVehicleLoad(collider:number,objects:ScmObjects,vehicle:number|undefined){
  const handle=this.owners.get(collider);if(handle===undefined)return;
  const view=this.views.get(handle),object=view?.object,dyn=view?.dyn;
  if(!object||!dyn||object.attachedToEntity||object.carriedByRope||!ScriptObjectViews.moves(object))return;
  dyn.still=0;
  if(vehicle===undefined||!objects.exists(handle)||objects.at(handle)!==object)return;
  let unbind:(()=>void)|undefined;
  object.attachedToEntity=true;
  return {
   onRemove:(release:()=>void)=>{
    dyn.releaseVehicleLoad=release;
    unbind=objects.holdOnVehicle(object,vehicle,release);
   },
   active:()=>this.views.get(handle)?.dyn===dyn&&object.attachedToEntity===true&&!object.carriedByRope&&
    ScriptObjectViews.moves(object)&&object.usesCollision&&object.position.x===dyn.pos.x&&object.position.y===dyn.pos.y&&object.position.z===dyn.pos.z,
   release:()=>{
    unbind?.();dyn.still=0;dyn.releaseVehicleLoad=undefined;
    if(!object.carriedByRope&&!object.attachedTo)object.attachedToEntity=false;
   },
  };
 }
 collisionSource(collider:number){
  const owner=this.objectForCollider(collider);
  return owner===undefined?undefined:this.views.get(owner)?.physical?.sources.get(collider);
 }
 /** Mission windows keep their handle when CGlass hides the original model. The
  * script can invoke BREAK_OBJECT again even after the collider has gone away. */
 glassWindow(object:ScmObject,handle?:number){
  if(object.worldPlacement||!isGlassDefinition(this.association(object.model)?.flags))return;
  const installed=this.views.get(object.handle);
  const view=installed?.object===object&&installed.model===object.model?installed:undefined;
  if(handle!==undefined&&(!object.usesCollision||view?.physical?.sources.get(handle)?.kind!=='mesh'))return;
  const state=object.glass??=newGlassState();
  const {x,y,z}=object.position;
  // 0723 can immediately follow CREATE_OBJECT, before the first view update.
  const col=view?.col??this.modelCollision(object.model)?.col;
  return {state,position:[x,y,z] as const,mesh:col?.mesh,
   matrix:()=>{
    const m=new Matrix4().makeRotationFromQuaternion(ScriptObjectViews.orientation(object,new Quaternion()));
    return FROM_RENDERER.clone().multiply(m).multiply(NATIVE_AXES).setPosition(x,y,z).elements;
   },
   remove:()=>{
    object.visible=false;object.usesCollision=false;
    if(view){view.group.visible=false;view.shown=false;this.updateCollision(object,view);}
   }};
 }
 /** The current collision footprint of a solid script object met by a pedestrian. */
 walkRoundFootprint(collider:number,originY:number,potential=false){
  const owner=this.objectForCollider(collider);
  if(owner===undefined)return undefined;
  const view=this.views.get(owner),body=view?.physical?.body;
  if(view?.collision!=='solid'||!view.col||!body?.isEnabled())return undefined;
  if(potential){
   const {min,max}=view.col.bounds;
   if(min.some((v,i)=>max[i]-v<.01))return undefined;
  }
  const box=objectWalkRoundFootprint(view.col,body.translation(),body.rotation(),originY);
  return box?{box,body:body.handle}:undefined;
 }
 /** Minus the lowest z of the object's COL bounding box, once its collision is in. */
 baseOffset(handle:number){const b=this.views.get(handle)?.col?.bounds;return b?-b.min[2]:undefined;}
 /** The COL bounding sphere's radius, once the collision is in. */
 boundsRadius(handle:number){return this.views.get(handle)?.col?.bounds.radius;}
 *roadblockObjectOrigins(objects:readonly ScmObject[]){
  const area=this.visibleArea?.()??0;
  for(const object of objects){
   if(object.worldPlacement||!inArea(object.areaCode,area))continue;
   const view=this.views.get(object.handle);
   if(view?.object!==object||view.model!==object.model||!view.col)continue;
   const body=view.physical?.body,p=object.position;
   const live=view.dyn&&body?.isValid()&&body.isEnabled()?body:undefined;
   const position=live?.translation()??{x:p.x,y:p.z,z:-p.y};
   const {radius,center:[x,y,z]}=view.col.bounds;
   const orientation=live?POSE.copy(live.rotation()):ScriptObjectViews.orientation(object,POSE);
   SEARCH_CENTRE.set(x,z,-y).applyQuaternion(orientation).add(position);
   const cx=SEARCH_CENTRE.x,cy=-SEARCH_CENTRE.z;
   yield {
    key:`script:${object.handle}`,bodyHandle:body?.isValid()?body.handle:undefined,
    position,radius,sectorBounds:{minX:cx-radius,minY:cy-radius,maxX:cx+radius,maxY:cy+radius},
   };
  }
 }
 /** Transform the COL sphere using the live record, which may have moved since the view last updated. */
 boundingSphere(object:ScmObject,center:Vector3){
  const view=this.views.get(object.handle),bounds=view?.model===object.model?view.col?.bounds:undefined;
  if(!bounds)return undefined;
  const [x,y,z]=bounds.center,p=object.position;
  center.set(x,z,-y).applyQuaternion(ScriptObjectViews.orientation(object,POSE));
  center.x+=p.x;center.y+=p.z;center.z-=p.y;
  return bounds.radius;
 }
 sectorBounds(object:ScmObject){
  const r=this.boundingSphere(object,SEARCH_CENTRE);
  if(r===undefined)return undefined;
  const cx=SEARCH_CENTRE.x,cy=-SEARCH_CENTRE.z;
  return {minX:cx-r,minY:cy-r,maxX:cx+r,maxY:cy+r};
 }
 private readonly resolvedCollisions=new Map<string,{
  col:ColModel;geometry?:ObjectQueryGeometry;
  box:{min:{x:number;y:number;z:number};max:{x:number;y:number;z:number}};
 }|null>();
 private modelCollision(model:number|string){
  const record=this.association(model);if(!record)return null;
  const key=record.model.toLowerCase(),known=this.resolvedCollisions.get(key);
  if(known===undefined&&!this.collisions.has(key))void this.collision(record.model).catch(()=>{});
  return known;
 }
 /** GET_MODEL_DIMENSIONS for an object model. Undefined while loading, null for an absent COL. */
 modelBounds(model:number|string){
  const data=this.modelCollision(model);return data?data.box:data;
 }
 private readonly triggerReads=new Map<string,Promise<void>>();
 private readonly triggerPoints=new Map<string,Map<number,[number,number,number]>>();
 /** A bundled mesh may be resident before the worker supplies its 2d effects.
  * Read only the requested DFF, keeping all its indexed points for later calls.
  * Undefined means the read is pending, null means the point really is absent. */
 modelTriggerPoint(model:number|string,index:number){
  const record=this.association(model);if(!record)return null;
  const name=record.model.toLowerCase(),known=this.triggerPoints.get(name);
  if(known)return known.get(index)??null;
  if(!this.triggerReads.has(name)){
   const read=(async()=>{
    const source=await this.openSource(),entry=source.entry(name+'.dff');
    const points=new Map<number,[number,number,number]>();
    if(entry){
     const dff=readDff(await readImgEntry(source.file,entry));
     for(const g of dff.geometries)for(const effect of g.effects??[]){
      const id=effect.triggerPoint;
      if(id!==undefined&&!points.has(id))points.set(id,effect.position);
     }
    }
    this.triggerPoints.set(name,points);
    this.triggerReads.delete(name);
   })();
   this.triggerReads.set(name,read);this.forgetOnFailure(this.triggerReads,name,read);
  }
  return undefined;
 }
 private queryGeometry(object:ScmObject){
  const data=this.modelCollision(object.model);if(!data)return data;
  return data.geometry??=objectQueryGeometry(data.col);
 }
 /** A move can precede the next rendered pose or involve a prop with contact response disabled.
  * Read its current script matrix after SET_OBJECT_COORDINATES has written the destination. */
 prepareClearance(object:ScmObject,clear:(source:ObjectClearance)=>void){
  const geometry=this.queryGeometry(object);
  if(!geometry)return geometry;
  if(!geometry.shapes.length)return null;
  return ()=>{
   const p=object.position;
   clear({geometry,position:{x:p.x,y:p.z,z:-p.y},rotation:ScriptObjectViews.orientation(object,new Quaternion())});
  };
 }
 /** An object's body, once its collision is in. */
 bodyOf(handle:number){return this.views.get(handle)?.physical?.body;}
 appendWeaveObjects(objects:readonly ScmObject[],candidates:WeaveObject[]){
  const offset=new Vector3(),rotation=new Quaternion();
  for(const object of objects){
   if(ScriptObjectViews.collisionMode(object)!=='solid')continue;
   const view=this.views.get(object.handle),physical=view?.physical;
   if(view?.collision!=='solid'||!physical?.sources.size||view.model!==object.model)continue;
   const record=this.association(object.model),shift=record&&weaveObjectOffsets(record.model,record.flags);
   const body=physical.body;
   if(!shift||!body.isEnabled())continue;
   const t=body.translation(),q=body.rotation();
   offset.set(shift[0],0,-shift[1]).applyQuaternion(rotation.set(q.x,q.y,q.z,q.w));
   candidates.push({position:{x:t.x,y:-t.z,z:t.y},point:{x:t.x+offset.x,y:-t.z-offset.z},upZ:1-2*(q.x*q.x+q.z*q.z)});
  }
 }
 /** MAKE_OBJECT_TARGETTABLE opts a prop into touch lock-on. Use the live collision
  * centre rather than its model origin, which can be at the base of a small prop. */
 appendAimTargets(objects:readonly ScmObject[],targets:AimCandidate[]){
  for(const object of objects){
   if(!object.targetable||!object.visible||!object.usesCollision||object.broken||object.health<=0||
      !inArea(object.areaCode,this.visibleArea?.()??0))continue;
   const body=this.bodyOf(object.handle);
   if(!body?.isEnabled()||!body.numColliders())continue;
   const collider=body.collider(0),position=new Vector3();
   if(collider.isEnabled()&&this.boundingSphere(object,position)!==undefined)
    targets.push({handle:collider.handle,objectBody:body.handle,objectType:object.objectType,origin:body.translation(),position});
  }
 }
 appendRoadBarriers(objects:readonly ScmObject[],candidates:RoadBarrier[]){
  const offset=new Vector3(),rotation=new Quaternion();
  for(const object of objects){
   if(object.worldPlacement||object.broken||!inArea(object.areaCode,this.visibleArea?.()??0))continue;
   const view=this.views.get(object.handle),bounds=view?.col?.bounds,record=this.association(object.model);
   if(!bounds||view.model!==object.model||!record||!isRoadBarrierModel(record.model))continue;
   const {position:p}=object,body=view.physical?.body;
   const live=view.dyn&&body?.isValid()&&body.isEnabled()?body:undefined,t=live?.translation(),q=live?.rotation();
   const orientation=q?rotation.set(q.x,q.y,q.z,q.w):ScriptObjectViews.orientation(object,rotation);
   const position=t?{x:t.x,y:-t.z,z:t.y}:{...p},[x,y,z]=bounds.center;
   offset.set(x,z,-y).applyQuaternion(orientation);
   candidates.push({position,centre:{x:position.x+offset.x,y:position.y-offset.z,z:position.z+offset.y},radius:bounds.radius});
  }
 }
 /** CPopulation scans live object entities as well as static placements, including props with collision disabled. */
 appendAttractors(objects:readonly ScmObject[],x:number,y:number,radius:number,candidates:WorldAttractor[],ownerHeight?:number){
  const radiusSq=radius*radius,area=this.visibleArea?.()??0,rotation=new Quaternion(),offset=new Vector3();
  for(const object of objects){
   if(object.worldPlacement||object.broken||!inArea(object.areaCode,area))continue;
   const view=this.views.get(object.handle);
   if(view?.object!==object||view.model!==object.model)continue;
   const p=object.position;
   if((p.x-x)**2+(p.y-y)**2+(ownerHeight===undefined?0:(p.z-ownerHeight)**2)>radiusSq)continue;
   const entityKey=`script-object:${object.handle}`;
   const orientation=ScriptObjectViews.orientation(object,rotation);
   const vector=([dx,dy,dz]:[number,number,number],point=false):[number,number,number]=>{
    offset.set(dx,dz,-dy).multiplyScalar(point?object.scale:1).applyQuaternion(orientation);
    return point?[p.x+offset.x,p.y-offset.z,p.z+offset.y]:[offset.x,-offset.z,offset.y];
   };
   let index=0;
   for(const geometry of view.asset.model.geometries)for(const effect of geometry.effects??[]){
    const a=effect.attractor;if(!a)continue;
    candidates.push({...a,key:`${entityKey}:attractor:${index++}`,entityKey,entityOrigin:[p.x,p.y,p.z],objectHandle:object.handle,
     objectOwner:object,enableDisabledAttractors:object.enableDisabledAttractors,model:String(object.model),
     modelId:typeof object.model==='number'?object.model:undefined,position:vector(effect.position,true),
     queueDir:vector(a.queueDir),useDir:vector(a.useDir),forwardDir:vector(a.forwardDir)});
   }
  }
 }
 /** CPhysical::TestCollision(false): the script's current matrix, including a held or collision-disabled object.
  * undefined asks the script to wait for its COL; the query itself never moves a body or changes collision flags. */
 intersectsWorld(object:ScmObject,ignore:(candidate:RAPIER.Collider)=>boolean=()=>false):boolean|undefined{
  if(!this.world)return false;
  const geometry=this.queryGeometry(object);if(geometry===undefined)return undefined;if(geometry===null)return false;
  const q=ScriptObjectViews.orientation(object,new Quaternion()),p=object.position,position={x:p.x,y:p.z,z:-p.y};
  // 0681 and DETACH_OBJECT can both run before the next Rapier step.
  // Exclude the old shape from the broad phase and test its new pose below.
  if(objectIntersectsWorld(this.world,geometry,position,q,c=>this.owners.has(c.handle)||ignore(c)))return true;
  for(const [handle,view] of this.views){
   const other=view.object,body=view.physical?.body;
   if(handle===object.handle||!other.usesCollision||!body?.isEnabled()||!body.numColliders())continue;
   const b=other.position,g=this.queryGeometry(other);
   if(!g||(p.x-b.x)**2+(p.y-b.y)**2+(p.z-b.z)**2>(geometry.radius+g.radius)**2||ignore(body.collider(0)))continue;
   if(objectIntersectsObject({geometry,position,rotation:q},{
    geometry:g,position:{x:b.x,y:b.z,z:-b.y},rotation:ScriptObjectViews.orientation(other,new Quaternion())
   }))return true;
  }
  return false;
 }
 /** The model's COL: its chunk alone, decoded from the collection the index names (the first holding the name). */
 private collision(name:string){
  const key=name.toLowerCase();let found=this.collisions.get(key);
  if(!found){
   found=(async()=>{
    if(!this.collisionIndex){const indexing=(async()=>{
     const source=await this.openSource(),index=new Map<string,{entry:ImgEntry;start:number;end:number}>();
     // The archive holds 216 COL files. Read one after another, each read waits on the event loop behind a
     // frame, so every script object waited some 216 frames for its collision (over a minute on a slow
     // machine); read 16 at a time, taken in archive order so the first file holding a name still wins.
     const files=source.entries.filter(entry=>/\.col$/i.test(entry.name));
     const chunks=orderedConcurrent(files,async entry=>({entry,names:colChunkNames(await readImgEntry(source.file,entry))}),16);
     for await(const {entry,names} of chunks)for(const chunk of names){const k=chunk.name.toLowerCase();if(!index.has(k))index.set(k,{entry,start:chunk.start,end:chunk.end});}
     return index;
    })();this.collisionIndex=indexing;indexing.catch(()=>{if(this.collisionIndex===indexing)this.collisionIndex=undefined;});}
    const at=(await this.collisionIndex).get(key);if(!at)return undefined;
    const source=await this.openSource(),bytes=await readImgEntry(source.file,at.entry);
    return readCol(bytes.subarray(at.start,at.end))[0];
   })();
   this.collisions.set(key,found);this.forgetOnFailure(this.collisions,key,found);
   // Every collision consumer publishes its bounds, including loads begun by rendering or building swaps.
   // A rejected read remains pending until the existing retry eviction; only a successful absence becomes null.
   void found.then(col=>{
    if(!col){this.resolvedCollisions.set(key,null);return;}
    const {min,max}=col.bounds;
    this.resolvedCollisions.set(key,{col,box:{min:{x:min[0],y:min[1],z:min[2]},max:{x:max[0],y:max[1],z:max[2]}}});
   },()=>{});
  }
  return found;
 }
 /** What BreakObject_c::Init reads off an object: its model (whose first atomic carries the breakable plugin) and
  * textures, its COL bounds and its matrix in native axes. Nothing while the model or its collision is loading. */
 breakSource(handle:number){
  const view=this.views.get(handle);if(!view?.col)return undefined;
  view.group.updateMatrix();
  const matrix=new Matrix4().copy(FROM_RENDERER).multiply(view.group.matrix).multiply(NATIVE_AXES);
  return {id:view.model,model:view.asset.model,textures:view.asset.textures,bounds:view.col.bounds,matrix:matrix.elements};
 }
 /** The group an object is drawn in, for a caller checking where it ended up. */
 groupFor(handle:number){return this.views.get(handle)?.group;}
 /** Follow the interpolated hand visually and queue the next kinematic pose.
  * Recording the transform also suppresses update()'s unchanged-pose path. */
 placeHeldObject(object:ScmObject){
  const view=this.views.get(object.handle);
  if(view?.object!==object)return;
  this.place(view.group,object);
  if(view.physical&&!view.dyn)ScriptObjectViews.pose(view.physical.body,object,false);
  ScriptObjectViews.record(object,view.applied);
 }
 /** The txd an IDE gives a model of that name (a cutscene's cast member from gta3.img). */
 textureDictionary(model:string){return this.byName.get(model.toLowerCase())?.dictionary;}
 modelId(model:string){return this.association(model)?.id;}
 /** Negative SCM IDs have already been resolved through the used-object
  * table. A name and its numeric IDE ID therefore share a single request. */
 scriptObjectModel(model:number|string):ScriptModel|undefined{
  const record=this.association(model);
  if(!record||!['objs','tobj','anim','hier'].includes(record.section))return undefined;
  const name=record.model.toLowerCase(),key=this.modelKey(record);
  return {
   id:record.id,
   resident:()=>(this.decoded.has(key)&&this.resolvedCollisions.has(name))||!!this.sharedModel(record),
   retain:async owner=>{
    let owners=this.modelOwners.get(key);
    if(!owners)this.modelOwners.set(key,owners=new Set());
    owners.add(owner);
    // A blocking load can retry immediately on Resume. Ordinary scene
    // consumers use a timer to avoid retrying a failed read every frame.
    this.retryFailure(this.models,key);
    this.retryFailure(this.collisions,name);
    if(!await this.sceneModelPart(record.id))throw new Error('Missing script object '+name);
   },
   release:owner=>{
    const owners=this.modelOwners.get(key);
    if(!owners?.delete(owner)||owners.size)return;
    this.modelOwners.delete(key);
    this.trimModels();
   },
  };
 }
 /** A script can test a model that another script has already placed.
  * Its live view survives eviction of the reusable download. */
 private sharedModel(record:IdeAssociation){
  const terrain=this.worldModel?.(record.model.toLowerCase());
  if(terrain)return terrain;
  for(const view of this.views.values())if(this.association(view.model)===record)return view.asset;
 }
 private modelKey(record:IdeAssociation){return (record.model+'|'+record.dictionary).toLowerCase();}
 /** Live views keep their own asset reference. Keep recent completed reads
  * for later spawns without pinning every building from past missions. */
 private trimModels(){
  if(this.decoded.size<=IDLE_OBJECT_MODELS)return;
  for(const key of this.decoded){
   if(this.modelOwners.has(key))continue;
   this.decoded.delete(key);this.models.delete(key);
   if(this.decoded.size<=IDLE_OBJECT_MODELS)break;
  }
 }
 /** A replacement CBuilding uses the new model's clump and COL together, without becoming a script object. */
 async sceneModelPart(model:number|string):Promise<ScenePart|undefined>{
  const record=this.association(model);if(!record)return undefined;
  const [asset,collision]=await Promise.all([this.load(record),this.collision(record.model)]);if(!asset)return undefined;
  return {...asset,collision,collisionSource:undefined,name:record.model.toLowerCase(),definition:record,placements:[],dictionaryNames:[record.dictionary],notices:[]};
 }
 /** Temporary roadblock props share the script-object asset cache, not the mission's object handles. */
 async roadblockProp(model:'dyn_roadbarrier_6'|'la_fuckcar1'){
  const part=await this.sceneModelPart(model),world=this.world,col=part?.collision;
  if(!part||!world||!col)throw new Error(`Roadblock prop ${model} model or collision is missing.`);
  return {bounds:col.bounds,place:(position:{x:number;y:number;z:number},heading:number,roll=0)=>{
   const orientation=new Matrix4().makeRotationY(heading).multiply(new Matrix4().makeRotationZ(roll));
   const transform=orientation.clone().multiply(NATIVE_AXES).setPosition(position.x,position.y,position.z);
   const built=modelObject(part.model,part.textures,undefined,undefined,{worldLighting:true,ambient:this.ambient});
   try{
    const physical=installNativeCollisionMatrix(world,col,transform);
    const group=new Group();
    group.position.set(position.x,position.y,position.z);group.quaternion.setFromRotationMatrix(orientation);
    group.add(built.root);this.scene.add(group);
    return {
     bodyHandle:physical.body.handle,
     isEnabled:()=>physical.body.isValid()&&physical.body.isEnabled(),
     dispose:()=>{group.removeFromParent();built.dispose();physical.dispose();},
     setEnabled:(enabled:boolean)=>{
      group.visible=enabled;
      if(physical.body.isEnabled()!==enabled)physical.body.setEnabled(enabled);
     },
    };
   }catch(error){built.dispose();throw error;}
  }};
 }
 /** The dff and txd names a script's model stands for, by id or by the name the script used. */
 private association(model:number|string){
  return typeof model==='number'?this.byId.get(model):this.byName.get(model.toLowerCase());
 }
 /** The archive, opened once; a failed open is dropped so the next read tries again. */
 private openSource(){
  if(!this.source){const opening=openStaticWorld(this.base);this.source=opening;opening.catch(()=>{if(this.source===opening)this.source=undefined;});}
  return this.source;
 }
 /** A download or decode that fails (a dropped connection, a timeout) is not kept: after a short wait the cache forgets
  * it, so the object's model or collision is read again rather than missing for the rest of the session. */
 private readonly failedReads=new WeakSet<Promise<unknown>>();
 private retryFailure<T>(cache:Map<string,Promise<T>>,key:string){
  const read=cache.get(key);
  if(read&&this.failedReads.has(read))cache.delete(key);
 }
 private forgetOnFailure<T>(cache:Map<string,Promise<T>>,key:string,promise:Promise<T>){
  promise.catch(error=>{
   this.error=String(error);this.failedReads.add(promise);
   setTimeout(()=>{if(cache.get(key)===promise)cache.delete(key);},SCRIPT_OBJECT_RETRY_MS);
  });
 }
 private load(record:IdeAssociation){
  const key=this.modelKey(record);let promise=this.models.get(key);
  if(this.decoded.delete(key))this.decoded.add(key);
  if(!promise){
   promise=(async()=>{
    const resident=this.sharedModel(record);
    if(resident)return resident;
    const source=await this.openSource();this.cache??=new ModelReadCache(source.file,source.entries);
    const entry=source.entry(`${record.model}.dff`);
    const textureEntry=source.entry(`${record.dictionary}.txd`);
    if(!entry)return undefined;
    const read=await readModel({file:source.file,entry,textureEntry},this.cache);
    return {model:read.model,textures:read.textures};
   })();
   this.models.set(key,promise);this.forgetOnFailure(this.models,key,promise);
   void promise.then(asset=>{
    if(asset&&this.models.get(key)===promise){this.decoded.add(key);this.trimModels();}
   },()=>{});
  }
  return promise;
 }
 /** CRope::Update reads the weight's current position and speed before constraining them.
  * A taut rope can otherwise put the weight back at the previous frame's position on every
  * correction. Apply pending script writes too, leaving the settling clock to update(). */
 syncRopeBodies(){
  if(this.disposed)return;
  for(const view of this.views.values()){
   const {object,physical}=view;
   if(object.attachedToEntity&&view.dyn&&physical?.body.isEnabled()&&ScriptObjectViews.moves(object)){
    this.syncMoving(object,view,0);
   }
  }
 }
 /** Put the script's objects where it says they are, and take away the ones it has deleted. */
 update(objects:readonly ScmObject[],seconds=0){
  if(this.disposed)return;
  const live=new Set<number>();
  for(const object of objects){
   // An object standing for a placement of the map is drawn and collided by the map.
   if(object.worldPlacement)continue;
   live.add(object.handle);
   const view=this.views.get(object.handle);
   if(view&&view.model!==object.model){this.remove(object.handle);}
   else if(view){
    view.object=object;
    if(view.physical){
     const wanted=ScriptObjectViews.moves(object);
     if(wanted&&!view.dyn)this.startMoving(object,view);
     else if(!wanted&&view.dyn)this.stopMoving(object,view);
     if(this.syncBodyArea(object,view)&&view.dyn)this.syncMoving(object,view,object.poolBall?0:seconds);
    }
    // Most of a script's objects never move again after it puts them down, so the transform is rebuilt only
    // when the record says something about it has changed.
    const shown=this.shows(object);
    if(shown!==view.shown||ScriptObjectViews.moved(object,view.applied)){
     this.place(view.group,object);ScriptObjectViews.record(object,view.applied);view.shown=shown;
     if(view.physical&&!view.dyn)ScriptObjectViews.pose(view.physical.body,object,false);
    }
    if(view.anim||object.anim)this.animate(object,view);
    const area=this.visibleArea?.()??0;
    if(object.drawLast!==undefined&&(!view.renderPolicy||view.policyArea!==area)){
     view.renderPolicy?.dispose();for(const material of view.materials)setNativeScorched(material,false);
     view.renderPolicy=placementFade(view.root,this.association(object.model)?.flags??0,area,true);view.policyArea=area;
    }
    if(view.renderPolicy){
     view.renderPolicy.setDrawLast(!!object.drawLast);view.renderPolicy.setScorched(!!object.renderScorched);
     if(object.fadeAlpha!==undefined)view.renderPolicy.setAlpha(object.fadeAlpha,object.fadeAlpha<255);
     const camera=this.cameraPosition?.();if(camera)view.renderPolicy.setDistance(Math.hypot(object.position.x-camera.x,object.position.z-camera.y,-object.position.y-camera.z));
    }else for(const material of view.materials)setNativeScorched(material,!!object.renderScorched);
    // REMOVE_OBJECT_ELEGANTLY's fade: the clump's alpha on its own materials (each object builds its own).
    if(!view.renderPolicy&&object.fadeAlpha!==undefined&&object.fadeAlpha!==view.alpha){
     view.alpha=object.fadeAlpha;
     for(const material of view.materials){material.transparent=true;material.opacity=object.fadeAlpha/255;}
    }
    this.updateCollision(object,view);
    continue;
   }
   this.spawn(object);
  }
  for(const handle of this.views.keys())if(!live.has(handle))this.remove(handle);
  for(const handle of this.loading.keys())if(!live.has(handle))this.loading.delete(handle);
 }
 private spawn(object:ScmObject){
  const pending=this.loading.get(object.handle);
  if(pending?.object===object&&pending.model===object.model)return;
  const record=this.association(object.model);if(!record)return;
  const request={object,model:object.model};
  this.loading.set(object.handle,request);
  // A failed read leaves no view: the object is spawned again once the failure has been forgotten.
  void Promise.all([this.load(record),this.world?this.collision(record.model):undefined]).catch(()=>[] as const).then(([asset,col])=>{
   if(this.loading.get(object.handle)!==request)return;
   this.loading.delete(object.handle);
   if(!asset||this.disposed||request.model!==object.model||this.views.has(object.handle))return;
   const firstAtomic=asset.model.atomics[0];
   const lightObject=!object.interiorFixture&&firstAtomic&&(record.section==='weap'||
    !isMobileBuildingAtomic(firstAtomic.pipeline,asset.model.geometries[firstAtomic.geometry]));
   const ambient=lightObject?nativePhysicalAmbientState():undefined;
   const built=object.interiorFixture
    ?modelObject(asset.model,asset.textures,undefined,this.fixtureTextures,{worldLighting:true,ambient:this.fixtureAmbient,buildingLighting:this.fixtureLighting})
    :modelObject(asset.model,asset.textures,undefined,undefined,{worldLighting:true,ambient:ambient??this.ambient});
   for(const binding of built.materialBindings)setNativeScorched(binding.material,!!object.renderScorched);
   // A weapon model (the guns an Ammu-Nation lays on its counter) carries its muzzle-flash atomic, which only renders
   // while firing.
   for(const binding of built.materialBindings)if(binding.source.texture?.toLowerCase().startsWith('muzzle'))binding.material.visible=false;
   let physical:ReturnType<typeof installNativeCollisionMatrix>|undefined;
   const collision=ScriptObjectViews.collisionMode(object);
   if(this.world&&col&&(col.spheres.length||col.boxes.length||col.mesh.indices.length)){
    try{
     physical=installNativeCollisionMatrix(this.world,col,NATIVE_AXES);
     // WATERJUMPX2 and the Vortex hull both have HARD adhesion. The upward
     // impact caps tangent impulse at 2 per native frame (0x4a3b04, 0x4a20ac).
     // At a 5 m/s normal hit on the 1900 kg hull (190 native impulse),
     // .01 approximates that cap. The default .45 pair absorbs the run-up.
     if(record.model.toLowerCase()==='waterjumpx2'){
      const elasticity=this.physicsOf?.(object.model)?.elasticity??0;
      for(let i=0;i<physical.body.numColliders();i++){
       const c=physical.body.collider(i);
       c.setFriction(.01);c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
       c.setRestitution(elasticity);
      }
     }
     physical.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
     registerObjectCamera(physical.body,record.flags,this.objectData?.(record.model));
     ScriptObjectViews.pose(physical.body,object,true);
     ScriptObjectViews.applyCollision(physical.body,collision,object);
     for(const collider of physical.sources.keys())this.owners.set(collider,object.handle);
    }catch(error){physical?.dispose();physical=undefined;this.error=String(error);}
   }
   // Frustum culling stays on: a script's objects are world props standing where it put them, and most of
   // them are behind the camera at any moment, so letting three.js skip them is most of their cost.
   const group=new Group();group.add(built.root);
   this.place(group,object);this.scene.add(group);
   const applied=new Float64Array(TRANSFORM_FIELDS);ScriptObjectViews.record(object,applied);
   const waiting=!!physical&&!inArea(object.areaCode,this.visibleArea?.()??0);
   if(waiting)physical!.body.setEnabled(false);
   this.views.set(object.handle,{group,waiting,dispose:()=>built.dispose(),model:object.model,object,applied,shown:this.shows(object),physical,collision,col,asset,root:built.root,materials:built.materialBindings.map(b=>b.material),ambient});
  });
 }
 /** The association's pose on the clump's frames: each track drives the frame of its name (an object's clump has no
  * HAnim bones), and a track naming no frame is left out, as RpAnimBlendClumpInit finds no node for it. The frames
  * go back to their rest pose once the association has gone. Nothing is resampled while the time stands still. */
 private animate(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>){
  const anim=object.anim;
  if(!anim||view.anim&&view.anim.name!==anim.name.toUpperCase()){view.anim?.binding?.restore();view.anim=undefined;if(!anim)return;}
  let state=view.anim;
  if(!state){
   const current:NonNullable<typeof view.anim>={name:anim.name.toUpperCase(),time:NaN};view.anim=state=current;
   void this.animation?.(anim.block,anim.name).then(clip=>{
    if(!clip||view.anim!==current)return;
    // A clip whose tracks name frames the model does not have (the basketball's on the hoop) plays nothing rather than
    // raising an unhandled rejection.
    try{current.binding=bindObjectAnimation(view.root,clip);}catch(error){this.error=String(error);}
   },error=>{this.error=String(error);});
  }
  if(state.binding&&state.time!==anim.time){state.binding.sample(anim.time);state.time=anim.time;}
 }
 /** CObject::ProcessControl 0x539e7c–0x539f30. MI_BUOY keeps its
  * touching-water flag between samples, even when a wave lifts it clear. */
 private floatBuoy(o:ScmObject,b:RAPIER.RigidBody,bounds:ColModel['bounds'],seconds:number,
  buoy:FloatingBuoy){
  const level=this.waterLevel;
  if(!level||!this.world)return;
  const p=b.translation(),q=b.rotation(),pose=POSE.set(q.x,q.y,q.z,q.w);
  const axis=(x:number,y:number,z:number):NativeVec=>{
   const a=new Vector3(x,y,z).applyQuaternion(pose);
   return [a.x,-a.z,a.y];
  };
  const sample=processNativeBuoyancy({position:[p.x,-p.z,p.y],right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0),
   boundsMin:[...bounds.min],boundsMax:[...bounds.max],modelId:buoy.modelId,heli:false,touchingWater:buoy.touching},
   (x,y)=>level(x,y,p.y));
  if(!sample)return;
  buoy.touching=true;
  // Scale to Rapier gravity so the OBJECT.DAT submerged fraction sets the waterline.
  const v=b.linvel(),w=b.angvel(),lift=-this.world.gravity.y*seconds*100/buoy.percent*sample.immersion;
  const delta=v.y>4*lift?0:lift,drag=.97**(50*seconds),turn=delta*o.mass/(o.turnMass??buoy.turnMass??o.mass);
  b.setLinvel({x:v.x*drag,y:(v.y+delta)*drag,z:v.z*drag},true);
  b.setAngvel({x:(w.x+sample.turnPoint[1]*turn)*drag,y:w.y*drag,z:(w.z+sample.turnPoint[0]*turn)*drag},true);
 }
 /** Whether CPhysical moves the object: not static (SET_OBJECT_DYNAMIC), speed applied (not FREEZE_OBJECT_POSITION),
  * and neither hanging from nor held by anything, which place it themselves. */
 private static moves(object:ScmObject){return (!object.isStatic||!!object.door||!!object.poolBall)&&!object.doorLocked&&!object.dontApplySpeed&&!object.attachedTo&&!object.heldBy&&!object.broken;}
 /** 0906/0908 may change mass and inertia between shots on a moving prop.
  * An infinitely heavy pivot adds half m × h² to the native scalar turn mass. */
 private setImpactMass(object:ScmObject,body:RAPIER.RigidBody){
  const mass=Math.min(object.mass,99999),height=object.hanging?object.centreOfMass?.z??0:0;
  const turn=hangingInertia(mass,object.turnMass??this.physicsOf?.(object.model)?.turnMass??mass,height);
  body.setAdditionalMassProperties(mass,{x:0,y:0,z:0},{x:turn,y:turn,z:turn},{x:0,y:0,z:0,w:1},true);
 }
 /** The body becomes a dynamic one with the object's mass, OBJECT.DAT's turn mass, elasticity and air resistance, as
  * an uprooted world prop does, moving off at the record's speed. */
 private startMoving(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>){
  const body=view.physical!.body,info=this.physicsOf?.(object.model);
  for(let i=0;i<body.numColliders();i++){const c=body.collider(i);c.setDensity(0);c.setRestitution(info?.elasticity??0);}
  ScriptObjectViews.pose(body,object,true);
  body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
  // SetObjectData (0x53cffc–d020) uses the model bottom for hanging props.
  if(object.hanging&&view.col)object.centreOfMass={x:0,y:0,z:hangingCentre(view.col.bounds.min[2])};
  this.setImpactMass(object,body);
  // Response 9 integrates native gravity and air resistance before contacts.
  const damping=object.poolBall?0:info?.damping??0;
  body.setLinearDamping(damping);body.setAngularDamping(damping);
  // Door model origins are hinges. Native bDisableMoveForce retains translation and only turns about Z.
  body.lockTranslations(!!object.door||!!object.hanging,true);body.setEnabledRotations(!object.door,true,!object.door,true);
  body.setGravityScale(object.usesCollision&&!object.gravityDisabled&&!object.poolBall?1:0,true);
  if(object.poolBall){body.setEnabledTranslations(true,object.poolBall.applyGravity||object.velocity.z!==0,true,true);body.enableCcd(true);}
  const v=object.velocity,w=object.turnSpeed;body.setLinvel({x:v.x*50,y:v.z*50,z:-v.y*50},true);body.setAngvel({x:w.x*50,y:w.z*50,z:-w.y*50},true);
  view.dyn={pos:{...object.position},vel:{...v},turn:{...w},heading:object.heading,rot:{...object.rotation},force:{x:0,y:0,z:0},torque:{x:0,y:0,z:0},still:0,clock:0,isStatic:object.isStatic,staticRevision:object.staticRevision};
  const record=this.association(object.model);
  if(record?.model.toLowerCase()==='bouy'&&info?.percentSubmerged){
   view.dyn.buoy={modelId:record.id,percent:info.percentSubmerged,turnMass:info.turnMass,touching:false};
  }
  if((object.door||object.poolBall)&&object.isStatic)body.sleep();
 }
 /** Back to a body the record places: the object keeps the pose it came to rest in. */
 private stopMoving(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>){
  view.dyn?.releaseVehicleLoad?.();
  const body=view.physical!.body;
  body.setLinvel({x:0,y:0,z:0},false);body.setAngvel({x:0,y:0,z:0},false);
  body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
  if(!object.poolBall){object.velocity={x:0,y:0,z:0};object.turnSpeed={x:0,y:0,z:0};}view.dyn=undefined;
 }
 /** A moving object's frame: the script's own writes since the last frame go to the body (a new place, speed or
  * turn), CObject::ProcessControl's settling runs once a 30 fps game frame (move and turn speed averaged into
  * m_vecForce and m_vecTorque; under TimeStep x 0.003 for more than 10 frames and it goes static with its speed
  * gone), and the body's pose and speed are written back into the record the script reads. */
 private syncMoving(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>,seconds:number,beforeImpact=false){
  const body=view.physical!.body,d=view.dyn!;
  // A paused script may write a new pose before the next vehicle tick.
  // Release before syncMoving accepts that write as the new reference.
  if(d.releaseVehicleLoad&&(!object.usesCollision||object.position.x!==d.pos.x||object.position.y!==d.pos.y||object.position.z!==d.pos.z))d.releaseVehicleLoad();
  // A rope's hook and its load move by the rope's hand as much as their own: the physics engine's sleep would hold them
  // where a rope left them (the original's objects do not sleep, and these never come to rest).
  if(object.attachedToEntity&&body.isSleeping())body.wakeUp();
  const p=object.position,v=object.velocity,r=object.rotation;
  if(object.poolBall){
   // SET_OBJECT_DYNAMIC(false) may precede SET_OBJECT_VELOCITY by many frames (POOL2's cue setup).
   // A sleeping body retains the script's stored speed until explicitly activated, or woken by contact.
   const unmoved=!nonzero(body.linvel())&&!nonzero(body.angvel());
   const restarted=!d.isStatic||d.staticRevision!==object.staticRevision;
   if(object.isStatic&&(restarted||body.isSleeping()||unmoved)){
    body.setTranslation({x:p.x,y:p.z,z:-p.y},false);body.setRotation(ScriptObjectViews.orientation(object,POSE),false);
    // A ball woken by its neighbour has still to be moved: asleep again, it would stand like a wall and the rack never break.
    if(restarted||!this.poolRolling)body.sleep();
    d.pos={...p};d.vel={...v};d.turn={...object.turnSpeed};d.heading=object.heading;d.rot={...r};d.matrix=object.matrix;d.isStatic=true;d.staticRevision=object.staticRevision;return;
   }
   if(!object.isStatic&&d.isStatic){body.wakeUp();body.setLinvel({x:v.x*50,y:v.z*50,z:-v.y*50},true);const w=object.turnSpeed;body.setAngvel({x:w.x*50,y:w.z*50,z:-w.y*50},true);}
  }
  if(p.x!==d.pos.x||p.y!==d.pos.y||p.z!==d.pos.z)body.setTranslation({x:p.x,y:p.z,z:-p.y},true);
  // Replacing or clearing a runtime matrix changes the body's orientation even if the angles stayed the same.
  if(object.matrix!==d.matrix)body.setRotation(ScriptObjectViews.orientation(object,POSE),true);
  else if(object.heading!==d.heading||r.x!==d.rot.x||r.y!==d.rot.y||r.z!==d.rot.z){object.matrix=undefined;body.setRotation(ScriptObjectViews.orientation(object,POSE),true);}
  if(v.x!==d.vel.x||v.y!==d.vel.y||v.z!==d.vel.z)body.setLinvel({x:v.x*50,y:v.z*50,z:-v.y*50},true);
  // The turn speed is an axial vector; the native-to-renderer swap of axes is a proper rotation, so it maps as a point.
  const w=object.turnSpeed;if(w.x!==d.turn.x||w.y!==d.turn.y||w.z!==d.turn.z)body.setAngvel({x:w.x*50,y:w.z*50,z:-w.y*50},true);
  // A second hit before integration still sees the closed angle. Running
  // the hinge controller here would cancel the first hit and re-lock it.
  if(object.door&&!beforeImpact){
   const door=object.door;
   const awake=!body.isSleeping();
   stepDoorHinge(body,door,d.heading,seconds,()=>this.onDoorMovement?.(object.position));
   object.isStatic=body.isSleeping();
   if(awake&&object.isStatic&&door.moving&&door.open){
    door.open=false;object.doorLocked=true;object.heading=door.startAngle;object.matrix=undefined;
    ScriptObjectViews.pose(body,object,true);
   }
  }
  // A staged ball that received a contact has left the static branch above.
  // Stopping at the catch plane clears speeds without setting m_bIsStatic.
  if(object.poolBall)object.isStatic=false;
  // CObject::ProcessControl 0x539da8 excludes all three constraint bits.
  // POOL2 owns the slowdown and stop decisions on the cloth.
  if(!object.door&&!object.hanging&&!object.poolBall)d.clock+=seconds;
  for(;d.clock>=1/30;d.clock-=1/30){
   const lv=body.linvel(),av=body.angvel(),limit=50/30*.003;
   d.force={x:(d.force.x+lv.x/50)/2,y:(d.force.y+lv.y/50)/2,z:(d.force.z+lv.z/50)/2};
   d.torque={x:(d.torque.x+av.x/50)/2,y:(d.torque.y+av.y/50)/2,z:(d.torque.z+av.z/50)/2};
   const still=Math.hypot(d.force.x,d.force.y,d.force.z)<limit&&Math.hypot(d.torque.x,d.torque.y,d.torque.z)<limit;
   // A rope's hook and its load (physicalFlags.bAttachedToEntity) never come to rest: natively ProcessControl's gravity
   // is in their speed when it is averaged, before the rope takes it off, so the count of still frames starts again.
   d.still=still&&!object.attachedToEntity?d.still+1:0;
   if(d.still>10){object.isStatic=true;break;}
   // ProcessControl 0x539f30–94 retires a surviving explosive prop
   // without deleting its script handle, health or angular speed.
   if(object.exploded&&object.visible&&Math.floor(Math.random()*32)===10){
    object.visible=false;object.usesCollision=false;
    object.gravityDisabled=true;object.proofs.explosion=true;
    body.setLinvel({x:0,y:0,z:0},false);
    this.updateCollision(object,view);
   }
  }
  const t=body.translation(),q=body.rotation();
  object.position={x:t.x,y:-t.z,z:t.y};
  this.readSpeeds(object,view);
  const quat=POSE.set(q.x,q.y,q.z,q.w),right=EAST.clone().applyQuaternion(quat),forward=NORTH.clone().negate().applyQuaternion(quat),up=UP.clone().applyQuaternion(quat);
  object.matrix={right:{x:right.x,y:-right.z,z:right.y},forward:{x:forward.x,y:-forward.z,z:forward.y},up:{x:up.x,y:-up.z,z:up.y}};
  object.heading=Math.atan2(-object.matrix.forward.x,object.matrix.forward.y);
  d.pos={...object.position};d.heading=object.heading;d.rot={...object.rotation};d.matrix=object.matrix;d.staticRevision=object.staticRevision;
  if(object.isStatic&&!object.poolBall&&(!object.door||object.doorLocked))this.stopMoving(object,view);
 }
 /* Native axes to the renderer's: x stays, the script's z is up here and its y runs the other way. CEntity's
  * heading turns about the up axis, and SET_OBJECT_ROTATION's three angles turn about each of them in turn. */
 /** Whether the object should be drawn at all: CEntity::bIsVisible, and the area it belongs to. */
 private shows(object:ScmObject){return object.visible&&inArea(object.areaCode,this.visibleArea?.()??0);}
 /** An inactive area pauses even static bodies. An active area's moving bodies also need terrain. */
 private syncBodyArea(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>){
  const waiting=!inArea(object.areaCode,this.visibleArea?.()??0)||
   (!!view.dyn&&!!this.collisionLoaded&&!this.collisionLoaded(object.position.x,-object.position.y));
  if(waiting!==!!view.waiting){view.waiting=waiting;view.physical!.body.setEnabled(!waiting);}
  return !waiting;
 }
 /** Remember the values, including which source supplied the orientation. A script can replace or clear a matrix
  * without changing any of the Euler angles, and stationary attachments can supply a fresh matrix each frame. */
 private static record(object:ScmObject,into:Float64Array){
  const {position:p,rotation:r,matrix}=object;
  into[0]=p.x;into[1]=p.y;into[2]=p.z;into[3]=object.heading;into[4]=r.x;into[5]=r.y;into[6]=r.z;into[7]=object.scale;
  into[8]=matrix?1:0;
  if(matrix){
   const {right,forward}=matrix;
   into[9]=right.x;into[10]=right.y;into[11]=right.z;
   into[12]=forward.x;into[13]=forward.y;into[14]=forward.z;
  }
 }
 private static moved(object:ScmObject,applied:Float64Array){
  const {position:p,rotation:r,matrix}=object;
  if(applied[0]!==p.x||applied[1]!==p.y||applied[2]!==p.z||applied[3]!==object.heading
   ||applied[4]!==r.x||applied[5]!==r.y||applied[6]!==r.z||applied[7]!==object.scale||applied[8]!==Number(!!matrix))return true;
  if(!matrix)return false;
  const {right,forward}=matrix;
  return applied[9]!==right.x||applied[10]!==right.y||applied[11]!==right.z
   ||applied[12]!==forward.x||applied[13]!==forward.y||applied[14]!==forward.z;
 }
 /** Attached props avoid pushing their carrier. A script can still make one a target, like DES10's freight crates,
  * in which case ray queries need its collision shape without enabling solver impulses. */
 private static collisionMode(object:ScmObject):ObjectCollision{
  if(!object.usesCollision)return 'off';
  if(!object.attachedTo)return 'solid';
  // SHRANGE enables collision on breakable pieces attached to a frame
  // without marking them for aim assist. Shots must still reach those pieces.
  const breakablePart=object.attachedTo.kind==='object'&&object.colDamageEffect>=COL_DAMAGE_EFFECT.breakable;
  // NF_PED_COLL is an invisible hit volume. RYDER2 reads its health at
  // 833911 even though it has no break effect and no aim-assist flag.
  const pedHitVolume=object.model===3090||typeof object.model==='string'&&object.model.toLowerCase()==='nf_ped_coll';
  return object.targetable||breakablePart||pedHitVolume?'attached-target':'off';
 }
 private static applyCollision(body:RAPIER.RigidBody,collision:ObjectCollision,object:ScmObject){
  const poolGravity=object.poolBall?.applyGravity;
  // CPhysical::ApplyGravity checks bUsesCollision for finite mass. Leave
  // velocity intact so a detached object can coast while collision is off.
  body.setGravityScale(collision!=='off'&&!object.gravityDisabled&&!object.poolBall?1:0,true);
  for(let i=0;i<body.numColliders();i++){
   const collider=body.collider(i);
   const groups=collision==='attached-target'?0:poolGravity===true?POOL_BALL_FALLING_SOLVER_GROUPS:
    poolGravity===false?POOL_BALL_ROLLING_SOLVER_GROUPS:collider.shapeType()===RAPIER.ShapeType.TriMesh?
    SCRIPT_OBJECT_MESH_SOLVER_GROUPS:SCRIPT_OBJECT_SOLVER_GROUPS;
   collider.setSolverGroups(groups);
   collider.setEnabled(collision!=='off');
  }
 }
 private updateCollision(object:ScmObject,view:NonNullable<ReturnType<ScriptObjectViews['views']['get']>>){
  const body=view.physical?.body;
  if(!body)return;
  const collision=ScriptObjectViews.collisionMode(object);
  if(collision===view.collision)return;
  const sleeping=!!object.poolBall&&body.isSleeping();
  ScriptObjectViews.applyCollision(body,collision,object);
  view.collision=collision;
  if(sleeping)body.sleep();
 }
 /** CEntity's heading about the up axis, then SET_OBJECT_ROTATION's tilts, as the renderer's quaternion. */
 private static orientation(object:ScmObject,into:Quaternion){
  if(object.matrix){const m=object.matrix,q=rotationFromNativeRows([m.right.x,m.right.y,m.right.z],[m.forward.x,m.forward.y,m.forward.z]);return into.set(q.x,q.y,q.z,q.w);}
  const {x,y,z}=object.rotation;
  into.setFromAxisAngle(UP,object.heading+z);
  if(x)into.multiply(TILT.setFromAxisAngle(EAST,x));
  if(y)into.multiply(TILT.setFromAxisAngle(NORTH,-y));
  return into;
 }
 /** The body where the record puts the object: at once when it is made, as the next kinematic step after. */
 private static pose(body:RAPIER.RigidBody,object:ScmObject,now:boolean){
  const t={x:object.position.x,y:object.position.z,z:-object.position.y},q=ScriptObjectViews.orientation(object,POSE);
  if(now){body.setTranslation(t,true);body.setRotation(q,true);}
  else{body.setNextKinematicTranslation(t);body.setNextKinematicRotation(q);}
 }
 private place(group:Group,object:ScmObject){
  group.position.set(object.position.x,object.position.z,-object.position.y);
  group.quaternion.copy(ScriptObjectViews.orientation(object,TURN));
  group.scale.setScalar(object.scale);
  // CEntity::bIsVisible and m_nAreaCode: an object a script hid stays hidden, and one that belongs to an
  // area is drawn only while the camera is in it.
  group.visible=this.shows(object);
 }
 /** The area the camera is in, which decides whether an object with an area of its own is drawn. */
 visibleArea?:()=>number;
 cameraPosition?:()=>{x:number;y:number;z:number};
 /** CColStore::HasCollisionLoaded at a point (the renderer's x and z). */
 collisionLoaded?:(x:number,z:number)=>boolean;
 private remove(handle:number){
  const view=this.views.get(handle);if(!view)return;
  view.dyn?.releaseVehicleLoad?.();
  view.group.removeFromParent();view.renderPolicy?.dispose();view.dispose();this.views.delete(handle);
  if(view.physical){for(const collider of view.physical.sources.keys())this.owners.delete(collider);view.physical.dispose();}
 }
 dispose(){this.disposed=true;this.loading.clear();this.poolSteps.clear();for(const handle of this.views.keys())this.remove(handle);}
}

import type RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {vehicleLoadDetaches,vehicleLoadReleaseVelocity,type LoadCarrier} from './nativeVehicleLoad';
import type {InstalledCollisionSource} from './nativeScene';
import type {Simulation} from './Simulation';
import type {VehicleContactImpact} from './vehiclePropContacts';

/** A reference to this particular script object and its physical body.
 * A script can remove, freeze, reposition or transfer the load at any time. */
export interface VehicleLoadBinding {
 onRemove(detach:()=>void):void;
 active():boolean;
 release():void;
}
type LoadSources=ReadonlyMap<number,Partial<Pick<InstalledCollisionSource,'entityKind'>>>;
interface LoadStep {
 offset:number;
 angle:number;
 previous:number;
 impact?:VehicleContactImpact;
 sources?:LoadSources;
}
interface Carried {
 body:RAPIER.RigidBody;
 binding:VehicleLoadBinding;
 position:Vector3;
 rotation:Quaternion;
 gravity:number;
 restitution:number[];
 firstOffset?:number;
 unhook:()=>void;
}

const orientation=(body:RAPIER.RigidBody)=>{
 const q=body.rotation();return new Quaternion(q.x,q.y,q.z,q.w);
};

/** Only model 530 uses the moving fork frame. The dumper holds loads
 * relative to the chassis (CPhysical::AttachEntityToEntity, 0x4ab6f4).
 * Keep both dynamic so a collision with a building can knock them loose. */
export class VehicleLoads {
 private readonly loads=new Map<number,Carried>();
 // Immediate ejection leaves the physical elasticity at .2. Keep the
 // original material for the next ordinary release, even on another car.
 private static readonly materials=new WeakMap<RAPIER.Collider,number>();
 constructor(private readonly model:LoadCarrier,private readonly sim:Pick<Simulation,'registerVehicleLoad'|'world'>){}
 has(handle:number){return this.loads.has(handle);}
 get size(){return this.loads.size;}
 attach(car:RAPIER.RigidBody,body:RAPIER.RigidBody,offset:number,binding:VehicleLoadBinding){
  const inverse=orientation(car).invert();
  const position=new Vector3().subVectors(body.translation(),car.translation()).applyQuaternion(inverse);
  if(this.model===530)position.y-=offset;
  const rotation=inverse.multiply(orientation(body));
  const restitution:number[]=[];
  for(let i=0;i<body.numColliders();i++){
   const collider=body.collider(i);
   restitution.push(VehicleLoads.materials.get(collider)??collider.restitution());
   collider.setRestitution(.2);
  }
  const load={body,binding,position,rotation,gravity:body.gravityScale(),restitution,firstOffset:offset,unhook:this.sim.registerVehicleLoad(body,car)};
  this.loads.set(body.handle,load);
  binding.onRemove(()=>this.release(load));
  body.setGravityScale(0,true);
 }
 private release(load:Carried,immediate=false){
  const {body,binding,gravity,restitution}=load;
  this.loads.delete(body.handle);
  load.unhook();binding.release();
  if(!body.isValid())return;
  body.setGravityScale(gravity,true);
  for(let i=0;i<Math.min(restitution.length,body.numColliders());i++){
   const collider=body.collider(i);
   if(immediate)VehicleLoads.materials.set(collider,restitution[i]);
   else{
    collider.setRestitution(restitution[i]);
    VehicleLoads.materials.delete(collider);
   }
  }
 }
 clear(){for(const load of this.loads.values())this.release(load);}
 step(car:RAPIER.RigidBody,{offset,angle,previous,impact,sources}:LoadStep){
  const q=orientation(car);
  const motion={model:this.model,angle,previous,up:new Vector3(0,1,0).applyQuaternion(q),
   right:new Vector3(1,0,0).applyQuaternion(q),forward:new Vector3(0,0,-1).applyQuaternion(q),
   velocity:car.linvel(),turn:car.angvel()};
  for(const load of this.loads.values()){
   const {body,position,rotation,binding}=load;
   if(!body.isValid()||!body.isDynamic()||!body.isEnabled()||!binding.active()){
    this.release(load);continue;
   }
   const buildingHit=fixedLoadHit(this.sim.world,body,sources);
   // PositionAttachedEntity writes the current pose before testing the
   // release angle. A script can lower the full travel in a single step.
   const point=position.clone();
   if(this.model===530)point.y+=offset;
   point.applyQuaternion(q).add(car.translation());
   body.setTranslation(point,true);body.setRotation(q.clone().multiply(rotation),true);
   if(vehicleLoadDetaches({...motion,impact,buildingHit})){
    // AttachEntityToEntity calls PositionAttachedEntity before ProcessControl
    // writes .2 (0x4ab8a8, 0x53a240). This can already have ejected the load.
    this.release(load,load.firstOffset===offset);
    const release=vehicleLoadReleaseVelocity(motion,Math.random());
    body.setLinvel(release.velocity,true);body.setAngvel(release.turn,true);
    continue;
   }
   load.firstOffset=undefined;
   body.setLinvel(car.velocityAtPoint(point),true);body.setAngvel(motion.turn,true);
  }
 }
}

/** SetDamagedPieceRecord (0x4a104c) replaces the source and normal
 * only on a stronger single impact. Normal points from load to source. */
export function strongestLoadImpact(world:RAPIER.World,body:RAPIER.RigidBody,threshold=0){
 let result:{other:RAPIER.Collider;impulse:number;normal:{x:number;y:number;z:number}}|undefined;
 for(let i=0;i<body.numColliders();i++){
  const collider=body.collider(i);
  if(collider.isSensor())continue;
  world.contactPairsWith(collider,other=>{
   if(other.isSensor())return;
   world.contactPair(collider,other,(manifold,flipped)=>{
    if(!manifold.numSolverContacts())return;
    for(let j=0;j<manifold.numContacts();j++){
     const impulse=manifold.contactImpulse(j)/50;
     if(impulse<=threshold)continue;
     const n=manifold.normal();
     threshold=impulse;
     result={other,impulse,normal:flipped?{x:-n.x,y:-n.y,z:-n.z}:n};
    }
   });
  });
 }
 return result;
}

function fixedLoadHit(world:RAPIER.World,body:RAPIER.RigidBody,sources?:LoadSources){
 const hit=strongestLoadImpact(world,body);
 if(!hit)return;
 // PositionAttachedEntity (0x4aae94–a8) tests ENTITY_TYPE_BUILDING on
 // the winning source. A fixed prop may have beaten a weaker wall hit.
 const owner=hit.other.parent(),kind=sources?.get(hit.other.handle)?.entityKind;
 if(owner&&!owner.isFixed()||kind==='dummy'||kind==='object')return;
 return {intensity:hit.impulse,mass:body.mass()};
}

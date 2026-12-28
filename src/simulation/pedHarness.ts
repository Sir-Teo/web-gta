import {Euler,Quaternion} from 'three';
import {PED_MASS} from '../combat/nativeCarPedHit';
import {nativePedType,pedTypeName} from '../ped/nativeAcquaintance';
import type {Vec3} from '../core/math';
import type {RopeCandidate,RopeMatrix} from './nativeRope';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';
import {nativeQuaternionBasis} from './nativeVehicleQuaternion';
import type {RopePed} from './ScmRopes';
import type {Pedestrian,WorldPedestrians} from './WorldPedestrians';

// LoadPedObject uses ms_colModelPed1 (Android 5535c8, 55c384–3b0).
const PED_COL_TOP=Math.fround(.95);
type Tilt=Pedestrian['actor']['player']['tilt'];
type Crowd=Pick<WorldPedestrians,'modelIdOf'|'velocityOf'|'setScriptVelocity'>;
type Suspended={previous:Tilt;applied?:Tilt;matrix?:RopeMatrix};

/** A type 2 harness moves the ped's existing body. The visual tilt is
 * temporary, and a newer pose supplied by a script takes precedence. */
export class PedHarness {
 private readonly held=new WeakMap<Pedestrian,Suspended>();
 constructor(private readonly tilt:(matrix:RopeMatrix)=>Tilt){}
 carry(p:Pedestrian,carried:boolean){
  const state=p.actor.player,current=this.held.get(p);
  if(carried){
   if(!current)this.held.set(p,{previous:state.tilt});
  }else if(current){
   if(current.applied&&current.applied===state.tilt)state.tilt=current.previous;
   this.held.delete(p);
  }
 }
 private pose(p:Pedestrian){
  const {heading,tilt,position:{x,y,z}}=p.actor.player;
  const current=this.held.get(p);
  let matrix=current?.applied===tilt?current?.matrix:undefined;
  if(!matrix){
   const q=new Quaternion().setFromEuler(new Euler(tilt?.x??0,(tilt?.yaw??heading)-Math.PI,-(tilt?.y??0),'YXZ'));
   matrix=nativeQuaternionBasis({x:q.x,y:-q.z,z:q.y,w:q.w});
  }
  return {position:{x,y:-z,z:y+PED_ORIGIN_HEIGHT},matrix,top:PED_COL_TOP};
 }
 candidate(p:Pedestrian,crowd:Crowd,point:Vec3,radius:number):RopeCandidate<Pedestrian>|undefined{
  if(p.deathState==='dead'||!p.body.isValid())return;
  const q=p.actor.player.position;
  if(Math.hypot(q.x-point.x,-q.z-point.y,q.y+PED_ORIGIN_HEIGHT-point.z)>radius)return;
  const model=crowd.modelIdOf(p);if(model===undefined)return;
  return {entity:p,kind:'ped',model,pedType:nativePedType(pedTypeName(p))??4,...this.pose(p)};
 }
 body(p:Pedestrian,crowd:Crowd):RopePed|undefined{
  if(!p.body.isValid())return;
  const v=crowd.velocityOf(p);
  const load:RopePed={...this.pose(p),velocity:{x:v.x/50,y:-v.z/50,z:v.y/50},
   model:crowd.modelIdOf(p)??p.modelRef,mass:PED_MASS,scorched:!!p.renderScorched,
   setPosition:q=>{
    const feet={x:q.x,y:q.z-PED_ORIGIN_HEIGHT,z:-q.y},center={...feet,y:feet.y+(p.down>0?.3:.9)};
    p.actor.player.position=feet;
    p.body.setTranslation(center,true);p.body.setNextKinematicTranslation(center);p.collider.setTranslation(center);
    load.position=q;
   },
   setVelocity:u=>{crowd.setScriptVelocity(p,{x:u.x*50,y:u.z*50,z:-u.y*50});load.velocity=u;},
   setMatrix:m=>{
    const current=this.held.get(p),state=p.actor.player;
    if(current){
     if(state.tilt!==current.applied)current.previous=state.tilt;
     current.matrix=m;current.applied=state.tilt=this.tilt(m);
    }
    load.matrix=m;
   }};
  return load;
 }
}

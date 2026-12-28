import type RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import type {Vec3} from '../core/math';
import {poweredSurface,solveContactPair,type MovingContactFrame} from './movingContact';
import {vehicleImpactBody,type AircraftImpactMotion} from './nativeAircraftImpact';
import {twoBodyCollision,type CollisionBody} from './nativeObjectDamage';
import {isVehicleCollisionPart} from './nativeVehicleBody';
import {readVehiclePairs,type VehicleContactImpact} from './vehiclePropContacts';

type Body=RAPIER.RigidBody;
type Pair=readonly [RAPIER.Collider,RAPIER.Collider];
interface Push {point:Vec3;normal:Vec3;a:number;b:number;strength:number}
const zero={x:0,y:0,z:0};
function solved(body:Body,side:CollisionBody,point:Vec3,extra:Vec3){
 const v=body.velocityAtPoint(point);
 return {...side,moveSpeed:{x:(v.x+extra.x)/50,y:(v.y+extra.y)/50,z:(v.z+extra.z)/50},turnSpeed:zero};
}

/** Resolve only vehicle pairs involving an actively moving COL surface.
 * One calculation serves both damage readers before either vehicle can
 * advance its angle history. A null record suppresses a separating hit. */
export class MovingVehicleContacts {
 readonly parts=new Map<Body,MovingContactFrame>();
 private readonly players=new Set<Body>();
 private readonly records=new Map<Body,Map<Body,VehicleContactImpact|null>>();
 private readonly pairs:Pair[]=[];
 clear(){
  this.parts.clear();this.players.clear();this.records.clear();this.pairs.length=0;
 }
 player(body:Body){this.players.add(body);}
 impact(body:Body,other:Body){return this.records.get(body)?.get(other);}
 private record(body:Body,other:Body,hit:VehicleContactImpact|null){
  let hits=this.records.get(body);
  if(!hits)this.records.set(body,hits=new Map());
  hits.set(other,hit);
 }
 collect(world:RAPIER.World,motions:ReadonlyMap<Body,AircraftImpactMotion>,held?:ReadonlyMap<Body,AircraftImpactMotion>){
  const visited=new Set<Body>();
  for(const [body,frame] of this.parts){
   const a=motions.get(body)??held?.get(body);
   if(!a||!body.isValid()||!body.isEnabled())continue;
   visited.add(body);
   const groups=new Map<Body,Pair[]>();
   readVehiclePairs(world,body,this.pairs);
   for(const pair of this.pairs){
    const [collider,other]=pair;
    if(!isVehicleCollisionPart(collider)||!isVehicleCollisionPart(other)||other.isSensor()||collider.isSensor())continue;
    const owner=other.parent();
    if(!owner||visited.has(owner)||(!motions.has(owner)&&!held?.has(owner))||!solveContactPair(collider,other))continue;
    const group=groups.get(owner);
    if(group)group.push(pair);else groups.set(owner,[pair]);
   }
   for(const [other,pairs] of groups){
    const b=motions.get(other)??held!.get(other)!;
    if(body.isDynamic()||other.isDynamic())this.resolve(world,body,other,a,b,frame,this.parts.get(other),pairs);
   }
  }
 }
 private resolve(world:RAPIER.World,body:Body,owner:Body,a:AircraftImpactMotion,b:AircraftImpactMotion,
  frame:MovingContactFrame,peer:MovingContactFrame|undefined,pairs:Pair[]){
  let first:VehicleContactImpact|null=null,second:VehicleContactImpact|null=null,touched=false;
  let push:Push|undefined;
  for(const [collider,other] of pairs)world.contactPair(collider,other,(m,flipped)=>{
   const left=poweredSurface(frame,collider,m,flipped),right=poweredSurface(peer,other,m,!flipped);
   // Keep solved chassis impacts in the competition for strongest hit.
   // A replaced mesh can report real contacts with zero solver points.
   const powered=!!(left||right);
   if(!powered){
    if(!m.numSolverContacts())return;
    let solved=false;
    for(let i=0;i<m.numContacts();i++)if(m.contactImpulse(i)>0){solved=true;break;}
    if(!solved)return;
   }
   const n=m.normal(),normal=new Vector3(n.x,n.y,n.z).multiplyScalar(flipped?1:-1);
   const shape=left?collider:other,r=shape.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w),at=shape.translation();
   const otherFirst=a.recorded||!b.recorded&&flipped;
   const count=powered?m.numContacts():m.numSolverContacts();
   for(let i=0;i<count;i++){
    let point:Vec3|null|undefined;
    if(powered){
     if(m.contactDist(i)>.02)continue;
     const local=!!left!==flipped?m.localContactPoint1(i):m.localContactPoint2(i);
     if(!local)continue;
     point=new Vector3(local.x,local.y,local.z).applyQuaternion(q).add(at);
    }else point=m.solverContactPoint(i);
    if(!point)continue;
    touched||=powered;
    const va=left?.(point)??zero,vb=right?.(point)??zero;
    const self=vehicleImpactBody(a,point,otherFirst?b:undefined,va);
    const entity=vehicleImpactBody(b,point,otherFirst?undefined:a,vb);
    const hit=twoBodyCollision(self,entity,normal);
    if(!hit)continue;
    const ia=Math.fround(hit.intensityA),ib=Math.fround(hit.intensityB);
    if(ia>(first?.intensity??0))first={collider,other,point,normal,intensity:ia};
    if(ib>(second?.intensity??0))second={collider:other,other:collider,point,normal:normal.clone().negate(),intensity:ib};
    if(!powered||normal.dot(va)>=normal.dot(vb))continue;
    // The common rigid response is already in Rapier. Restore the
    // component's missing normal velocity using the solved point speeds.
    const extra=twoBodyCollision(solved(body,self,point,va),solved(owner,entity,point,vb),normal);
    if(!extra)continue;
    const fa=Math.min(ia,extra.intensityA),fb=Math.min(ib,extra.intensityB),strength=Math.max(fa,fb);
    if(strength>(push?.strength??0))push={point,normal,strength,a:fa*a.mass/self.mass,b:fb*b.mass/entity.mass};
   }
  });
  if(!touched)return;
  this.record(body,owner,first);this.record(owner,body,second);
  if(push){
   const {point,normal}=push;
   this.apply(body,a,point,normal,push.a);
   this.apply(owner,b,point,{x:-normal.x,y:-normal.y,z:-normal.z},push.b);
  }
 }
 /** Android 0x4a6cfc–0x4a6f34. Damage precedes mass scaling. Each side
  * uses its own signed normal, wall state and player lever arm. */
 private apply(body:Body,motion:AircraftImpactMotion,point:Vec3,normal:Vec3,intensity:number){
  if(!body.isDynamic()||motion.recorded||!(intensity>0))return;
  const scale=intensity*50;
  const arm=!motion.hitWall&&this.players.has(body)?new Vector3().lerpVectors(body.translation(),point,.8):point;
  body.applyImpulseAtPoint({x:normal.x*scale,y:normal.y*scale*(!motion.hitWall&&normal.y<Math.fround(.7)?Math.fround(.3):1),z:normal.z*scale},arm,true);
 }
}

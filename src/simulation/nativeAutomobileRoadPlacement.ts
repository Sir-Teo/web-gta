import RAPIER from '@dimforge/rapier3d-compat';
import {Euler,Quaternion,Vector3} from 'three';

interface AutomobileRoadPose {frontY:number;rearY:number;frontHeight:number;rearHeight:number}

/** CAutomobile::PlaceOnRoadProperly (iOS 0x10044ded8), shared by cars and quads. */
export function placeAutomobileOnRoad(world:RAPIER.World,body:RAPIER.RigidBody,pose:AutomobileRoadPose,building?:(collider:RAPIER.Collider)=>boolean,approachHeight?:number){
 const p=body.translation(),q=new Quaternion().copy(body.rotation());
 const forward=new Vector3(0,0,-1).applyQuaternion(q),flat=Math.hypot(forward.x,forward.z)||1;
 const fx=forward.x/flat,fz=forward.z/flat;
 const ground=(offset:number,y:number)=>{
  const x=p.x+fx*offset,z=p.z+fz*offset;
  let best:number|undefined;
  for(const dir of [1,-1]){
   const hit=world.castRay(new RAPIER.Ray({x,y,z},{x:0,y:dir,z:0}),5,true,
    RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,building);
   if(hit&&(best===undefined||hit.timeOfImpact<Math.abs(best-y)))best=y+dir*hit.timeOfImpact;
  }
  return best;
 };
 let frontGround=ground(pose.frontY,p.y),rearGround=ground(-pose.rearY,p.y);
 // Browser streaming recovery. On a steep road, the next path link can
 // put the car below the street. Retry incomplete wheel lines from the
 // incoming link only if both hit and the original contact still agrees.
 if(approachHeight!==undefined&&(frontGround===undefined||rearGround===undefined)){
  const front=ground(pose.frontY,approachHeight),rear=ground(-pose.rearY,approachHeight);
  if(front!==undefined&&rear!==undefined&&
     (frontGround===undefined||Math.abs(frontGround-front)<.01)&&
     (rearGround===undefined||Math.abs(rearGround-rear)<.01)){
   frontGround=front;rearGround=rear;
  }
 }
 // With no road in either probe, keep an airborne vehicle at its authored height.
 if(frontGround===undefined&&rearGround===undefined)return false;
 const front=(frontGround??p.y)+pose.frontHeight;
 const rear=(rearGround??p.y)+pose.rearHeight;
 const length=pose.frontY+pose.rearY,pitch=Math.atan2(front-rear,length),yaw=Math.atan2(-fx,-fz);
 q.setFromEuler(new Euler(pitch,yaw,0,'YXZ'));
 body.setRotation(q,true);
 body.setTranslation({x:p.x,y:(front*pose.rearY+rear*pose.frontY)/length,z:p.z},true);
 return true;
}

import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {dynamicPedImpact,fixedPedImpact,type MaskedImpactSounds} from '../ped/nativeImpactSound';
import {isSwingDoor} from './doorHinge';

export interface PlayerImpactSurface {
 kind:'building'|'object';
 mass?:number;
 turnMass?:number;
 elasticity?:number;
 uprootLimit?:number;
 hinge?:boolean;
 immovable?:boolean;
}

/** Feed the accepted character sweep before applying any prop or door push.
 * A native support ray is separate from body contacts. Exclude walkable
 * upward normals here using the player's 45 degree climb limit. */
export function offerPlayerImpact(group:MaskedImpactSounds,hit:RAPIER.CharacterCollision,velocity:Vec3,surface?:PlayerImpactSurface){
 const {collider,normal1:normal,witness1:point}=hit;
 if(!collider||normal.y>=Math.fround(Math.SQRT1_2)||collider.isSensor())return;
 const body=collider.parent(),hinge=surface?.hinge||!!body&&isSwingDoor(body);
 let impulse=fixedPedImpact(velocity,normal);
 if(body&&(hinge||surface?.kind==='object')&&!surface?.immovable){
  const dynamic=body.isDynamic();
  const limit=surface?.uprootLimit??9999;
  const mass=surface?.mass??body.mass();
  // ApplyCollision tests the initial fixed-body intensity against the
  // uproot limit. If it wins, the same hit uses the newly mobile mass.
  if(mass>0&&mass<99998&&(dynamic||limit<9999&&impulse>limit)){
   // Uprooting puts the centre at the model origin (nativeScene).
   const centre=dynamic?body.worldCom():body.translation();
   const offset={x:point.x-centre.x,y:point.y-centre.y,z:point.z-centre.z};
   const turnMass=surface?.turnMass??(hinge?body.principalInertia().y:mass);
   if(turnMass>0)impulse=dynamicPedImpact(velocity,normal,{
    mass,turnMass,offset,hinge,elasticity:surface?.elasticity??collider.restitution(),
    pointVelocity:dynamic?body.velocityAtPoint(point):{x:0,y:0,z:0},
   });
  }
 }
 // The scanner reads the current angular speed, after the door has reacted.
 // Unclassified actors still compete for the single damage record.
 if(hinge)group.offer(impulse,'hinge',()=>body?.isValid()?body.angvel().y:0);
 else group.offer(impulse,surface?.kind??'other');
}

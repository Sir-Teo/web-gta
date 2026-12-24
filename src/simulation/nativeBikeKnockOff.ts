import {BIKE_KNOCK_OFF,type BikeKnockOffMode} from '../engine/bikeKnockOffMode';
import {requireAsset} from '../assets/binary';
export interface BikeKnockOffInput {
 intensity:number;mass:number;player:boolean;skill:number;mode?:BikeKnockOffMode;
 /** Unit impact direction in bike space (forward/up/right components). */
 dir:{fwd:number;up:number;right:number};upZ:number;sanchez:boolean;quad:boolean;
 /** The impact direction's world vertical component (collisionImpactVelocity.z); the bike-space up when omitted. */
 worldZ?:number;
}
/** CBike::ProcessRiderAnims checks spin independently of ground contact.
 * Reverse velocity is signed. Speeds and turn rates here are per native step. */
export function riderLosesBalance(o:{
 turn:{x:number;y:number;z:number};skill:number;forwardSpeed:number;maxReverseVelocity:number;
 quad:boolean;contactWheels:number;upZ:number;collisionAge:number;driveBy:boolean;
}){
 const {x,y,z}=o.turn,skillFactor=1+o.skill,limit=.3*skillFactor;
 if(x*x+y*y+z*z>limit*limit)return true;
 if(o.forwardSpeed>=0||(!o.driveBy&&Math.abs(o.forwardSpeed)<.02))return false;
 return o.forwardSpeed<o.maxReverseVelocity*3.5*skillFactor*(o.quad?2:1)
  &&(o.contactWheels>0||(o.upZ<-.5&&o.collisionAge<.1));
}

/** CBike::DamageKnockOffRider force. WorldBike checks the stair zone
 * and the occupants' script flags separately. */
export function knockOffForce(o:BikeKnockOffInput){
 requireAsset(o.intensity>=0&&o.mass>0&&o.skill>=0&&o.skill<=1&&Number.isFinite(o.intensity+o.mass+o.skill+o.dir.fwd+o.dir.up+o.dir.right+o.upZ),'Invalid knock-off input.');
 let force=o.intensity/o.mass*800;
 if(o.player)force*=.75*(1-o.skill*.5);
 else if(o.mode!==BIKE_KNOCK_OFF.alwaysNormal)force*=1-o.skill*.6;
 // Early-out: no riding driver comes off below this (driver presence/driving always hold here).
 if(force<=10)return 0;
 let fwdW=.6;
 // The steep-impact weight reads the impact's world z, not its bike-space up (which |fwd| > 0.85 caps at 0.53).
 if(Math.abs(o.dir.fwd)>.85){const z=o.worldZ??o.dir.up,vertical=z<.85?0:z;fwdW=7*vertical*vertical+.6;}
 if(o.upZ<0)fwdW=5;
 let backW=1.5,upW=.05;
 if(o.sanchez){fwdW*=.65;upW*=.75;}
 else if(o.quad){backW=3;fwdW*=.65;upW*=.75;}
 if(o.dir.fwd>0)fwdW*=1-o.skill*.6;
 force*=Math.abs(o.dir.fwd)*fwdW+Math.max(o.dir.up,0)*upW+Math.abs(o.dir.right)*.45-Math.min(o.dir.up,0)*backW;
 return force;
}
/** Only the driver's EASY setting changes the threshold. */
export function knocksOffRider(force:number,mode:BikeKnockOffMode=0){
 requireAsset(Number.isFinite(force)&&force>=0,'Invalid knock-off force.');
 return mode!==BIKE_KNOCK_OFF.never&&force>(mode===BIKE_KNOCK_OFF.easy?20:75);
}

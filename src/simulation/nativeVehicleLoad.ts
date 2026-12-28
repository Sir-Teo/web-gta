import type {Vec3} from '../core/math';
import {MOVING_COMPONENT_SURFACE} from './nativeMovingComponent';

const f=Math.fround;
const native=(speed:number)=>f(f(speed)/50);
// ARM64 squares native Y first, then adds X and Z. The browser's vertical axis is Y.
function speedSquared(speed:Vec3,other?:Vec3){
 const x=f(native(speed.x)-native(other?.x??0)),y=f(native(speed.y)-native(other?.y??0)),z=f(native(speed.z)-native(other?.z??0));
 return f(f(x*x+f(z*z))+y*y);
}

/** CPhysical::SetDamagedPieceRecord (0x4a104c–1100), CObject::ProcessControl
 * (0x53a11c–248). Supply the strongest collision of an unattached, movable
 * load. The normal points toward the load. Both positive results reset its
 * rest counter. Carrier velocity at the load excludes the component's motion. */
export function vehicleLoadContact(contact:{
 surface:number;impulse:number;normal:Vec3;
 carrierVelocity:Vec3;loadVelocity:Vec3;loadTurn:Vec3;
}):'none'|'support'|'attach'{
 if(contact.surface!==MOVING_COMPONENT_SURFACE||!(contact.impulse>0&&f(contact.normal.y)>f(.3)))return 'none';
 const limit=f(.0001);
 return speedSquared(contact.carrierVelocity,contact.loadVelocity)<limit&&speedSquared(contact.loadTurn)<limit?'attach':'support';
}

export type LoadCarrier=406|530;

interface LoadMotion {
 angle:number;previous:number;
 up:Vec3;forward:Vec3;
 /** Carrier body velocity in metres per second. */
 velocity:Vec3;
}

/** CPhysical::PositionAttachedEntity, model 530 (0x4aae6c–4aaf6c,
 * 0x4ab374). Damage intensities use native units. The impact normal is
 * oriented toward the carrier. The dumper (0x4aad8c–0x4aadb4) lets
 * go at the start of bed motion. The forks release on reaching zero. */
export function vehicleLoadDetaches(motion:LoadMotion&{
 model:LoadCarrier;
 impact?:{intensity:number;normal:Vec3};
 buildingHit?:{intensity:number;mass:number};
}):boolean{
 const {angle,previous,impact,buildingHit,up,forward,velocity}=motion;
 const dumper=motion.model===406;
 if(angle!==previous&&(dumper?angle!==0:angle===0))return true;
 if(buildingHit&&f(buildingHit.intensity)>(dumper?0:f(f(.1)*f(buildingHit.mass))))return true;
 if(!impact)return false;
 const intensity=f(impact.intensity);
 if(intensity>0&&f(up.y)<f(.1)||intensity>1&&f(forward.y)>f(.87))return true;
 if(intensity<=500)return false;
 const n=impact.normal;
 const dot=f(f(f(n.x)*f(up.x)+f(f(n.z)*f(up.z)))+f(n.y)*f(up.y));
 return dot<f(.7)&&speedSquared(velocity)<f(.09);
}

/** Ordinary movable load, 0x4ab3a4–4ab5a4. Inherit linear and angular
 * speeds, then apply one shared random sample in [0,1) along both axes.
 * Native impulses of .01 and .02 per unit mass give .5 and 1 m/s. */
export function vehicleLoadReleaseVelocity(motion:LoadMotion&{right:Vec3;turn:Vec3},random:number):{velocity:Vec3;turn:Vec3}{
 const {velocity,turn,forward,right,up,angle,previous}=motion;
 const kick=.5*f(2*f(random)-1);
 const component=(axis:keyof Vec3)=>velocity[axis]+(right[axis]+forward[axis])*kick+(angle>previous?up[axis]:0);
 return {velocity:{x:component('x'),y:component('y'),z:component('z')},turn:{...turn}};
}

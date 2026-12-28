import RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import type {FleetVehicle} from './WorldFleet';
import {getUpPedTouchesVehicle} from './getUpVehicles';
import {isVehicleCollisionPart} from './nativeVehicleBody';
import {PED_ORIGIN_HEIGHT} from './nativeSwim';

const f=Math.fround;
const down={x:0,y:-1,z:0},up={x:0,y:1,z:0};
export interface JumpOutState {
 feet:Vec3;
 velocity:Vec3;
 standing:boolean;
 water:boolean;
 player?:boolean;
 headStuck?:boolean;
}

/** CPed::ProcessControl 0x58aa30–f4. A jump or successful ejection
 * excludes the retained ride independently of the ordinary ignored
 * entity. Release uses the preceding step's motion and support. */
export function canReleaseJumpOut(world:RAPIER.World,vehicle:FleetVehicle,state:JumpOutState){
 const {feet,velocity}=state;
 if(!(state.standing||state.water)||state.headStuck)return false;
 // Speeds are in metres per native 20 ms step, in native axis order.
 const x=f(velocity.x/50),y=f(-velocity.z/50),z=f(velocity.y/50);
 if(f(z*z+f(x*x+f(y*y)))>=f(.01))return false;
 // The old ride cannot support a body that skips its collision pair.
 // Query at the resolved feet, allowing for the controller's skin.
 const floor=world.castRay(new RAPIER.Ray({...feet,y:feet.y+.05},down),.1,true,
  RAPIER.QueryFilterFlags.EXCLUDE_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
  undefined,undefined,vehicle.body,c=>isVehicleCollisionPart(c)||!!c.parent()?.isDynamic());
 if(floor&&floor.timeOfImpact>0)return false;
 const origin={x:f(feet.x),y:f(feet.y+PED_ORIGIN_HEIGHT),z:f(feet.z)};
 // CPed's optional overhead line leaves +700 at its sentinel when clear.
 if(state.player&&world.castRay(new RAPIER.Ray({...origin,y:origin.y+.5},up),.9,true,
  RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS))return false;
 return !getUpPedTouchesVehicle(origin,vehicle);
}

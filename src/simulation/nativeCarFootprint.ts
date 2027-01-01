import type {Vec3} from '../core/math';
import type {BoxFootprint} from '../ped/nativeWalkRoundCar';
import type {WorldCar} from './WorldCar';
import type {WorldBike} from './WorldBike';

/** Project the native box onto the walking plane. The origin can be off-centre. */
export function carFootprint(car:WorldCar|WorldBike,position:Vec3=car.car.body.translation()):BoxFootprint|undefined{
 const {boundsMin:min,boundsMax:max}=car.nativeBody;
 const center=car.worldPoint({x:(min.x+max.x)/2,y:(min.y+max.y)/2,z:0}),ahead=car.worldPoint({x:0,y:1,z:0});
 const x=ahead.x-position.x,z=ahead.z-position.z,length=Math.hypot(x,z);
 if(length<1e-6)return undefined;
 return {center,forward:{x:x/length,z:z/length},halfLength:(max.y-min.y)/2,halfWidth:(max.x-min.x)/2};
}

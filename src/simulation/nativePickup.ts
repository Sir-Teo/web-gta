import {PED_ORIGIN_HEIGHT} from './nativeSwim';

type Point={x:number;y:number;z:number};
const f=Math.fround;

// GenerateNewOne (Android arm64 0x404f48–0x404fcc) truncates to signed
// eighths and clamps before storing. Browser Z is the negative native Y.
export const storedDropCoordinate=(n:number)=>Math.max(-32768,Math.min(32767,Math.trunc(f(n)*8)))/8||0;
export function storedDropPosition(p:Point):Point{
 return {x:storedDropCoordinate(p.x),y:storedDropCoordinate(p.y),z:-storedDropCoordinate(-p.z)||0};
}

const radiusSquared=1.8;
export const PICKUP_REACH={height:2,radius:Math.sqrt(radiusSquared),bribeVehicle:2};
/** CPickup::Update (Android 0x403c38–0x403cc4) compares matrix origins.
 * The simulation tracks the player's feet. Only the horizontal axes enter the squared distance. */
export function pickupTouchingPlayer(world:Point,feet:Point){
 const dy=f(f(feet.y+PED_ORIGIN_HEIGHT)-world.y);
 if(!(Math.abs(dy)<PICKUP_REACH.height))return false;
 const dx=f(f(feet.x)-world.x),dz=f(f(feet.z)-world.z);
 return f(dx*dx+f(dz*dz))<f(radiusSquared);
}

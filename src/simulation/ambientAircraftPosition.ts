import {nativeAtanOfXY} from '../core/nativeAtan';
import type {NativeVec} from './nativeFlyingControl';

const f=Math.fround;

// ARM64 squares Y first, then uses a fused multiply-add for each other axis.
function planarSq(x:number,y:number){
 return f(x*x+f(y*y));
}

/** Camera exclusions in CPlane::DoPlaneGenerationAndRemoval (Android 0x6cfed0–6cffdc). */
export function noPlaneZone(camera:NativeVec):boolean{
 const x=f(camera[0]),y=f(camera[1]),dz=f(f(camera[2])-50);
 return f(Math.sqrt(f(dz*dz+planarSq(f(x+1073),f(y+675)))))<200
  || (x>-2743&&x<-2626&&y>1300&&y<2200)
  || (x>-1668&&x<-1122&&y>541&&y<1118);
}

/** CPlane::AreWeInNoBigPlaneZone (0x6cfd38). Both circles extend to every altitude. */
export function noBigPlaneZone(camera:NativeVec):boolean{
 const x=f(camera[0]),y=f(camera[1]);
 return f(Math.sqrt(planarSq(f(x-1522),f(y+1237))))<800
  || f(Math.sqrt(planarSq(f(x+1836),f(y-659))))<800;
}

/** CPlane::FindPlaneCreationCoors (0x6cf8e0). Native XYZ and integer rand() draws.
 * Test the building sight line through the aiming point and a sphere at the start.
 * The AI altitude includes a final 20 m increment that does not raise the spawn. */
export function ambientAircraftPosition(model:number,player:NativeVec,cameraFront:NativeVec,rand:()=>number,
 blocked:(from:NativeVec,to:NativeVec,radius:number)=>boolean):{position:NativeVec;heading:number;altitude:number}{
 const big=model===577||model===592,radius=big?340:140;
 const x=f(player[0]),y=f(player[1]),z=f(player[2]);
 for(let rise=0;;rise+=10){
  const angle=f(f((rand()%360)*f(Math.PI))/180);
  const height=(big?200:25)+(rand()&15)+rise;
  const position:NativeVec=[f(x+radius*f(Math.cos(angle))),f(y+radius*f(Math.sin(angle))),f(z+height)];
  const ahead=20+(rand()&31);
  const tx=f(x+f(f(cameraFront[0])*ahead)),ty=f(y+f(f(cameraFront[1])*ahead));
  const tz=f(f(z+f(f(cameraFront[2])*ahead))+height);
  const dx=f(tx-position[0]),dy=f(ty-position[1]),dz=f(tz-position[2]);
  const end:NativeVec=[f(tx+dx),f(ty+dy),f(tz+dz)];
  if(!blocked(position,end,15)||rise===490){
   return {position,heading:nativeAtanOfXY(dx,dy),altitude:height+20};
  }
 }
}

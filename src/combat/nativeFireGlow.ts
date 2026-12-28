import {nativeDelta} from '../core/nativeDistance';
import type {EntityPointLight,LightPool} from '../world/nativeEntityLights';
import type {CoronaRegistration} from '../world/nativeCoronas';

type V3={x:number;y:number;z:number};
const f=Math.fround;
function horizontalDistance(a:V3,b:V3){
 const x=nativeDelta(a.x,b.x),y=nativeDelta(a.y,b.y);
 return f(Math.sqrt(f(x*x+f(y*y))));
}

/** Android CFireManager::Update (4934c0–6ac). Each group belongs to the strongest
 * remaining fire, with ties in slot order. Only the additive shad_exp is submitted. */
export function fireGlow(fires:readonly {active:boolean;strength:number;position:V3}[],camera:V3,random:()=>number=Math.random){
 const pools:LightPool[]=[];
 const visited=new Uint8Array(fires.length);
 while(true){
  let strongest=-1;
  for(let i=0;i<fires.length;i++){
   if(visited[i]||!fires[i].active)continue;
   if(strongest<0||fires[strongest].strength<fires[i].strength)strongest=i;
  }
  if(strongest<0)return pools;
  const center=fires[strongest].position;
  let combined=0,ceil=0;
  for(let i=0;i<fires.length;i++){
   const fire=fires[i];
   if(visited[i]||!fire.active||i!==strongest&&!(horizontalDistance(fire.position,center)<6))continue;
   combined=f(combined+f(fire.strength));ceil+=Math.ceil(fire.strength);visited[i]=1;
  }
  if(!(combined>4&&ceil))continue;
  const half=f(f(1.2)*Math.min(7,f(f(combined-6)+3)));
  const k=f(f(.6)+f(random())*(1-f(.6)));
  // StoreStaticShadow (5e6920–9e0) fades already truncated colour bytes in the final quarter.
  const distance=horizontalDistance(center,camera);
  if(distance>=40)continue;
  const fade=distance<30?1:f(1+f(-4/40)*f(distance-30));
  const channel=(base:number)=>Math.trunc(f(Math.trunc(f(base*k))*fade));
  pools.push({id:-(strongest+1),position:[center.x,center.y,f(f(center.z)+5)],size:0,
   color:[channel(64),channel(50),channel(32)],intensity:0,maxHeight:10,
   front:[half,0],side:[0,-half],maxDistance:40});
 }
}

/** CFire::ProcessFire (Android 0x493eb0–ef0). The unshifted fire lights its surroundings
 * with one shared flicker for red and green, independent of particle size and strength. */
export function firePointLight(position:{x:number;y:number;z:number},randomInt:number):EntityPointLight{
 const intensity=(64+(randomInt&15))/512;
 return {position:[position.x,position.y,position.z],radius:8,castExtraShadows:false,color:[intensity,intensity,0]};
}

/** CEntity::PreRender, Android 48c59c–8f8. One random draw feeds the additive
 * shad_exp pool, the coronastar sprite and the light at the projectile origin. */
export const MISSILE_CORONA_ID_BASE=0x7e000000;
export function projectileGlow(id:number,position:readonly [number,number,number],kind:'missile'|'flare',random:()=>number=Math.random){
 const flare=kind==='flare',r=Math.max(flare?.5:0,Math.floor(random()*16)/16);
 const tint=(red:number,green:number,blue:number):[number,number,number]=>
  [Math.trunc(r*red),Math.trunc(r*(flare?red:green)),Math.trunc(r*(flare?red:blue))];
 const pool:LightPool={id:-(1000+id),position:[...position],size:0,color:tint(200,160,120),
  intensity:255,maxHeight:20,front:[8,0],side:[0,-8],maxDistance:Infinity};
 const corona:CoronaRegistration={id:MISSILE_CORONA_ID_BASE+id,color:tint(255,220,190),intensity:255,
  position:[...position],size:r*6,range:300,reflection:true,pullTowardsCamera:1.5,fadeSpeed:15};
 const pointLight:EntityPointLight={position:[...position],radius:flare?32:8,color:flare?[r,r,r]:[r,f(r*f(.8)),f(r*f(.6))]};
 return {pool,corona,pointLight};
}

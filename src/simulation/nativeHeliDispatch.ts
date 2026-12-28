import type {Vec3} from '../core/math';
import {NEWS_HELI_MODEL,POLICE_HELI_MODEL} from './policeHeli';

export interface HeliConditions{
 area:number;
 playerNoRain:boolean;
 oldWeather:number;
 newWeather:number;
}

/** CHeli::UpdateHelis (Android arm64 0x6c989c). Either end of a sandstorm transition blocks dispatch. */
export function heliDemand(required:number,allowed:boolean,conditions?:HeliConditions){
 if(!allowed||conditions&&(conditions.area!==0||conditions.playerNoRain||conditions.oldWeather===19||conditions.newWeather===19))return 0;
 return required;
}

type Airframe={modelId:number;wrecked:boolean;drowning:boolean};
export function responseHeliModel(helis:readonly Airframe[],useNews:boolean){
 return useNews&&helis.some(h=>h.modelId===POLICE_HELI_MODEL&&!h.wrecked&&!h.drowning)&&!helis.some(h=>h.modelId===NEWS_HELI_MODEL)
  ?NEWS_HELI_MODEL:POLICE_HELI_MODEL;
}

/** CHeli::GenerateHeli (Android arm64 0x6c9bf0). The player origin and output are in renderer axes.
 * The fleet applies the final ground clearance when installing the loaded aircraft. */
export function responseHeliSpawn(player:Vec3,randomByte:number){
 const f=Math.fround,pi=f(Math.PI);
 let angle=f((randomByte&255)*f(.02453125));
 let x=f(f(player.x)+250*f(Math.cos(angle))),z=f(f(player.z)-250*f(Math.sin(angle)));
 if(Math.abs(x)>3000||Math.abs(z)>3000){
  angle=f(angle+pi);
  x=f(f(player.x)+250*f(Math.cos(angle)));z=f(f(player.z)-250*f(Math.sin(angle)));
 }
 let y=f(f(player.y)+50);
 const dx=f(x+2322),dz=f(z-1653);
 if(f(Math.sqrt(f(dx*dx+f(dz*dz))))<350){
  x=player.x;z=player.z;y=Math.max(560,f(f(player.y)+200));
 }
 // Native forward is (cos(angle+pi),sin(angle+pi),0). The browser body faces local -Z.
 return {x,y,z,heading:f(angle+pi)-Math.PI/2};
}

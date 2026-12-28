import {WATER_CANNON_COUNT,type WaterCannon} from '../../simulation/nativeWaterCannon';
import type {NativeSoundManager,NativeBankSlots} from './NativeSoundManager';
import {SOUND,type NativeSound,type NativeVec} from './NativeSound';
import {BANK,SLOT} from './NativeBankLoader';
/* Android CAEWaterCannonAudioEntity::Service (0x3a4e54). Each cannon owns two jet sounds at
 * its current write cursor and two impact sounds at the last rendered line-of-sight hit. */
export const CANNON_JET_SPEED=1.78,CANNON_JET_VOLUME=6,CANNON_HISS_SPEED=.5,CANNON_HISS_VOLUME=-9;
export const CANNON_SPLASH_SPEED=1,CANNON_SPLASH_VOLUME=-3,CANNON_SPLASH_TAIL_SPEED=.5,CANNON_SPLASH_TAIL_VOLUME=-9;
export const CANNON_ROLL_OFF=2;
/** The four voices in Service's order: the jet, its hiss, the splash and the splash tail. */
export const CANNON_VOICES=[
 {slot:SLOT.frontendGame,sound:0,speed:CANNON_JET_SPEED,volume:CANNON_JET_VOLUME,splash:false},
 {slot:SLOT.collisions,sound:3,speed:CANNON_HISS_SPEED,volume:CANNON_HISS_VOLUME,splash:false},
 {slot:SLOT.collisions,sound:3,speed:CANNON_SPLASH_SPEED,volume:CANNON_SPLASH_VOLUME,splash:true},
 {slot:SLOT.collisions,sound:3,speed:CANNON_SPLASH_TAIL_SPEED,volume:CANNON_SPLASH_TAIL_VOLUME,splash:true},
] as const;
export class NativeWaterCannonAudio {
 private sounds:(NativeSound|undefined)[]=[undefined,undefined,undefined,undefined];
 private splash?:NativeVec;
 /** Started voices, for a snapshot. */
 started=0;
 constructor(private manager:NativeSoundManager,private bank:NativeBankSlots){}
 /** Render passes a magnitude too, but Service reads only the position and presence flag. */
 setSplash(position:NativeVec){this.splash={...position};}
 clearSplash(){this.splash=undefined;}
 /** CAEAudioEntity::UpdateParameters: a sound that has stopped releases its slot. */
 updateParameters(sound:NativeSound,playPosition:number){
  if(playPosition!==-1)return;
  for(const [i,held] of this.sounds.entries())if(held===sound)this.sounds[i]=undefined;
 }
 /** 0x3a4eac checks the current section, even when older sections are still visible. */
 service(jet:NativeVec|undefined){
  if(!this.bank.isSoundBankLoaded(BANK.frontendGame,SLOT.frontendGame)||!this.bank.isSoundBankLoaded(BANK.collisions,SLOT.collisions))return;
  for(const [i,spec] of CANNON_VOICES.entries()){
   const position=spec.splash?this.splash:jet,sound=this.sounds[i];
   // StopSound keeps its pointer until UpdateParameters(-1) (0x3a4e00).
   if(!position){sound?.stopSound();continue;}
   if(sound){sound.volume=spec.volume;sound.speed=spec.speed;sound.setPosition(position);continue;}
   const voice=this.manager.playSound({slot:spec.slot,sound:spec.sound,entity:this,position,volume:spec.volume,rollOff:CANNON_ROLL_OFF,speed:spec.speed,flags:SOUND.requestUpdates});
   if(voice){this.sounds[i]=voice;this.started++;}
  }
 }
 terminate(){for(const [i,sound] of this.sounds.entries()){sound?.stopSound();this.sounds[i]=undefined;}this.clearSplash();}
 snapshot(){
  const live=this.sounds.map(sound=>sound?.requestedStop?undefined:sound);
  return {playing:live.filter(Boolean).length,started:this.started,splash:!!this.splash,
   jetPosition:(live[0]??live[1])?.currPos??null,splashPosition:(live[2]??live[3])?.currPos??null};
 }
}

/** CWaterCannons::Update services each of the three embedded entities before advancing its ring. */
export class NativeWaterCannonAudioPool {
 private readonly slots:{audio:NativeWaterCannonAudio;id:number;creationTime:number}[];
 constructor(manager:NativeSoundManager,bank:NativeBankSlots){
  this.slots=Array.from({length:WATER_CANNON_COUNT},()=>({audio:new NativeWaterCannonAudio(manager,bank),id:0,creationTime:0}));
 }
 service(index:number,cannon:WaterCannon){
  const slot=this.slots[index],{id,creationTime,sectionsCount,used,points}=cannon;
  // Initialise resets the previous occupant's impact. Clear an idle slot too if a render was skipped.
  if(!id||slot.id!==id||slot.creationTime!==creationTime)slot.audio.clearSplash();
  slot.id=id;slot.creationTime=creationTime;
  slot.audio.service(id&&used[sectionsCount]?points[sectionsCount]:undefined);
 }
 /** Render clears the prior hit at 0x5f9a90, then publishes the actual contact at 0x5fa008. */
 render(index:number,point:NativeVec|undefined){
  const {audio}=this.slots[index];
  if(point)audio.setSplash(point);else audio.clearSplash();
 }
 terminate(){for(const slot of this.slots)slot.audio.terminate();}
 snapshot(){
  const slots=this.slots.map(({audio})=>audio.snapshot());
  return {playing:slots.reduce((n,s)=>n+s.playing,0),started:slots.reduce((n,s)=>n+s.started,0),splash:slots.some(s=>s.splash),slots};
 }
}

import {SOUND,type NativeAudioEntity,type NativeSound,type NativeVec} from './NativeSound';
import type {NativeSoundManager} from './NativeSoundManager';
import {BANK,SLOT,type NativeBankLoader} from './NativeBankLoader';
/** Default volumes index (eAudioEvents, verified against plugin-sdk). */
const AE_FIRE=130,AE_HYDRANT=137;
/** CAEFireAudioEntity uses the sound event field for its loop states. */
const EVENT={select:1,back:2,hiss:3,jet:4} as const;
export type FxAudioState='playing'|'paused'|'stopped';
export type FireAudioEvent=130|131|132|133|134|135|136;
// Android 0x37c7a0–e8 increments the shared index before reading gfFireFrequencyVariations.
const firePitches=Float32Array.of(1.16,1.08,1,.92,.84);
const lastPitch=new WeakMap<NativeSoundManager,number>();
/** CAEFireAudioEntity: per-fire crackle (explosions bank) plus low loop
 * (vehicle-gen bank) with the SELECT→BACK volume envelope. */
export class NativeFireAudio implements NativeAudioEntity {
 /** m_SoundLeft holds the fire crackle or water hiss. Only water tracks the second layer. */
 private soundLeft?:NativeSound;
 private soundRight?:NativeSound;
 private hydrantStopped=false;
 private position?:NativeVec;
 constructor(private manager:NativeSoundManager,private bank:NativeBankLoader,private defaultVolume:(event:number)=>number){}
 /** AddAudioEvent(AE_FIRE_*): start the pair unless the crackle (m_SoundLeft) still plays. */
 service(position:NativeVec,event:FireAudioEvent=AE_FIRE,state:FxAudioState='playing'){
  this.position=position;
  if(state!=='playing'||this.soundLeft)return;
  if(!this.bank.isSoundBankLoaded(BANK.explosions,SLOT.explosions)){
   this.bank.loadSoundBank(BANK.explosions,SLOT.explosions);
   if(!this.bank.isSoundBankLoaded(BANK.vehicleGen,SLOT.vehicleGen))this.bank.loadSoundBank(BANK.vehicleGen,SLOT.vehicleGen);
   return;
  }
  const index=((lastPitch.get(this.manager)??0)+1)%firePitches.length;
  lastPitch.set(this.manager,index);
  const volume=this.defaultVolume(event),speed=firePitches[index];
  this.soundLeft=this.manager.playSound({slot:SLOT.explosions,sound:0,entity:this,position,volume,rollOff:2,speed,flags:SOUND.requestUpdates})??undefined;
  // CAEFireAudioEntity::PlayFireSounds checks the low layer's bank after starting the crackle.
  if(!this.bank.isSoundBankLoaded(BANK.vehicleGen,SLOT.vehicleGen)){
   this.bank.loadSoundBank(BANK.vehicleGen,SLOT.vehicleGen);return;
  }
  this.manager.playSound({slot:SLOT.vehicleGen,sound:26,entity:this,position,volume:volume-17,rollOff:2,speed:Math.fround(speed*Math.fround(.6)),doppler:1,flags:SOUND.requestUpdates,event:EVENT.select,clientVariable:volume+3});
 }
 get hydrantVoices(){return Number(this.soundLeft?.event===EVENT.hiss)+Number(!!this.soundRight);}
 /** Android 0x37c5a4–37c704: start both layers only when neither is still playing.
  * The engine preloads both banks. Wait for asynchronous loading before taking sound slots. */
 serviceHydrant(position:NativeVec,state:FxAudioState){
  this.position=position;
  this.hydrantStopped=state==='stopped';
  if(state!=='playing'||this.soundLeft||this.soundRight)return;
  if(!this.bank.isSoundBankLoaded(BANK.collisions,SLOT.collisions)||!this.bank.isSoundBankLoaded(BANK.frontendGame,SLOT.frontendGame))return;
  const volume=this.defaultVolume(AE_HYDRANT);
  const params={entity:this,position,rollOff:2,doppler:.6,speedVariance:.06,flags:SOUND.requestUpdates};
  this.soundLeft=this.manager.playSound({...params,slot:SLOT.collisions,sound:3,volume,speed:.75,event:EVENT.hiss});
  this.soundRight=this.manager.playSound({...params,slot:SLOT.frontendGame,sound:0,volume:volume+20,speed:1.78,event:EVENT.jet});
 }
 /** Terminate (CAudioEngine pruning): cancel all sounds owned by this effect. */
 terminate(){this.manager.cancelSoundsOwnedByAudioEntity(this,true);this.position=undefined;this.soundLeft=this.soundRight=undefined;}
 /** UpdateParameters (0x4DCF60): the low loop ramps to its ceiling, then fades. */
 updateParameters(sound:NativeSound,playPosition:number){
  if(playPosition<=0){
   if(playPosition===-1){
    if(sound===this.soundLeft)this.soundLeft=undefined;
    if(sound===this.soundRight)this.soundRight=undefined;
   }
   return;
  }
  // CAEFireAudioEntity::UpdateParameters uses the effect's current transform for both sounds.
  if(this.position)sound.setPosition(this.position);
  if(sound.event===EVENT.select){
   if(sound.volume>=sound.clientVariable)sound.event=EVENT.back;
   else sound.volume=Math.min(sound.volume+2,sound.clientVariable);
  }else if(sound.event===EVENT.back){
   if(sound.volume<=-30)sound.stopSoundAndForget();
   else sound.volume-=.75;
  }else if(this.hydrantStopped){
   // Android 0x37c9e8–37ca6c: mute the jet immediately and fade the hiss once per update.
   if(sound.event===EVENT.jet)sound.volume=-100;
   else if(sound.event===EVENT.hiss&&sound.volume>-100)sound.volume--;
  }
 }
}

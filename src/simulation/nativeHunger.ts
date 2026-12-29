/* CPlayerInfo::WorkOutEnergyFromHunger (Android 0x4af280). Each change of the clock hour
 * counts one hour without food. After 48 hours NOTEAT warns the player. Subsequent
 * hours cost 25 fat, 25 muscle when eligible, or health if neither stat changed. */

export const HUNGRY_AFTER_HOURS=48;

/** What an hour of hunger does to the player. */
export interface HungryPlayer {
 fat():number;muscle():number;
 decrementFat(value:number):void;decrementMuscle(value:number):void;
 /** m_fHealth -= value. */
 hurt(value:number):void;
 /** Say(CTX_GLOBAL_STOMACH_RUMBLE) and CPad::StartShake(400, 110). */
 rumble():void;
 /** CHud::SetHelpMessage(NOTEAT). */
 helpMessage():void;
}

export class NativeHunger {
 /** CPlayerInfo::m_nNumHoursDidntEat. */
 hoursDidntEat=0;
 /** The function's statics: the hour last looked at, the hour muscle starts to go, and whether NOTEAT has shown. */
 private lastHour?:number;private lastHungryState=0;private messageShown=false;
 /** `blocked`: player controls disabled, a menu, widescreen, a cutscene, a remote-controlled car, or the player
  * attached to something. The cheat keeps the whole routine from running. */
 update(hour:number,neverHungry:boolean,blocked:boolean,player:HungryPlayer){
  if(neverHungry)return;
  this.lastHour??=hour;
  if(blocked)return;
  const changed=hour!==this.lastHour;
  if(changed){if(!this.hoursDidntEat)this.lastHungryState=0;this.hoursDidntEat++;}
  if(this.hoursDidntEat<=HUNGRY_AFTER_HOURS)this.messageShown=false;
  else{
   if(!changed)return;
   player.rumble();
   if(this.messageShown){
    let fatLost=false;
    if(player.fat()>0){player.decrementFat(25);fatLost=true;if(!this.lastHungryState)this.lastHungryState=(this.hoursDidntEat+24)&0xff;}
    if(player.muscle()>0&&(!this.lastHungryState||this.hoursDidntEat>this.lastHungryState))player.decrementMuscle(25);
    // 0x4af430 loads -1.6 as a double from 0x23d450, then stores the result as a float.
    else if(!fatLost)player.hurt(1.6);
   }else{player.helpMessage();this.messageShown=true;}
  }
  if(changed)this.lastHour=hour;
 }
}

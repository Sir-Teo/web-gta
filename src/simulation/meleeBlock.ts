import type {Input} from '../input/Input';
import type {NativeCharacter} from '../render/NativeCharacter';
import {meleeBlockCombo,meleeBlockClip} from './nativeMelee';

type View=Pick<NativeCharacter,'meleeReaction'|'reactionName'|'reactionDuration'|'playMeleeReaction'|
 'setReactionProgress'|'setReactionPlaying'|'clearMeleeReaction'>;
type Point={x:number;z:number};

/** CPad::GetBlock (Android 0x49e63c) reads both controls from the joystick. */
export function padBlockHeld(input:Pick<Input,'heldBy'|'axes'>){
 if(!input.heldBy('MouseAim','gamepad')||!input.heldBy('Space','gamepad'))return false;
 // The on-foot melee camera has no locked entity. PlayerControlFighter
 // then gives backing away, sprint and duck priority over command 2.
 return input.axes().y>=0&&!input.heldBy('ShiftLeft','gamepad')&&!input.heldBy('KeyC','gamepad');
}

function heavy(combo:string){
 return combo==='BBALLBAT'||combo==='GOLFCLUB'||combo==='SWORD'||combo==='CHAINSAW';
}

/** BeHitWhileBlocking (0x6128fc). The kickboxing exception is the second move. */
export function canBlockMove(defender:string,attack:string,move:number){
 if(heavy(attack))return heavy(defender);
 if(attack==='KNIFE')return defender==='KNIFE'||heavy(defender);
 return attack!=='UNARMED_4'||move!==1;
}

const firstMark=6/30;
/** Command 2 owns one live association. Use the animation's clock so an
 * interrupted, unloaded or scripted pose cannot confer protection. */
export class MeleeBlock {
 private active?:{view:View;pose:NonNullable<View['meleeReaction']>;combo:string;weapon:number;duration:number;next:number};
 private idleMs=0;

 get guarding(){return !!this.active&&this.active.view.meleeReaction===this.active.pose;}

 cancel(){
  const a=this.active;
  if(a&&a.view.meleeReaction===a.pose)a.view.clearMeleeReaction();
  this.active=undefined;this.idleMs=0;
 }

 step(view:View|undefined,weapon:number,requested:string|undefined,untargetedMs=0){
  if(!view||!requested){this.cancel();return;}
  // A group without the BLOCK flag uses standard fists for this command.
  const combo=meleeBlockCombo(requested);
  let a=this.active;
  if(a&&(view!==a.view||a.weapon!==weapon||a.combo!==combo||view.meleeReaction!==a.pose)){
   this.cancel();a=undefined;
  }
  // PlayerControlFighter ends an untargeted fight after two seconds.
  this.idleMs+=untargetedMs;
  if(this.idleMs>=2000){this.cancel();return;}
  if(!a){
   if(view.reactionName)return;
   const clip=meleeBlockClip(combo),duration=view.reactionDuration(clip);
   if(!duration)return;
   view.playMeleeReaction(clip,false,false);
   const pose=view.meleeReaction;
   if(pose?.name!==clip)return;
   this.active={view,pose,combo,weapon,duration,next:firstMark};
   return;
  }
  // ABLOCK is in 30 Hz frames. Both marks rewind to the first (0x610f70).
  const {pose,duration}=a;
  if(!pose.stopped&&pose.time<duration&&pose.time+1e-6>=a.next){
   view.setReactionProgress(pose.name,firstMark/duration);
   view.setReactionPlaying(pose.name,false);
  }
 }

 hit(view:View|undefined,defender:{position:Point;heading:number},attack:string,move:number,attacker:Point){
  const a=this.active;
  if(!a||a.view!==view||view.meleeReaction!==a.pose||!a.pose.stopped||a.pose.time>=a.duration||
     !canBlockMove(a.combo,attack,move))return false;
  const dx=attacker.x-defender.position.x,dz=attacker.z-defender.position.z;
  // Forward distance in metres, without normalizing the offset.
  if(Math.fround(dx*Math.sin(defender.heading)+dz*Math.cos(defender.heading))<Math.fround(.3))return false;
  if(!view.setReactionPlaying(a.pose.name,true))return false;
  a.next=a.combo==='UNARMED'||a.combo==='UNARMED_2'?11/30:100/30;
  return true;
 }
}

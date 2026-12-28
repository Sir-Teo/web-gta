import type RAPIER from '@dimforge/rapier3d-compat';
import type {Vec3} from '../core/math';
import {EVENT} from './nativeDecisionMaker';
import type {SoundEvent,SoundQuietEvent} from './nativeSoundEvents';

export interface MountedGunEvent extends SoundEvent<RAPIER.RigidBody>{
 readonly kind:'mounted';
 readonly position:()=>Vec3|undefined;
 readonly type:typeof EVENT.shotFired|typeof EVENT.shotFiredWhizzedBy;
 readonly start:Readonly<Vec3>;
 readonly end:Readonly<Vec3>;
}

type GlobalSound=MountedGunEvent|({kind:'quiet'}&SoundQuietEvent)|({kind:'ped'}&SoundEvent);

// CEventGroup::Add (0x4e25a8) admits each event separately. At 15 even
// a single shot can fill the group without its whizz being accepted.
const CAPACITY=16;
const LOUD_GUNSHOT=160; // CEventGunShot::GetLocalSoundLevel, also inherited by 49

export class GlobalSoundEvents{
 private pending:GlobalSound[]=[];
 private draining=false;
 constructor(private readonly nowMs?:()=>number){}

 /** 0855 sees the same group until the world sweep, including 0541
  * posts made earlier in this script pass. */
 get events():readonly SoundEvent[]{return this.pending;}

 postQuiet(sound:SoundQuietEvent){
  if(this.pending.length<CAPACITY)this.pending.push({kind:'quiet',...sound,
   timeMs:sound.timeMs??this.nowMs?.(),position:{...sound.position}});
 }

 /** Deleting the emitter clears the registered reference (0x591ea8).
  * AffectsPed rejects it (0x4ed86c), but 0855 can still read the sample. */
 forgetQuietSource(source:object){
  for(const event of this.pending)if(event.kind==='quiet'&&event.source===source)event.source=undefined;
 }

 /** Pedestrian fire already delivers its reactions at the call site.
  * Keep the admitted sounds for script reads without reacting twice. */
 postPed(source:unknown,position:()=>Vec3|undefined,silent:boolean,whizz:boolean){
  if(this.pending.length>=CAPACITY)return 0;
  const sound={kind:'ped' as const,source,position,level:silent?0:LOUD_GUNSHOT};
  this.pending.push(sound);
  if(!whizz||this.pending.length>=CAPACITY)return 1;
  this.pending.push(sound);
  return 2;
 }

 /** Copy the full ray once per barrel, keeping the source live for
  * CEvent::GetSoundLevel and AffectsPed. Only 62 uses a stored origin. */
 postMounted(start:Readonly<Vec3>,end:Readonly<Vec3>,source:RAPIER.RigidBody){
  if(this.pending.length>=CAPACITY)return;
  const position=()=>{
   if(!source.isValid())return;
   const p=source.translation();return {x:p.x,y:-p.z,z:p.y};
  };
  const gun={kind:'mounted' as const,source,position,level:LOUD_GUNSHOT,start:{...start},end:{...end}};
  // FireInstantHit 0x6faab4 and 0x6faae8.
  this.pending.push({...gun,type:EVENT.shotFired});
  if(this.pending.length<CAPACITY)this.pending.push({...gun,type:EVENT.shotFiredWhizzedBy});
 }

 drain(deliver:(event:MountedGunEvent)=>void,quiet?:(event:SoundQuietEvent)=>void){
  if(this.draining||!this.pending.length)return;
  const batch=this.pending;
  this.pending=[];
  this.draining=true;
  try{
   for(const event of batch){
    if(event.kind==='mounted')deliver(event);
    else if(event.kind==='quiet')quiet?.(event);
   }
  }finally{this.draining=false;}
 }

 clear(){this.pending.length=0;}
}

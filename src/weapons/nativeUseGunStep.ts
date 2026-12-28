import {WEAPON_FLAG,type NativeWeaponInfo} from './weaponData';

export interface NativeUseGunOptions {
 crouched?:boolean;
 /** CPed +0x58e bit 1, contact with piece 5. A probe is needed only at the marker. */
 leftBlocked?:boolean|(()=>boolean);
 /** A new FIRE command at the end of the current cycle. */
 repeat?:boolean;
 /** UseGun +0x13. A continuous association may fire once without renewal. */
 alreadyFired?:boolean;
 /** A queued AIM command holds the ready pose when fire ends. */
 aim?:boolean;
 /** Rounds available in the clip. Omit for infinite ammunition. */
 rounds?:number;
 /** FIREBURST rounds remaining, including the current cycle. */
 burstLeft?:number;
 reloading?:boolean;
 /** Current fire association blend, independent of the ped's duck blend. */
 blend?:number;
 /** The host supplies the game frame gate when substepping continuous fire. */
 continuousFrame?:boolean;
}
export interface NativeUseGunStep {
 time:number;
 /** +0x15 in UseGun, before SetPedPosition dispatches CWeapon::Fire. */
 markerFlags:number;
 /** Accepted hands, bit 0 right and bit 1 left. */
 fireFlags:number;
 right:boolean;
 left:boolean;
 wrapped:boolean;
 finished:boolean;
 burstLeft?:number;
}
const f=Math.fround;
type GunTiming=Pick<NativeWeaponInfo,'loop'|'loop2'|'flags'>;

/** The FLAME association (37/38/42) wraps after only 14 ms, so one
 * animation update can cross both its marker and end (0x615328, 0x6155e8).
 * SPRAYCAN (41) emits once per update inside a much longer window. */
export function gameFrameUseGun(type:number){
 return type===37||type===38||type===41||type===42;
}

/** Android 0x6151cc–1f8, 0x615328–3cc. Stance selects the timing even
 * for a shared clip. The left marker uses FMADD on the rounded interval. */
export function nativeUseGunMarkers(info:GunTiming,crouched=false){
 const loop=crouched?info.loop2:info.loop;
 const right=f(loop.fire+f(.01));
 const left=info.flags&WEAPON_FLAG.twinPistol?f(right+f(loop.end-loop.start)*.5):undefined;
 return {start:loop.start,end:loop.end,right,left};
}

/** The idle AIM association stops on loop.start before advancing past it
 * (0x615510–544). A fire command resumes this same association. */
export function stepNativeUseGunAim(info:GunTiming,time:number,dt:number,crouched=false){
 const start=(crouched?info.loop2:info.loop).start,step=f(dt),current=f(f(time)+step);
 return f(current+step)>=start?start:current;
}

/** Step an already started UseGun FIRE / FIREBURST association. StartAnim
 * creates it at zero (0x615058–68), with no firing test until the next
 * animation update. Ordinary markers finish their loop on release. */
export function stepNativeUseGun(info:GunTiming,time:number,dt:number,options:NativeUseGunOptions={}):NativeUseGunStep{
 const {start,end,right:first,left:second}=nativeUseGunMarkers(info,options.crouched);
 const step=f(dt),current=f(f(time)+step),previous=f(current-step);
 // 0x615204–268. A partial blend or reload can play up to the ready
 // pose. An association already past it continues to play the recoil.
 const waiting=(options.reloading||f(options.blend??1)<f(.99))&&previous<=start&&current>=start;
 const continuous=!!(info.flags&WEAPON_FLAG.continuousFire);
 // 0x6153d4–498. Once the first spray has been emitted, either a
 // remaining FIREBURST count or another queued FIRE must sustain it.
 // A dropped command stops this animation before the next nozzle pulse.
 const sprayFrame=continuous&&!waiting&&options.continuousFrame!==false&&current>start&&current<end;
 const sprayStopped=sprayFrame&&!!options.alreadyFired&&!options.repeat&&(options.burstLeft??0)<=0;
 const rightMarker=!waiting&&(continuous
  ?sprayFrame&&!sprayStopped
  :previous<=first&&current>first);
 const leftMarker=!waiting&&!continuous&&second!==undefined&&previous<=second&&current>second&&
  !(typeof options.leftBlocked==='function'?options.leftBlocked():options.leftBlocked);
 const markerFlags=Number(rightMarker)|Number(leftMarker)<<1;
 const burstLeft=options.burstLeft===undefined?undefined:Math.max(0,options.burstLeft-Number(rightMarker)-Number(leftMarker));

 // SetPedPosition (0x616c48–80) dispatches right first. An empty clip
 // with reserve enters RELOADING (0x6fa2d8–300), which rejects a second
 // Fire (0x6f9c8c–cc) even if a long frame crossed both markers.
 const rounds=options.reloading?0:options.rounds??Infinity;
 const right=rightMarker&&rounds>0,left=leftMarker&&rounds>Number(right);
 const fireFlags=Number(right)|Number(left)<<1;
 // 0x6155e8–6c8 checks the outstanding burst only after both markers.
 // SetCurrentTime discards overshoot. A pending AIM holds instead of
 // starting a fresh loop, and a natural release plays out the recoil.
 const crossedEnd=!waiting&&previous<=end&&current>end;
 const wrapped=crossedEnd&&rounds>Number(right)+Number(left)&&(!!options.repeat||(burstLeft??0)>0);
 const finished=sprayStopped||crossedEnd&&!wrapped;
 return {time:waiting||wrapped||finished&&options.aim?start:current,
  markerFlags,fireFlags,right,left,wrapped,finished,burstLeft};
}

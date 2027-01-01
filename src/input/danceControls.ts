import type {ScmThread} from '../engine/ScmThread';

/** DANCE reads the stick and Triangle at +1181. At +2475 it pauses
 * playback, then reuses Triangle for Back and reads Cross for Quit.
 * Allow the original contact to clear the script latch before Back. */
export function danceControls(owner:Pick<ScmThread,'name'|'locals'>|undefined){
 if(owner?.name!=='DANCE')return;
 const local=(index:number)=>owner.locals.getInt32(index*4,true);
 const phase=local(6),latched=local(23),actions:string[]=[];
 let hold=0;
 if(phase===1&&local(7)===1){
  actions.push('RHYTHM_UP','RHYTHM_DOWN','RHYTHM_LEFT','RHYTHM_RIGHT');
  // The solo mission branch at +3499 also requires an active cue.
  if(local(5)!==-1||local(22)!==5){
   actions.push('DANCE_HOLD');
   if(latched===99)hold=Math.min(100,Math.max(0,local(33)*100/800));
  }
 }else if(phase===3&&local(7)===1&&latched===5)actions.push('DANCE_BACK','DANCE_QUIT');
 return {actions,hold};
}

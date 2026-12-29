import type {WantedSystem} from '../simulation/WantedSystem';
import {flashHidden} from './nativeHudBars';
/** CWidgetPlayerInfo::DrawWanted (Android 0x351788–8b8) flashes active
 * stars for two seconds and dimmed parole stars until CWanted clears them.
 * The desktop HUD retains its frame-counter blink. */
export const WANTED_BLINK_MS=2000;
/** Whether the wanted stars are drawn this frame. */
export function wantedStarsDrawn(nowMs:number,changedAtMs:number,frame:number,mobile=false){
 return nowMs>changedAtMs+WANTED_BLINK_MS||(mobile?!flashHidden(nowMs):(frame&4)!==0);
}
export class WantedHud {
 readonly element=document.createElement('div');
 private lastLevel=0;private changedAt=-Infinity;
 constructor(container:HTMLElement){this.element.className='wanted-status';this.element.hidden=true;this.element.innerHTML='<span class="wanted-stars" aria-hidden="true"><b></b><em></em><i></i></span>';this.element.setAttribute('role','status');container.append(this.element);}
 private on?:HTMLElement;private off?:HTMLElement;private parole?:HTMLElement;private shownParole=-1;private shownDim=false;private shownLevel=-1;private shownSearching?:boolean;private shownDrawn?:boolean;
 update(law:WantedSystem,nowMs:number,frame:number,mobile=false){
  const level=law.level,searching=law.snapshot().searching;
  const parole=mobile?Math.max(0,law.native.levelBeforeParole-level):0;
  if(level!==this.lastLevel){this.lastLevel=level;this.changedAt=nowMs;}
  const on=this.on??=this.element.querySelector('b')!,off=this.off??=this.element.querySelector('i')!;
  const dim=this.parole??=this.element.querySelector('em')!;
  if(level!==this.shownLevel||parole!==this.shownParole){
   this.shownLevel=level;this.shownParole=parole;this.element.hidden=!level&&!parole;
   this.element.classList.toggle('mobile',mobile);
   off.textContent='★'.repeat(6-level-parole);on.textContent='★'.repeat(level);dim.textContent='★'.repeat(parole);
   this.element.setAttribute('aria-label',level+' wanted stars'+(parole?', '+parole+' on parole':''));
  }
  const dimmed=parole>0&&!flashHidden(nowMs);
  if(dimmed!==this.shownDim){this.shownDim=dimmed;dim.classList.toggle('lit',dimmed);}
  if(searching!==this.shownSearching){this.shownSearching=searching;this.element.classList.toggle('searching',searching);}
  // DrawWanted reads CWanted +0x0c. The passive territory check
  // clears that timestamp so an enforced level need not flash again.
  const drawn=wantedStarsDrawn(nowMs,mobile?law.native.lastLevelChange:this.changedAt,frame,mobile);
  if(drawn!==this.shownDrawn){this.shownDrawn=drawn;on.style.visibility=drawn?'visible':'hidden';}
 }
 dispose(){this.element.remove();}
}

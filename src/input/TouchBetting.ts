import type {ScmPadState} from '../engine/ScmPads';
import type {ScmThread} from '../engine/ScmThread';
import {TouchConsole} from './TouchConsole';

type Machine=Pick<ScmThread,'name'|'locals'>;
type Target=number|'back'|'place'|'continue';
const local=(t:Machine,index:number)=>t.locals.getInt32(4*index,true);

function phase(t:Machine){
 if(local(t,453))return local(t,579)?'result':'race';
 return local(t,76)?'bet':'horse';
}

/** OTB is mission 7. The script polls a D-pad and two buttons, with
 * independent release latches for each in locals 70 through 75. */
export class BettingInput {
 private pending:Target[]=[];
 private machine?:Machine;
 mode:ReturnType<typeof phase>|undefined;
 sync(owner?:Machine){
  const machine=owner?.name==='OTB'?owner:undefined;
  const mode=machine&&phase(machine);
  if(this.machine===machine&&this.mode===mode)return false;
  this.pending.length=0;
  this.machine=machine;
  this.mode=mode;
  return true;
 }
 tap(target:Target){
  if(!this.mode||this.mode==='race')return;
  if(target==='back')this.pending.length=0;
  if(this.pending.length&&(this.mode!=='bet'||typeof this.pending.at(-1)!=='number'))return;
  this.pending.push(target);
 }
 step(owner:Machine|undefined,pad:ScmPadState){
  const t=this.machine;
  if(!t||!this.pending.length)return;
  if(t!==owner||phase(t)!==this.mode){this.pending.length=0;return;}
  const target=this.pending[0],get=(i:number)=>local(t,i);
  if(target==='back'){
   if(get(75))return;
   pad.triangle=255;this.pending.length=0;return;
  }
  if(this.mode==='horse'){
   // +4323 and +4514 move among the five rows without wrapping.
   if(typeof target!=='number')return;
   let row=0;
   while(row<5&&get(65+row)!==1)row++;
   if(row===5)return;
   if(row<target){if(!get(71))pad.dpadDown=255;return;}
   if(row>target){if(!get(70))pad.dpadUp=255;return;}
  }else if(this.mode==='bet'){
   // +13636 through +14472 navigate four pairs of stake buttons.
   // Place Bet remembers the last column as 1 or 2 in local 86.
   // A pressed amount remains marked 2 until Cross is released.
   if(get(74))return;
   let cell=0;
   while(cell<8&&get(78+cell)!==1)cell++;
   if(target==='place'){
    if(!get(87)){this.pending.shift();return;}
    if(cell<8){if(!get(71))pad.dpadDown=255;return;}
    if(!get(86))return;
   }else if(typeof target==='number'){
    const row=cell>>1,destination=target>>1;
    if(row>destination){if(!get(70))pad.dpadUp=255;return;}
    if(row<destination){if(!get(71))pad.dpadDown=255;return;}
    if(cell<target){if(!get(73))pad.dpadRight=255;return;}
    if(cell>target){if(!get(72))pad.dpadLeft=255;return;}
   }
  }
  if(get(74))return;
  pad.cross=255;
  this.pending.shift();
 }
}

export class TouchBetting extends TouchConsole {
 readonly input=new BettingInput();
 private horses:HTMLButtonElement[];
 private amounts:HTMLButtonElement[];
 private place:HTMLButtonElement;
 private back:HTMLButtonElement;
 private next:HTMLButtonElement;
 constructor(buzz:()=>void){
  super('touch-betting',buzz);
  const add=(name:string,target:Target,style:string)=>{
   const key=this.key(name,()=>this.input.tap(target));
   key.className=style;
   return key;
  };
  this.horses=Array.from({length:5},(_,i)=>{
   const key=add('Horse '+(i+1),i,'horse');
   key.style.top=(21+i*13)+'%';
   return key;
  });
  this.amounts=[0,5,25,100,250,1000,5000,10000].map((amount,i)=>{
   const key=add(amount?'Add $'+amount:'Clear bet',i,'amount');
   key.style.top=(35+(i>>1)*9.5)+'%';
   key.style.left=(i%2?79.7:65.1)+'%';
   return key;
  });
  this.place=add('Place bet','place','place');
  this.back=add('Exit','back','touch-button small back');
  this.next=add('Continue','continue','touch-button small next');
  this.next.textContent='Continue';
 }
 sync(t?:Machine){
  if(this.input.sync(t)){
   const mode=this.input.mode;
   this.reset(!mode);
   this.horses.forEach(key=>key.hidden=mode!=='horse');
   this.amounts.forEach(key=>key.hidden=mode!=='bet');
   this.place.hidden=mode!=='bet';
   this.back.hidden=mode!=='horse'&&mode!=='bet';
   this.back.textContent=mode==='horse'?'Exit':'Back';
   this.back.setAttribute('aria-label',this.back.textContent);
   this.next.hidden=mode!=='result';
  }
  if(this.input.mode==='bet'&&t){
   const empty=local(t,87)===0;
   if(this.place.disabled!==empty)this.place.disabled=empty;
  }
 }
}

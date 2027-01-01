import {TouchConsole} from './TouchConsole';
import type {ScmThread} from '../engine/ScmThread';
import type {ScmPadState} from '../engine/ScmPads';

type Machine=Pick<ScmThread,'name'|'locals'|'readInt'>;
type Target=number|'exit'|'continue'|'coin'|'deal';
const globalInt=(machine:Machine,offset:number)=>machine.readInt({type:2,value:offset});

// VIDPOK locals 3 and 4 select the phase and substep. Only offer a tap
// when the script actually polls for it. Exit is read separately at +12183.
function phase(machine:Machine){
 if(machine.locals.getInt32(7*4,true))return;
 const stage=machine.locals.getInt32(3*4,true);
 if(stage<1)return;
 if(machine.locals.getInt32(4*4,true)===1){
  if(stage===1)return 'bet';
  if(stage===3)return 'hold';
  if(stage===6)return 'result';
 }
 return 'waiting';
}

/** A direct tap navigates the original console. The script still owns
 * the cursor, button latches, card deck, wager and settlement. */
export class PokerInput {
 private machine?:Machine;
 private pending:Target[]=[];
 mode:ReturnType<typeof phase>;
 sync(owner?:Machine){
  const machine=owner?.name==='VIDPOK'?owner:undefined;
  const mode=machine&&phase(machine);
  if(machine===this.machine&&mode===this.mode)return false;
  this.pending.length=0;
  this.mode=mode;
  this.machine=machine;
  return true;
 }
 tap(target:Target){
  if(!this.mode)return;
  if(target==='exit')this.pending.length=0;
  // A swipe across a hand can finish before a single script pass. Keep
  // the taps in order, but nothing after an action that ends the phase.
  const last=this.pending.at(-1);
  if(last==='deal'||last==='continue'||last==='exit')return;
  this.pending.push(target);
 }
 step(owner:object|undefined,pad:ScmPadState){
  const machine=this.machine;
  if(!machine||!this.pending.length)return;
  if(machine!==owner||phase(machine)!==this.mode){this.pending.length=0;return;}
  let target=this.pending[0];
  if(target==='coin')target=0;
  if(target==='deal')target=this.mode==='hold'?5:1;
  if(target==='exit'){pad.triangle=255;this.pending.length=0;return;}
  if(target==='continue'){pad.cross=255;this.pending.length=0;return;}
  // +4798 and +6503 test horizontal release before the next move. The
  // two wager choices toggle. The five cards wrap, with Deal below them.
  const cursor=globalInt(machine,35376);
  if(cursor!==target){
   if(globalInt(machine,35484))return;
   if(this.mode==='bet')pad.dpadRight=255;
   else if(target===5)pad.dpadDown=255;
   else if(cursor===5)pad.dpadUp=255;
   else if((target-cursor+5)%5<=2)pad.dpadRight=255;
   else pad.dpadLeft=255;
   return;
  }
  // +5072 and +6938 need a released Cross between selections.
  if(globalInt(machine,35476))return;
  pad.cross=255;
  this.pending.shift();
 }
}

/** Hit areas follow the console sprites in the script's 640 × 448 space. */
export class TouchPoker extends TouchConsole {
 readonly input=new PokerInput();
 private cards:HTMLButtonElement[];
 private coin:HTMLButtonElement;
 private deal:HTMLButtonElement;
 private next:HTMLButtonElement;
 constructor(buzz:()=>void){
  super('touch-poker',buzz);
  const add=(name:string,target:Target,x?:number)=>{
   const button=this.key(name,()=>this.input.tap(target));
   if(x!==undefined){
    button.className=typeof target==='number'?'poker-card':'poker-key';
    button.style.left=x/640*100+'%';
   }else{
    button.className='touch-button small poker-'+target;
    button.textContent=name;
   }
   return button;
  };
  this.cards=[122,222,320,419,517].map((x,i)=>add('Hold card '+(i+1),i,x));
  this.coin=add('Add coin','coin',123);
  this.deal=add('Deal','deal',222);
  this.next=add('Continue','continue');
  add('Exit','exit');
 }
 sync(owner?:Machine){
  const changed=this.input.sync(owner);
  const mode=this.input.mode;
  if(changed){
   this.reset(!mode);
   this.coin.hidden=mode!=='bet';
   this.deal.hidden=mode!=='bet'&&mode!=='hold';
   this.next.hidden=mode!=='result';
   for(const card of this.cards)card.hidden=mode!=='hold';
  }
  if(mode==='hold'&&owner)this.cards.forEach((button,i)=>{
   const held=String(globalInt(owner,35328+4*i)!==0);
   if(button.getAttribute('aria-pressed')!==held)button.setAttribute('aria-pressed',held);
  });
 }
}

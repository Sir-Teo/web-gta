import type {ScmThread} from '../engine/ScmThread';

// Android WHEELO/ROULETTE/BLACKJ use widgets 62/63 to change a bet,
// 90 to proceed and 74 to leave. The web scripts poll the pad for those
// actions. Only the thread that set SET_MINIGAME_IN_PROGRESS owns it.
const arrows=['MENU_LEFT','MENU_UP','MENU_DOWN','MENU_RIGHT'];
const wager=['CASINO_LESS','CASINO_MORE','CASINO_EXIT'];
const spin=[...arrows,...wager,'CASINO_SPIN'];
const deal=[...wager,'CASINO_DEAL'];
const again=['CASINO_CONTINUE'];
const hand=['CASINO_HIT','CASINO_STAND'];
const double=[...hand,'CASINO_DOUBLE'];
const split=[...double,'CASINO_SPLIT'];
const waiting:string[]=[];

type Table=Pick<ScmThread,'name'|'locals'|'readInt'>;

// Android BLACKJ+17512 shows BJ_H4 as soon as the result appears. Both
// scripts accept Continue before the three-second timer and afterwards.
export function touchBlackjackResult(owner:Table|undefined){
 if(owner?.name!=='BLACKJ'||owner.locals.getInt32(2*4,true)!==6)return false;
 const phase=owner.locals.getInt32(3*4,true);
 return phase===1||phase===3;
}

export function touchCasinoActions(owner:Table|undefined){
 if(!owner)return;
 const local=(index:number)=>owner.locals.getInt32(index*4,true);
 switch(owner.name){
  case 'VIDPOK':return waiting; // The machine's own sprites receive taps.
  case 'BANDIT':return waiting; // +1195 to +2799 spins without further input.
  case 'WOF':
   return local(5)===1&&local(6)===1?spin:local(5)===6?again:waiting;
  case 'ROULETE':{
   // ROULETE+5532 resets the phase before the next ROUHELP. The old
   // X_CONT text survives that frame. Phases 1 and 2 are the spin.
   if(local(1)!==5)return waiting;
   const phase=owner.readInt({type:2,value:14020});
   return phase===0?spin:phase===3?again:waiting;
  }
  case 'BLACKJ':
   // BLACKJ+4390 dispatches on local 2. Exit is accepted only before
   // committing the stake. Android 93/94 hit and stand, 91/92 split and double.
   switch(local(2)){
    case 1:return local(3)===1?deal:waiting;
    case 4:
     if(local(3)!==0)return waiting;
     return local(21)===1?split:local(21)===2?double:hand;
    case 6:return touchBlackjackResult(owner)?again:waiting;
    default:return waiting;
   }
 }
}

/** Name the table controls instead of the on-foot keys the pad shares. */
export function touchCasinoHelp(key:string,actions:string[]){
 if(key==='X_CONT'&&actions===spin)key='ROUHELP';
 switch(key){
  case 'BJ_H1':return 'Adjust your bet, then tap Deal.';
  case 'BJ_H2':return 'Hit, stand or double down.';
  case 'BJ_H3':return 'Hit, stand, double down or split the pair.';
  case 'BJ_H5':return 'Hit or stand.';
  case 'WOFHD01':case 'ROUHELP':return 'Choose a spot with the arrows.';
  case 'BJ_H4':case 'WOF_09':case 'X_CONT':return 'Tap Continue.';
 }
}

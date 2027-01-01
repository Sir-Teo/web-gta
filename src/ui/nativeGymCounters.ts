import type {ScmThread} from '../engine/ScmThread';
import {COUNTER_LINE,COUNTER_SIMPLE} from '../engine/ScmOnscreenTimer';
import {gxtText} from '../assets/gxt';

// Android 0x365ed4–36609c reuses the bench labels for weights shared by the two machines.
const bench=[40,60,80,100,120,160,200,240,280,320];
function weightKey(weight:number){
 const index=bench.indexOf(weight);
 return 'GYM1_'+(index<0?26+(weight-20)/10:8+index);
}

/** The web streams compute their best-lift statistic only on a completed rep.
 * Sample the actual selection when the reps counter registers, as the Android
 * streams copy the weight immediately before registering the pair. */
export function selectedGymWeight(t:ScmThread,varId:number){
 if(!t.isExternal)return;
 if(t.name==='GYMBENC'&&varId===34952)return bench[t.locals.getInt32(21*4,true)-1];
 if(t.name==='GYMDUMB'&&varId===35052){
  const row=t.readInt({type:2,value:35056});
  if(row>=0&&row<10)return 20+10*row;
 }
}

// GYMBENC +3545 and GYMDUMB +3686 each wait for a release before
// accepting the other button. Use the counter owner's latch, so a missed
// tap or a reset at the top of a lift cannot put the prompt out of step.
export function nextLiftButton(owner:ScmThread|undefined){
 if(!owner?.isExternal)return;
 const index=owner.name==='GYMBENC'?26:owner.name==='GYMDUMB'?20:undefined;
 if(index===undefined)return;
 const latch=owner.locals.getInt32(index*4,true);
 return latch===1||latch===2?'second':'first';
}

interface CounterRow {slot:number;key:string;text:string;type:number;value:number}
/** Reorder only the fresh HUD rows, keeping the script's two counters intact. */
export function showGymWeight(rows:CounterRow[],weight:number){
 const [power,reps]=rows;
 if(power?.slot!==0||power.type!==COUNTER_LINE||power.key!=='GYM1_1'||
    reps?.slot!==1||reps.type!==COUNTER_SIMPLE||reps.key!=='GYM1_2')return;
 reps.slot=0;
 power.slot=1;power.type=COUNTER_SIMPLE;power.key='GYM1_72';power.value=weight;
 power.text=gxtText(weightKey(weight),String(weight));
 rows[0]=reps;rows[1]=power;
}

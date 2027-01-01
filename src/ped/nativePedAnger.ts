import {EVENT} from './nativeDecisionMaker';

export interface PedAnger {level:number;previous:number;nextMs:number}

/** CMentalState::IncrementAnger, PC PedIntelligence.h:330–340.
 * Collisions with CJ and warnings from his car share one CTaskTimer.
 * The timeout gates further increments. It does not drain the byte. */
export function incrementPedAnger(p:{anger?:PedAnger},nowMs:number,amount:1|2){
 const a=p.anger??={level:0,previous:0,nextMs:0};
 if((nowMs>>>0)<a.nextMs)return;
 a.level=(a.level+amount)&255;
 a.nextMs=(nowMs+3000)>>>0;
}

/** CMentalState::Process, PC PedIntelligence.cpp:2287–2311. Only
 * crossing a threshold raises an event, even if no task answers it. */
export function scanPedAnger(a:PedAnger){
 const previous=a.previous;
 a.previous=a.level;
 if(previous<=6&&a.level>6)return EVENT.highAngerAtPlayer;
 if(previous<=3&&a.level>3)return EVENT.lowAngerAtPlayer;
}

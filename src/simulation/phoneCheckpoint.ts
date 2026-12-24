// PC MAIN shares one game-clock delay between the regional phone threads.
// Keep elapsed time across a web reload, including a second save before
// the new session clock has caught up with the original delay.
const PHONE_START=736,PHONE_PENDING=5652;

export function phoneTimerRunning(g:DataView){
 return g.byteLength>=PHONE_PENDING+4&&g.getInt32(PHONE_PENDING,true)!==0;
}

export function pendingPhoneAge(g:DataView,now:number){
 if(!phoneTimerRunning(g))return;
 return (Math.floor(now)-g.getInt32(PHONE_START,true))>>>0;
}

export function restorePhoneTimer(g:DataView,now:number,age:number){
 g.setInt32(PHONE_START,Math.floor(now)-age,true);
 g.setInt32(PHONE_PENDING,1,true);
}

/** CTaskSimpleCarDrive::ProcessPed (Android 0x63bf08). The counter belongs to
 * this stint in a seat. A follower skips the increment, a righted car resets it. */
export interface OverturnState {overturnedMs?:number;leaveAfterMs?:number}
export function stepOverturn(state:OverturnState,frameMs:number,overturned:boolean,follower:boolean,allowed:boolean,random:()=>number){
 if(state.leaveAfterMs!==undefined){
  state.leaveAfterMs-=frameMs;
  return state.leaveAfterMs<=0?'leave':undefined;
 }
 if(!overturned){state.overturnedMs=0;return;}
 if(follower)return;
 state.overturnedMs=(state.overturnedMs??0)+Math.trunc(frameMs);
 if(state.overturnedMs<=2000||!allowed)return;
 // CEventHandler::ComputeCarUpsideDownResponse (0x4BBC30) requests a delayed leave-car task.
 state.leaveAfterMs=100+Math.floor(random()*300);
 return 'event';
}

/** CTaskSimpleCarGetOut::ComputeAnimID (0x647330) only selects the crawl for an accessible side. */
export function crawlOutSide(rightY:number,left:boolean){return left?rightY>=-.5:rightY<=.5;}

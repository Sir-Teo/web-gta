/** CWidget::IsDoubleTapped (Android 0x504fc4) and CPad::Update
 * (0x49bc78). The second finger press steers the weight axis only.
 * Wheel contacts, speed and lesson scoring still come from the bike. */
export class TouchBikeBalance {
 private last?:{code:string;at:number;released:boolean};
 private active?:{code:string;starting:boolean;low:number};
 reset(){this.last=this.active=undefined;}
 press(code:string,at:number){
  if(code!=='KeyW'&&code!=='KeyS')return;
  if(this.last?.code===code&&this.last.released&&at>=this.last.at&&at-this.last.at<=330)
   this.active={code,starting:true,low:0};
  this.last={code,at,released:false};
 }
 release(code:string,completed:boolean){
  if(this.active?.code===code)this.active=undefined;
  if(this.last?.code===code){
   if(completed)this.last.released=true;
   else this.last=undefined;
  }
 }
 get held(){return !!this.active;}
 step(speed:number,forwardY:number,dt:number){
  const hold=this.active;
  if(!hold)return 0;
  if(hold.code==='KeyS')return forwardY>-.5?1:0;
  // ProcessWheelie (0x49c2b0). The threshold is in km/h. Stop
  // pulling if the front wheel won't rise or the rider stalls.
  if(hold.starting&&speed<=15/3.6){this.active=undefined;return 0;}
  hold.starting=false;
  hold.low=forwardY<.2?hold.low+dt:0;
  if(hold.low>1.5){this.active=undefined;return 0;}
  return forwardY<.5?-1:0;
 }
}

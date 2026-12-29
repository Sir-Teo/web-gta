/** Android 2.11.311 CWidget::OnInitialTouch (0x504bc8) stores press times.
 * IsDoubleTapped (0x504fc4) tests for two presses in the past .33 seconds.
 * Sprint and Swim share the same spot, but have separate tap histories. */
export class TouchSprintJump {
 private finger?:number;
 private last=-Infinity;
 private until=-Infinity;
 private pending=false;
 reset(){this.finger=undefined;this.last=this.until=-Infinity;this.pending=false;}
 press(id:number,at:number){
  if(this.finger!==undefined)return;
  this.finger=id;
  if(at>this.last&&at-this.last<330){this.until=this.last+330;this.pending=true;}
  this.last=at;
 }
 release(id:number,completed:boolean){
  if(this.finger!==id)return;
  if(!completed)this.reset();
  else this.finger=undefined;
 }
 read(now:number){
  if(now>=this.until){this.pending=false;return;}
  if(this.pending){this.pending=false;return 'press';}
  return 'held';
 }
}

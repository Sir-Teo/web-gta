/** Android CWidgetThumbCircle (164). Sample the latest thumb sector once per
 * update, regardless of how many pointer events arrived between frames. */
export class GymCircle{
 private sector=0;
 private finger?:number;
 private released=false;
 private power=0;
 constructor(readonly exercise:'bike'|'treadmill'){}
 point(dx:number,dy:number){
  const turn=dx||dy?Math.atan2(dy,dx)+Math.PI/2:0;
  this.finger=Math.floor((turn+2*Math.PI)%(2*Math.PI)/(Math.PI/4));
 }
 release(){
  if(this.finger!==undefined)this.released=true;
  this.finger=undefined;
 }
 reset(){
  this.sector=this.power=0;
  this.finger=undefined;
  this.released=false;
 }
 step(level:number,seconds:number){
  this.power=Math.max(0,this.power-seconds*(.5+level*.125));
  if(this.finger!==undefined&&this.finger!==this.sector){
   this.sector=this.finger;
   this.power=Math.min(1,this.power+.125*.75);
  }
  const released=this.released;
  this.released=false;
  return {power:this.power,released};
 }
}

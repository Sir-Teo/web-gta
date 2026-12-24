/** CAutomobile::PreRender, model 532. Speed is in native units per step
 * (50 per second). The header follows suspension, independently of the reel. */
export function stepCombine(previous:{reel:number;roll:number},forwardSpeed:number,step:number,
 front:{x:number;y:number;z:number},leftZ:number,rightZ:number,pivotY:number,rightUp:number,upright:boolean,changingSeats:boolean){
 const phase=previous.reel>Math.PI*2?previous.reel-Math.PI*2:previous.reel;
 const target=upright&&!changingSeats?Math.asin(Math.max(-.5,Math.min(.5,rightUp))):0;
 const rate=.95**step;
 return {
  reel:Math.fround(phase-Math.min(.1,Math.max(0,forwardSpeed))*step),
  roll:Math.fround(rate*previous.roll+(1-rate)*target),
  pitch:Math.PI-Math.atan2((leftZ+rightZ)*.5-front.z,pivotY-front.y),
  tilt:Math.atan2(leftZ-rightZ,2*Math.abs(front.x))
 };
}

/** ProcessHarvester scans a one-metre strip ahead of the vehicle using
 * the full orientation of the body. The boundary planes are excluded. */
export function insideCombineBlades(forward:number,side:number,up:number){
 return forward>4&&forward<5&&Math.abs(side)<4&&Math.abs(up)<4;
}

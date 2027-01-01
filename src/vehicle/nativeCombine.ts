import {ScmModelRequests,type ScriptModel} from '../engine/ScmModelRequests';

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

/** CAutomobile::ProcessHarvester. Each contact restarts one countdown.
 * The two velocity draws happen even on frames with no model. */
const COMBINE_MODELS=[2906,2905,2908,2907] as const;
export const COMBINE_FRAMES=20;
const [first,second,third,fourth]=COMBINE_MODELS;
const discharge=[0,first,second,third,second,0,fourth,first];
export function stepCombineDischarge(frames:number,forward:{x:number;y:number;z:number},random=Math.random){
 const spread=(radius:number)=>(2*random()-1)*radius;
 const velocity={x:-.1*forward.x+spread(.05),y:-.1*forward.y+spread(.05),z:-.1*forward.z};
 const model=discharge[frames];
 const smoke=(frames-1)%3===0;
 if(!model&&!smoke)return;
 const part=model?{model,turnSpeed:{x:spread(.04),y:spread(.04),z:spread(.04)}}:undefined;
 return {velocity,part,smoke};
}

interface CombineCatalog {scriptObjectModel(id:number):ScriptModel|undefined}

/** CStreaming requests all four models for the duration of a player's ride.
 * Use the catalog's shared cache without holding up a script's LOAD_ALL_MODELS_NOW. */
export class CombineModelStream {
 private source?:CombineCatalog;
 private readonly requests=new ScmModelRequests();
 step(source:CombineCatalog|undefined,nowMs:number){
  if(source!==this.source){
   if(this.source)this.requests.releaseThread(this);
   this.source=source;
   if(source)for(const id of COMBINE_MODELS){
    const model=source.scriptObjectModel(id);
    if(model)this.requests.request(model,this);
   }
  }
  if(source)this.requests.service(nowMs);
 }
}

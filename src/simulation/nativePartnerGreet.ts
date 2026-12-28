import type {ScriptedPedOrder} from './nativeScriptedPedTasks';
type Point={x:number;y:number;z:number};
const f=Math.fround;
function length2D(x:number,y:number){return f(Math.sqrt(f(x*x+f(y*y))));}
function distance2D(a:Point,b:Point){return length2D(f(f(a.x)-f(b.x)),f(f(a.y)-f(b.y)));}
/** CTaskComplexPartner::ComputeTargetPositions, iOS 10042012c. Its bounded centre corrections can abort. */
export function nativeGreetingTargets(a:Point,b:Point,bias:number):readonly [Point,Point]|undefined{
 const d={x:f(f(b.x)-f(a.x)),y:f(f(b.y)-f(a.y)),z:f(f(b.z)-f(a.z))},weight=f(bias),centre={x:f(f(a.x)+f(weight*d.x)),y:f(f(a.y)+f(weight*d.y)),z:f(f(a.z)+f(weight*d.z))};
 const square=f(f(f(d.x*d.x)+f(d.y*d.y))+f(d.z*d.z)),inverse=square>0?f(1/f(Math.sqrt(square))):1;
 if(square>0){d.x=f(d.x*inverse);d.y=f(d.y*inverse);d.z=f(d.z*inverse);}else d.x=1;
 let settled=false;
 for(let i=0;i<11;i++){
  let changed=false;const first=distance2D(centre,a);
  if(first<f(.7)){const shift=f(f(.75)-first);centre.x=f(centre.x+f(shift*d.x));centre.y=f(centre.y+f(shift*d.y));centre.z=f(centre.z+f(shift*d.z));changed=true;}
  const second=distance2D(centre,b);if(second<f(.7)){const shift=f(f(.75)-second);centre.x=f(centre.x-f(shift*d.x));centre.y=f(centre.y-f(shift*d.y));centre.z=f(centre.z-f(shift*d.z));changed=true;}
  if(!changed){settled=true;break;}
 }if(!settled)return undefined;
 const half={x:f(d.x*.5),y:f(d.y*.5),z:f(d.z*.5)};
 return [{x:f(centre.x-half.x),y:f(centre.y-half.y),z:f(centre.z-half.z)},{x:f(centre.x+half.x),y:f(centre.y+half.y),z:f(centre.z+half.z)}];
}
/** Android 0x685568–0x685728. The alignment test is horizontal, with
 * strict limits. Write one animation shift toward the current partner. */
export function nativeGreetingShift(at:Point,partner:Point){
 const x=f(f(at.x)-f(partner.x)),y=f(f(at.y)-f(partner.y)),distance=length2D(x,y);
 if(distance>f(.99)&&distance<f(1.01))return;
 const inv=distance?f(1/distance):0;
 const dx=f(f(f(partner.x)+(distance?f(x*inv):1))-f(at.x));
 const dy=f(f(f(partner.y)+f(y*inv))-f(at.y));
 const length=length2D(dx,dy),limit=f(.02);
 if(length<=limit)return {x:dx,y:dy};
 const scale=f(1/length);
 return {x:f(f(dx*scale)*limit),y:f(f(dy*scale)*limit)};
}

/** The two 1203 tasks progress independently. The first walker to find
 * the other still approaching stays put. When both are waiting already,
 * the one checking first does the correction (0x685304–0x68538c). */
type Arrival='walk'|'turn'|'wait'|'align'|'ready'|'face'|'done';
export class GreetingApproach{
 private phase:Arrival[]=['walk','walk'];
 private mover?:number;
 get walking(){return this.phase.includes('walk');}
 get complete(){return this.phase.every(s=>s==='done');}
 next(i:number,at:Point,partner:Point):ScriptedPedOrder|undefined{
  const other=1-i;
  switch(this.phase[i]){
   case 'walk':case 'ready':
    this.phase[i]=this.phase[i]==='walk'?'turn':'face';
    return {kind:'achieveHeading',degrees:Math.atan2(-(partner.x-at.x),partner.y-at.y)*180/Math.PI};
   case 'turn':this.phase[i]='wait';break;
   case 'wait':
    if(this.phase[other]==='walk'||this.phase[other]==='turn')this.mover=other;
    else{this.mover??=i;this.phase[i]='align';}
    break;
   case 'align':
    if(this.mover===i){
     const partnerShift=nativeGreetingShift(at,partner);
     if(partnerShift)return {kind:'standStill',seconds:.05,partnerShift};
     this.phase[i]='ready';
    }else if(this.phase[other]!=='align'&&this.phase[other]!=='wait')this.phase[i]='ready';
    break;
   case 'face':case 'done':this.phase[i]='done';return;
  }
  return {kind:'standStill',seconds:.05};
 }
}
/** CTaskComplexPartnerGreet::GetPartnerSequence, iOS 100420bc0. Only the C variant has distinct partner clips. */
export function nativeGreetingClips(style:number):readonly [string,string]|undefined{
 const name=['hndshkaa','hndshkba','hndshkca','hndshkda','hndshkea','hndshkfa'][style];return name?[name,style===2?'hndshkcb':name]:undefined;
}
export function nativeGreetingPostlude(leader:boolean,random16:()=>number):ScriptedPedOrder[]{
 const delay=()=>3000+Math.trunc(f(f((random16()&0xffff)*f(1/65536))*4000)),a=delay(),b=delay(),c=delay(),d=delay(),again=(random16()&1)!==0;
 const stand=(ms:number):ScriptedPedOrder=>({kind:'standStill',seconds:ms/1000}),chat=(ms:number):ScriptedPedOrder=>({kind:'playAnim',file:'PED',name:'IDLE_CHAT',loop:true,keepLastFrame:false,seconds:ms/1000});
 // Native DoHandSignal and its finger-model ownership are separate; the SYN5 mission ped types have no signal.
 return [stand(1000),...(leader?[stand(a),chat(b)]:[chat(a),stand(b)]),...(again?[stand(c),chat(d)]:[])];
}

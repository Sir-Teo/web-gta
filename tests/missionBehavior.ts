import type {ScmMission} from '../src/simulation/ScmMission';
import type {PedThreatScanSettings} from '../src/simulation/nativeRiderThreat';

type BehaviorFlags={ignoreWeaponRange?:boolean;kindaStayInSamePlace?:boolean;stayInSamePlace?:boolean};
type BehaviorSettings={decisionMaker?:number;threatScanner?:PedThreatScanSettings};
export type ActorState=BehaviorFlags&BehaviorSettings&{
 actor:number; model?:string|number; pending:boolean; health:number; heading:number;
 lastDamagedBy?:number; lastDamageVehicle?:number; lastWeaponDamage?:number;
 outsideArea?:boolean; waitingForCollision?:boolean; fleeing?:boolean; retaliating?:boolean;
 position:{x:number;y:number;z:number}; vehicle?:number; seat?:number|string;
 weapon?:number; ammo?:number; task?:number; status?:number; order?:string; phase?:string;
 sequence?:number; target?:number; targetVehicle?:number; animation?:string; reaction?:string; secondary?:string; shooting?:boolean;
};
type EntryOrder={vehicle:number;fromVehicle?:number;fromSeat?:number|'driver'};
export type BehaviorEvent={ms:number} & (
 | {kind:'actor';state:ActorState}
 | {kind:'removed';actor:number}
 | {kind:'passengerWarp';actor:number;vehicle:number;requested:number;reserved?:number;thread?:string;offset?:number}
 | {kind:'command';actor:number;opcode:number;tasks:string[];thread?:string;offset?:number;entry?:EntryOrder}
 | {kind:'mission';messages:string[];control:boolean;area:number;wanted:number;passes:number;scene?:string;audio?:number[]}
);
export type BehaviorIssue={ms:number;reason:string;actor?:number;task?:number;detail?:string};
export const behaviorVersion=2;
export type BehaviorTrace={version?:number;frames:number;durationMs:number;actors:number;dropped:number;events:BehaviorEvent[];issues:BehaviorIssue[]};

// Evaluate only after the task manager has processed a frame. A pending body and
// an attached passenger are both legal and must not claim a physical seat.
export function inspectActors(states:ActorState[],ms:number){
 const issues:BehaviorIssue[]=[],seats=new Map<string,number>();
 for(const s of states){
  const {actor,task,position:p}=s;
  if(![p.x,p.y,p.z,s.heading,s.health].every(Number.isFinite))issues.push({ms,actor,task,reason:'non-finite actor state'});
  if(s.pending)continue;
  if(s.health<=0&&s.status===1)issues.push({ms,actor,task,reason:'active task after death'});
  if(s.vehicle!==undefined&&s.seat!==undefined&&s.seat!=='attached'&&s.seat!==-1){
   const key=s.vehicle+'/'+s.seat,other=seats.get(key);
   if(other!==undefined)issues.push({ms,actor,task,reason:'duplicate seat',detail:key+' also occupied by '+other});
   seats.set(key,actor);
  }
 }
 return issues;
}

type Body=BehaviorSettings&BehaviorFlags&{flags?:BehaviorFlags;order?:{kind:string;target?:unknown;foe?:unknown;partner?:unknown;vehicle?:number;phase?:string;clip?:string};view?:{reactionName?:string;secondaryName?:string};
 lastDamagedBy?:{player?:true;ped?:object;car?:object};lastWeaponDamage?:number;
 outsideArea?:boolean;collisionWait?:unknown;flee?:number;retaliate?:number;
 driveBy?:{attachedSeconds?:number;target?:{kind:string;handle?:number}}};

export function actorStates(m:ScmMission){
 const pool=m.peds,host=m['world'],states:ActorState[]=[];
 for(const actor of pool.handles){
  if(!pool.exists(actor))continue;
  const body=pool.entity(actor) as Body|undefined,ride=pool.rideOf(actor),task=m['taskRecords'].get(actor);
  const flags=body?.flags??body;
  const damage=body?.lastDamagedBy;
  const held=body&&host.scriptPedWeapon?.(body),order=body?.order,aim=body?.driveBy?.target;
  const target=order?.kind==='killPed'?order.foe??'player':order?.target??order?.partner;
  const targetPed=target==='player'?1:typeof target==='number'?target:target&&typeof target==='object'?pool.handleOf(target):undefined;
  const sequence=m.runtime.world?.pedSequenceProgress?.(actor);
  states.push({actor,model:pool.modelOf(actor),pending:!body,health:pool.healthOf(actor),heading:pool.headingOf(actor),
   lastDamagedBy:damage?.player?1:damage?.ped?pool.damageSourceHandle(damage.ped):undefined,
   lastDamageVehicle:damage?.car?m.vehicles.handleOf(damage.car):undefined,lastWeaponDamage:body?.lastWeaponDamage,
   outsideArea:body?.outsideArea||undefined,waitingForCollision:body?.collisionWait?true:undefined,
   fleeing:(body?.flee??0)>0||undefined,retaliating:(body?.retaliate??0)>0||undefined,
   position:{...pool.positionOf(actor)},vehicle:ride?.vehicle,seat:ride?.offset?'attached':ride?.seat,
   task:task?.opcode,status:task?.status,order:body?.driveBy?.attachedSeconds!==undefined?'killPed':order?.kind,phase:order?.phase,sequence:sequence!==undefined&&sequence>=0?sequence:undefined,
   decisionMaker:body?.decisionMaker,threatScanner:body?.threatScanner&&{...body.threatScanner},
   ignoreWeaponRange:flags?.ignoreWeaponRange,kindaStayInSamePlace:flags?.kindaStayInSamePlace,stayInSamePlace:flags?.stayInSamePlace,
   weapon:held?.type,ammo:held?.ammo,shooting:body&&host.scriptPedShooting?.(body),
   target:aim?.kind==='ped'?aim.handle:targetPed,targetVehicle:aim?.kind==='vehicle'?aim.handle:order?.vehicle,
   animation:order?.clip,reaction:body?.view?.reactionName,secondary:body?.view?.secondaryName});
 }
 return states;
}

// Install on the profiling instance only. The production game has no polling
// or telemetry. Commands issued and replaced within one tick remain visible.
export function observeBehavior(m:ScmMission,limit=40000){
 const r=m.runtime,world=r.world!,step=m.step,give=world.givePedScriptedTask!,sequence=world.givePedSequence!;
 const start=m['clockMs'],actors=new Set<number>(),last=new Map<number,{key:string;ms:number}>();
 const trace:BehaviorTrace={version:behaviorVersion,frames:0,durationMs:0,actors:0,dropped:0,events:[],issues:[]};
 const seen=new Set<string>();
 let missionKey='';
 const time=()=>Math.max(0,Math.round(m['clockMs']-start));
 function emit(event:BehaviorEvent){
  if(trace.events.length<limit)trace.events.push(event);
  else trace.dropped++;
 }
 function issue(i:BehaviorIssue){
  const key=JSON.stringify({...i,ms:0});
  if(!seen.has(key)){seen.add(key);trace.issues.push(i);}
 }
 function command(actor:number,opcode:number,tasks:string[],entry?:EntryOrder){
  const t=r.currentThread;
  emit({kind:'command',ms:time(),actor,opcode,tasks,entry,thread:t?.name,offset:t&&t.currentInstruction.offset-t.base});
 }
 // A direct warp replaces an earlier boarding task between samples. Record
 // only executed commands, never a streaming retry that threw before arrival.
 const warp=world.warpPedIntoCarAsPassenger;
 if(warp)world.warpPedIntoCarAsPassenger=function(actor,vehicle,requested){
  warp.call(this,actor,vehicle,requested);
  const t=r.currentThread,ride=m.peds.rideOf(actor);
  if(actor===1||!t)return;
  const reserved=ride?.vehicle===vehicle&&!ride.offset&&typeof ride.seat==='number'?ride.seat:undefined;
  emit({kind:'passengerWarp',ms:time(),actor,vehicle,requested,reserved,thread:t.name,offset:t.currentInstruction.offset-t.base});
 };
 world.givePedScriptedTask=function(actor,task,opcode){
  // SWEET3 can create a passenger and order re-entry before the first actor sample.
  let entry:EntryOrder|undefined;
  if(actor!==1&&(task.kind==='enterCarAsPassenger'||task.kind==='enterCarAsDriver')){
   const ride=m.peds.rideOf(actor);
   entry={vehicle:task.vehicle};
   if(ride&&!ride.offset){entry.fromVehicle=ride.vehicle;entry.fromSeat=ride.seat;}
  }
  give.call(this,actor,task,opcode);
  command(actor,opcode,[task.kind],entry);
 };
 world.givePedSequence=function(actor,tasks,repeat,opcode,from){
  sequence.call(this,actor,tasks,repeat,opcode,from);
  command(actor,opcode,tasks.map(t=>t.kind));
 };
 function sample(){
  const ms=time(),game=r.game,msg=game.messages;
  trace.frames++;trace.durationMs=ms;
  if(m.stopped)issue({ms,reason:'simulation stopped',detail:m.stopped.detail});
  const audio=game.missionAudio.slots.filter(slot=>slot.playing).map(slot=>slot.audioEvent);
  const mission={audio:audio.length?audio:undefined,messages:[msg.briefs[0]?.key,...msg.big.map(style=>style[0]?.key)].filter((k):k is string=>!!k),
   control:m.playerControl,area:game.currentArea,wanted:game.wanted.level,passes:game.stats.get(147),scene:game.cutscene.name};
  const key=JSON.stringify(mission);
  if(key!==missionKey){emit({ms,kind:'mission',...mission});missionKey=key;}
  const states=actorStates(m),current=new Set<number>();
  for(const problem of inspectActors(states,ms))issue(problem);
  for(const state of states){
   const actor=state.actor,previous=last.get(actor);
   current.add(actor);actors.add(actor);
   const key=JSON.stringify({...state,position:undefined,heading:undefined});
   if(key!==previous?.key||ms-previous.ms>=500){
    emit({ms,kind:'actor',state});last.set(actor,{ms,key});
   }
  }
  for(const actor of last.keys())if(!current.has(actor)){emit({ms,kind:'removed',actor});last.delete(actor);}
 }
 function sampleFrame(){
  try{sample();}catch(error){issue({ms:time(),reason:'observer error',detail:String(error)});}
 }
 m.step=function(now,delta){
  const pending=step.call(this,now,delta);
  if(pending)return pending.then(sampleFrame);
  sampleFrame();
 };
 return ()=>{
  m.step=step;world.warpPedIntoCarAsPassenger=warp;world.givePedScriptedTask=give;world.givePedSequence=sequence;
  trace.actors=actors.size;
  if(!trace.frames)issue({ms:0,reason:'no frames'});
  if(trace.dropped)issue({ms:time(),reason:'trace truncated'});
  return trace;
 };
}

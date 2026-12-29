import {readFileSync} from 'node:fs';
import {test,expect} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {firstDifference,missionActors} from './compareBehavior';
import {actorStates,inspectActors,observeBehavior,type ActorState,type BehaviorTrace} from './missionBehavior';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const position={x:1,y:2,z:3},wander=scmOpcode('TASK_WANDER_STANDARD'),drive=scmOpcode('TASK_DRIVE_BY');
const shoot={kind:'driveBy' as const,targetPed:1,targetVehicle:-1,...position,radius:20,type:8,rightHandCarSeat:true,fireRate:30};
function fixture(){
 const body={health:100},seat={health:100};
 let active=false;
 const host={playerPed:()=>({position}),scriptPedAlive:()=>true,scriptPedHealth:(p:typeof body)=>p.health,scriptPedPosition:()=>position,scriptPedHeading:()=>0,
  giveScriptPedOrder(){},scriptPedHasOrder:()=>false,clearScriptPedTasks(){},clearScriptPedDriveBy:()=>active=false,
  setScriptPedDriveBy:()=>{active=true;return {running:()=>active,cancel:()=>active=false};}};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const actor=m.peds.adopt(body,4,7,position,0),rider=m.peds.borrowDriver(seat,4,7,22);
 const tick=()=>m['processTaskRecords']();
 return {m,w:m.runtime.world!,host,body,actor,rider,tick,end:()=>active=false};
}

test('damage and collision diagnostics preserve the source actor without keeping a live body',()=>{
 const {m,actor,body}=fixture();
 const other={health:100};
 const source=m.peds.adopt(other,4,7,position,0);
 Object.assign(body,{lastDamagedBy:{ped:other},lastWeaponDamage:32,collisionWait:{},outsideArea:true,retaliate:1});
 const sample=()=>actorStates(m).find(s=>s.actor===actor);
 const before=sample();
 expect(before).toMatchObject({lastDamagedBy:source,lastWeaponDamage:32,waitingForCollision:true,outsideArea:true,retaliating:true});
 Object.assign(body,{lastDamagedBy:{player:true},collisionWait:undefined,retaliate:0,outsideArea:false});
 expect(sample()).toMatchObject({lastDamagedBy:1,waitingForCollision:undefined,outsideArea:undefined,retaliating:undefined});
 expect(before?.lastDamagedBy).toBe(source);
});

test('a wander persists until death and cannot reactivate on revival',()=>{
 const {m,w,actor,body,tick}=fixture();
 w.givePedScriptedTask!(actor,{kind:'wanderStandard'},wander);tick();
 expect(w.scriptTaskStatus!(actor,wander)).toBe(1);
 body.health=0;tick();
 expect(w.scriptTaskStatus!(actor,wander)).toBe(7);
 expect(inspectActors(actorStates(m),33)).toEqual([]);
 body.health=100;tick();expect(m.hasActiveScriptTask(actor)).toBe(false);
});
test('a direct drive-by follows its live handle through completion and explicit clearing',()=>{
 const {m,w,rider,actor,tick,end}=fixture();
 w.givePedScriptedTask!(actor,{kind:'wanderStandard'},wander);
 w.givePedScriptedTask!(actor,shoot,drive);tick();
 expect(w.scriptTaskStatus!(actor,wander)).toBe(1);
 w.givePedScriptedTask!(rider,shoot,drive);
 expect(w.scriptTaskStatus!(rider,drive)).toBe(0);
 tick();expect(m.hasActiveScriptTask(rider)).toBe(true);
 end();tick();expect(w.scriptTaskStatus!(rider,drive)).toBe(7);
 w.givePedScriptedTask!(rider,shoot,drive);tick();w.clearPedTasks!(rider);
 expect(w.scriptTaskStatus!(rider,-1)).toBe(7);
});
test('observer snapshots decision and threat changes on foot and in a seat between movement samples',()=>{
 const {m,actor,rider,body,tick}=fixture();
 m.step=tick;
 const scan={onFoot:true,inCar:false,duringScriptTask:false};
 Object.assign(body,{decisionMaker:3,flags:{kindaStayInSamePlace:true},threatScanner:scan});
 const passenger=m.peds.entity(rider)!;
 Object.assign(passenger,{ignoreWeaponRange:true});
 const stop=observeBehavior(m);
 m.step(0,0);
 scan.inCar=true;
 Object.assign(passenger,{ignoreWeaponRange:false});
 m.step(33,33);
 const states=stop().events.flatMap(e=>e.kind==='actor'?[e.state]:[]);
 expect(states.filter(s=>s.actor===actor)).toMatchObject([
  {decisionMaker:3,kindaStayInSamePlace:true,threatScanner:{inCar:false}},{threatScanner:{inCar:true}}
 ]);
 expect(states.filter(s=>s.actor===rider).map(s=>s.ignoreWeaponRange)).toEqual([true,false]);
});

test('the observer samples a streaming frame only after its script pass finishes',async()=>{
 const {m,body,actor}=fixture();
 m.step=async()=>{await Promise.resolve();body.health=58;};
 const stop=observeBehavior(m);
 const pending=m.step(33,33);
 expect(pending).toBeInstanceOf(Promise);
 await pending;
 const trace=stop();
 expect(trace.frames).toBe(1);
 expect(trace.events.find(e=>e.kind==='actor'&&e.state.actor===actor)).toMatchObject({state:{health:58}});
});
test('observer records same-frame commands and releases its hooks, even at capacity',()=>{
 const {m,w,actor,tick}=fixture(),give=w.givePedScriptedTask;
 m.step=tick;
 const stop=observeBehavior(m,3);
 w.givePedScriptedTask!(actor,{kind:'wanderStandard'},wander);
 w.givePedScriptedTask!(actor,{kind:'standStill',time:100},scmOpcode('TASK_STAND_STILL'));
 m.step(50,50);
 const trace=stop();
 expect(trace.events.map(e=>e.kind)).toEqual(['command','command','mission']);
 expect(trace.issues).toEqual([{ms:0,reason:'trace truncated'}]);
 expect(w.givePedScriptedTask).toBe(give);expect(m.step).toBe(tick);
});
const state:ActorState={actor:2,pending:false,health:100,heading:0,position,vehicle:22,seat:0};
test('occupancy ignores pending actors and attachments, and reports invalid state with actor context',()=>{
 expect(inspectActors([state,{...state,actor:3,pending:true},{...state,actor:4,seat:'attached'}],1)).toEqual([]);
 expect(inspectActors([state,{...state,actor:3,health:0,status:1,heading:NaN}],10).map(i=>i.reason))
  .toEqual(['non-finite actor state','active task after death','duplicate seat']);
});
test('comparison locates the first transition, tolerates sampling jitter and rejects incomplete evidence',()=>{
 const trace:BehaviorTrace={durationMs:1000,frames:30,dropped:0,actors:1,issues:[],
  events:[{kind:'actor',ms:0,state},{kind:'removed',ms:1000,actor:2}]};
 const changed=(change:Partial<ActorState>,ms=100)=>firstDifference(trace,{...trace,events:[
  {kind:'actor',ms,state:{...state,...change}},{kind:'actor',ms:600,state},{kind:'removed',ms:1000,actor:2}]});
 expect(changed({})).toBeUndefined();
 expect(changed({health:90})).toMatchObject({index:0,reason:'event'});
 expect(changed({},550)).toMatchObject({index:0,reason:'timing'});
 expect(changed({position:{...position,x:5}})).toMatchObject({index:0,reason:'position'});
 expect(firstDifference(trace,{...trace,events:trace.events.slice(0,1)})).toMatchObject({index:1,reason:'length'});
 expect(firstDifference(trace,{...trace,dropped:1})).toMatchObject({reason:'unusable trace'});
});
test('mission comparison tolerates ambient handle allocation but catches movement during a single task',()=>{
 const run=(actor:number,x:number):BehaviorTrace=>({durationMs:600,frames:18,dropped:0,actors:2,issues:[],events:[
  {kind:'command',thread:'AMBIENT',ms:10,actor:actor+10,opcode:1,tasks:['idle']},
  {kind:'command',thread:'TEST',ms:30,actor,opcode:2,tasks:['walk']},
  {kind:'actor',ms:50,state:{...state,actor}},
  {kind:'actor',ms:550,state:{...state,actor,position:{...position,x}}}
 ]});
 const baseline=missionActors(run(100,5),'TEST');
 expect(firstDifference(baseline,missionActors(run(101,5),'TEST'))).toBeUndefined();
 expect(firstDifference(baseline,missionActors(run(101,1),'TEST'))).toMatchObject({reason:'movement'});
});

test('a rider speaks at the sequence step and advances even when the voice has no matching line',()=>{
 const {m,w,rider}=fixture();
 const heard:{phrase:number;ped:unknown}[]=[];
 m['world'].sayPedContext=(phrase,_at,ped)=>{heard.push({phrase,ped});return -1;};
 const pause={kind:'standStill' as const,time:500};
 w.givePedSequence!(rider,[pause,{kind:'say',phrase:230},pause],false,scmOpcode('PERFORM_SEQUENCE_TASK'));
 expect(heard).toEqual([]);
 m['processRunners'](.51);
 expect(w.pedSequenceProgress!(rider)).toBe(2);
 expect(heard).toEqual([{phrase:230,ped:m.peds.entity(rider)}]);
 m['processRunners'](.51);
 expect(heard).toHaveLength(1);
 expect(w.pedSequenceProgress!(rider)).toBe(-1);
});

test('CAT1 named death releases its sequence even while the body holds the death clip',()=>{
 const {w,actor,body,host,tick}=fixture();
 let held=false;
 Object.assign(host,{giveScriptPedSequence:()=>held=true,scriptPedHasOrder:()=>held,clearScriptPedTasks:()=>held=false});
 const op=scmOpcode('PERFORM_SEQUENCE_TASK');
 w.givePedSequence!(actor,[{kind:'dieNamedAnim',animationName:'bike_fall_off',animationFile:'PED',blendSpeed:4,time:-1}],false,op);
 tick();expect(w.scriptTaskStatus!(actor,op)).toBe(1);
 body.health=0;tick();
 expect(w.scriptTaskStatus!(actor,op)).toBe(7);
 expect(held).toBe(true);
});

test('DRIV2 queries any holder of a box and either hand of a given holder',()=>{
 const {m,w,actor}=fixture(),held=w.pedIsHoldingObject!;
 const box=m.runtime.game.objects.create('cardboardbox',position,{external:false,missionCleanup:false});
 expect(held(-1,box.handle)).toBe(false);
 expect(held(actor,-1)).toBe(false);
 for(const second of [false,true]){
  box.heldBy={ped:actor,offset:position,node:0,flags:0,rotation:0,second};
  expect(held(-1,box.handle)).toBe(true);
  expect(held(actor,-1)).toBe(true);
  expect(held(actor,box.handle)).toBe(true);
  expect(held(1,box.handle)).toBe(false);
  expect(held(-1,box.handle+1)).toBe(false);
 }
 box.heldBy=undefined;
 expect(held(-1,box.handle)).toBe(false);
});

test('HEIST9 checks the indexed guard against player damage and clears attribution independently',()=>{
 const {m,w,host,actor,body}=fixture();
 let source:unknown;
 Object.assign(host,{clearScriptSkip(){},playerLastDamagedBy:()=>source,clearPlayerLastDamagedBy:()=>source=undefined});
 m.runtime.loadAndLaunchMission(101);
 const t=m.runtime.active[0].thread;
 t.writeInt({type:2,value:12},1);
 t.locals.setInt32(58*4,0,true);
 t.locals.setInt32(109*4,actor,true);
 const site=t.base+8247;
 const op=new DataView(t.scriptSpace.buffer,t.scriptSpace.byteOffset).getUint16(site,true);
 expect(op&0x7fff).toBe(scmOpcode('HAS_CHAR_BEEN_DAMAGED_BY_CHAR'));
 t.scriptSpace.set([1,0,4,0],site+12);
 const query=()=>{
  t.ip=site;t.run(0,2);
  return t.condition!==!!(op&0x8000);
 };
 expect(query()).toBe(false);
 source={ped:body};expect(query()).toBe(true);
 w.clearPedLastDamageEntity!(1);expect(query()).toBe(false);
});

test('an explicit dealer line survives the scripted speech gate and only overrides ordinary silence',()=>{
 const {m,w,actor,body}=fixture(),lines:unknown[][]=[];
 m['world'].sayPedScript=(...args)=>{lines.push(args);};
 m['world'].sayPedContext=()=>3;
 w.shutPedUpForScriptedSpeech!(actor,true);
 expect(w.pedSayContextImportant!(actor,333,true,false,false)).toBe(-1);
 w.pedSayScript!(actor,5809,false,true,false);
 expect(lines).toEqual([[5809,position,body,true,false]]);
 w.setPedSpeechDisabled!(actor,true);
 w.pedSayScript!(actor,5810,false,false,true);
 expect(lines).toHaveLength(1);
 w.pedSayScript!(actor,5811,true,false,true);
 expect(lines[1]).toEqual([5811,position,body,false,true]);
 w.setAllPedSpeechDisabled!(true);
 w.pedSayScript!(actor,5812,true,true,true);
 w.setAllPedSpeechDisabled!(false);
 m.runtime.game.widescreenOn=true;
 w.pedSayScript!(actor,5813,true,true,true);
 expect(lines).toHaveLength(2);
});

test('sharing the player vehicle routes script lines and ordinary contexts to the front end except 337',()=>{
 const {m,w,host,rider}=fixture(),heard:number[]=[];
 const driver=m.peds.borrowDriver({health:100},4,7,1);
 Object.assign(host,{playerPed:()=>({position,vehicle:{}})});
 m['world'].sayPedScript=(sample,_p,_ped,_force,front)=>{if(front)heard.push(sample);};
 m['world'].sayPedContext=(id,_p,_ped,_force,front)=>{if(front)heard.push(id);return 0;};
 w.pedSayScript!(driver,5809,false,false,false);
 w.pedSayScript!(rider,5810,false,false,false);
 w.pedSayContext!(driver,333);
 w.pedSayContext!(driver,337);
 w.pedSayContext!(rider,330);
 expect(heard).toEqual([5809,333]);
});

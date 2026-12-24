import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {decodeScmInstruction,decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmMission,PLAYER_PED_HANDLE} from '../src/simulation/ScmMission';
import {STAT_MAX_HEALTH} from '../src/engine/ScmGameState';
import {androidMissionOrders} from '../src/engine/androidMissionOrders';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmEntityPending,type ScmWorldCommands} from '../src/engine/ScmThread';

// @ts-expect-error The offline comparison script runs directly in Node.
import {androidCommands,androidReplaySites,androidReplayReport,compareOrders,observeOrders,orders,remainingMissions,retryProgress} from '../scripts/research/android-mission-orders.mjs';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const header=readScmHeader(file);
function fixture(id:number,host:Partial<ScmWorldCommands>={}){
 const give=vi.fn();
 const {runtime}=ScmRuntime.load(file,{givePedScriptedTask:give,...host} as ScmWorldCommands);
 runtime.loadAndLaunchMission(id);
 const t=runtime.active[0].thread;
 const run=(at:number)=>{
  t.ip=t.base+at;
  const op=decodeScmInstruction(runtime.scriptSpace,t.ip);
  // Bound the real instruction by a WAIT in the test copy of the block.
  const next=runtime.scriptSpace.slice(op.end,op.end+4);
  runtime.scriptSpace.set([1,0,4,0],op.end);
  try{t.run(0,2);}finally{runtime.scriptSpace.set(next,op.end);}
 };
 const task=(at:number)=>{
  const op=decodeScmInstruction(runtime.scriptSpace,t.base+at);
  if(op.parameters[0].value!==-1){run(at);return give.mock.calls.at(-1)?.[1];}
  const sequences=runtime.game.sequences,slot=sequences.open();
  run(at);sequences.close(slot);
  const steps=sequences.sequenceFor(slot)!.sequence.tasks;
  expect(steps).toHaveLength(1);sequences.clear(slot);
  return steps[0];
 };
 return {run,t,give,task};
}

test('mobile widget, shop and log operands end at the next opcode in streamed scripts',()=>{
 const mobile=androidCommands({}),integer=[4,1];
 const bytes=new Uint8Array([
  0x54,10,...integer,0x6a,10,...integer,...integer,
  0x5d,10,...Array(5).fill(integer).flat(),
  0x67,10,...integer,...integer,...integer,...new Array(128).fill(1),
  0x65,10,
 ]);
 const ops=decodeScmInstructions(bytes,0,bytes.length,mobile);
 expect(ops.map(o=>[o.opcode,o.parameters.length])).toEqual([[0xa54,1],[0xa6a,2],[0xa5d,5],[0xa67,4],[0xa65,0]]);
 expect(ops.at(-1)?.end).toBe(bytes.length);
});

test('Android replay saves distinguish mode 99 from a variable stored at byte 99',()=>{
 const bytes=new Uint8Array([
  0x65,10,0x6f,10,4,1,0x6f,10,5,99,0,0x6f,10,2,99,0,0x6f,10,1,0,0,0,0,
  0x77,10,4,99,0x74,0x8a,4,0,
 ]);
 const sites=androidReplaySites(decodeScmInstructions(bytes,0,bytes.length,androidCommands({})));
 expect(sites).toEqual([
  {offset:2,opcode:0xa6f,mode:1,action:'save'},{offset:6,opcode:0xa6f,mode:99,action:'skip'},
  {offset:11,opcode:0xa6f,mode:null,action:'unknown'},{offset:16,opcode:0xa6f,mode:0,action:'save'},
  {offset:23,opcode:0xa77,mode:99,action:'side job'},{offset:27,opcode:0xa74,mode:0,action:'resume check'},
 ]);
 const report=androidReplayReport(sites.map((site:object)=>({id:85,name:'CASINO2',webName:'CASINO2',...site})));
 expect(report).toContain('4 uses of `0A6F` in 1 mission block');
 expect(report).toContain('| 85 | CASINO2 | CASINO2 | 16 | 0A6F | 0 | save |');
});

test.each([[2,9080],[37,19168],[37,22870],[37,31894],[57,16032]])(
 'mission %i at +%i restores earned health through the normal player cap',(id,at)=>{
  const setPlayerHealth=vi.fn();
  const m=new ScmMission(file,{infoLabels:['TEST'],population:[]} as any,{setPlayerHealth,clearScriptSkip(){}} as any);
  const r=m.runtime;
  r.loadAndLaunchMission(id);
  const t=r.active[0].thread;
  t.writeInt({type:2,value:12},PLAYER_PED_HANDLE);
  const ip=t.base+at,op=decodeScmInstruction(r.scriptSpace,ip);
  expect(op.name).toBe('SET_CHAR_HEALTH');
  expect(op.parameters.map(p=>p.value)).toEqual([12,100]);
  r.scriptSpace.set([1,0,4,0],op.end);
  for(const [stat,expected] of [[569,100],[1000,176],[750,132]]){
   r.game.stats.set(STAT_MAX_HEALTH,stat);
   r.game.playerInfo.updateMaxHealth(stat);
   t.ip=ip;t.run(0,2);
   expect(setPlayerHealth).toHaveBeenLastCalledWith(expected);
   expect(t.ip).toBe(op.end+4);
  }
 });

test('CPRACE, SYN2 and ZERO2 use the six Android cruise speeds on direct and recorded orders',()=>{
 for(const [id,sites] of [[35,[[18023,35],[18115,35]]],[59,[[15994,30],[23164,42],[23585,42]]],[73,[[6079,10]]]] as const){
  const {task}=fixture(id);
  for(const [at,speed] of sites)expect(task(at)).toMatchObject({speed});
 }
});

test('HEIST3 changes driving style on the route and each leg without changing speed',()=>{
 const {task}=fixture(97);
 for(const at of [3639,3657,3690,3723,3756,4509,4527,4560,4593,4626,15999])
  expect(task(at)).toMatchObject({speed:20,drivingStyle:1});
});

test('CASINO9 snapshots the target and fires for 1500 ms without changing the original target or nearby locals',()=>{
 const point={x:1.25,y:123,z:4};
 const {t,give,run}=fixture(91,{pedPosition:handle=>{expect(handle).toBe(1);return point;}});
 t.writeInt({type:2,value:12},1);
 t.locals.setInt32(145*4,2,true);t.locals.setInt32(110*4,67,true);
 const before=new Uint8Array(t.locals.buffer).slice();
 run(8309);point.y=900;
 expect(give).toHaveBeenCalledWith(67,{kind:'shootAtCoord',time:1500,x:1.25,y:123,z:4},scmOpcode('TASK_SHOOT_AT_COORD'));
 expect(new Uint8Array(t.locals.buffer)).toEqual(before);
});

test('BCRASH1 reassigns the two surviving attackers when control returns',()=>{
 const {t,give,run}=fixture(39,{pedExists:h=>h!==0,pedIsDeadForScript:h=>h===62});
 t.writeInt({type:2,value:12},1);
 [61,62,0,64].forEach((h,i)=>t.locals.setInt32((291+i)*4,h,true));
 run(9265);
 expect(give.mock.calls.map(([h,task,op])=>[h,task.kind,task.target,op])).toEqual(
  [61,64].map(h=>[h,'killPedOnFoot',1,scmOpcode('TASK_KILL_CHAR_ON_FOOT')]));
 expect(t.readInt({type:2,value:27860})).toBe(4);
});

test('a pending BCRASH1 actor does not restart the earlier attackers on retry',()=>{
 const assigned:number[]=[];
 let pending=true;
 const {t,run}=fixture(39,{pedExists:h=>h!==0,pedIsDeadForScript:()=>false,givePedScriptedTask:h=>{
  if(h===62&&pending){pending=false;throw new ScmEntityPending('guard');}
  assigned.push(h);
 }});
 [61,62,63].forEach((h,i)=>t.locals.setInt32((291+i)*4,h,true));
 run(9265);
 expect(t.ip-t.base).toBe(9265);
 run(9265);
 expect(assigned).toEqual([61,62,63]);
});

test('BLOOD skips absent crews at creation, monitoring and cleanup and reserves the last attack for slot 14',()=>{
 const {t,run}=fixture(128);
 for(const at of [1684,3460,12413,12808]){
  t.locals.setInt32(93*4,12,true);
  if(at===1684){
   t.scriptSpace.set([1,0,4,0],t.base+13324);
  }
  run(at);expect(t.locals.getInt32(93*4,true)).toBe(14);
 }
 for(const at of [10262,10269,14198])for(const i of [12,13,14,15]){
  t.locals.setInt32(93*4,i,true);t.logical=0;run(at);expect(t.condition).toBe(false);
 }
 for(const i of [14,15]){
  t.locals.setInt32(93*4,i,true);t.logical=0;run(10604);expect(t.condition).toBe(i===14);
 }
});

test('a different build never inherits instruction offsets',()=>{
 const {start,end}=header.missions[35],copy=file.slice(start,end);
 expect(androidMissionOrders(35,copy)?.has(18023)).toBe(true);
 copy[0]^=1;
 expect(androidMissionOrders(35,copy)).toBeUndefined();
});

const passenger=(offset:number,actor:number,seat=1)=>({
 name:'TASK_ENTER_CAR_AS_PASSENGER',offset,opcode:1482,
 parameters:[{type:3,value:actor},{type:3,value:4},{type:4,value:-1},{type:4,value:seat}]
});

test('comparison resynchronizes across inserts and checks seat literals and repeated actor bindings',()=>{
 const web=[passenger(2,4),passenger(4,4,2)];
 const mobile=[passenger(10,6,0),passenger(12,6),passenger(14,7,2)];
 const {pairs,ambiguous,differences}=compareOrders(web,mobile);
 expect(pairs).toEqual([[web[0],mobile[1]],[web[1],mobile[2]]]);
 expect(differences).toEqual([expect.objectContaining({side:'apk',offset:10})]);
 expect(ambiguous).toEqual([{web:4,apk:14,name:web[1].name}]);
});

test('observations require the correct opcode, actor, target car and seat before interruption',()=>{
 const command={kind:'command',thread:'T',actor:22,opcode:1482,offset:5,ms:0};
 const entering={kind:'actor',ms:10,state:{actor:22,health:100,order:'enterCar',targetVehicle:10}};
 const boarded={kind:'actor',ms:20,state:{actor:22,health:100,vehicle:10,seat:1}};
 const outcomes=(...events:unknown[])=>observeOrders(events,'T',new Map([[5,passenger(15,4)]]));
 expect(outcomes(command,entering,boarded)[0]).toMatchObject({outcome:'observed',observedMs:20});
 expect(outcomes(command,entering,{...boarded,state:{...boarded.state,vehicle:11}})[0].outcome).toBe('seat differs');
 expect(outcomes(command,entering,{...boarded,state:{...boarded.state,seat:0}})[0].outcome).toBe('seat differs');
 expect(outcomes(command,entering,{...command,thread:'OTHER'},boarded)[0].outcome).toBe('replaced');
 expect(outcomes(command,entering,{kind:'removed',actor:22},boarded)[0].outcome).toBe('removed');
 expect(outcomes({...command,opcode:999},boarded)).toEqual([]);
 expect(outcomes(boarded,command,boarded)).toEqual([]);
 const reenter={...command,entry:{vehicle:10,fromVehicle:10,fromSeat:2}};
 const kept={...boarded,state:{...boarded.state,seat:2}};
 expect(outcomes(reenter,kept)[0]).toMatchObject({expected:{seat:1},priorSeat:2,boarded:10,seat:2,outcome:'observed'});
 expect(outcomes(reenter,boarded)[0].outcome).toBe('seat differs');
 const warp={kind:'passengerWarp',actor:22,vehicle:10,requested:-1,reserved:2,offset:15,thread:'T',ms:12};
 expect(outcomes(command,entering,warp,kept)[0]).toMatchObject({expected:{seat:1},outcome:'replaced',warp:{requested:-1,reserved:2}});
 expect(outcomes(command,entering,{...warp,actor:23},kept)[0].outcome).toBe('seat differs');
 expect(outcomes(command,entering,kept,warp)[0].outcome).toBe('seat differs');
 expect(outcomes(reenter,{...kept,state:{...kept.state,vehicle:11}})[0].outcome).toBe('seat differs');
 const transfer={...command,entry:{vehicle:10,fromVehicle:11,fromSeat:2}};
 expect(outcomes(transfer,kept)[0].outcome).toBe('seat differs');
 const leaving={...kept,state:{...kept.state,vehicle:11}};
 expect(outcomes(transfer,leaving)[0].outcome).toBe('window ended');
 expect(outcomes(transfer,leaving,boarded)[0].outcome).toBe('observed');
});

test('additional Android actor settings use the intended web actor and do not consume the next command',()=>{
 for(const [id,sites] of [
  [17,[[298,394,200],[443,401,200],[595,408,200]]],
  [27,[[6248,34,10]]],
  [77,[[2582,81,true],[17547,81,true]]],
  [88,[[5373,71,'drownsInWater',true],[5460,72,'drownsInWater',true]]]
 ] as const){
  const apply=vi.fn();
  const {t}=fixture(id,{setPedHealth:apply,setPedAccuracy:apply,setPedNeverTargeted:apply,setPedSimpleFlag:apply});
  for(const [at,slot,...args] of sites){
   t.locals.setInt32(slot*4,slot+1000,true);
   const op=decodeScmInstruction(t.scriptSpace,t.base+at),original=structuredClone(op);
   t.missionOrders!.get(at)!(t,op);
   expect(apply).toHaveBeenLastCalledWith(slot+1000,...args);
   expect(op).toEqual(original);
  }
 }
});

test('both SMOKE3 train encounters set current and maximum health for every tier',()=>{
 const health=vi.fn(),max=vi.fn();
 const {run}=fixture(29,{setPedHealth:health,setPedMaxHealth:max});
 for(const start of [7579,8743]){
  for(let tier=0;tier<5;tier++)for(let j=0;j<6;j++)run(start+tier*66+j*8);
  const expected=[350,350,350,336,315,450,315,315,315,245,245,245,210,210,210];
  for(const fn of [health,max]){
   expect(fn.mock.calls.map(args=>args[1])).toEqual(expected);
   fn.mockClear();
  }
 }
});

test('DES3 skips two rope deployments and only waits for the two remaining actors',()=>{
 const {t,run}=fixture(77);
 t.locals.setInt32(112*4,3,true);
 run(20759);
 expect(t.locals.getInt32(112*4,true)).toBe(6);
 for(const [condition,to] of [[true,21429],[false,21466]] as const){
  t.condition=condition;t.ip=t.base+21376;
  t.scriptSpace.set([1,0,4,0],t.base+to);
  t.run(0,2);
  expect(t.ip-t.base).toBe(to+4);
 }
});

test('race cruise resets, casino health and shooting range accuracy match the mobile settings',()=>{
 for(const [id,sites] of [
  [35,[[1261,42],[14283,15],[14332,42],[14349,42],[14442,35]]],
  [84,[[258,600]]],[92,[[7096,500],[12713,50]]],
  [113,[[3278,85],[5170,75],[5193,75],[11596,80],[12641,80]]]
 ] as const){
  const apply=vi.fn();
  const {run}=fixture(id,{setPedHealth:apply,setVehicleCruiseSpeed:apply,setPedAccuracy:apply});
  for(const [at,value] of sites){run(at);expect(apply.mock.calls.at(-1)?.[1]).toBe(value);}
 }
});

test('a different target is flagged only for a sampled matching combat order against the player',()=>{
 const site={name:'TASK_KILL_CHAR_ON_FOOT',offset:80,opcode:1506,parameters:[{type:3,value:4},{type:2,value:12}]};
 const order={kind:'command',thread:'T',actor:5,opcode:1506,offset:7,ms:0};
 const outcome=(target:number,task:number)=>observeOrders([order,{kind:'actor',ms:5,
  state:{actor:5,health:100,order:'killPed',task,target}}],'T',new Map([[7,site]]))[0]?.outcome;
 expect(outcome(1,1506)).toBe('observed');
 expect(outcome(6,1506)).toBe('target differs');
 expect(outcome(6,1000)).toBe('window ended');
 site.parameters[1].value=20;
 expect(outcome(6,1506)).toBeUndefined();
});

test('a parking sequence needs matching script variables and a sampled exit',()=>{
 const ref={type:3,value:86};
 const cmd=(name:string,offset:number,...parameters:unknown[])=>({name,offset,parameters,opcode:1560});
 const record=[cmd('OPEN_SEQUENCE_TASK',10,ref),cmd('TASK_CAR_DRIVE_TO_COORD',20,{value:-1}),
  cmd('TASK_LEAVE_CAR',30,{value:-1}),cmd('CLOSE_SEQUENCE_TASK',40,ref)];
 const perform=cmd('PERFORM_SEQUENCE_TASK',50,{type:3,value:93},ref);
 const site=orders([...record,perform]).at(-1);
 const actor={actor:1025,health:100};
 const events=[{kind:'actor',state:{...actor,vehicle:1024}},
  {kind:'command',actor:1025,thread:'SCRASH3',offset:50,opcode:1560,tasks:['carDriveToCoord','leaveCar']}];
 const sites=new Map([[50,site]]);
 expect(observeOrders(events,'SCRASH3',sites)[0].outcome).toBe('window ended');
 expect(observeOrders([...events,{kind:'actor',ms:4000,state:actor}],'SCRASH3',sites)[0])
  .toMatchObject({observedMs:4000,expected:{exit:1024,sequenceSite:30},outcome:'observed'});
 expect(orders([...record,cmd('PERFORM_SEQUENCE_TASK',50,{}, {type:3,value:87})]).at(-1).sequenceExit).toBeUndefined();
 expect(orders([...record,cmd('WAIT',45),perform]).at(-1).sequenceExit).toBeUndefined();
});

test('retry report keeps the baseline cohort and distinguishes passes from interrupted runs',()=>{
 const run={file:'first/1.json',issues:[],observations:[],npcMapped:2,npcCommands:2};
 const retry={...run,file:'retry/1.json',stalled:true,observations:[
  {actor:12,ms:3100,name:'TASK_LEAVE_CAR',web:123,apk:124,outcome:'replaced'}
 ]};
 const win={...retry,observations:[],file:'retry-2/1.json',passed:true,aligned:true,pass:'WIN'};
 const report=retryProgress({blocks:[
  {id:1,name:'FIRST',passKeys:['WIN'],runs:[run,retry,win]},
  {id:2,name:'MISSED',passKeys:['WIN'],runs:[run]},
  {id:3,name:'ALREADY',passKeys:['WIN'],runs:[{...run,passed:true},retry]}
 ]},'retry');
 expect(report).toContain('1 of 2 previously unfinished blocks');
 expect(report).toContain('4 of 4 named-thread NPC commands');
 expect(report).toContain('WIN (checked)');
 expect(report).not.toContain('ALREADY');
 expect(report).toContain('[FIRST](retry/1.json) | 3100 | 12 | TASK_LEAVE_CAR | 123 | 124 | replaced');
 expect(report).not.toContain('[FIRST](retry-2/1.json) | 3100');
});

test('after the final pass, the remaining report keeps incomplete references separate from missing passes',()=>{
 const run={file:'retry/1.json',passed:true,aligned:false,apkAlignment:{unseen:['alt'],refs:{dynamic:['REGISTER_MISSION_PASSED']}}};
 const blocks=[
  {id:1,name:'RACE',passKeys:['WIN'],runs:[run]},
  {id:2,name:'DONE',passKeys:['WIN'],runs:[run,{...run,aligned:true}]},
  {id:3,name:'SIDE',passKeys:[],runs:[]}
 ];
 const report=remainingMissions({totals:{unfinished:[]},blocks});
 expect(report).toContain('All 2 blocks with a fixed pass key have a recorded pass');
 expect(report).toContain('checks outstanding (1)');
 expect(report).toContain('[RACE](retry/1.json) | alt | 1');
 expect(report).not.toMatch(/awaiting a pass|DONE|SIDE/);
});

test('stopping a browser scenario at the driver change leaves the mission open without claiming a timeout',()=>{
 const run={file:'retry/112.json',scenario:true,ended:false,issues:[],observations:[],npcMapped:1,npcCommands:1};
 const blocks=[{id:112,name:'FINALEC',passKeys:['WIN'],runs:[run]}];
 const totals={unfinished:[112]};
 expect(remainingMissions({totals,blocks})).toContain('## Partial scenario (1)');
 blocks[0].runs.push({...run,file:'sweep/112.json',scenario:false});
 expect(remainingMissions({totals,blocks})).toContain('[FINALEC](sweep/112.json)');
 const report=retryProgress({blocks},'retry');
 expect(report).toContain('[FINALEC](retry/112.json) | Partial scenario');
 expect(report).not.toContain('Time limit');
});

test('alternate scene evidence stays separate from the pass and ignores faulty replays',()=>{
 const run={file:'first/1.json',issues:[],observations:[],npcMapped:0,npcCommands:0};
 const passed={...run,file:'retry/1.json',passed:true,aligned:false,pass:'WIN',apkAlignment:{unseen:['alt','other']}};
 const alt={...run,file:'retry-alt/1.json',completedScenes:['alt']};
 const faulty={...run,file:'retry-bad/1.json',completedScenes:['other'],issues:['invalid recording']};
 const report=retryProgress({blocks:[{id:1,name:'FIRST',passKeys:['WIN'],runs:[run,passed,alt,faulty]}]},'retry');
 expect(report).toContain('WIN (review)');
 expect(report).toContain('passed without playing `alt`.');
 expect(report).toContain('(retry-alt/1.json) that ended without a pass');
 expect(report).toContain('passed without playing `other`. Playback still needs verification.');
 expect(report).not.toContain('(retry-bad/1.json)');
});

test('a separate early exit or second win documents a scene without changing the passing recording',()=>{
 const run={file:'first/48.json',ended:true,passed:true,aligned:false,issues:[],apkAlignment:{unseen:['second','alt','lost','invalid']}};
 const runs=[run,
  {...run,file:'second/48.json',completedScenes:['second']},
  {...run,file:'early/48.json',passed:false,completedScenes:['alt']},
  {...run,file:'lost/48.json',ended:false,passed:false,completedScenes:['lost']},
  {...run,file:'invalid/48.json',issues:['invalid recording'],completedScenes:['invalid']}];
 const report=remainingMissions({totals:{unfinished:[]},blocks:[{id:48,name:'TEST',passKeys:['WIN'],runs}]});
 expect(report).toContain('[TEST](first/48.json) | second, alt, lost, invalid');
 expect(report).toContain('[second](second/48.json) (pass), [alt](early/48.json) (no pass)');
 expect(report).not.toMatch(/lost\/48|invalid\/48/);
 expect(run.aligned).toBe(false);
});

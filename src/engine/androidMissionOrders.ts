// Differences in assets/data/script/mainv1.scm (Android 2.11.311). Offsets
// refer to the shipped web block. Never change archive bytes or saved IPs.
import {decodeScmInstruction,decodeScmInstructions,type ScmInstruction,type ScmParameter} from '../assets/scm';
import type {ScmThread} from './ScmThread';
import type {ScmRuntime} from './ScmRuntime';
import {requireScmWorldAdapter as world,SCM_GAME_COMMANDS} from './ScmGameCommands';
import {STAT_MAX_HEALTH} from './ScmGameState';
import {TIMER_DECREASE} from './ScmOnscreenTimer';
import {BUTTON} from './ScmPads';
import {GymCircle} from '../input/GymCircle';
import {scmOpcode} from './scmOpcodes';

// Only the literal substitutions can run offline without game state.
type Adjustment=((thread:ScmThread,op:ScmInstruction)=>void)&{applyLiteral?:(op:ScmInstruction)=>void};
export type MissionOrderRules=ReadonlyMap<number,Adjustment>;

// Only enable relative offsets for the exact source block they were compared
// against. This is the same FNV-1a fingerprint used for the save layout.
const fingerprints=new Map([
 [2,605088348],[17,695818304],[27,1486268816],[29,66724934],
 [35,3668635553],[37,160741538],[39,1920043739],[57,289747072],[59,1118325555],[73,3888883815],
 [77,3024653884],[84,1541361324],[88,2126791197],
 [91,227493157],[92,1172417057],[97,36374605],[113,3855014807],[127,3227412983],[128,1857047247]
]);

const touchFingerprints=new Map([
 [8,4033794563],[11,601572919],[15,4270780613],[18,367503023],[19,2990547164],[20,1133871053],[22,2183753496],[24,2176424862],[26,1304264308],
 [30,1292958570],[42,735529435],[46,431450034],[50,445992139],[51,4229748021],[54,3382797051],
 [67,3940185833],[69,2637293877],
 [71,267086188],[72,1692535997],[74,784192230],[79,1182635220],[83,406663187],[86,3728804385],[89,3455721928],
 [95,462338663],[99,3152048766],[100,1799003219],[101,2615967010],[103,340270204],[104,3339885904],[112,4026314660],[118,3096637395],[120,1718407992],
 [121,1582349971],[122,1992403539],[123,3198738449],[124,3443513559],[125,1530288699],[126,3995867285],
 [129,2965774416],[131,548913537],[132,929148387],[133,2464303366]
]);

function fingerprint(block:Uint8Array){
 let hash=2166136261;
 for(const byte of block)hash=Math.imul(hash^byte,16777619);
 return hash>>>0;
}

// Android 0A77 2. Key by byte length to avoid hashing unrelated streams.
// The offsets precede the first web instructions after each checkpoint.
const oddJobEntry=new Map<number,readonly [hash:number,...sites:number[]]>([
 [18246,[2245267764,1822]], // ROULETE
 [787,[4023069665,277]], // ARCADE
 [21691,[419604578,1712]], // BBALL
 [35122,[3203663071,1297]], // VIDPOK
 [34802,[4260548947,1701]], // BLACKJ
 [16507,[3945110149,1802]], // WOF
 [2196,[89892253,1466]], // POOL
 [12663,[3042309659,2679,2860]], // AMUNAT
]);
function checkpoint(t:ScmThread){t.host?.saveOddJob?.(2,t.name);}

// Android 0A6F 1 in mission blocks. Usually SCRIPT_NAME has already armed
// the wrapper. Where a jump skips the save but joins at the next instruction,
// use the preceding assignment on that branch, before the merge. 0A6F 99
// leaves the state alone. The four MAIN sites precede the 0417 reset.
const missionCheckpoints=new Map<number,readonly [hash:number,...sites:number[]]>([
 [11,[601572919,11483]], [12,[2496077974,6714]], [14,[3754398094,3636]],
 [16,[2609233707,4679]], [17,[695818304,23183]], [20,[1133871053,13799]],
 [27,[1486268816,3591,5508]], [36,[3592326221,3161]], [38,[1680905353,2991]],
 [39,[1920043739,5159]], [46,[431450034,4511]], [52,[3890080114,7338]],
 [55,[1780126907,1313]], [58,[3926347145,7748]], [59,[1118325555,9185]],
 [60,[3806803171,3198]], [61,[1255976490,5222,9211]], [70,[1881247286,2825]],
 [71,[267086188,11,24493]], [80,[3994977995,13153,21795]], [85,[2864518292,8506]],
 [91,[227493157,861]], [96,[3265523727,7795,18983]], [98,[2775277858,2547,11410]],
 [102,[763012129,26743]], [106,[533342051,4460,10132]], [107,[244895283,1533]],
 [110,[1709373539,5526,8620,21856]], [111,[75507099,2580]],
]);
// Android 0A77 inside a running mission disarms the wrapper. LOWR takes
// this branch only for stage 99, whose GOSUB resets the stage before RETURN.
const missionSideJobs=new Map<number,readonly [hash:number,...sites:number[]]>([
 [9,[3509687314,9446]], [119,[2739190638,11,37729]], [120,[1718407992,11,11915]]
]);

// Each dealer draws its limit on first activation. The first table can
// change when streaming starts beside CJ instead of at the casino door.
const casinoLimits=new Map([
 ['ROULETE',{site:1822,ready:730,slot:17,unit:2}],
 ['BLACKJ',{site:1701,ready:862,slot:29,unit:100}],
 ['WOF',{site:1802,ready:15865,slot:19,unit:100}],
]);
export interface SavedDealer {key:string;script:string;limit:number}
export function captureDealer(t:ScmThread,key:string):SavedDealer|undefined{
 const config=casinoLimits.get(t.name);
 if(!config||!t.missionOrders?.has(config.site))return;
 return {key,script:t.name,limit:t.locals.getInt32(config.slot*4,true)};
}
export function restoreDealer(t:ScmThread,{script,limit}:SavedDealer){
 const config=casinoLimits.get(script),orders=t.missionOrders;
 if(!config||!orders?.has(config.site))return;
 const tier=[1,10,100,1000,10000].indexOf(limit/config.unit);
 if(tier<0)return;
 // The script's own initialization, dealer and wagering
 // checks still run. Replace just the roll and its paired chip value once.
 const rules=new Map(orders);
 rules.set(config.ready,thread=>{
  thread.missionOrders=orders;
  if(thread.name!==script)return;
  thread.locals.setInt32(config.slot*4,limit,true);
  if(script==='ROULETE')thread.locals.setInt32(19*4,-340-tier,true);
  if(script==='BLACKJ')thread.locals.setInt32(30*4,limit/100,true);
 });
 t.missionOrders=rules;
}

/** The web snapshot cannot resume streamed game controls or a live
 * preview. Keep the activity checkpoint until that interaction ends. */
export function canSuspendActivity(runtime:ScmRuntime){
 const game=runtime.game;
 if(game.pads.playerSafe[0]||game.cutscene.running||game.menus.numInUse||
    game.playerInfo.controlsCrane||runtime.hasNamedThread('POOL2'))return false;
 // CAMERA +2761..2778 hands the camera to a group member. The omitted
 // stream holds CJ’s film count in local 10 until +3017, +3200 or +3349.
 for(const {thread:t} of runtime.active){
  if(!t.isExternal||t.name!=='CAMERA'||t.scriptSpace.length!==3748)continue;
  const phase=t.locals.getInt32(2*4,true);
  if(phase>=5&&phase<=7&&fingerprint(t.scriptSpace)===1460360967)return false;
 }
 if(!game.miniGameInProgress)return true;
 // JFUD restores phase 2 and control at +11519/+11547. Its minigame
 // flag remains set until shop exit (+10120), even after a paid meal.
 const owner=game.miniGameOwner as ScmThread|undefined;
 return !!owner&&owner.name==='JFUD'&&runtime.hasThread(owner)&&owner.isExternal&&
  owner.scriptSpace.length===13002&&fingerprint(owner.scriptSpace)===3904580189&&
  owner.readInt({type:2,value:40184})===2;
}

// A cold load can place CJ inside BAR1's automatic start marker.
const resumedDance=new WeakSet<ScmRuntime['game']>();

/** The web checkpoint omits external threads. Release their script-owned
 * locks on restore so the original brains and interior launcher can restart.
 * These mirror the resets after Android 0A74 in BBALL, POOL and INTMAN. */
export function restoreOddJobScripts(runtime:ScmRuntime,script:string,oddJob:1|2|false=2,area?:number){
 if(oddJob)runtime.restoreOddJob(oddJob);
 const space=runtime.scriptSpace;
 if(fingerprint(space.subarray(154849,157985))!==4020844445)return;
 const g=new DataView(space.buffer,space.byteOffset,space.byteLength);
 // Automatic snapshots can catch an occupied room after its
 // external brains have started or before its exit cleanup has run.
 const scene=script==='ENEX'||script==='SUSPEND'||script==='TRAIN';
 // TRAINS +768 normally retires the trip phase. Its external thread
 // is absent on load, so a resumed coach must wait for fresh movement.
 if(scene)g.setInt32(38092,0,true);
 // BBALL claims the ball at +742, before the player picks it up.
 if(scene||script==='BBALL')g.setInt32(7712,0,true);
 // POOL sets this at +47 as soon as its brain starts, even if CJ is
 // still inside the return marker. Reclaim it before the +15 test.
 if(scene||script==='POOL')g.setInt32(37848,0,true);
 // DANCE sets bit 31 just before 09BD. Its omitted thread cannot
 // execute +16952 to release that bit on exit.
 if(script==='DANCE')g.setUint32(21180,g.getUint32(21180,true)&0x7fffffff,true);
 // Some tables claim their lock before 09BD. A former object handle
 // cannot identify a newly streamed table on a cold load.
 if(scene||script==='VIDPOK')g.setInt32(35468,0,true);
 if(scene||script==='BLACKJ')g.setInt32(36868,0,true);
 if(scene||script==='WOF')g.setInt32(37760,0,true);
 // All table brains leave together. Their normal termination decrements
 // these counts (ROULETE +7719, BLACKJ +2517, WOF +2495). A stale count
 // makes even the first dealer roll a random limit above CJ's skill.
 if(scene||['BLACKJ','WOF','ROULETE','VIDPOK','BANDIT'].includes(script)){
  for(const at of [6092,36828,37800])g.setInt32(at,0,true);
 }
 // The food clerk is an external actor. A door save can catch the
 // shop still staffed on street exit, before JFUD +9993 and +10063.
 if(scene||script==='JFUD'&&g.getInt32(40184,true)===3){
  g.setInt32(40132,0,true);
  g.setInt32(40184,0,true);
 }
 // INTMAN waits in phase 1 until CJ leaves. If the area changed, let
 // 157852 finish cleanup. The door can precede the next INTMAN tick,
 // so both globals may still refer to the room CJ just left.
 const launched=g.getInt32(5004,true);
 if(!launched||g.getInt32(5000,true)!==launched)return;
 if(scene?area!==launched:!['OTB_MSC','BAR','DANCE','BANDIT','ROULETE','ARCADE','VIDPOK','BLACKJ','WOF','POOL','AMUNAT','TATTO','BARB','WARROBE','CLOTH','JFUD'].includes(script))return;
 for(const {thread} of runtime.active){
  if(thread.name!=='INTMAN'||thread.isExternal||thread.locals.getInt32(0,true)!==1)continue;
  if(script==='BAR'||script==='DANCE')resumedDance.add(runtime.game);
  thread.locals.setInt32(0,0,true);
 }
}

/** Keep the streamed file's own labels and address globals through web MAIN. */
export function androidStreamedOrders(bytes:Uint8Array,touch=false):MissionOrderRules|undefined{
 // GYMBIKE +2733/+2786 and GYMTREAD +2257 sample widget 164. Both
 // use its value before clamping power. Keep the web Sprint keys live.
 const bike=touch&&bytes.length===6341&&fingerprint(bytes)===867067153;
 if(bike||touch&&bytes.length===5909&&fingerprint(bytes)===800254284){
  const circle=new GymCircle(bike?'bike':'treadmill');
  const rules=new Map<number,Adjustment>();
  rules.set(bike?2569:2157,()=>circle.reset());
  rules.set(bike?2816:2259,t=>{
   if(!t.host?.game)return;
   t.host.game.pads.gymCircle=circle;
   const level=t.readInt({type:2,value:bike?34872:35000});
   const {power,released}=circle.step(level,(t.timeStep??0)/50);
   const meter={type:3 as const,value:bike?14:17};
   let current=t.readFloat(meter);
   if(bike&&released&&!t.readInt({type:3,value:22}))current+=t.readFloat({type:3,value:16});
   t.writeFloat(meter,current+(bike?power:power*2));
  });
  if(!bike){
   // Android +2137 starts the treadmill empty. At +3354 the runner
   // cannot fall until the first positive power tick (web g7344).
   rules.set(2147,(_,i)=>{i.parameters[1].value=0;});
   rules.set(3303,(t,i)=>{if(!t.readInt({type:2,value:7344}))i.parameters[0].value=-1;});
  }
  return rules;
 }
 // Ryder's tutorial allowances. Keep the original progress checks, cash
 // snapshot and branch targets. Android compares and grants the same sum
 // at BARB +3134/+3149 and JFUD +1751/+1765, independent of item prices.
 const aid=bytes.length===9366&&fingerprint(bytes)===19724608?150:
  bytes.length===13002&&fingerprint(bytes)===3904580189?10:0;
 if(aid){
  const compare=aid===150?2882:1730;
  return new Map<number,Adjustment>([
   [compare,(_,i)=>{if(i.name==='IS_NUMBER_GREATER_THAN_INT_VAR')i.parameters[0].value=aid;}],
   [compare+14,(_,i)=>{if(i.name==='ADD_SCORE')i.parameters[1].value=aid;}],
  ]);
 }
 // OTB_MSC +275 requests mode 1 after CAN_PLAYER_START_MISSION.
 // The APK waits 1234 ms at +279 before disabling control. Keep the
 // original web command for the first tick after the wait.
 if(bytes.length===663&&fingerprint(bytes)===25083609){
  let waiting=false;
  return new Map<number,Adjustment>([[277,(t,i)=>{
   if(waiting){waiting=false;return;}
   t.host?.saveOddJob?.(1,t.name);
   waiting=true;
   i.name='WAIT';i.opcode=1;i.parameters=[{type:5,value:1234}];i.end=i.offset;
  }]]);
 }
 // On the first BAR initialization after resuming a dance, wait for
 // the player to leave the floor. The normal exit check at +1520 then
 // releases local 2. Suppress scoring a round that did not finish.
 if(bytes.length===2367&&fingerprint(bytes)===3816731450)return new Map<number,Adjustment>([[113,t=>{
  if(!t.host?.game||!resumedDance.delete(t.host.game))return;
  t.locals.setInt32(2*4,1,true);
  t.locals.setInt32(16*4,1,true);
 }],[1106,t=>t.host?.saveOddJob?.(1,t.name)]]);
 const job=oddJobEntry.get(bytes.length);
 if(job&&fingerprint(bytes)===job[0])return new Map(job.slice(1).map(ip=>[ip,checkpoint]));
 // Android offers widget 69 inside the entry marker. Reserve the shared
 // vehicle button only when the script actually asks, after its on-foot,
 // proximity and mission checks. Exit stays available while in the cab.
 const offerEntry:Adjustment=t=>{if(t.host?.game)t.host.game.pads.craneEntry=true;};
 // 0A77 2 runs on acceptance, before the phase change. CRANE1's second
 // copy at Android +2502 is unreachable after TERMINATE_THIS_SCRIPT.
 if(bytes.length===3078&&fingerprint(bytes)===3419786705)return new Map<number,Adjustment>([[577,offerEntry],[590,checkpoint]]);
 if(bytes.length===5754&&fingerprint(bytes)===3000650300)return new Map<number,Adjustment>([[509,offerEntry],[522,checkpoint]]);
 if(bytes.length!==1773||fingerprint(bytes)!==4104715891)return;
 const rules=new Map<number,Adjustment>([[386,offerEntry],[399,checkpoint]]);
 // 550 checks the dock crane (Android g16456), even at the quarry.
 rules.set(542,(_,i)=>{i.parameters[0]={type:2,value:10908};});
 // Fall through the second conditional (IS_PLAYER_PLAYING) to 578,
 // ATTACH_CHAR_TO_OBJECT at the quarry base (Android g16508).
 const cj={type:2,value:12},base={type:2,value:10960};
 rules.set(563,(t,i)=>{
  if(t.condition)world(t,i,'attachPedToObject')(t.readInt(cj),t.readInt(base),{x:0,y:0,z:2},0,2*Math.PI,0);
 });
 // 1503 DETACH_CHAR_FROM_CAR precedes the unfreeze even on a skipped mount.
 rules.set(1449,(t,i)=>world(t,i,'detachPedFromCar')(t.readInt(cj)));
 // Android +1590 follows the successful exit's local 3 reset. Both
 // failed exit tests also jump to the next web instruction at +1531.
 rules.set(1531,t=>{if(t.locals.getInt32(3*4,true)===0)checkpoint(t);});
 return rules;
}

// Android R3 reads widget 70 at the start and release checks. Let the
// original script decide eligibility (vehicle, unlocks and mission flags).
function offerStart(t:ScmThread){if(t.host?.game)t.host.game.pads.sideMission='start';}
// Both mobile schools compare consecutive float32 speed vectors. Suppress
// the small residual motion of a parked vehicle in the physics solver.
function schoolVelocityChanged(t:ScmThread,i:ScmInstruction,handle:number,first:number){
 const v=world(t,i,'getCarSpeedVector')(handle);
 const stopped=Math.hypot(v.x,v.y,v.z)<.01;
 let changed=false;
 for(const [n,value] of [v.x,v.y,v.z].entries()){
  const at=(first+n)*4,current=stopped?0:Math.fround(value);
  if(t.locals.getFloat32(at,true)!==current)changed=true;
  t.locals.setFloat32(at,current,true);
 }
 return changed;
}

function offerCancel(t:ScmThread){if(t.host?.game)t.host.game.pads.sideMission='cancel';}
/** Touch-only changes to threads in MAIN. The entry can also be a saved instruction pointer. */
export function androidMainOrders(space:Uint8Array,entry:number):MissionOrderRules|undefined{
 // Android MAIN +17 and +5731 suppress the initial body-stat notices,
 // then enable them again after INTRO releases the weather.
 if(entry>=55976&&entry<60023&&fingerprint(space.subarray(55976,60023))===4290890414){
  return new Map<number,Adjustment>([
   [55993,t=>{if(t.host?.game)t.host.game.showUpdateStats=false;}],
   [60016,t=>{if(t.host?.game)t.host.game.showUpdateStats=true;}],
  ]);
 }
 // IMPEXPM, Android MAIN +136081…+136263. The crane is idle during
 // delivery. The camera waits for both five seconds and widget 69's
 // release, then restores the crane before the fade.
 if(entry>=120447&&entry<135358&&fingerprint(space.subarray(120447,135358))===2171407566){
  return new Map<number,Adjustment>([
   [123945,(t,i)=>world(t,i,'enableCraneControls')(false,false,false)],
   [124001,(_,i)=>{i.parameters[0].value=1;}],
   [124013,t=>{if(t.host?.game)t.host.game.pads.exportConfirmation=true;}],
   [124111,(t,i)=>{
    world(t,i,'enableCraneControls')(true,true,true);
    if(t.host?.game)t.host.game.pads.exportConfirmation=false;
   }],
  ]);
 }
 // Android MOB_SF +195864 offers call 32 after passing Driving School.
 // Keep the existing school and one-shot checks, skipping only the
 // desktop prerequisite to have bought Verdant Meadows.
 if(entry>=183092&&entry<185154&&fingerprint(space.subarray(183092,185154))===3692582948){
  return new Map<number,Adjustment>([
   [183973,(_,i)=>{i.parameters[0].value=0;}],
   [183977,(_,i)=>{i.end=183991;}],
  ]);
 }
 // MOB_RAN +200682 on Android marks call 2 handled and falls through to
 // call 3 without starting a ring or consuming an answer. Keep both tests
 // above +188798 and let an already ringing call finish normally.
 if(entry>=188238&&entry<190512&&fingerprint(space.subarray(188238,190512))===2717164601){
  return new Map<number,Adjustment>([[188798,(_,i)=>{
   i.parameters[0].value=5468;i.parameters[1].value=1;i.end=188883;
  }]]);
 }
 return androidSideMissionLauncher(space,entry);
}
export function androidSideMissionLauncher(space:Uint8Array,entry:number):MissionOrderRules|undefined{
 // A restored thread can resume anywhere in R3, including its cooldown.
 const start=76381,end=80532;
 if(entry<start||entry>=end||fingerprint(space.subarray(start,end))!==1300485220)return;
 const rules=new Map<number,Adjustment>();
 for(const i of decodeScmInstructions(space,start,end)){
  if(i.name==='IS_BUTTON_PRESSED'&&i.parameters[1].value===BUTTON.rightShock)rules.set(i.offset,offerStart);
 }
 // Poll every frame. Only the temporary lockout loop sleeps for 10ms.
 rules.set(76392,(_,i)=>{i.parameters[0].value=0;});
 rules.set(80491,(_,i)=>{i.parameters[0].value=10;});
 return rules;
}

// Widget 72 replaces the positive cancel checks only. BCOUR reads R3
// directly. QUARRY's timed replay polls its cancel widget on both
// press and release. Keep it on screen while the finger is held.
const cancelChecks=new Map([
 [118,[1565,1681]],[121,[964]],[122,[8305,11151]],[123,[6132,8500]],[124,[19074]],[125,[7980]],[126,[2128]],[127,[4132]],[131,[2923]]
]);

// Cross queries whose Android 08D0 branch skips a scripted scene.
// SYND4 +8834 has identical outcomes. CASINO1's later checks are driving inputs.
const sceneSkipChecks=new Map([
 [50,[5306,8081]], // DECON
 [54,[1653,1733]], // FARLIE4
 [59,[3936,8401,13841,17383,19078,28436]], // SYN2
 [61,[2829,2956,3083,3151,3322,6585,13583,13651]], // SYND4
 [67,[2841]], // STEAL1
 [69,[4599,4644,7323,9875,10370,12586,12899]], // STEAL4, including the release check at 4644
 [74,[9024]], // ZERO4
 [84,[3381]], // CASINO1
 [85,[5056,5206,5304,5484,5612,6938,7066,7148,7230,7358,7469,7591,7702,7824,
      9325,9463,15049,15295,15363,19878,20124,20192]], // CASINO2
 [95,[4051,4143,6282,6371,6500,6629,6713,11360,11744,11858,11919,12033,12147,
      12208,12322,12436,12497,12725,12786]], // DOC2
 [96,[2972,3014,3056,3098,3115]], // HEIST1
 [97,[4361,15269,15554]], // HEIST3
 [101,[5552,5718,5832,5946,6060,6227,8994,9275,9377,9462,9576,9845,9959,10073,
       13879,14067,14644,14758,14872,15181,15242,15307,15571,15770,15884,
       34033,34147,34488,34629,34814,48660,48774,49051,49176,49317,49488]], // HEIST9
 [104,[3290,3425,6043,6218,6393,6511,6674]], // MANSIO3
 [107,[4431,4604,4718,4909,5153,5259]], // GROVE2
]);
function pollSceneSkip(_t:ScmThread,i:ScmInstruction){
 if((i.opcode&0x7fff)!==0xe1||i.parameters[0].value!==0||i.parameters[1].value!==BUTTON.cross)return;
 // Retain the original instruction end and use the ordinary Skip handler,
 // including compound IF guards and the touch button visibility check.
 i.name='IS_SKIP_CUTSCENE_BUTTON_PRESSED';i.opcode=(i.opcode&0x8000)|scmOpcode(i.name);i.parameters=[];
}

export function androidMissionOrders(id:number,block:Uint8Array,touch=false):MissionOrderRules|undefined{
 const saves=missionCheckpoints.get(id),sideJobs=missionSideJobs.get(id);
 const expected=saves?.[0]??sideJobs?.[0]??fingerprints.get(id)??(touch?touchFingerprints.get(id):undefined);
 if(expected===undefined||fingerprint(block)!==expected)return;
 const rules=new Map<number,Adjustment>();
 if(saves)for(const at of saves.slice(1))rules.set(at,t=>t.missionAutosave?.checkpoint(1));
 if(sideJobs)for(const at of sideJobs.slice(1))rules.set(at,t=>t.missionAutosave?.sideJob(id===9?1:2));
 if(touch){
  for(const at of cancelChecks.get(id)??[])rules.set(at,offerCancel);
  for(const at of sceneSkipChecks.get(id)??[])rules.set(at,pollSceneSkip);
 }
 function literal(name:string,offsets:number[],index:number|number[],value:number,when?:(t:ScmThread)=>boolean){
  const indices=typeof index==='number'?[index]:index;
  const applyLiteral=(i:ScmInstruction)=>{
   if(i.name===name)for(const k of indices)i.parameters[k].value=value;
  };
  const adjust:Adjustment=(t,i)=>{if(!when||when(t))applyLiteral(i);};
  adjust.applyLiteral=applyLiteral;
  for(const offset of offsets)rules.set(offset,adjust);
 }
 // Use the same command handlers as ordinary script instructions. The
 // extra operation precedes the web instruction without consuming its bytes.
 function before(offset:number,anchor:string,name:string,target:number|ScmParameter,value?:number){
  const opcode=scmOpcode(name),handler=SCM_GAME_COMMANDS.get(opcode)!;
  rules.set(offset,(t,i)=>{
   if(i.name!==anchor)return;
   const parameters=[typeof target==='number'?{type:3,value:target}:target];
   if(value!==undefined)parameters.push({type:name==='SET_CAR_FORWARD_SPEED'?6:5,value});
   handler(t,parameters,{...i,name,opcode,parameters},0);
  });
 }
 // In the Android cancellation path, replace a taken branch's fallthrough
 // or the final jump with a single WAIT. Resume at the original web IP.
 function cancelDelay(at:number,anchor='GOTO_IF_FALSE',resume?:number){
  rules.set(at,(t,i)=>{
   if(i.name!==anchor||anchor==='GOTO_IF_FALSE'&&!t.condition)return;
   i.name='WAIT';i.opcode=1;i.parameters=[{type:4,value:100}];
   if(resume!==undefined)i.end=t.base+resume;
  });
 }
 // Mobile inserts a wait after an assignment, just before branches merge.
 // Preserve that write and yield only on the path that performs it.
 function waitAfterAssignment(at:number,ms:number){
  rules.set(at,(t,i)=>{
   if(i.name!=='SET_LVAR_INT')return;
   t.writeInt(i.parameters[0],t.readInt(i.parameters[1]));
   i.name='WAIT';i.opcode=1;i.parameters=[{type:5,value:ms}];
  });
 }
 if(id===127){
  // PIMP can start another fare before its six-second desktop cleanup.
  // Refill the open receipt in place instead of losing its handle.
  rules.set(29344,(t,i)=>{
   if(i.name!=='CREATE_MENU')return;
   const game=t.host?.game;
   if(t.locals.getInt32(34*4,true)===1&&game?.menus.menus[t.locals.getInt32(529*4,true)]?.title==='PIMP_70')i.opcode=0;
   if(touch){
    game?.onscreenTimer.clearClock(32984);
    t.locals.setInt32(32*4,0,true);
   }
  });
  if(touch){
   // Android +30173..30397 shows widget 178 for five seconds before
   // paying. Leave the original cleanup armed if death interrupts it.
   rules.set(29615,(t,i)=>{
    if(i.name!=='CSET_LVAR_FLOAT_TO_LVAR_INT')return;
    if(t.locals.getInt32(32*4,true)<5000){
     i.name='WAIT';i.opcode=1;i.parameters=[{type:4,value:0}];i.end=i.offset;
     return;
    }
    t.host?.game?.menus.switchOff(t.locals.getInt32(529*4,true));
    t.locals.setInt32(34*4,0,true);
   });
   rules.set(29735,(t,i)=>{if(i.name==='IF'){i.opcode=0;i.end=t.base+29809;}});
  }
 }
 // Mobile mission settings. Keep the desktop challenges on
 // their original thresholds, even if the player changes input mid-mission.
 if(touch)switch(id){
  case 8:{ // POOL2
   // Android +270 accumulates l192 continuously. The web script clears
   // l183 on every unpressed frame for the keyboard and pad hold instead.
   let elapsed=0;
   rules.set(196,(t,i)=>{
    if(i.name==='ADD_INT_LVAR_TO_INT_LVAR')elapsed=(elapsed+t.locals.getInt32(182*4,true))|0;
   });
   // Release widget 74 while placing or aiming (+7225, +8827, +12143).
   // Keep the original latch, exits and return from the shooting view.
   for(const at of [10284,11882,15168])rules.set(at,(t,i)=>{
    const pads=t.host?.game?.pads;
    if(!pads||i.name!=='IS_BUTTON_PRESSED'||t.readInt(i.parameters[0])!==0)return;
    pads.poolQuit=true;
    const released=pads.poolQuitReleased;pads.poolQuitReleased=false;
    if(!released||elapsed<=1000||t.locals.getInt32(127*4,true)!==0)return;
    t.locals.setInt32(183*4,elapsed,true);
    elapsed=0;
    t.updateCompareFlag(true,false);i.opcode=0;
   });
   break;
  }
  case 11:literal('SET_CAR_FORWARD_SPEED',[8144,12344],1,10);break;
  case 15:literal('SET_CAR_HEALTH',[5862],1,2700);break;
  case 17:literal('SET_CAR_HEALTH',[3242,13044],1,1800);break;
  case 18: // HOODS5 +3173..3199 starts Sweet with 110 health and rolls the initial delay once.
   literal('SET_VAR_INT',[3284],1,110);
   literal('GENERATE_RANDOM_INT_IN_RANGE',[3291],0,4500);
   rules.set(3310,(t,i)=>{if(i.name==='DISPLAY_ONSCREEN_COUNTER_WITH_STRING')i.end=t.base+3345;});
   break;
  case 19: // SWEET6 already cleared the stars just before awarding progress.
   rules.set(36094,(t,i)=>{if(i.name==='PLAYER_MADE_PROGRESS')i.end=t.base+36103;});
   break;
  case 20:literal('SET_VAR_INT',[1282],1,270000);break;
  case 22: // CRASH1 +16577, +20895 and +20973. The empty placeholder and direct weapon grant stay unchanged.
   literal('CREATE_PICKUP_WITH_AMMO',[16494,20812,20890],2,25);break;
  case 24: // Home Invasion clears the pursuit on arrival at the house.
   before(8370,'SET_POLICE_IGNORE_PLAYER','CLEAR_WANTED_LEVEL',{type:2,value:8});
   // GUNS118 and the Enter check are absent on Android. The delivery
   // branch follows the existing position, truck and passenger checks.
   rules.set(26192,(_,i)=>{if(i.name==='PRINT_HELP_FOREVER')i.opcode=0;});
   rules.set(26241,(t,i)=>{
    if(i.name==='IS_CHAR_HOLDING_OBJECT')world(t,i,'tryLiftStealableObject')(t.readInt(i.parameters[1]));
   });
   rules.set(26816,(t,i)=>{
    if(i.name!=='IF')return;
    world(t,i,'loadCarriedObject')();
    i.opcode=0;i.end=t.base+26833;
   });
   literal('IS_INT_LVAR_GREATER_THAN_NUMBER',[27824],1,500);
   break;
  case 125:
   // Wait for BURGJB's own on-foot proximity test, so the script
   // registers BURG23 before replacing it with the delivery objective.
   for(const offset of [5924,7512])rules.set(offset,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&t.condition)world(t,i,'tryLiftStealableObject')(t.readInt({type:3,value:49}));
   });
   rules.set(6308,(t,i)=>{if(i.name==='IS_BUTTON_PRESSED'&&t.host?.game)t.host.game.pads.loadLoot=true;});
   // Android +7970 checks the van before offering Cancel, even on foot.
   // A tap sets the request and goes straight to the live-van recheck.
   rules.set(7953,(t,i)=>{
    if(i.name!=='GET_CONTROLLER_MODE')return;
    const van=t.readInt({type:3,value:50});
    const live=world(t,i,'vehicleExists')(van)&&!world(t,i,'vehicleIsDeadForScript')(van);
    i.opcode=0;i.end=t.base+(live?7976:8101);
   });
   for(const [at,next] of [[7986,8028],[8112,8154],[8163,8189]])rules.set(at,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&t.condition)i.end=t.base+next;
   });
   break;
  case 26:literal('SET_CAR_HEALTH',[14417],1,2750);break;
  case 30: // SMOKE4 counts the full bike health and drops the scripted 100-point hit.
   literal('SET_CAR_HEALTH',[16253],1,3000);
   literal('DIV_INT_VAR_BY_VAL',[17296],1,30);
   for(const [at,next] of [[17154,17170],[47945,47975]])rules.set(at,(t,i)=>{
    if(i.name==='GET_CAR_HEALTH')i.end=t.base+next;
   });
   break;
  case 35:{
   literal('SET_BOAT_CRUISE_SPEED',[1063],1,42);
   literal('ADD_VAL_TO_INT_VAR',[11492],1,1500);
   literal('ADD_VAL_TO_INT_VAR',[20113],1,12000);
   // The grid accepts the entrant's own car or creates one. Use the
   // indexed vehicle operand of SET_CAR_HEADING after the paths join.
   const entrant=decodeScmInstruction(block,11129).parameters[0];
   before(11141,'IF','SET_CAR_HEALTH',entrant,2200);
   break;
  }
  case 42: // Small Town Bank resets to three stars on each officer loop back edge.
   before(23395,'GOTO','ALTER_WANTED_LEVEL',{type:2,value:8},3);break;
  case 46:
   literal('SET_CAR_HEALTH',[1386],1,4000);
   literal('SET_CAR_HEALTH',[3689],1,10350);break;
  case 51:{ // 555 We Tip. Only the return to the hotel is timed on mobile.
   const time={type:2,value:28940},started={type:3,value:67};
   rules.set(47,(t,i)=>{
    if(i.name!=='CLEAR_THIS_PRINT')return;
    t.writeInt(started,0);t.writeInt(time,150000);
   });
   // Skip the desktop clock setup when boarding the attorney's Merit.
   rules.set(8355,(t,i)=>{if(i.name==='SET_CAR_HEALTH')i.end=t.base+8396;});
   for(const at of [9410,9990])rules.set(at,(t,i)=>{
    if(i.name!=='SET_PLAYER_CONTROL'||!t.host?.game)return;
    const timer=t.host.game.onscreenTimer;
    // The normal garage exit preserves the countdown on a repair trip.
    // Only the separate phase 20 exit explicitly clears and restarts it.
    if(at===9990)timer.clearClock(time.value);
    else if(t.readInt(started))return;
    t.writeInt(time,150000);
    timer.addClock(time.value,'VAL_21',TIMER_DECREASE,t);
    t.writeInt(started,1);
   });
   break;
  }
  case 67: // STEAL1, Android +679, +4243, +4281 and +7205
   literal('SET_VAR_FLOAT',[679],1,30);
   literal('IS_NUMBER_GREATER_THAN_FLOAT_VAR',[4247],0,30);
   literal('IS_FLOAT_VAR_GREATER_THAN_NUMBER',[4285],1,24);
   // Give CJ half a second to settle after returning from the garage
   // preview. Fade up only after the script has restored his heading.
   rules.set(7201,(t,i)=>{
    if(i.name!=='SET_CHAR_HEADING')return;
    SCM_GAME_COMMANDS.get(i.opcode)!(t,i.parameters,i,0);
    i.name='WAIT';i.opcode=1;i.parameters=[{type:5,value:500}];
   });
   break;
  case 69: // STEAL4
   // Android +4563 leaves Skip available in stage 6 of the dock briefing.
   literal('IS_NUMBER_GREATER_THAN_INT_LVAR',[4563],0,7);
   // The crane sequence goes directly to its stage switch at +5016.
   // Omit the separate desktop Cross shortcut and its help prompt.
   literal('GOSUB',[472],0,-5143);
   rules.set(5349,(_,i)=>{if(i.name==='PRINT_HELP_FOREVER')i.opcode=0;});
   break;
  case 70: // STEAL5
   // Android +1339 offers the first-use hint once, leaving other help
   // alone when CJ is outside the car or the tutorial has already run.
   rules.set(1339,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&(!t.condition||t.locals.getInt32(47*4,true))){
     i.opcode=0;i.end=t.base+1379;
    }
   });
   // Android +5489 accepts widget 68 on release alongside Circle.
   rules.set(5481,(t,i)=>{
    if(i.name==='IS_BUTTON_PRESSED'&&t.host?.game)t.host.game.pads.stinger=true;
   });
   break;
  case 71:{ // DSKOOL
   literal('DO_FADE',[1713],0,1000);
   literal('DO_FADE',[3304,3661],0,150);
   // Android +30887 starts the lesson above speed 1, including a rolling car
   // with neither pedal held. +5068 compares velocity samples for the 360.
   rules.set(31258,(t,i)=>{i.opcode=0;i.end=t.base+31281;});
   literal('IS_FLOAT_VAR_GREATER_THAN_NUMBER',[31285],1,1);
   rules.set(4833,(t,i)=>{
    if(schoolVelocityChanged(t,i,t.readInt({type:2,value:792}),69)){
     i.parameters[0].value=0;i.end=t.base+4849; // Keep the timer check.
    }else{i.opcode=0;i.end=t.base+4863;}
   });
   // On Android lesson 11 unlocks 14. Browse the same sequence in both
   // directions. A desktop save currently on 13 can still finish it.
   const mobileLessons=(t:ScmThread)=>t.readInt({type:2,value:212})!==13;
   literal('IS_INT_LVAR_EQUAL_TO_NUMBER',[1949],1,13,mobileLessons);
   literal('IS_INT_VAR_EQUAL_TO_NUMBER',[2049],1,13,mobileLessons);
   literal('SET_LVAR_INT',[2244],1,14,mobileLessons);
   literal('SET_VAR_INT',[2344],1,14,mobileLessons);
   literal('SET_VAR_INT',[16731],1,14);
   literal('SET_LVAR_INT',[16745],1,14);
   // Driving school shares the timer between the two course directions.
   literal('SET_VAR_INT',[8357,16967],1,7000);
   literal('SET_VAR_INT',[12001],1,13000);
   // The 180 (Android +35401) widens the arc of five cones at the turn.
   literal('SET_VAR_FLOAT',[36786],1,8.8);
   // The 90 (Android +14071, +14139) parks the two Banshees 14 m apart.
   literal('ADD_VAL_TO_FLOAT_VAR',[13481],1,7);
   literal('SUB_VAL_FROM_FLOAT_VAR',[13549],1,7);
   // Burn and Lap (Android +11609, +11689, +11792) announces the
   // final lap after two circuits and finishes on the third crossing.
   literal('IS_NUMBER_GREATER_THAN_INT_VAR',[11072],0,2);
   literal('IS_INT_VAR_EQUAL_TO_NUMBER',[11152],1,3);
   literal('IS_NUMBER_GREATER_THAN_INT_VAR',[11255],0,3);
   // Wheelie Weave adds 10 m to the target Y for both the highlighted
   // box and the distance grade (Android +16558…+16580, +16781).
   for(const [at,index] of [[15860,2],[16061,3]])rules.set(at,(t,i)=>{
    i.parameters[index]={type:6,value:t.readFloat(i.parameters[index])+10};
   });
   // Android checks 11 grades for each reward car. After global 101
   // passes, go straight to 102. Keep global 92's lesson and score.
   for(const [at,next] of [[24773,24798],[25021,25046],[25269,25294]]){
    rules.set(at,(t,i)=>{if(i.name==='GOTO_IF_FALSE'&&t.condition)i.end=t.base+next;});
   }
   break;
  }
  case 72:{ // ZERO1, Android +692…+872 totals four 40-point aerials.
   literal('SET_LVAR_INT',[692,699,706,713],1,40);
   rules.set(877,(_,i)=>{if(i.name==='SET_VAR_INT')i.opcode=0;});
   // Skip jumps over the whole rooftop briefing, then leaves the live defence alone.
   before(3272,'SET_LVAR_INT','SKIP_CUTSCENE_START_INTERNAL',{type:1,value:-4656});
   rules.set(4656,(t,i)=>{if(i.name==='IF')t.sceneSkipIp=undefined;});
   // At the end Android polls Skip after each audio wait. Two sites also clear the print.
   const clearAudio=SCM_GAME_COMMANDS.get(scmOpcode('CLEAR_MISSION_AUDIO'))!;
   for(const at of [15788,15880,15941,16098,16168,16235,16305,16588,16725,16953])rules.set(at,(t,i)=>{
    if(i.name!==(at===15941?'IF':'GOTO'))return;
    t.compareSceneSkip(world(t,i,'isCutsceneSkipButtonBeingPressed')(),false);
    if(!t.condition)return;
    t.locals.setInt32(177*4,10,true);
    if(at===15941||at===16168)t.host?.game?.messages.clearMessages(false);
    clearAudio(t,[{type:4,value:1}],i,0);
   });
   break;
  }
  case 73:{ // ZERO2, Android +685, +2996 and +7327.
   literal('SET_LVAR_FLOAT',[685],1,169);
   literal('SET_VAR_INT',[695],1,169);
   // After giving a courier vehicle its proofs, Android +1614 lets it
   // settle before mounting the driver. Check again before assigning the wander.
   rules.set(1565,(t,i)=>{
    if(i.name!=='SET_CAR_PROOFS')return;
    SCM_GAME_COMMANDS.get(i.opcode)!(t,i.parameters,i,0);
    i.name='WAIT';i.opcode=1;i.parameters=[{type:5,value:500}];
   });
   for(const [at,index] of [[1584,0],[1728,1]])rules.set(at,(t,i)=>{
    if(i.name!==(index?'TASK_CAR_DRIVE_WANDER':'CREATE_RANDOM_CHAR_AS_DRIVER'))return;
    const car=t.readInt(i.parameters[index]);
    if(!world(t,i,'vehicleExists')(car)||world(t,i,'vehicleIsDeadForScript')(car))i.opcode=0;
   });
   // Above speed 1, movement costs ten fuel units each script tick,
   // independently of the timed throttle drain. Reuse the web percentage
   // calculation even when the plane is just gliding.
   for(const [at,recount] of [[2938,2955],[7211,7228]])rules.set(at,(t,i)=>{
    if(i.name!=='GOTO_IF_FALSE')return;
    // On the return journey +7193 has already sampled the plane.
    if(at===2938)t.locals.setFloat32(62*4,world(t,i,'vehicleSpeed')(t.readInt({type:3,value:34})),true);
    if(!(t.locals.getFloat32(62*4,true)>1))return;
    t.locals.setFloat32(59*4,t.locals.getFloat32(59*4,true)-10,true);
    if(!t.condition){t.condition=true;i.end=t.base+recount;}
   });
   // Mobile drops the desktop rudder message but keeps the next help timer.
   rules.set(3134,(_,i)=>{if(i.name==='PRINT_HELP')i.opcode=0;});
   break;
  }
  case 74:{ // ZERO4
   // Android +10903 advances the final camera hint without displaying Z4_H22.
   rules.set(10869,(_,i)=>{if(i.name==='PRINT_HELP')i.opcode=0;});
   // Android +23678 also accepts widget 71 in the dormant PS2-key check.
   // Use the job Cancel button so the aircraft's Circle stays on Magnet.
   rules.set(23634,(t,i)=>{
    if(i.name!=='IS_PS2_KEYBOARD_KEY_JUST_PRESSED')return;
    offerCancel(t);
    i.name='IS_BUTTON_PRESSED';i.opcode=scmOpcode(i.name);
    i.parameters=[{type:4,value:0},{type:4,value:BUTTON.rightShock}];
   });
   break;
  }
  case 79:before(4178,'SET_CAR_HEADING','SET_CAR_HEALTH',125,2000);break;
  case 83:
   // DESERT5 uses one local for both the visible rings and the three
   // approach tolerances. Each lesson sets the seconds for 100 and 70
   // before calling the common time scoring routine at +26882.
   literal('SET_LVAR_FLOAT',[673],1,36);
   for(const [at,gold,bronze] of [
    [5134,40,60],[6590,35,55],[8121,80,100],[9918,110,130],[11402,60,80],
    [12621,40,60],[14815,110,140],[16618,30,40],[18198,25,35],[19547,75,95]
   ]){
    literal('SET_LVAR_INT',[at],1,gold);
    literal('SET_LVAR_INT',[at+7],1,bronze);
   }
   break;
  case 86: // CASINO3 waits one frame on a tap. Desktop loops until Cross is released.
   for(const [at,resume] of [[3522,3563],[3664,3705],[3741,3782],[3818,3859]]){
    rules.set(at,pollSceneSkip);
    // The release loop starts after IS_BUTTON_PRESSED (6 bytes) and GOTO_IF_FALSE (7).
    rules.set(at+13,(t,i)=>{
     if(i.name!=='IF')return;
     i.name='WAIT';i.opcode=1;i.parameters=[{type:4,value:0}];i.end=t.base+resume;
    });
   }
   break;
  case 89: // CASINO5 omits the hospital skip label on Android. The opening movie is separate.
   literal('SKIP_CUTSCENE_START_INTERNAL',[1604],0,0);break;
  case 91: // Freefall uses a larger ring and accepts any approach heading.
   before(1205,'SET_PLANE_UNDERCARRIAGE_UP','SET_CAR_FORWARD_SPEED',38,14);
   literal('CREATE_CHECKPOINT',[1324],7,10);
   literal('LOCATE_CHAR_IN_CAR_3D',[1471],[4,5,6],20);
   rules.set(1509,(t,i)=>{if(i.name==='GET_CAR_HEADING')i.end=t.base+1548;});
   // The cabin shows CAS9_H4 once. Android omits the later joypad
   // reminder but still advances its help timer and state.
   rules.set(5814,(t,i)=>{if(i.name==='DO_FADE')i.end=t.base+5852;});
   rules.set(10230,(t,i)=>{if(i.name==='GOTO_IF_FALSE'&&t.condition)i.end=t.base+10248;});
   // Android +9328 reads the movement region once for this script pass.
   // A held thumb inhibits automatic turns and selects the analogue
   // cover branch even with a joypad connected or zero horizontal input.
   for(const at of [9347,9381,9810])rules.set(at,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&t.host?.game?.pads.moveTouched)t.condition=at===9347;
   });
   literal('SET_CAR_FORWARD_SPEED',[11798],1,28);
   break;
  case 92:
   // Grant the bistro armour once on leaving the asset wait loop. The
   // following CREATE_CHAR can suspend and retry while the model loads.
   rules.set(6981,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&!t.condition)world(t,i,'addArmourToPed')(t.readInt({type:2,value:12}),100);
   });
   break;
  case 96: // HEIST1 +9309 resets TIMERA only when the clerk enters the retry stage.
   rules.set(9318,(t,i)=>{if(i.name==='SET_LVAR_INT')t.locals.setInt32(32*4,0,true);});
   rules.set(9423,(_,i)=>{
    if(i.name!=='IS_BUTTON_PRESSED')return;
    i.name='IS_INT_LVAR_GREATER_THAN_NUMBER';i.opcode=scmOpcode(i.name);
    i.parameters=[{type:3,value:32},{type:5,value:1800}];
   });
   break;
  case 97: // HEIST3 keeps model 178 loaded for both appearances until mission cleanup.
   literal('CREATE_CHAR',[7620,19732],1,178);
   rules.set(14487,(t,i)=>{if(i.name==='MARK_MODEL_AS_NO_LONGER_NEEDED')i.end=t.base+14497;});
   rules.set(22543,(_,i)=>{
    if(i.name!=='PRINT_HELP_FOREVER')return;
    i.name='PRINT_HELP';i.opcode=scmOpcode(i.name);
   });
   break;
  case 99:waitAfterAssignment(3850,1000);break; // HEIST4 +3857 after the introduction
  case 100:waitAfterAssignment(6786,100);break; // HEIST5 +6846 after mounting the gun
  case 101: // HEIST9 +11068 (goggles) and +40371 (parachute) use timed help, leaving dialogue free.
   for(const at of [11126,40420])rules.set(at,(_,i)=>{
    if(i.name!=='PRINT_NOW')return;
    i.name='PRINT_HELP';i.opcode=scmOpcode(i.name);i.parameters.length=1;
   });
   // Android +12798…+12868 keeps tracking the forks after Lift is released.
   // The OR at +12813 accepts every finite height, including both end stops.
   rules.set(12861,(t,i)=>{
    if(i.name!=='GOTO_IF_FALSE'||t.condition)return;
    const offset=world(t,i,'getCarMovingComponentOffset')(t.readInt({type:3,value:46}));
    t.condition=offset>0||offset<1.5;
   });
   break;
  case 103: // MANSIO2 +9163 places the piloted Hydra three metres south on the carrier lift.
   literal('CREATE_CAR',[9130],2,Math.fround(515.36));break;
  case 104: // MANSIO3 tests the scene flag for zero on Android, then sets it to one.
   literal('IS_INT_VAR_EQUAL_TO_NUMBER',[3296,3431],1,0);break;
  case 112: // FINALEC moves the same skip label to the start of the credits camera sequence.
   before(41704,'CAMERA_RESET_NEW_SCRIPTABLES','SKIP_CUTSCENE_START_INTERNAL',{type:1,value:-56740});
   rules.set(52433,(_,i)=>{if(i.name==='SKIP_CUTSCENE_START_INTERNAL')i.opcode=0;});
   before(57523,'RETURN','SWITCH_ENTRY_EXIT',{type:9,value:'CARLS'},1);
   break;
  case 118: // QUARRY
   // Android +9364 uses the same 10 m blast as the earlier barrels.
   // A 25 m aircraft blast can still hit CJ past the 20 m escape trigger.
   literal('ADD_EXPLOSION',[9368],3,10);
   // +22671 moves the fourth bomb in the second job.
   rules.set(22675,(_,i)=>{
    if(i.name!=='CREATE_OBJECT')return;
    i.parameters[1].value=664;i.parameters[2].value=847;
   });
   break;
  case 119: // BOAT +2954, +4537, +7353, +11715, +13698
   literal('DO_FADE',[1441],0,1000);
   literal('DO_FADE',[2136],0,150);
   // +3091 gives reverse help as soon as the first clock starts.
   // Do not bring the hint back 4.5 seconds later after a tap.
   before(2964,'SET_LVAR_INT','PRINT_HELP',{type:9,value:'BOAT_A5'});
   rules.set(3210,(_,i)=>{if(i.name==='PRINT_HELP')i.opcode=0;});
   // Keep both pedal checks. Android also starts timing a moving boat.
   for(const at of [2868,4388,7166,11501,13464])rules.set(at,(t,i)=>{
    if(i.name!=='GOTO_IF_FALSE')return;
    const speed=Math.fround(world(t,i,'vehicleSpeed')(t.locals.getInt32(37*4,true)));
    t.locals.setFloat32(49*4,speed,true);
    if(speed>1)t.condition=true;
   });
   break;
  case 120:{ // BSKOOL
   literal('DO_FADE',[734],0,1000);
   literal('DO_FADE',[1639],0,150);
   // Android graduates after 360, 180, Wheelie and Jump & Stop.
   // Keep the six-test path for saves that already unlocked the stoppies.
   const fourTests=(t:ScmThread)=>t.readInt({type:2,value:8648})<=4;
   // +1559 at the picker checks those four records, skipping the other two.
   literal('IF',[1480],0,3,fourTests);
   for(const at of [1491,1519])rules.set(at,(t,i)=>{
    if(i.name==='IS_INT_VAR_GREATER_THAN_NUMBER'&&fourTests(t))i.opcode=0;
   });
   // +9945..10016 awards completion without selecting a fifth lesson.
   rules.set(9739,(t,i)=>{
    if(i.name==='IF'&&fourTests(t)&&t.readInt({type:2,value:8680})){i.opcode=0;i.end=t.base+9823;}
   });
   rules.set(9782,(t,i)=>{
    if(i.name==='SET_VAR_INT'&&fourTests(t)){i.parameters[0].value=8680;i.parameters[1].value=1;}
   });
   rules.set(9816,(t,i)=>{if(i.name==='ADD_VAL_TO_INT_LVAR'&&fourTests(t))i.opcode=0;});
   // +3477, +4881, +6706, +8487 and +10076 poll Back even after
   // a new unlock. The retained sixth test still requires Continue.
   for(const at of [3308,4733,6501,8277,9870])rules.set(at,(_,i)=>{
    if(i.name==='GOTO_IF_FALSE')i.opcode=0;
   });
   // Display Continue and Exit instead of announcing a nonexistent test.
   rules.set(20022,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&fourTests(t)&&t.readInt({type:2,value:988})===4)i.opcode=0;
   });
   // Android +12157, +12268 and +12372 also count only four medals.
   for(const at of [12117,12153,12300,12336,12458,12494])rules.set(at,(t,i)=>{
    if(i.name==='GOTO_IF_FALSE'&&t.condition&&fourTests(t))i.end=t.base+at+25;
   });
   literal('SET_VAR_INT',[3487],1,16000);
   // Android +2040 and +2168 split the burnout and steering instructions.
   // The second hint is a one-shot even if the player waits on the bike.
   for(const at of [1970,2078,3722,3798,5147,5223,6915,6991])rules.set(at,(t,i)=>{
    if(i.name!=='PRINT_NOW')return;
    if(at===1970)t.locals.setInt32(82*4,0,true);
    if(at===2078){
     if(t.locals.getInt32(82*4,true)){i.opcode=0;return;}
     t.locals.setInt32(82*4,1,true);
     i.parameters[0].value='BS_A_2';
    }
    i.name='PRINT_HELP';i.opcode=scmOpcode(i.name);i.parameters.length=1;
   });
   // +15891 starts the timer on motion without requiring a digital pedal.
   rules.set(17531,(t,i)=>{i.opcode=0;i.end=t.base+17554;});
   // +2819 compares successive speed vectors to finish the 360, while
   // retaining the existing exit and timeout checks. The web block leaves
   // the mobile velocity slots 79..81 unused. Ignore resting solver jitter.
   rules.set(2725,(t,i)=>{
    const changed=schoolVelocityChanged(t,i,t.locals.getInt32(38*4,true),79);
    if(changed){i.parameters[0].value=21;i.end=t.base+2741;}
    else{i.opcode=0;i.end=t.base+2763;}
   });
   literal('IS_FLOAT_VAR_GREATER_THAN_NUMBER',[17728],1,1);
   literal('SUB_VAL_FROM_FLOAT_VAR',[17766],1,1);
   break;
  }
  case 122:cancelDelay(8311);cancelDelay(11157);break;
  case 123: // FIRETRU +3410, +3457 and +10192
   // Put the level title and payout on their respective mobile HUD lines.
   literal('PRINT_BIG',[3410],2,6);
   literal('PRINT_WITH_NUMBER_BIG',[3457,10430],3,5);
   cancelDelay(6138);cancelDelay(8506);break;
  case 124: // Vigilante, APK local 170
   literal('ADD_VAL_TO_INT_VAR',[5690],1,36000);
   // Time bonus and level complete (Android +5643 and +14232).
   literal('PRINT_WITH_NUMBER_BIG',[5633],3,1);
   literal('PRINT_WITH_NUMBER_BIG',[14222],3,4);
   cancelDelay(19098);break;
  case 126:
   cancelDelay(2145,'GOTO',2773); // After clearing the freight HUD
   // FREIGHT +2558 on Android goes straight to resetting the timer.
   // The next leg still gets the bonus, without the extra seconds banner.
   rules.set(2564,(_,i)=>{if(i.name==='PRINT_WITH_NUMBER_BIG')i.opcode=0;});
   break;
  case 127:cancelDelay(37316,'GET_CONTROLLER_MODE',37455);break; // Replaces the desktop release loop
  case 129:literal('SET_VAR_INT',[137],1,360000);break; // Kickstart
  case 131: // BCOUR, Android +11014..11306
   // Show the three bonuses in the passive menu for five seconds. The
   // extra second before the next round starts on the actual release tick.
   rules.set(11187,(t,i)=>{
    if(i.name!=='IF'||t.locals.getInt32(868*4,true))return;
    if(t.locals.getInt32(32*4,true)<5000){
     i.name='WAIT';i.opcode=1;i.parameters=[{type:4,value:0}];i.end=i.offset;
    }else{
     t.locals.setInt32(32*4,0,true);
     i.name='DELETE_MENU';i.opcode=scmOpcode(i.name);i.parameters=[{type:3,value:863}];
     i.end=t.base+11206; // Enable Cross.
    }
   });
   // All three cities advance immediately after the last round.
   literal('IS_INT_LVAR_GREATER_THAN_NUMBER',[11235,11284,11333],1,-1);
   literal('IS_INT_LVAR_GREATER_THAN_NUMBER',[11364],1,1000);
   // The old menu id can now belong to another script. Only an
   // interruption while the bonus is visible needs to close it.
   for(const at of [11250,11299,11348,11379,11444,16329])rules.set(at,(t,i)=>{
    if(i.name!=='DELETE_MENU')return;
    if(at===16329&&t.locals.getInt32(866*4,true)===1&&!t.locals.getInt32(868*4,true))return;
    i.opcode=0;
   });
   break;
  case 132:
   // MTBIKER +11790..11985 chooses the opponents' speed from the count
   // of riders ahead. Web has already added one for the displayed place.
   literal('IS_NUMBER_GREATER_OR_EQUAL_TO_INT_LVAR',[12028],0,3);
   literal('IS_INT_LVAR_GREATER_THAN_NUMBER',[12113],1,3);
   literal('IS_NUMBER_GREATER_THAN_INT_LVAR',[12120],0,5);
   literal('IS_INT_LVAR_EQUAL_TO_NUMBER',[12205],1,7);break;
  case 133: // Stunt challenge, intro deadline, both start paths and checkpoint bonus
   literal('ADD_VAL_TO_INT_VAR',[324],1,1500);
   literal('SET_VAR_INT',[450,580],1,16000);
   literal('ADD_VAL_TO_INT_VAR',[1115],1,15000);
   literal('PRINT_WITH_NUMBER_NOW',[1123],1,15);break;
 }
 switch(id){
  // INTRO, the two motel recoveries and roof in LA1FIN1, and WUZI4's
  // closing recovery. Android reads stat 24 immediately before healing CJ.
  // Keep SET_CHAR_HEALTH's player cap and leave unrelated health writes alone.
  case 2:case 37:case 57:
   for(const at of id===2?[9080]:id===37?[19168,22870,31894]:[16032]){
    rules.set(at,(t,i)=>{
     if(i.name!=='SET_CHAR_HEALTH'||!t.host?.game)return;
     i.parameters[1]={type:1,value:Math.trunc(t.host.game.stats.get(STAT_MAX_HEALTH))};
    });
   }
   break;
  case 17: // SWEET4 crew. The separate mobile decision-maker reset is checkpoint-only.
   before(298,'RETURN','SET_CHAR_HEALTH',394,200);
   before(443,'RETURN','SET_CHAR_HEALTH',401,200);
   before(595,'RETURN','SET_CHAR_HEALTH',408,200);break;
  case 27: // TWAR7 / SMOKE1
   before(6248,'SHUT_CHAR_UP_FOR_SCRIPTED_SPEECH','SET_CHAR_ACCURACY',34,10);break;
  case 29:{ // SMOKE3 has two copies of the same five health tiers.
   const tiers=[[350,350,350],[336,315,450],[315,315,315],[245,245,245],[210,210,210]];
   for(const start of [7579,8743])tiers.forEach((values,tier)=>values.forEach((health,index)=>{
    const at=start+66*tier+8*index;
    literal('SET_CHAR_MAX_HEALTH',[at],1,health);
    literal('SET_CHAR_HEALTH',[at+24],1,health);
   }));
   break;
  }
  case 35: // CPRACE also resets cruise speed between route legs.
   literal('SET_CAR_CRUISE_SPEED',[1261,14332,14349],1,42);
   literal('SET_CAR_CRUISE_SPEED',[14283],1,15);
   literal('SET_CAR_CRUISE_SPEED',[14442],1,35);
   literal('TASK_CAR_DRIVE_TO_COORD',[18023,18115],5,35);break;
  case 59: // SYN2
   literal('TASK_CAR_DRIVE_WANDER',[15994],2,30);
   literal('TASK_CAR_DRIVE_WANDER',[23164,23585],2,42);break;
  case 73:literal('TASK_CAR_DRIVE_WANDER',[6079],2,10);break; // ZERO2
  case 77: // DES3. Android drops the middle two rope deployments.
   before(2582,'ADD_BLIP_FOR_COORD','SET_CHAR_NEVER_TARGETTED',81,1);
   before(17547,'SET_CAR_HEALTH','SET_CHAR_NEVER_TARGETTED',81,1);
   literal('ADD_VAL_TO_INT_LVAR',[20759],1,3); // phase 3 goes straight to 6
   rules.set(21376,(t,i)=>{
    // Wait for actors 84 and 87 only. Preserve the failure destination.
    if(i.name==='GOTO_IF_FALSE')i.end=t.base+21429;
   });
   break;
  case 84:literal('SET_CHAR_HEALTH',[258],1,600);break; // CASINO1
  case 88: // CASINO4
   before(5373,'CREATE_CHAR','SET_CHAR_DROWNS_IN_WATER',71,1);
   before(5460,'OPEN_SEQUENCE_TASK','SET_CHAR_DROWNS_IN_WATER',72,1);break;
  case 92: // CASIN10
   literal('SET_CHAR_HEALTH',[7096],1,500);
   literal('SET_CHAR_HEALTH',[12713],1,50);break;
  case 113: // SHRANGE
   // Android +13877/+13920 starts the second and longer targets closer.
   literal('ADD_VAL_TO_FLOAT_VAR',[13841],1,2.5);
   literal('ADD_VAL_TO_FLOAT_VAR',[13884],1,5);
   // +14825..14992 caps elapsed time, keeping the original divisors.
   // The target travels six units before stopping at each difficulty.
   for(const [test,limit] of [[14789,12000],[14865,9000],[14941,6000]]){
    literal('IS_INT_VAR_GREATER_THAN_NUMBER',[test],1,limit);
    literal('SET_VAR_INT',[test+15],1,limit);
   }
   literal('ADD_VAL_TO_FLOAT_VAR',[15222],1,10);
   // Only north-facing ranges execute +15327..15392. Apply the offset
   // after the slide calculation, before SET_OBJECT_COORDINATES.
   rules.set(15291,t=>{
    if(t.readFloat({type:3,value:63})!==0)return;
    const lane=t.readInt({type:2,value:7448});
    const kind=t.readInt({type:2,value:32100+4*lane});
    const y={type:2 as const,value:296};
    if(kind===2||kind===3||kind===4)t.writeFloat(y,t.readFloat(y)-(kind===2?2.5:5));
   });
   // +10569 and +10637 clear each loaner before restoring its slot.
   // Reversing these deletes CJ’s own shotgun or carries over range ammo.
   literal('REMOVE_WEAPON_FROM_CHAR',[10547],1,25);
   literal('REMOVE_WEAPON_FROM_CHAR',[10615],1,28);
   literal('SET_CHAR_ACCURACY',[3278],1,85);
   literal('SET_CHAR_ACCURACY',[5170,5193],1,75);

   // Android +1389..1407 checks the range phase before polling widget 71.
   // Keep Triangle available to physical controls.
   if(touch)rules.set(1383,t=>{
    if(t.host?.game&&t.readInt({type:2,value:32280})>0)t.host.game.pads.rangeCancel=true;
   });
   literal('SET_CHAR_ACCURACY',[11596,12641],1,80);break;
  case 97: // HEIST3 uses style 1 for the route and its individual legs.
   literal('TASK_DRIVE_POINT_ROUTE_ADVANCED',[3639,4509,15999],5,1);
   literal('TASK_CAR_DRIVE_TO_COORD',[3657,3690,3723,3756,4527,4560,4593,4626],8,1);break;
  case 91:
   // CASINO9 +8265/+8279 takes a single snapshot of CJ's coordinates.
   // Use immediate operands to avoid overwriting unrelated web locals.
   rules.set(8309,(t,i)=>{
    if(i.name!=='TASK_KILL_CHAR_ON_FOOT')return;
    const point=world(t,i,'pedPosition')(t.readInt(i.parameters[1]));
    i.name='TASK_SHOOT_AT_COORD';i.opcode=scmOpcode(i.name);
    i.parameters=[i.parameters[0],...[point.x,point.y,point.z].map(value=>({type:6,value})),{type:5,value:1500}];
   });
   break;
  case 39:{
   // BCRASH1 +9257..9353 re-engages each surviving attacker when control
   // returns. Resume at the pending actor if the browser is still loading it.
   let index=291;
   const name='TASK_KILL_CHAR_ON_FOOT',opcode=scmOpcode(name);
   const kill=SCM_GAME_COMMANDS.get(opcode)!;
   rules.set(9265,(t,i)=>{
    if(i.name!=='SET_VAR_INT')return;
    const exists=world(t,i,'pedExists'),dead=world(t,i,'pedIsDeadForScript');
    for(;index<=294;index++){
     const parameters=[{type:3,value:index},{type:2,value:12}];
     const actor=t.readInt(parameters[0]);
     if(exists(actor)&&!dead(actor))kill(t,parameters,{...i,name,opcode,parameters},0);
    }
    index=291;
   });
   break;
  }
  case 128:
   // BLOOD +1688/+3498/+12134/+12519 skips slots 12 and 13 at spawn,
   // monitoring and cleanup. Its last chase group is restricted to 14.
   for(const offset of [1684,3460,12413,12808])rules.set(offset,(t,i)=>{
    if(i.name!==(offset===1684?'GOSUB':'IF'))return;
    const index={type:3,value:93};
    if(t.readInt(index)===12)t.writeInt(index,14);
   });
   // The shared respawn loop can repopulate slots 12 and 13. Android has
   // no attack branch for them, nor a separate spawn position for 15.
   // Match against an impossible index in this 0..15 loop, retaining the
   // condition counts and the original byte offsets.
   literal('IS_INT_LVAR_EQUAL_TO_NUMBER',[10262,10269,14198],1,-1);
   literal('IS_INT_LVAR_EQUAL_TO_NUMBER',[10604],1,14);break;
 }
 return rules;
}

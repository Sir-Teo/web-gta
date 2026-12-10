import {MISSION_AUDIO_COUNT} from './ScmMissionAudio';
import {requireAsset} from '../assets/binary';
import {decodeScmInstructions,readScmHeader} from '../assets/scm';
import {readProtectionPickupGlobals} from '../assets/scmPickups';
import {ScmGameState} from './ScmGameState';
import {ScmThread,type ScmWorldCommands} from './ScmThread';
import {UnsupportedScmCommand,type MissingWorldAdapter} from './scmErrors';

/** CTheScripts::MAIN_SCRIPT_SIZE and MISSION_SCRIPT_SIZE: ScriptSpace holds
 * MAIN.SCM in its lower part and the current mission block above it. */
export const MAIN_SCRIPT_SIZE=200000,MISSION_SCRIPT_SIZE=69000,SCRIPT_SPACE_SIZE=MAIN_SCRIPT_SIZE+MISSION_SCRIPT_SIZE;
/** LocalVariablesForCurrentMission entries (tScriptParam). */
export const MISSION_LOCAL_COUNT=1024;
const TIMER_A=32,TIMER_B=33;

interface Slot {id:number;thread:ScmThread;timers:DataView;retired?:boolean;next?:Slot;previous?:Slot}
/** MAIN.SCM bytes plus MultiScriptArray offsets and the exclusive-mission count. */
export interface ScmMissionSource {file:Uint8Array;offsets:readonly number[];exclusiveMissions:number;objectNames?:readonly string[]}

/** Ordinary and mission script scheduling from CTheScripts::Process and
 * CRunningScript::Process. Native active-list order, local and mission
 * timers, mission loading, fail/death-arrest resets are implemented; mission
 * cleanup, streamed scripts, replay, saves and most world commands remain
 * outside this runtime. */
export class ScmRuntime {
 private head?:Slot;
 // Init prepends each of ScriptsArray's 96 entries: slot 95 is allocated first.
 private readonly idle=Array.from({length:96},(_,i)=>95-i);
 private processing=false;
 private clockMs=0;
 /** LocalVariablesForCurrentMission, shared by every mission thread. */
 readonly missionLocals=new DataView(new ArrayBuffer(MISSION_LOCAL_COUNT*4));
 private readonly globals:DataView;
 constructor(readonly scriptSpace:Uint8Array,readonly world?:ScmWorldCommands,readonly random?:{next():number},readonly game=new ScmGameState(),private readonly missionSource?:ScmMissionSource){
  this.globals=new DataView(scriptSpace.buffer,scriptSpace.byteOffset,scriptSpace.byteLength);
 }
 /** CTheScripts::Init layout: the first MAIN_SCRIPT_SIZE bytes of MAIN.SCM in
  * ScriptSpace, mission offsets from the header, missions read from the file. */
 static load(file:Uint8Array,world?:ScmWorldCommands,random?:{next():number},game?:ScmGameState){
  const header=readScmHeader(file);
  const scriptSpace=new Uint8Array(SCRIPT_SPACE_SIZE);scriptSpace.set(file.subarray(0,MAIN_SCRIPT_SIZE));
  const runtime=new ScmRuntime(scriptSpace,world,random,game,{file,offsets:header.missions.map(m=>m.start),exclusiveMissions:header.exclusiveMissions,objectNames:header.objectNames});
  return {runtime,header};
 }
 assetRevenueGlobals(){return this.missionSource&&readProtectionPickupGlobals(this.missionSource.file);}
 readMissionInstructions(id:number,from:number,to:number){
  const source=this.missionSource,start=source?.offsets[id],end=source?.offsets[id+1];
  requireAsset(source&&start!==undefined&&end!==undefined&&from>=start&&to<=end,'Checkpoint script region is outside its mission.');
  return decodeScmInstructions(source.file,from,to);
 }
 /** Told when a thread meets a command whose world member the host lacks. Answering true skips the command and the
  * thread runs on (ScmThread's skip path); otherwise onUnsupported hears of it and the thread is retired. */
 onMissingAdapter?:(error:MissingWorldAdapter,thread:ScmThread)=>boolean;
 /** Told when a thread meets a command this runtime has not ported; that thread is retired and the rest run on. */
 onUnsupported?:(error:UnsupportedScmCommand,thread:ScmThread)=>void;
 /** A failure in one thread's commands or cleanup. A listener lets the other scripts continue. */
 onThreadError?:(error:unknown,thread:ScmThread)=>void;
 get active(){const list:{id:number;thread:ScmThread}[]=[];for(let s=this.head;s;s=s.next)list.push({id:s.id,thread:s.thread});return list;}
 /** The name of CTheScripts::pActiveScripts' head, the most recently started thread still running (StartNewScript
  * prepends). iOS SCRIPT_NAME lowercases the label, so the iOS build's name checks are case-blind here. */
 get headName(){return this.head?.thread.name;}
 /** The thread after the head (CFireManager's firetru check reads it too). */
 get secondName(){return this.head?.next?.thread.name;}
 /** Any active thread flagged m_ThisMustBeTheOnlyMissionRunning. */
 get missionRunning(){for(let s=this.head;s;s=s.next)if(s.thread.thisMustBeTheOnlyMissionRunning)return true;return false;}
 start(entry:number,argumentBits:readonly number[]=[],options:{base?:number;mission?:boolean;space?:Uint8Array}={}){
  requireAsset(this.idle.length>0,'SCM script pool exhausted (96 slots).');
  requireAsset(argumentBits.length<=34,'SCM new-thread arguments exceed local storage.');
  const own=new DataView(new ArrayBuffer(34*4));
  argumentBits.forEach((bits,i)=>own.setInt32(i*4,bits,true));
  const host={startScript:(address:number,args:readonly number[])=>{this.start(address,args);},world:this.world,game:this.game,
   nextRandom:this.random?()=>this.random!.next():undefined,
   loadMission:(id:number)=>this.loadAndLaunchMission(id),launchMission:(label:number)=>{this.start(label);},
   terminateAllWithName:(name:string)=>this.terminateAllWithName(name),objectNames:this.missionSource?.objectNames,
   startStreamedScript:(index:number,args:readonly number[])=>{this.startNewStreamedScript(index,args);},
   skipUnported:(thread:ScmThread,error:MissingWorldAdapter)=>this.onMissingAdapter?.(error,thread)??false};
  // Mission threads address LocalVariablesForCurrentMission; their own
  // m_LocalVars still receive the per-thread timer updates.
  const thread=new ScmThread(options.space??this.scriptSpace,entry,options.base??0,options.mission?this.missionLocals:own,host,this.scriptSpace);
  if(options.mission){thread.usesMissionCleanup=true;thread.thisMustBeTheOnlyMissionRunning=true;}
  const slot:Slot={id:this.idle.shift()!,thread,timers:own,next:this.head};
  if(this.head)this.head.previous=slot;
  this.head=slot;
  return {id:slot.id,thread};
 }
 /** CStreamedScripts::StartNewStreamedScript's thread: it runs over the file's own bytes rather than the
  * script space, with the external flags CRunningScript::SetExternal sets. */
 startStreamed(bytes:Uint8Array,externalType=-1,argumentBits:readonly number[]=[]){
  const {id,thread}=this.start(0,argumentBits,{space:bytes});
  thread.isExternal=true;thread.externalType=externalType;
  return {id,thread};
 }
 /** CStreamedScripts::StartNewStreamedScript (0x470890) for START_NEW_STREAMED_SCRIPT and the script brains: a loaded
  * file starts a thread over its own bytes, with the command's arguments in its locals, and counts one more user; a
  * file that has not streamed in starts nothing. */
 startNewStreamedScript(index:number,argumentBits:readonly number[]=[],externalType=-1){
  const started=this.game.streamedScripts.startNewStreamedScript(index);
  return started?this.startStreamed(started.bytes,externalType,argumentBits):undefined;
 }
 /** Told when an external thread ends, with its brain type (CRunningScript::ShutdownThisScript's m_nExternalType
  * switch): the host clears the ped's or object's has-a-brain flag. */
 onExternalEnded?:(thread:ScmThread)=>void;
 /** LoadAndLaunchMissionInternal (MissionCommands.cpp). The mission block is
  * read over the previous one without clearing, mission locals are wiped and
  * the new thread runs on the next pass. CTimer suspension and
  * CGameLogic::ClearSkip have no runtime counterpart here. */
 loadAndLaunchMission(missionId:number){
  const source=this.missionSource;requireAsset(source,'Mission loading requires ScmRuntime.load with the original MAIN.SCM.');
  if(source.exclusiveMissions>0){if(missionId<=0xffff-3)return;missionId=0xffff-missionId;}
  requireAsset(Number.isInteger(missionId)&&missionId>=0&&missionId<source.offsets.length,`Mission ${missionId} is outside the MultiScriptArray.`);
  const offset=source.offsets[missionId];
  this.scriptSpace.set(source.file.subarray(offset,offset+MISSION_SCRIPT_SIZE),MAIN_SCRIPT_SIZE);
  new Uint8Array(this.missionLocals.buffer).fill(0);
  this.start(MAIN_SCRIPT_SIZE,[],{base:MAIN_SCRIPT_SIZE,mission:true});
  this.game.alreadyRunningAMissionScript=true;
  // LoadAndLaunchMissionInternal ends any trip skip on offer: CGameLogic::ClearSkip(false).
  this.world?.clearSkip?.();
 }
 /** TerminateAllScriptsWithThisName (ScriptCommands.cpp): case-insensitive. */
 terminateAllWithName(name:string){
  const wanted=name.toLowerCase();
  for(let slot=this.head,next:Slot|undefined;slot;slot=next){next=slot.next;if(slot.thread.name.toLowerCase()===wanted){slot.thread.terminated=true;this.retire(slot);}}
 }
 /** The thread running its commands now, which the world's commands can ask about (whether it is a mission's). */
 currentThread?:ScmThread;
 /** CMissionCleanup::Process, run as a mission script ends. SA's is unreversed; Vice City's (reVC) is followed for
  * the state this port keeps, with SA's own lists: the sequences and decision makers a mission made. The host lets
  * go of the mission's peds, cars and objects and puts the camera back. */
 private missionCleanUp(){
  const g=this.game;
  // CMissionCleanup::Process prefix (iOS 0x1001ca0bc): consume a mission's outstanding fade-out.
  // Death/arrest owns its restart fade; otherwise Fade(0.5, 1) and clear only the pad's player-safe bit.
  if(g.scriptHasFadedOut){
   g.scriptHasFadedOut=false;
   if(!this.world?.isPlayerRestarting?.()){
    this.world?.fade(500,1,this.clockMs);g.pads.setPlayerSafe(0,false);this.world?.setPlayerControl?.(0,true);
   }
  }
  g.pedDensityMultiplier=1;g.carDensityMultiplier=1;g.wantedMultiplier=1;
  g.widescreenOn=false;
  // CMissionCleanup::Process, iOS 0x1001ca3c4: civilian traffic returns to ordinary model selection.
  g.forceRandomCarModel=-1;
  for(let slot=1;slot<=MISSION_AUDIO_COUNT;slot++)g.missionAudio.clear(slot);
  g.releaseWeather();
  g.playerInfo.policeBackOff=false;g.playerInfo.everybodyBackOff=false;g.playerInfo.canDoDriveBy=true;
  g.pads.resetMissionButtons();
  g.upsideDownCars.init();g.stuckCars.init();
  g.sequences.cleanUpMissionSequences();g.decisionMakers.cleanUpMissionMakers();
  if(g.introRectangles.missionDictionary)g.introRectangles.removeDictionary();
  this.world?.missionCleanUp?.();
 }
 private retire(slot:Slot){
  if(slot.retired)return;slot.retired=true;
  try{
   // TERMINATE_THIS_SCRIPT on a mission script processes the mission's cleanup list.
   if(slot.thread.usesMissionCleanup)this.missionCleanUp();
   // ShutdownThisScript's sketch: an external thread gives its file's user count back.
   if(slot.thread.isExternal){
    const scripts=this.game.streamedScripts,index=scripts.indexOfMemory(slot.thread.scriptSpace);
    if(index>=0)scripts.at(index).users=Math.max(0,scripts.at(index).users-1);
    this.onExternalEnded?.(slot.thread);
   }
  }catch(error){
   if(!this.onThreadError)throw error;
   this.onThreadError(error,slot.thread);
  }finally{
   // Cleanup calls the browser host. Even if it throws, this slot must leave the scheduler.
   this.game.animBlocks.releaseThread(slot.thread);
   if(slot.previous)slot.previous.next=slot.next;else this.head=slot.next;
   if(slot.next)slot.next.previous=slot.previous;
   this.idle.unshift(slot.id);
   // ShutdownThisScript (0x465AA0) releases the mission-running flag.
   if(slot.thread.thisMustBeTheOnlyMissionRunning)this.game.alreadyRunningAMissionScript=false;
  }
 }
 /** CTheScripts::IsPlayerOnAMission: the global DECLARE_MISSION_FLAG names is 1. */
 playerOnAMission(){const flag=this.game.onAMissionFlag;return !!flag&&flag+4<=this.globals.byteLength&&this.globals.getUint32(flag,true)===1;}
 /** CRunningScript::DoDeathArrestCheck (0x485A50). */
 private deathArrestCheck(thread:ScmThread){
  if(!thread.deathArrestEnabled)return;
  const flag=this.game.onAMissionFlag;
  if(!(flag&&flag+4<=this.globals.byteLength&&this.globals.getUint32(flag,true)===1))return;
  // Without player info there is no restart in progress.
  if(!this.world?.isPlayerRestarting?.())return;
  this.world.clearSmallMessages?.();
  this.globals.setUint32(flag,0,true);
  thread.resetIp();thread.doneDeathArrest=true;
 }
 /** nowMs is CTimer game time; timeStepMs is its per-frame timestep in ms.
  * Call only for a running simulation frame. Waiting scripts' timers still
  * advance. New scripts are prepended and first execute on the next pass. */
 process(nowMs:number,timeStepMs:number,instructionBudget=10000){
  requireAsset(!this.processing,'SCM scheduler cannot be entered recursively.');
  requireAsset(Number.isInteger(nowMs)&&nowMs>=0&&nowMs<=0xffffffff,'Invalid SCM clock.');
  requireAsset(Number.isFinite(timeStepMs)&&timeStepMs>=0&&timeStepMs<=0x7fffffff,'Invalid SCM frame time.');
  requireAsset(Number.isInteger(instructionBudget)&&instructionBudget>0,'Invalid SCM instruction budget.');
  const delta=Math.trunc(timeStepMs);this.processing=true;
  this.clockMs=nowMs;
  const tick=(view:DataView)=>{for(const index of [TIMER_A,TIMER_B]){const at=index*4;view.setInt32(at,view.getInt32(at,true)+delta,true);}};
  try{
   // CTheScripts::Process: the two car watches, fail countdown, text-line reset, mission timers, then threads.
   if(this.world){this.game.upsideDownCars.updateTimers(delta,this.world);this.game.stuckCars.process(nowMs,this.world);}
   // CGarages::Update's door travel, so a script waiting on a door it opened or closed sees it settle.
   this.game.garages.update(delta);
   if(this.game.failCurrentMission)this.game.failCurrentMission--;
   this.game.introRectangles.beginFrame(this.game.introText.useTextCommands);
   this.game.introText.beginFrame();
   // The audio engine's service of the last frame: a sample asked for is in, a playing one may have run out. A
   // line played last frame is first sized from the subtitle that frame left up.
   const world=this.world;
   if(world?.missionAudioLengthMs)this.game.missionAudio.settleLengths(sample=>world.missionAudioLengthMs!(sample,this.game.messages.briefs[0]?.key));
   this.game.missionAudio.service(delta);
   // The streamer's pass: the animation blocks requested last frame are in.
   this.game.animBlocks.service(nowMs);
   tick(this.missionLocals);
   for(let slot=this.head,next:Slot|undefined;slot;slot=next){
    next=slot.next;
    // A script terminated by an earlier thread this pass keeps its list
    // pointers (as native does) but is not processed again.
    if(slot.retired)continue;
    tick(slot.timers);
    const {thread}=slot;
    // CRunningScript::Process before the command loop.
    if(thread.usesMissionCleanup)this.deathArrestCheck(thread);
    if(thread.thisMustBeTheOnlyMissionRunning&&this.game.failCurrentMission===1&&thread.stack.length>0)thread.resetIp();
    this.game.reinitialiseSwitch();
    // A command this runtime has not ported stops that thread where the original would have carried on. The
    // rest of the script keeps running, which is what lets MAIN's own loop go on after a mission gives up.
    // `onUnsupported` is how a host hears about it; without one the command still throws.
    this.currentThread=thread;
    try{if(thread.run(nowMs,instructionBudget,Math.fround(timeStepMs/20))==='waiting-for-scene')break;}
    catch(error){
     if(error instanceof UnsupportedScmCommand&&this.onUnsupported)this.onUnsupported(error,slot.thread);
     else if(!(error instanceof UnsupportedScmCommand)&&this.onThreadError)this.onThreadError(error,slot.thread);
     else throw error;
     this.retire(slot);continue;
    }
    if(thread.terminated)this.retire(slot);
   }
  }finally{this.processing=false;this.currentThread=undefined;}
 }
}

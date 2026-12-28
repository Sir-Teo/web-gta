import type {ScmThread} from './ScmThread';

const oddJobs=new Set(['COPCAR','AMBULAN','FIRETRU','STUNT','RAM_2P','BIKE_2P','CARS_2P','HELI_2P','PEDS_2P']);

/** The replay flags that gate the type-2 request in Android 004E. Each
 * 0417 starts unarmed. The retry menu and in-mission saves are separate. */
export class AndroidMissionAutosave {
 private armed=false;
 private retry=false;
 private oddJob?:1|2;
 private ended=false;
 constructor(private readonly playerOnAMission:()=>boolean){}
 get oddJobPending(){return this.oddJob!==undefined;}
 get oddJobMode(){return this.oddJob;}

 // 0417 resets missionReplaySetting, but leaves the global IsOddJob
 // intact when a streamed activity hands control over to a mission.
 launch(){this.armed=false;this.retry=false;this.ended=false;}
 reset(){this.launch();this.oddJob=undefined;}
 // 03A4, 0x41df4c–94. Sample the declared flag here, before the mission
 // body can set it. The mission wrapper clears it again before 004E.
 named(t:ScmThread){
  if(oddJobs.has(t.name.toUpperCase()))this.oddJob=1;
  if(!this.oddJob&&t.usesMissionCleanup&&!t.isExternal&&this.playerOnAMission())this.armed=true;
 }
 // 0A6F 99 preserves the existing setting. 0A77 clears it even when
 // SaveGameForPause declines a side-job save during a mission.
 checkpoint(mode:number){if(mode!==99)this.armed=true;}
 sideJob(mode:1|2){this.oddJob=mode;this.armed=false;}
 // 00BA and 00BB act on GXT labels before display preferences.
 printed(script:string,key:string,big:boolean){
  if(big&&key==='RACES_8'&&script.toUpperCase()==='MTBIKER')this.retry=true;
  if(this.armed&&key===(big?'M_FAIL':'DES9_42')&&script.toUpperCase()!=='DESERT5')this.retry=true;
 }
 terminate(t:ScmThread){
  // Non-mission 004E and CATALIN bypass the reset at 0x4139a0.
  if(!t.thisMustBeTheOnlyMissionRunning||t.name.toUpperCase()==='CATALIN')return;
  this.ended=true;
 }
 // 0x41396c issues the save before 0x4139a0 clears IsOddJob.
 afterSave(){if(this.ended)this.oddJob=undefined;}
 eligible(t:ScmThread){
  if(!this.ended||!this.armed||this.retry||t.doneDeathArrest)return false;
  const w=t.host?.world,gates=w?.playerMissionGates?.(0);
  return !w?.isPlayerRestarting?.()&&(!gates||gates.statePlaying&&gates.alive);
 }
}

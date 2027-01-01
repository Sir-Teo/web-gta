import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {decodeScmInstruction,readScmHeader} from '../src/assets/scm';
import {androidMissionOrders,restoreOddJobScripts} from '../src/engine/androidMissionOrders';
import {MAIN_SCRIPT_SIZE,ScmRuntime} from '../src/engine/ScmRuntime';
import type {ScmThread,ScmWorldCommands} from '../src/engine/ScmThread';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const header=readScmHeader(file);
const flag=1636;
const wait=[1,0,4,0],end=[0x4e,0];
function launch(id=11,onMission=1,world?:Partial<ScmWorldCommands>){
 const {runtime:r}=ScmRuntime.load(file,world as ScmWorldCommands);
 const g=new DataView(r.scriptSpace.buffer);
 r.game.onAMissionFlag=flag;g.setInt32(flag,onMission,true);
 const save=vi.fn();r.onMissionAutosave=save;
 r.loadAndLaunchMission(id);
 const t=r.active[0].thread;
 return {r,g,save,t};
}
// Execute a real instruction in isolation. Bound fallthrough in the RAM copy
// with a WAIT and restore its original bytes for the remaining checks.
function single(t:ScmThread,at:number){
 t.ip=t.base+at;
 const op=decodeScmInstruction(t.scriptSpace,t.ip);
 const next=t.scriptSpace.slice(op.end,op.end+4);
 t.scriptSpace.set(wait,op.end);
 try{t.run(0,2);}finally{t.scriptSpace.set(next,op.end);}
}
function terminate(r:ScmRuntime,t:ScmThread,at=45){
 t.ip=t.base+at;
 expect(decodeScmInstruction(t.scriptSpace,t.ip).name).toBe('TERMINATE_THIS_SCRIPT');
 r.process(20,20);
}

test('0417 → 03A4 → 004E publishes after cleanup and before the next thread changes globals',()=>{
 const log:string[]=[];
 const {runtime:r}=ScmRuntime.load(file,{fade(){},missionCleanUp(){log.push('cleanup');}});
 const g=new DataView(r.scriptSpace.buffer);
 r.game.onAMissionFlag=flag;
 const launcher=r.start(61948).thread;
 single(launcher,61916); // INTRO1 launcher sets the flag before the mission name
 single(launcher,61948);
 const t=r.active[0].thread;
 expect(t.base).toBe(MAIN_SCRIPT_SIZE);
 expect(r.game.alreadyRunningAMissionScript).toBe(true);
 r.onMissionAutosave=script=>{
  expect(r.missionRunning||r.game.alreadyRunningAMissionScript).toBe(false);
  expect(r.currentThread).toBeUndefined();
  expect(r.active.map(s=>s.thread)).toEqual([launcher]);
  expect(g.getInt32(flag,true)).toBe(0);
  log.push(script);
 };
 single(t,0);
 single(t,473576-455276); // INTRO1 clears g1636 in its cleanup
 expect(log).toEqual([]);
 launcher.ip=61916;r.scriptSpace.set(wait,61923);
 terminate(r,t);
 expect(g.getInt32(flag,true)).toBe(1);
 expect(log).toEqual(['cleanup','INTRO1']);
});

test.each([false,true])('CAT3 autosave samples the mission flag at its name (MAIN launcher %s)',viaMain=>{
 const {runtime:r}=ScmRuntime.load(file);
 r.game.onAMissionFlag=flag;
 const save=vi.fn();r.onMissionAutosave=save;
 if(viaMain){
  // MAIN selects the third robbery after CATALIN. Preserve the ordering
  // of the mission flag write and the 0417 launch.
  const launcher=r.start(65688).thread;
  single(launcher,65688);
  single(launcher,65695);
  launcher.ip=65699;r.scriptSpace.set(wait,65699);
 }else r.loadAndLaunchMission(43);
 const t=r.active[0].thread;
 expect(r.playerOnAMission()).toBe(viaMain);
 single(t,0);
 expect(t.name.toUpperCase()).toBe('CAT3');
 const base=header.missions[43].start;
 single(t,1281232-base); // CAT3 body writes the flag again after SCRIPT_NAME.
 expect(r.playerOnAMission()).toBe(true);
 single(t,1297185-base);
 expect(r.playerOnAMission()).toBe(false);
 terminate(r,t,1279825-base);
 expect(save.mock.calls).toEqual(viaMain?[['CAT3']]:[]);
});

test.each([0,2,-1])('INTRO sets the flag after its name, initial value %i cannot arm it',value=>{
 const {r,t,save}=launch(2,value);
 single(t,0);single(t,47);
 expect(r.playerOnAMission()).toBe(true);
 terminate(r,t);
 expect(save).not.toHaveBeenCalled();
});

test('failure observed before 004E suppresses INTRO1, the next 0417 starts clean',()=>{
 const {r,t,save}=launch();
 single(t,0);single(t,473446-455276);
 terminate(r,t);expect(save).not.toHaveBeenCalled();
 r.loadAndLaunchMission(11);
 const next=r.active[0].thread;
 single(next,0);terminate(r,next);
 expect(save.mock.calls).toEqual([['INTRO1']]);
});

test('mode 99 is inert, INTRO1 mode 1 arms only on the branch before the merge',()=>{
 for(const [initial,at,expected] of [[0,11483,1],[0,11490,0],[1,11490,1]]){
  const {r,t,save}=launch(11,initial);
  single(t,0);single(t,at);
  t.missionAutosave!.checkpoint(99);
  terminate(r,t);
  expect(save).toHaveBeenCalledTimes(expected);
 }
 const {start,end}=header.missions[11],block=file.slice(start,end);
 block[100]^=1;
 expect(androidMissionOrders(11,block)).toBeUndefined();
});

test.each([0,99])('LOWR 0A77 disarms only on the stage 99 reset, stage %i',stage=>{
 const {r,t,save}=launch(9);
 single(t,0);
 t.locals.setInt32(35*4,stage,true);
 t.ip=t.base+9428;
 // Exercise the complete stage check and GOSUB. The outer RETURN
 // reaches the original 004E in place of the longer cleanup.
 t.stack.push(t.base+45);
 r.process(20,20);
 expect(t.locals.getInt32(35*4,true)).toBe(0);
 expect(save).toHaveBeenCalledTimes(stage===99?0:1);
});

test.each([119,120])('school mission %i disarms even though an active mission blocks a side-job save',id=>{
 const {r,t,save}=launch(id);
 const odd=vi.fn();r.onOddJobSave=odd;
 single(t,0);
 // +11 begins the school entry GOSUB. Stop at its destination.
 const op=decodeScmInstruction(t.scriptSpace,t.base+11);
 t.ip=t.base+11;
 t.scriptSpace.set(wait,t.base-Number(op.parameters[0].value));
 t.run(0,2);
 terminate(r,t);
 expect(save).not.toHaveBeenCalled();expect(odd).not.toHaveBeenCalled();
});

test.each(['CRANE1','CRANE2','AMUNAT'])('streamed %s save suppression and the CRANE2 skip',script=>{
 const {r,t,save}=launch();
 single(t,0);r.saveOddJob(2,script);terminate(r,t);
 expect(save).toHaveBeenCalledTimes(script==='CRANE2'?1:0);
});

test.each(['live','restored'])('%s POOL hands IsOddJob through 0417 until mission 004E',source=>{
 const {runtime:r}=ScmRuntime.load(file);
 const save=vi.fn();r.onMissionAutosave=save;
 if(source==='live')r.saveOddJob(2,'POOL');
 else restoreOddJobScripts(r,'POOL');
 expect(r.oddJobPending).toBe(true);
 // An ordinary thread ending in the meantime cannot release the job.
 r.startStreamed(new Uint8Array(end));
 r.process(1,1);
 expect(r.oddJobPending).toBe(true);
 r.game.onAMissionFlag=flag;
 new DataView(r.scriptSpace.buffer).setInt32(flag,1,true);
 r.loadAndLaunchMission(8);
 const pool=r.active[0].thread;
 single(pool,0);expect(pool.name).toBe('POOL2');
 terminate(r,pool);
 expect(save).not.toHaveBeenCalled();
 expect(r.oddJobPending).toBe(false);
 r.loadAndLaunchMission(11);
 const next=r.active[0].thread;
 single(next,0);terminate(r,next);
 expect(save.mock.calls).toEqual([['INTRO1']]);
});

test('an odd job survives CATALIN, then a reached 0A6F can arm the new mission',()=>{
 const {runtime:r}=ScmRuntime.load(file);
 r.restoreOddJob();
 const save=vi.fn(()=>r.oddJobPending);r.onMissionAutosave=save;
 r.loadAndLaunchMission(40);
 const gate=r.active[0].thread;
 single(gate,45);terminate(r,gate,34);
 expect(r.oddJobPending).toBe(true);
 r.loadAndLaunchMission(11);
 const next=r.active[0].thread;
 single(next,0);single(next,11483);terminate(r,next);
 expect(save.mock.calls).toEqual([['INTRO1']]);
 expect(save).toHaveReturnedWith(true);
 expect(r.oddJobPending).toBe(false);
});

test.each(['death','arrest','restart','stopped','external','forced','cleanup'])('no publication on %s',reason=>{
 let restarting=false;
 const {r,t,save}=launch(11,1,{
  playerMissionGates:()=>({alive:reason!=='death',statePlaying:reason!=='stopped'}) as ReturnType<NonNullable<ScmWorldCommands['playerMissionGates']>>,
  isPlayerRestarting:()=>restarting,
  missionCleanUp:()=>{if(reason==='cleanup')throw Error('cleanup failed');}
 });
 t.isExternal=reason==='external';
 r.onThreadError=vi.fn();
 single(t,0);
 if(reason==='arrest'){t.stack.push(t.base+45);restarting=true;}
 if(reason==='restart'){t.deathArrestEnabled=false;restarting=true;}
 if(reason==='forced')r.terminateAllWithName('INTRO1');
 else terminate(r,t);
 expect(save).not.toHaveBeenCalled();
 expect(t.doneDeathArrest).toBe(reason==='arrest');
 expect(r.missionRunning).toBe(false);
});

test.each(['copcar','AMBULAN','FIRETRU','STUNT','RAM_2P','BIKE_2P','CARS_2P','HELI_2P','PEDS_2P','CATALIN'])('%s is excluded',name=>{
 const {r,t,save}=launch();
 t.scriptSpace.set(new TextEncoder().encode(name.padEnd(8,'\0')),t.base+3);
 single(t,0);terminate(r,t);
 expect(save).not.toHaveBeenCalled();
});

test.each([[80,1994870,false],[83,2069546,true],[132,3071401,false]] as const)('Android failure key exceptions in block %i', (id,print,allowed)=>{
 const {r,t,save}=launch(id);
 const at=header.missions[id].start;
 single(t,id===132?3057075-at:0);
 single(t,print-at);
 t.ip=t.base;t.scriptSpace.set(end,t.base);
 r.process(20,20);
 expect(save).toHaveBeenCalledTimes(allowed?1:0);
});

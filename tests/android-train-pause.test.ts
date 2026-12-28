import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {restoreOddJobScripts} from '../src/engine/androidMissionOrders';
import {ScmRuntime} from '../src/engine/ScmRuntime';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function setup(){
 const {runtime:r}=ScmRuntime.load(main);
 const save=vi.fn((name:string)=>[name,r.oddJobMode]);
 r.onPauseSave=save;
 return {r,save};
}

test.each(['TRAIN','SUSPEND','ENEX'])('%s drops the omitted trip thread’s phase without changing the saved vehicle',source=>{
 const {r}=setup(),g=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset);
 g.setInt32(38096,1025,true);
 for(const phase of [1,2]){
  g.setInt32(38092,phase,true);
  expect(r.trainSkipOffered).toBe(false);
  restoreOddJobScripts(r,source,false);
  expect(g.getInt32(38092,true)).toBe(0);
  expect(g.getInt32(38096,true)).toBe(1025);
 }
});

test('the train pad latch spans both engines and the Streak passenger car',()=>{
 const {r,save}=setup();
 for(const model of [449,569,590,400,undefined])r.updateTrainCheckpoint(model);
 expect(save).not.toHaveBeenCalled();
 r.game.onAMissionFlag=1636;new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset).setInt32(1636,1,true);
 for(const model of [538,538,570,537])r.updateTrainCheckpoint(model);
 expect(r.oddJobPending).toBe(false);
 r.restoreOddJob(1);
 for(const model of [undefined,570,570,449,537,537])r.updateTrainCheckpoint(model);
 expect(save.mock.results.map(x=>x.value)).toEqual([['TRAIN',undefined],['TRAIN',1],['TRAIN',1]]);
 expect(r.oddJobMode).toBe(1);
});

test('a mission refusal or restored driver consumes the first request until leaving',()=>{
 const {r,save}=setup();
 r.game.alreadyRunningAMissionScript=true;
 r.updateTrainCheckpoint(537);
 r.game.alreadyRunningAMissionScript=false;
 r.updateTrainCheckpoint(538);
 r.updateTrainCheckpoint(undefined);
 r.updateTrainCheckpoint(538,true);
 r.updateTrainCheckpoint(538);
 expect(save).not.toHaveBeenCalled();
 r.updateTrainCheckpoint(undefined);
 r.updateTrainCheckpoint(537);
 expect(save).toHaveBeenCalledTimes(1);
 r.updateTrainCheckpoint(undefined);
 r.loadAndLaunchMission(11);
 r.updateTrainCheckpoint(538);
 expect(save).toHaveBeenCalledTimes(1);
});

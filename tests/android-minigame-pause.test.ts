import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {restoreOddJobScripts} from '../src/engine/androidMissionOrders';
import type {ScmThread} from '../src/engine/ScmThread';

const bytes=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
const main=bytes('main.scm'),header=readScmHeader(main);
const sites=[
 [4,'BANDIT',1195],[5,'ROULETE',2872],[15,'BBALL',3792],[16,'VIDPOK',1898],[17,'BLACKJ',5033],[18,'WOF',2849],
 [26,'GFSEX',11],[35,'DANCE',18],[60,'AMUNAT',3003],[61,'TATTO',2004],[62,'BARB',2464],[63,'WARROBE',1405],
 [64,'CLOTH',2808],[65,'JFUD',2059],[66,'CARMOD',1835,2740,3428],[67,'CRANE1',695],[68,'CRANE2',740],[69,'CRANE3',489],
] as const;

test('all 20 nonzero 09BD sites save before taking over help and 25 exits restore it without saving',async()=>{
 const img=new Blob([bytes('script.img')]),entries=await readImgIndex(img);
 const {runtime:r}=ScmRuntime.load(main),g=r.game;
 let entriesSeen=0,exits=0;
 for(const [index,name,...offsets] of sites){
  const item=header.streamed[index];
  const entry=entries.find(e=>e.name.toLowerCase()===item.name.toLowerCase()+'.scm')!;
  const block=(await readImgEntry(img,entry)).subarray(0,item.size);
  const ops=decodeScmInstructions(block,0,block.length);
  expect(ops.find(o=>o.name==='SCRIPT_NAME')!.parameters[0].value).toBe(name);
  const commands=ops.filter(o=>o.name==='SET_MINIGAME_IN_PROGRESS');
  expect(commands.filter(o=>o.parameters[0].value).map(o=>o.offset)).toEqual(offsets);
  for(const op of commands){
   const {thread:t}=r.startStreamed(block.slice());
   const enabled=!!op.parameters[0].value;
   t.name=name;t.ip=op.offset;
   t.missionOrders=undefined; // Exclude CRANE3's detach callback on the following instruction.
   // Stop after the original command, before unrelated scene and entity commands.
   t.scriptSpace.set([1,0,4,0],op.end);
   t.isTextBlockOverride=g.miniGameInProgress=!enabled;
   g.miniGameOwner=enabled?undefined:t;
   g.displayNonMiniGameHelpMessages=enabled;
   const save=vi.fn((script:string)=>[script,t.ip,t.isTextBlockOverride,g.miniGameInProgress,g.displayNonMiniGameHelpMessages]);
   r.onPauseSave=save;
   expect(t.run(0,2)).toBe('waiting');
   expect(save).toHaveBeenCalledTimes(enabled?1:0);
   if(enabled){
    entriesSeen++;
    expect(save).toHaveReturnedWith([name,op.offset,false,false,true]);
    expect(g.miniGameOwner===t).toBe(true);
   }else{exits++;expect(g.miniGameOwner).toBeUndefined();}
   expect([t.isTextBlockOverride,g.miniGameInProgress,g.displayNonMiniGameHelpMessages]).toEqual([enabled,enabled,!enabled]);
   expect(r.oddJobPending).toBe(false);
  }
 }
 expect([entriesSeen,exits]).toEqual([20,25]);
});

function run(t:ScmThread){t.ip=0;t.wakeTime=0;t.run(0,2);}
test('09BD repeats for each nonzero command and checks the running mission, independently of the declared flag',()=>{
 const {runtime:r}=ScmRuntime.load(main);
 const {thread:t}=r.startStreamed(Uint8Array.from([0xbd,9,4,2,1,0,4,0]));
 t.name='crane2';
 r.game.onAMissionFlag=1636;new DataView(r.scriptSpace.buffer).setInt32(1636,1,true);
 const save=vi.fn();r.onPauseSave=save;
 run(t);run(t);
 expect(save.mock.calls).toEqual([['CRANE2'],['CRANE2']]);
 r.game.alreadyRunningAMissionScript=true;
 run(t);
 r.game.alreadyRunningAMissionScript=false;
 r.loadAndLaunchMission(11);
 run(t);
 expect(save).toHaveBeenCalledTimes(2);
 expect(r.oddJobPending).toBe(false);
});
test('silent entry does not create a side job or clear an existing one on reload',()=>{
 const {runtime:r}=ScmRuntime.load(main);
 restoreOddJobScripts(r,'BARB',false);
 expect(r.oddJobPending).toBe(false);
 restoreOddJobScripts(r,'AMUNAT',2);
 expect(r.oddJobPending).toBe(true);
 const {thread:t}=r.startStreamed(Uint8Array.from([0xbd,9,4,1,1,0,4,0]));
 t.name='AMUNAT';
 r.onPauseSave=()=>expect(r.oddJobPending).toBe(true);
 run(t);
 expect(r.oddJobPending).toBe(true);
});

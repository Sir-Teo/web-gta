import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmEntityPending,type ScmWorldCommands} from '../src/engine/ScmThread';
import {captureDealer,restoreDealer,restoreOddJobScripts} from '../src/engine/androidMissionOrders';

const read=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
const main=read('main.scm'),header=readScmHeader(main),archive=new Blob([read('script.img')]);
async function stream(index:number){
 const {name,size}=header.streamed[index];
 const entry=(await readImgIndex(archive)).find(e=>e.name.toLowerCase()===name.toLowerCase()+'.scm')!;
 return (await readImgEntry(archive,entry)).subarray(0,size);
}

test('only the original streamed crane blocks get the extra Android commands',async()=>{
 const {runtime}=ScmRuntime.load(main);
 for(const [index,keys] of [[67,[577,590]],[68,[509,522]],[69,[386,399,542,563,1449,1531]]] as const){
  const original=await stream(index),changed=original.slice();
  changed[40]^=1; // same script name and length, different operand
  for(const bytes of [changed,original.subarray(0,-1)])
   expect(runtime.startStreamed(bytes).thread.missionOrders).toBeUndefined();
  expect(runtime.start(0,[],{space:original}).thread.missionOrders).toBeUndefined();
  const {thread}=runtime.startStreamed(original);
  expect([...thread.missionOrders!.keys()]).toEqual(keys);
 }
});

test.each([
 [67,'CRANE1',5,573,590,723],
 [68,'CRANE2',0,505,522,775],
 [69,'CRANE3',3,382,399,517],
] as const)('%i checkpoints only on accepting entry, before phase 2 and fade',async(index,name,phase,start,save,wait)=>{
 const fade=vi.fn();
 const {runtime}=ScmRuntime.load(main,{
  isPlayerPlaying:()=>true,setPlayerControl(){},makePlayerSafe(){},fade,isFading:()=>true
 } as ScmWorldCommands);
 const {thread}=runtime.startStreamed(await stream(index));
 const readPhase=()=>thread.locals.getInt32(phase*4,true);
 const calls:unknown[][]=[];
 runtime.onOddJobSave=(mode,script)=>calls.push([mode,script,thread.ip,readPhase(),runtime.game.miniGameInProgress,fade.mock.calls.length]);
 expect(thread.run(0)).toBe('waiting'); // read SCRIPT_NAME
 thread.locals.setInt32(phase*4,1,true);
 thread.ip=start;
 expect(thread.run(1)).toBe('waiting');
 expect(calls).toEqual([]);
 expect(readPhase()).toBe(1);
 runtime.game.pads.pads[0].triangle=255;
 thread.ip=start;
 expect(thread.run(2)).toBe('waiting');
 expect(thread.ip).toBe(wait);
 expect(readPhase()).toBe(2);
 expect(calls).toEqual([[2,name,save,1,false,0]]);
 expect(thread.run(3)).toBe('waiting');
 expect(calls).toHaveLength(1);
 if(index===67){
  thread.ip=2471;
  expect(thread.run(4)).toBe('terminated');
  expect(readPhase()).toBe(0);
  expect(calls).toHaveLength(1); // Android +2502 is past TERMINATE_THIS_SCRIPT.
 }
});

test('CRANE3 checkpoints on successful exit only, after the detach, teleport and reset',async()=>{
 let playing=true;
 const detach=vi.fn(),position=vi.fn(),heading=vi.fn();
 const {runtime}=ScmRuntime.load(main,{
  isPlayerPlaying:()=>playing,detachPedFromCar:detach,freezePedPosition(){},setPedCoordinates:position,
  setPedVisible(){},setPedCollision(){},setPedProofs(){},setPlayerControl(){},makePlayerSafe(){},
  fade(){},setCharHeading:heading,playerCameraState:()=>({inVehicle:false,enteringCar:false,exitingCar:false}),
 } as ScmWorldCommands);
 const {thread}=runtime.startStreamed(await stream(69));
 expect(thread.run(0)).toBe('waiting');
 const save=vi.fn((mode:number,script:string)=>[mode,script,thread.ip,thread.locals.getInt32(12,true)]);
 runtime.onOddJobSave=save;
 for(const phase of [3,4]){
  playing=phase===3;
  thread.locals.setInt32(12,phase,true);
  thread.ip=1383;
  expect(thread.run(1)).toBe('waiting');
  expect(save).not.toHaveBeenCalled();
 }
 playing=true;
 thread.ip=1383;
 expect(thread.run(2)).toBe('waiting');
 expect(save).toHaveBeenCalledTimes(1);
 expect(save).toHaveReturnedWith([2,'CRANE3',1531,0]);
 for(const fn of [detach,position,heading])expect(fn.mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
});

test.each([
 [5,'ROULETE',1787,1822],
 [7,'ARCADE',261,277],
 [15,'BBALL',1686,1712],
 [16,'VIDPOK',1280,1297],
 [17,'BLACKJ',1654,1701],
 [18,'WOF',1784,1802],
 [21,'POOL',1400,1466],
 [60,'AMUNAT',2620,2679],
 [60,'AMUNAT',2817,2860]
] as const)('stream %i %s from +%i checkpoints before the activity starts',async(index,name,start,save)=>{
 const world={
  playerMissionGates:()=>({statePlaying:true,inControl:true,alive:true}),
  pedPosition:()=>({x:0,y:0,z:0}),pedVehicle:()=>undefined,pedIsStopped:()=>true
 };
 const {runtime}=ScmRuntime.load(main,world as unknown as ScmWorldCommands);
 const bytes=await stream(index),changed=bytes.slice();
 changed[changed.length-1]^=1;
 expect(runtime.startStreamed(changed).thread.missionOrders).toBeUndefined();
 const {thread}=runtime.startStreamed(bytes);
 const label=decodeScmInstructions(bytes,0,bytes.length).find(op=>op.name==='SCRIPT_NAME')!;
 thread.name=String(label.parameters[0].value);
 thread.ip=start;
 runtime.game.pads.pads[0].triangle=255;
 runtime.game.money=50;
 const calls:unknown[][]=[];
 runtime.onOddJobSave=(mode,script)=>{
  calls.push([mode,script,thread.ip,runtime.game.miniGameInProgress]);
  throw new ScmEntityPending('stop at the accepted activity before the following command');
 };
 expect(thread.run(0)).toBe('waiting');
 expect(calls).toEqual([[2,name,save,false]]);
});

test.each([[6,'OTB_MSC',277],[28,'BAR',1106]] as const)('the mode-1 %i %s hook only fires for the exact streamed script',async(index,name,ip)=>{
 const {runtime}=ScmRuntime.load(main);
 const bytes=await stream(index),changed=bytes.slice();
 changed[0]^=1;
 expect(runtime.startStreamed(changed).thread.missionOrders).toBeUndefined();
 const {thread}=runtime.startStreamed(bytes);
 const calls:unknown[]=[];
 runtime.onOddJobSave=(kind,script)=>{
  calls.push([kind,script,thread.ip,runtime.oddJobMode]);
  throw new ScmEntityPending('stop before control, help or activity changes');
 };
 thread.name=name;thread.ip=ip;
 expect(thread.run(0)).toBe('waiting');
 expect(calls).toEqual([[1,name,ip,1]]);
});

test('OTB_MSC keeps control through the 1234 ms Android wait and accepts another visit',async()=>{
 const control=vi.fn(),fade=vi.fn(),save=vi.fn();
 const {runtime}=ScmRuntime.load(main,{
  playerMissionGates:()=>({statePlaying:true,inControl:true,alive:true}),setPlayerControl:control,fade,
  makePlayerSafe(){},stopAllLawEnforcers(){},isFading:()=>true
 } as unknown as ScmWorldCommands);
 runtime.onOddJobSave=save;
 const {thread}=runtime.startStreamed(await stream(6));
 thread.name='OTB_MSC';
 for(const [visit,now] of [5000,9000].entries()){
  thread.ip=261;
  expect(thread.run(now)).toBe('waiting');
  expect([thread.ip,thread.wakeTime]).toEqual([277,now+1234]);
  expect(save).toHaveBeenCalledTimes(visit+1);
  expect(thread.run(now+1233)).toBe('waiting');
  expect(control).toHaveBeenCalledTimes(visit);
  expect(fade).toHaveBeenCalledTimes(visit);
  expect(thread.run(now+1234)).toBe('waiting');
  expect(control).toHaveBeenCalledTimes(visit+1);
  expect(control).toHaveBeenLastCalledWith(0,false);
  expect(fade).toHaveBeenCalledTimes(visit+1);
  expect(save).toHaveBeenCalledTimes(visit+1);
 }
});

test('only the first restart of BAR releases a saved dance without replaying an old score',async()=>{
 const {runtime:r}=ScmRuntime.load(main),globals=new DataView(r.scriptSpace.buffer);
 const {thread:manager}=r.start(154933);
 manager.name='INTMAN';
 const bar=await stream(28);
 for(const script of ['BAR','DANCE']){
  manager.locals.setInt32(0,1,true);
  globals.setUint32(21180,0x80000048,true);
  for(const at of [5000,5004])globals.setInt32(at,17,true);
  restoreOddJobScripts(r,script,1);
  expect(globals.getUint32(21180,true)).toBe(script==='DANCE'?0x48:0x80000048);
  expect(manager.locals.getInt32(0,true)).toBe(0);
  expect(r.oddJobMode).toBe(1);
  for(const expected of [1,0]){
   const {thread}=r.startStreamed(bar.slice());
   thread.ip=106;
   thread.scriptSpace.set([1,0,4,0],113);
   thread.run(0,2);
   expect([2,16].map(i=>thread.locals.getInt32(i*4,true))).toEqual([expected,expected]);
  }
 }
});

test('load releases only the originating external job and returns INTMAN to the interior launcher',()=>{
 const {runtime}=ScmRuntime.load(main);
 const g=new DataView(runtime.scriptSpace.buffer);
 const {thread}=runtime.start(154933);
 thread.name='INTMAN';
 thread.locals.setInt32(0,1,true);
 for(const at of [7712,37848])g.setInt32(at,1,true);
 for(const at of [5000,5004])g.setInt32(at,6,true);
 const flags=()=>[g.getInt32(7712,true),g.getInt32(37848,true),thread.locals.getInt32(0,true)];
 restoreOddJobScripts(runtime,'CRANE2');
 expect(flags()).toEqual([1,1,1]);
 restoreOddJobScripts(runtime,'BBALL');
 expect(flags()).toEqual([0,1,1]);
 restoreOddJobScripts(runtime,'POOL');
 expect(flags()).toEqual([0,0,0]);
 thread.locals.setInt32(0,1,true);
 g.setInt32(5000,0,true);
 restoreOddJobScripts(runtime,'AMUNAT');
 expect(flags()).toEqual([0,0,1]);
 g.setInt32(5000,6,true);
 restoreOddJobScripts(runtime,'AMUNAT');
 expect(flags()).toEqual([0,0,0]);
});

test.each([false,true])('CRANE3 uses web global byte offsets and preserves the original jumps (playing %s)',async playing=>{
 const attach=vi.fn(),detach=vi.fn(),freeze=vi.fn();
 const {runtime}=ScmRuntime.load(main,{
  isPlayerPlaying:()=>playing,attachPedToObject:attach,detachPedFromCar:detach,freezePedPosition:freeze,
  setPedCoordinates(){},setPedVisible(){},setPedCollision(){},setPedProofs(){},setPlayerControl(){},makePlayerSafe(){},
  fade(){},isFading:()=>true,setCharHeading(){},playerCameraState:()=>({inVehicle:false,enteringCar:false,exitingCar:false}),
 } as ScmWorldCommands);
 const piece=(model:string)=>runtime.game.objects.create(model,{x:0,y:0,z:0},{external:false,missionCleanup:false}).handle;
 const dock=piece('MAGNOCRANE_01'),base=piece('QUARRY_CRANEBASE');
 // Deliberately leave local zero empty. The APK checks the dock global and
 // uses the quarry global for the mount, independently of the local argument.
 const bytes=await stream(69),original=bytes.slice();
 const {thread}=runtime.startStreamed(bytes);
 thread.writeInt({type:2,value:12},72);
 thread.writeInt({type:2,value:10908},dock);
 thread.writeInt({type:2,value:10960},base);
 thread.ip=538;
 expect(thread.run(0)).toBe('waiting');
 expect(thread.ip).toBe(705); // original fade loop
 expect(attach).toHaveBeenCalledTimes(playing?1:0);
 expect(freeze).toHaveBeenCalledTimes(playing?1:0);
 if(playing){
  expect(attach).toHaveBeenCalledWith(72,base,{x:0,y:0,z:2},0,2*Math.PI,0);
  expect(attach.mock.invocationCallOrder[0]).toBeLessThan(freeze.mock.invocationCallOrder[0]);
  expect(freeze).toHaveBeenCalledWith(72,true);
  thread.ip=1443;
  expect(thread.run(0)).toBe('waiting');
  expect(thread.ip).toBe(135);
  expect(detach).toHaveBeenCalledExactlyOnceWith(72);
  expect(freeze).toHaveBeenLastCalledWith(72,false);
  expect(detach.mock.invocationCallOrder[0]).toBeLessThan(freeze.mock.invocationCallOrder[1]);
 }
 expect(bytes).toEqual(original);
});

test.each([
 [5,'ROULETE',730,17,2,19,-340],
 [17,'BLACKJ',862,29,100,30,1],
 [18,'WOF',15865,19,100,0,0],
] as const)('resumed %s %s preserves the chosen limit and chip for the first deal only',async(index,name,ready,slot,unit,chip,first)=>{
 const {runtime}=ScmRuntime.load(main);
 const bytes=await stream(index);
 const instruction=decodeScmInstructions(bytes,0,bytes.length).find(i=>i.offset===ready)!;
 for(let tier=0;tier<5;tier++){
  const {thread}=runtime.startStreamed(bytes);
  const original=thread.missionOrders;
  thread.name=name;
  const limit=unit*10**tier;
  thread.locals.setInt32(4*slot,limit,true);
  const saved=captureDealer(thread,'table')!;
  expect(saved).toEqual({key:'table',script:name,limit});
  thread.locals.setInt32(4*slot,0,true);
  restoreDealer(thread,{...saved,limit:123});
  expect(thread.missionOrders).toBe(original);
  restoreDealer(thread,saved);
  thread.missionOrders!.get(ready)!(thread,instruction);
  expect(thread.locals.getInt32(4*slot,true)).toBe(limit);
  if(chip)expect(thread.locals.getInt32(4*chip,true)).toBe(name==='ROULETE'?first-tier:limit/100);
  expect(thread.missionOrders).toBe(original);
 }
});

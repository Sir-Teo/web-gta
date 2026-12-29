import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {readScmHeader} from '../src/assets/scm';
import {canSuspendActivity,restoreOddJobScripts} from '../src/engine/androidMissionOrders';
import {ScmRuntime} from '../src/engine/ScmRuntime';

const read=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
const main=read('main.scm');
function setup(area:number){
 const {runtime:r}=ScmRuntime.load(main);
 const {thread:manager}=r.start(154933);
 manager.name='INTMAN';
 manager.locals.setInt32(0,1,true);
 const g=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
 for(const at of [5000,5004])g.setInt32(at,area,true);
 return {r,g,manager};
}
async function stream(index:number){
 const img=new Blob([read('script.img')]),entries=await readImgIndex(img);
 const {name,size}=readScmHeader(main).streamed[index];
 const entry=entries.find(e=>e.name.toLowerCase()===name.toLowerCase()+'.scm')!;
 return (await readImgEntry(img,entry)).subarray(0,size);
}

test('suspension leaves the last checkpoint in place while a streamed game or shop still owns input',async()=>{
 const {r,g}=setup(9);
 const allowed=()=>canSuspendActivity(r);
 expect(allowed()).toBe(true);
 const {thread}=r.startStreamed(await stream(65));
 thread.name='JFUD';
 r.game.miniGameOwner=thread;
 r.game.miniGameInProgress=true;
 g.setInt32(40184,4,true);
 expect(allowed()).toBe(false);
 g.setInt32(40184,2,true);
 expect(allowed()).toBe(true);
 r.game.menus.numInUse=1;
 expect(allowed()).toBe(false);
 r.game.menus.numInUse=0;
 r.game.pads.setPlayerSafe(0,true);
 expect(allowed()).toBe(false);
 r.game.pads.setPlayerSafe(0,false);
 expect(allowed()).toBe(true);
 thread.scriptSpace[100]^=1;
 expect(allowed()).toBe(false);
 r.game.miniGameInProgress=false;
 r.game.miniGameOwner=undefined;
 expect(allowed()).toBe(true);
 r.start(100).thread.name='POOL2';
 expect(allowed()).toBe(false);
});

test('suspension waits for the group photographer to return CJ’s camera and film',async()=>{
 let ammo=17;
 const {runtime:r}=ScmRuntime.load(main,{
  fade(){},setPhotoCameraEffect(){},setPedCurrentWeapon(){},
  pedWeaponAmmo:()=>ammo,removeWeaponFromPed:()=>{ammo=0;},
  givePedWeapon:(_,weapon,count)=>{if(weapon===43)ammo=count;},
 });
 const {thread:t}=r.startStreamed(await stream(75));
 t.run(0,20);
 expect(t.name).toBe('CAMERA');
 const snapshot=()=>[t.locals.getInt32(2*4,true),ammo,r.canSuspendActivity()];
 const run=(at:number,now=0)=>{
  t.ip=at;t.stack.push(108); // Return from the photo subroutine to the loop WAIT.
  t.run(now,20);
 };
 t.locals.setInt32(2*4,4,true);
 expect(snapshot()).toEqual([4,17,true]);
 run(2761);
 expect(snapshot()).toEqual([5,0,false]);
 run(2913);
 expect(snapshot()).toEqual([6,0,false]);
 run(3239);
 expect(r.game.takePhoto).toBe(true);
 expect(snapshot()).toEqual([6,0,false]);
 t.run(100,20);
 expect(snapshot()).toEqual([7,0,false]);
 run(3349,100);
 expect(snapshot()).toEqual([0,17,true]);
});

test('suspension frees omitted ball, counter and table owners but preserves unrelated activity flags',()=>{
 const {r,g,manager}=setup(12);
 const guards=[7712,37848,35468,36868,37760,6092,36828,37800,40132,40184];
 for(const offset of guards)g.setInt32(offset,17,true);
 g.setUint32(21180,0x80000048,true);
 restoreOddJobScripts(r,'SUSPEND',false,12);
 expect(guards.map(offset=>g.getInt32(offset,true))).toEqual(guards.map(()=>0));
 expect(g.getUint32(21180,true)).toBe(0x80000048);
 expect(manager.locals.getInt32(0,true)).toBe(0);
 expect(r.oddJobPending).toBe(false);
});

test('the door request preserves the pending mode, ignores the declared flag and skips a running mission',()=>{
 const {r,g}=setup(6);
 r.game.onAMissionFlag=1636;g.setInt32(1636,1,true);
 const save=vi.fn((source:string)=>[source,r.oddJobMode]);
 r.onPauseSave=save;
 r.saveForPause('ENEX');
 expect(r.oddJobPending).toBe(false);
 r.restoreOddJob(1);
 r.saveForPause('ENEX');
 expect(r.oddJobMode).toBe(1);
 r.game.alreadyRunningAMissionScript=true;
 r.saveForPause('ENEX');
 r.game.alreadyRunningAMissionScript=false;
 r.loadAndLaunchMission(11);
 r.saveForPause('ENEX');
 expect(save.mock.results.map(v=>v.value)).toEqual([['ENEX',undefined],['ENEX',1]]);
});

test.each([
 [9,9,9,0], // delayed at the destination marker, shop is already running
 [9,9,0,1], // just returned outdoors, before the first INTMAN tick
 [9,9,6,1], // the script still has both globals from the old room
 [9,6,9,1], // cleanup in progress
 [0,0,0,1],
])('INTMAN stored area %i, ped area %i, destination %i restores phase %i',(stored,ped,area,phase)=>{
 const {r,g,manager}=setup(stored);
 g.setInt32(5000,ped,true);
 for(const at of [40132,40184,6092,36828,37800])g.setInt32(at,2,true);
 restoreOddJobScripts(r,'ENEX',false,area);
 expect(manager.locals.getInt32(0,true)).toBe(phase);
 expect([5004,5000].map(at=>g.getInt32(at,true))).toEqual([stored,ped]);
 expect([40132,40184,6092,36828,37800].map(at=>g.getInt32(at,true))).toEqual([0,0,0,0,0]);
 expect(r.oddJobPending).toBe(false);
});

test('a door save at BAR1 does not imitate a dance save or consume the first round',async()=>{
 const {r,g}=setup(17);
 g.setUint32(21180,0x80000048,true);
 restoreOddJobScripts(r,'ENEX',1,17);
 expect(r.oddJobMode).toBe(1);
 expect(g.getUint32(21180,true)).toBe(0x80000048);
 const {thread}=r.startStreamed(await stream(28));
 thread.ip=106;
 thread.scriptSpace.set([1,0,4,0],113);
 thread.run(0,2);
 expect([2,16].map(i=>thread.locals.getInt32(i*4,true))).toEqual([0,0]);
});

test('a door save releases the old POOL guard so the real BAR2 script can start only once',async()=>{
 const {r,g}=setup(11);
 const block=await stream(21);
 const start=()=>{
  const {thread}=r.startStreamed(block);
  const result=thread.run(0,20);
  expect(thread.name).toBe('POOL');
  return result;
 };
 expect(start()).toBe('waiting');
 expect(g.getInt32(37848,true)).toBe(1);
 expect(start()).toBe('terminated');
 restoreOddJobScripts(r,'ENEX',false,11);
 expect(g.getInt32(37848,true)).toBe(0);
 expect(start()).toBe('waiting');
 expect(start()).toBe('terminated');
});

import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import type {ScmObject} from '../src/engine/ScmObjects';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const block=readScmHeader(script).missions[69]; // STEAL4
const sites=decodeScmInstructions(script,block.start,block.end).filter(op=>op.opcode===0x815);

function stage(){
 const wake=vi.fn<NonNullable<ScmMissionWorld['wakeCargoNearObject']>>();
 const ground=vi.fn(()=>6.25);
 const clear=vi.fn<(object:ScmObject)=>void>();
 const prepare=vi.fn<NonNullable<ScmMissionWorld['prepareObjectClearance']>>(object=>()=>clear(object));
 const {runtime}=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,
  {wakeCargoNearObject:wake,groundLevel:ground,prepareObjectClearance:prepare} as unknown as ScmMissionWorld);
 const globals=new DataView(runtime.scriptSpace.buffer);
 function move(site:typeof sites[number],z:number,opcode=site.opcode){
  const object=runtime.game.objects.create('magnoCrane_03',{x:-1586,y:84,z:6},{external:false,missionCleanup:false});
  const [handle,xVar,yVar,zVar]=site.parameters.map(p=>Number(p.value));
  globals.setInt32(handle,object.handle,true);
  globals.setFloat32(xVar,-1585.75,true);globals.setFloat32(yVar,82,true);globals.setFloat32(zVar,z,true);
  const space=new Uint8Array(site.end-site.offset+2);
  space.set(script.subarray(site.offset,site.end));
  new DataView(space.buffer).setUint16(0,opcode,true);
  space.set([0x4e,0],space.length-2);
  const {thread}=runtime.start(0,[],{space});
  const result=thread.run(0,5,.5);
  if(result==='waiting'){
   expect(object.position).toEqual({x:-1586,y:84,z:6});
   expect(object.velocity).toEqual({x:0,y:0,z:0});
   expect(wake).not.toHaveBeenCalled();
   expect(clear).not.toHaveBeenCalled();
   expect(thread.run(1,5,.5)).toBe('terminated');
  }else expect(result).toBe('terminated');
  return object;
 }
 return {move,wake,ground,clear,prepare};
}

test('all six STEAL4 crane moves scan at the destination after writing speed and before changing position',()=>{
 expect(sites).toHaveLength(6);
 const {move,wake,ground,clear}=stage();
 clear.mockImplementation(moved=>expect(moved.position).toEqual({x:-1585.75,y:82,z:6.25}));
 wake.mockImplementation((moved,to)=>{
  expect(moved.position).toEqual({x:-1586,y:84,z:6});
  expect(moved.velocity).toEqual({x:.5,y:-1,z:.5});
  expect(to).toEqual({x:-1585.75,y:82,z:6.25});
 });
 for(const [n,site] of sites.entries()){
  const object=move(site,n===0?-100:6.25);
  expect(wake).toHaveBeenCalledTimes(n+1);
  expect(wake.mock.calls[n][0]).toBe(object);
  expect(clear).toHaveBeenCalledTimes(n+1);
  expect(clear.mock.calls[n][0]).toBe(object);
  expect(object.position).toEqual({x:-1585.75,y:82,z:6.25});
 }
 expect(ground).toHaveBeenCalledExactlyOnceWith(-1585.75,82,1000);
});

test('ordinary SET_OBJECT_COORDINATES does not mark sectors or inject speed',()=>{
 const {move,wake}=stage();
 const object=move(sites[0],20,scmOpcode('SET_OBJECT_COORDINATES'));
 expect(object.position).toEqual({x:-1585.75,y:82,z:20});
 expect(object.velocity).toEqual({x:0,y:0,z:0});
 expect(wake).not.toHaveBeenCalled();
});

test('01BC resolves low Z and clears after the move without 0815 velocity or cargo activation',()=>{
 const {move,wake,ground,clear}=stage();
 clear.mockImplementation(o=>expect(o.position).toEqual({x:-1585.75,y:82,z:6.25}));
 const object=move(sites[0],-100,scmOpcode('SET_OBJECT_COORDINATES'));
 expect(ground).toHaveBeenCalledExactlyOnceWith(-1585.75,82,1000);
 expect(clear).toHaveBeenCalledExactlyOnceWith(object);
 expect(object.velocity).toEqual({x:0,y:0,z:0});
 expect(wake).not.toHaveBeenCalled();
});

test('waiting for a collision model retries 0815 without applying the first move twice',()=>{
 const {move,wake,prepare,clear}=stage();
 prepare.mockReturnValueOnce(undefined);
 const object=move(sites[0],6.25);
 expect(prepare).toHaveBeenCalledTimes(2);
 expect(object.velocity).toEqual({x:.5,y:-1,z:.5});
 expect(wake).toHaveBeenCalledTimes(1);
 expect(clear).toHaveBeenCalledExactlyOnceWith(object);
});

test.each(['SET_OBJECT_COORDINATES','SET_OBJECT_COORDINATES_AND_VELOCITY'] as const)(
 '%s ignores invalid handles before any ground, collision or speed work',name=>{
  const {runtime}=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{} as ScmMissionWorld);
  const [site]=sites,space=new Uint8Array(site.end-site.offset+2);
  space.set(script.subarray(site.offset,site.end));space.set([0x4e,0],space.length-2);
  new DataView(space.buffer).setUint16(0,scmOpcode(name),true);
  const [handle,,,z]=site.parameters.map(p=>Number(p.value));
  const object=runtime.game.objects.create(1380,{x:0,y:0,z:0},{external:false,missionCleanup:false});
  runtime.game.objects.remove(object.handle);
  const globals=new DataView(runtime.scriptSpace.buffer);
  globals.setFloat32(z,-100,true);
  for(const id of [-1,object.handle]){
   globals.setInt32(handle,id,true);
   expect(runtime.start(0,[],{space}).thread.run(0,5,.5)).toBe('terminated');
  }
 });

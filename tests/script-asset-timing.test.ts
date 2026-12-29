import {readFileSync} from 'node:fs';
import {test,expect,vi} from 'vitest';
import {readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmEntityPending,ScmScenePending} from '../src/engine/scmErrors';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmMission} from '../src/simulation/ScmMission';

const int=(n:number)=>[1,n&255,(n>>>8)&255,(n>>>16)&255,n>>>24];
const local=(n:number)=>[3,n,0],global=(n:number)=>[2,n,0];
const op=(name:string,...args:number[][])=>{const code=scmOpcode(name);return [code&255,code>>>8,...args.flat()];};
const add=op('ADD_VAL_TO_INT_VAR',global(16),int(1)),wait=op('WAIT',int(0));
const read=op('GET_CHAR_HEADING',int(1),local(5));
const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

test('several pending vehicles finish before a grid reference is deleted in the same mission turn',async()=>{
 const removed:any[]=[],cars:any[]=[];
 const m=new ScmMission(file,{infoLabels:['TEST'],population:[]} as any,{
  playerPed:()=>({position:{x:0,y:0,z:0}}),suspendForStreaming:vi.fn(),
  spawnScriptVehicle:async()=>{const car={};cars.push(car);return car;},scriptVehicleAlive:()=>true,
  removeScriptVehicle:(c:unknown)=>removed.push(c)
 } as any);
 const r=m.runtime;
 const vehicle=(n:number)=>[...op('CREATE_CAR',int(510),int(0),int(0),int(0),local(n)),...op('SET_CAR_TRACTION',local(n),[6,0,0,0,64])];
 const start=12000;
 r.scriptSpace.set([...vehicle(0),...vehicle(1),...op('DELETE_CAR',local(0)),...op('GET_GAME_TIMER',local(2)),...wait,...add,...wait],start);
 const slot=r.start(start);
 const current=r.process(173,33.4);
 expect(removed).toHaveLength(0);
 await current;
 expect(removed).toEqual([cars[0]]);expect(cars).toEqual([{carTraction:2},{carTraction:2}]);
 expect(slot.thread.locals.getInt32(8,true)).toBe(173);
 expect(slot.thread.locals.getInt32(128,true)).toBe(33);
 expect(r.missionLocals.getInt32(128,true)).toBe(33);
});

test('resuming an asset keeps the same script pass, timer and WAIT boundary',async()=>{
 let done=false;
 const ready=Promise.resolve().then(()=>{done=true;});
 const world={pedHeading:()=>{if(!done)throw new ScmEntityPending('ped',ready);return 77;}};
 const bytes=new Uint8Array(512),values=new DataView(bytes.buffer);
 bytes.set([...add,...read,...op('GET_GAME_TIMER',local(2)),...wait,...add,...wait],128);
 bytes.set([...add,...wait,...wait],256);
 const r=new ScmRuntime(bytes,world as any),other=r.start(256),current=r.start(128);
 const pass=r.process(1900,33.4);
 expect(values.getInt32(16,true)).toBe(1);
 expect(other.thread.locals.getInt32(128,true)).toBe(0);
 await pass;
 expect(values.getInt32(16,true)).toBe(2);
 expect(current.thread.locals.getInt32(8,true)).toBe(1900);
 for(const slot of [current,other])expect(slot.thread.locals.getInt32(128,true)).toBe(33);
 r.process(1933,33.4);expect(values.getInt32(16,true)).toBe(3);
});

test('ordinary gameplay readiness still waits a tick and scene transfers stop the pass',()=>{
 for(const scene of [false,true]){
  const world={pedHeading:()=>{throw scene?new ScmScenePending():new ScmEntityPending('still moving');}};
  const bytes=new Uint8Array(512);bytes.set([...read,...wait],128);bytes.set([...add,...wait],256);
  const r=new ScmRuntime(bytes,world as any);r.start(256);const {thread}=r.start(128);
  expect(r.process(123,33)).toBeUndefined();
  expect(thread.ip).toBe(128);expect(new DataView(bytes.buffer).getInt32(16,true)).toBe(scene?0:1);
 }
});

test('a pending entity does not replenish the script instruction budget',async()=>{
 let done=false;
 const ready=Promise.resolve().then(()=>{done=true;});
 const bytes=new Uint8Array(512);bytes.set([...add,...read,...wait],128);
 const r=new ScmRuntime(bytes,{pedHeading:()=>{if(!done)throw new ScmEntityPending('ped',ready);return 77;}} as any);
 r.start(128);
 await expect(r.process(123,33,2)).rejects.toThrow('watchdog');
 expect(r.currentThread).toBeUndefined();
});

test('repeated pending reads cannot retry one command indefinitely',async()=>{
 const bytes=new Uint8Array(512);bytes.set([...read,...wait],128);
 let attempts=0;
 const r=new ScmRuntime(bytes,{pedHeading:()=>{
  if(++attempts<=10)throw new ScmEntityPending('ped',Promise.resolve());
  return 42;
 }} as any);
 const {thread}=r.start(128);
 await expect(r.process(123,33,3)).rejects.toThrow('watchdog');
 expect(attempts).toBe(3);
 expect(thread.ip).toBe(128);
 expect(thread.locals.getInt32(128,true)).toBe(33);
 expect(r.currentThread).toBeUndefined();
});

test.each([false,true])('host holds the script turn until the vehicle and subsequent model request settle (reload %s)',async reload=>{
 let current=true,asset!:()=>void,models!:()=>void,held:Promise<void>|undefined;
 const model=new Promise<void>(resolve=>{models=resolve;}),body:{carTraction?:number}={};
 const suspendForStreaming=(p:Promise<void>)=>{held=p;void p.finally(()=>{if(held===p)held=undefined;});};
 const loaded=vi.fn();
 const m=new ScmMission(file,{infoLabels:['TEST'],population:[]} as any,{
  isCurrentMission:()=>current,suspendForStreaming,playerPed:()=>({position:{x:0,y:0,z:0}}),
  spawnScriptVehicle:()=>new Promise(resolve=>{asset=()=>resolve(body);}),scriptVehicleAlive:()=>true,
  clearScriptPedEvents:loaded
 } as any);
 const r=m.runtime;
 let flushed=false;
 r.world!.loadAllModelsNow=()=>{if(!flushed){flushed=true;suspendForStreaming(model);throw new ScmScenePending();}};
 const entry=readScmHeader(file).entry;
 r.scriptSpace.set([...op('CREATE_CAR',int(510),int(0),int(0),int(0),local(0)),...op('SET_CAR_TRACTION',local(0),[6,0,0,0,64]),
  ...op('LOAD_ALL_MODELS_NOW'),...op('GET_GAME_TIMER',local(2)),...wait],entry);
 expect(m.step(173,33.4)).toBe(held);
 expect(held).toBeDefined();expect(loaded).not.toHaveBeenCalled();
 const original=held;current=!reload;asset();
 await original;
 expect(m.stopped).toBeUndefined();
 if(reload){
  expect(flushed).toBe(false);expect(body.carTraction).toBeUndefined();
  expect(loaded).not.toHaveBeenCalled();expect(held).toBeUndefined();return;
 }
 expect(body.carTraction).toBe(2);
 expect(held).toBe(model);
 expect(loaded).toHaveBeenCalledTimes(1);
 models();await model;
 expect(held).toBeUndefined();
 expect(m.step(206,33.4)).toBeUndefined();
 expect(m.stopped).toBeUndefined();
 expect(r.active[0].thread.locals.getInt32(8,true)).toBe(206);
});

test('an interrupted script keeps the saved successor even after its id has been reused',async()=>{
 let done=false;
 const bytes=new Uint8Array(512),values=new DataView(bytes.buffer);
 bytes.set([...read,...wait],128);bytes.set([...add,...wait],256);
 const r=new ScmRuntime(bytes,{pedHeading:()=>{
  if(!done){
   r.terminateAllWithName('retire');
   r.start(256);
   throw new ScmEntityPending('ped',Promise.resolve().then(()=>{done=true;}));
  }
  return 0;
 }} as any);
 r.start(256);r.start(256).thread.name='retire';r.start(128);
 await r.process(123,33);
 expect(values.getInt32(16,true)).toBe(0);
});

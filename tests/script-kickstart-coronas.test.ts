import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {NativeCoronas} from '../src/world/nativeCoronas';

test('KICKSTA keeps a distinct stable corona for every uncollected point in its DRAW_CORONA loop',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,
  {clearScriptSkip:()=>{},playerPed:()=>({health:100,position:{x:0,y:0,z:0}})} as any);
 const r=m.runtime;r.loadAndLaunchMission(129);new DataView(r.scriptSpace.buffer).setInt32(12,1,true);
 const t=r.active[0].thread;
 // Initialize the 33 markers, then run the original drawing loop up to its RETURN.
 t.ip=t.base+155;t.locals.setFloat32(249*4,1.5,true);
 expect(t.run(0)).toBe('waiting');
 t.scriptSpace.set([1,0,4,0],t.base+8439);
 const draw=(now:number)=>{
  const start=m.scriptCoronas.length;
  t.ip=t.base+7904;
  expect(t.run(now)).toBe('waiting');
  return m.scriptCoronas.slice(start);
 };
 const first=draw(1),ids=first.map(c=>c.id);
 expect(first).toHaveLength(33);
 expect(new Set(ids).size).toBe(33);
 // The first two Android XY offsets after float32 rounding.
 expect(ids[1]-ids[0]).toBe(55028636-54753668);
 const coronas=new NativeCoronas();
 for(const c of first)coronas.register({...c,intensity:255,range:450},[-1473,1565,1052]);
 expect(coronas.count).toBe(33);
 t.locals.setInt32(182*4,1,true);
 expect(draw(2).map(c=>c.id)).toEqual(ids.slice(1));
});

test('neighbouring corona sites on different threads do not alias a one-unit position change',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{} as any);
 const draw=(x:number)=>{
  const op=scmOpcode('DRAW_CORONA');
  const f=(v:number)=>[6,...new Uint8Array(new Float32Array([v]).buffer)];
  const space=new Uint8Array([op&255,op>>8,...f(x),...f(-2999),...f(3),...f(1),4,0,4,0,4,1,4,2,4,3,1,0,4,0]);
  const t=m.runtime.start(0,[],{space}).thread;
  expect(t.run(0)).toBe('waiting');
  return m.scriptCoronas.at(-1)!.id;
 };
 expect(draw(1)).not.toBe(draw(0));
});

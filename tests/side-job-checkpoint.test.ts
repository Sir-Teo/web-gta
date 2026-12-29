import {readFileSync} from 'node:fs';
import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmThread} from '../src/engine/ScmThread';
import {captureCampaign,restoreCampaign} from '../src/simulation/campaignCheckpoint';
import {Progression} from '../src/simulation/Progression';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponInventory} from '../src/weapons/Inventory';

beforeAll(async()=>{await RAPIER.init();});
const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function fixture(){
 let raw:string|null=null;
 const sim=new Simulation(),storage={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value;}};
 const progress=(fresh=false)=>new Progression(new WeaponInventory(),sim,storage,fresh);
 const load=(fresh=false)=>{
  const p=progress(fresh),{runtime:r,header}=ScmRuntime.load(file);
  r.game.zones.load(['TEST']);r.start(header.entry).thread.name='MAIN';p.bindScriptProgress(r);
  const run=(id:number,offset:number,count:number,locals=new DataView(new ArrayBuffer(4096)))=>{
   const base=header.missions[id].start;
   const thread=new ScmThread(file,base+offset,base,locals,{game:r.game,startScript(){}},r.scriptSpace);
   expect(()=>thread.run(0,count)).toThrow(/watchdog/);
   return thread.ip-base;
  };
  const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
  return {p,r,run,stats:r.game.stats,globals,at:(offset:number)=>globals.getInt32(offset,true)};
 };
 return {sim,load,progress,edit:(data:object)=>{raw=JSON.stringify({...JSON.parse(raw!),...data});}};
}

test('an early compact autosave preserves the burglary haul and blocks another $3000 award',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  locals.setInt32(34*4,7200,true);locals.setInt32(48*4,12,true);
  a.run(125,4462,9,locals);a.run(125,5716,1);
  expect(a.p.save()).toBe(true);expect(f.progress().save()).toBe(true);
  const b=f.load();
  expect([b.at(7160),b.at(7164),b.at(5960)]).toEqual([7200,12,0]);
  expect([40,41,191,194].map(i=>b.stats.get(i))).toEqual([7200,7200,1,12]);
  locals.setInt32(34*4,3200,true);locals.setInt32(48*4,8,true);
  b.run(125,4462,9,locals);b.run(125,8390,1);b.run(125,8433,1);
  expect(b.p.save()).toBe(true);
  const c=f.load();
  expect(c.r.game.playerInfo.doesNotGetTired).toBe(true);
  expect(c.run(125,8372,3)).toBe(8440);
  expect([c.at(7160),c.at(7164),c.stats.get(40),c.stats.get(41)]).toEqual([10400,20,7200,10400]);
 }finally{f.sim.dispose();}
});

test('PIMP keeps earnings and level, TRUCK resumes the eighth delivery and each progress award stays spent',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  locals.setFloat32(527*4,320,true);locals.setInt32(49*4,10,true);
  a.run(127,12772,1);a.run(127,29665,1,locals);a.run(127,35162,1,locals);a.run(127,37857,2);
  locals.setInt32(83*4,1000,true);
  for(let i=0;i<7;i++){a.run(117,16579,1);a.run(117,16729,2,locals);}
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect(b.r.game.cheats.isActive(90)).toBe(true);
  expect(b.run(127,37833,3)).toBe(37868);
  expect([36,171,210].map(i=>b.stats.get(i))).toEqual([320,1,10]);
  expect([b.at(32636),b.at(5968),b.stats.get(161),b.stats.get(162)]).toEqual([7,0,7,7000]);
  b.run(117,16579,1);b.run(117,16673,1);b.run(117,16729,2,locals);
  expect(b.p.save()).toBe(true);
  const c=f.load();
  expect([c.at(32636),c.stats.get(161),c.stats.get(162)]).toEqual([8,8,8000]);
  expect(c.run(117,16645,3)).toBe(16687);
 }finally{f.sim.dispose();}
});

test('legacy compact reward booleans recover spent guards without inventing totals',()=>{
 const f=fixture();
 try{
  expect(f.progress().save()).toBe(true);
  f.edit({rewards:{doesNotGetTired:true,pimp:true},sideJobs:undefined});
  const a=f.load();
  expect([a.at(5960),a.at(7964),a.at(5968),a.at(7160),a.stats.get(210)]).toEqual([1,1,0,0,0]);
  const fresh=f.load(true);
  expect([fresh.at(5960),fresh.at(7964)]).toEqual([0,0]);
 }finally{f.sim.dispose();}
});

test('malformed job data cannot set unrelated globals, grant rewards or inject invalid records',()=>{
 const f=fixture();
 try{
  expect(f.progress().save()).toBe(true);
  f.edit({rewards:{doesNotGetTired:1,pimp:'true'},sideJobs:{
   globals:{100:1,5960:true,7964:2,5968:-1,7160:20.5,7164:-1,32636:0x80000000},
   stats:{24:1000,36:'200',40:1e100,41:-1,191:2.5,194:-1,210:11,161:0x80000000,162:400},
  }});
  const a=f.load();
  expect([100,5960,7964,5968,7160,7164,32636].map(a.at)).toEqual([0,0,0,0,0,0,0]);
  expect([36,40,41,191,194,210,161,162].map(i=>a.stats.get(i))).toEqual([0,0,0,0,0,0,0,400]);
  expect(a.stats.get(24)).not.toBe(1000);
  expect(a.r.game.playerInfo.doesNotGetTired||a.r.game.cheats.isActive(90)).toBe(false);
 }finally{f.sim.dispose();}
});

test('full campaign globals and stats replace stale compact job data on load and on the next save',()=>{
 const f=fixture();
 try{
  const a=f.load();
  a.globals.setInt32(32636,3,true);a.stats.set(161,3);
  const story=captureCampaign(a.r,100,true)!;
  expect(a.p.save()).toBe(true);
  f.edit({sideJobs:{globals:{32636:8,5968:1},stats:{161:8}}});
  const b=f.load();expect(b.at(32636)).toBe(8);
  restoreCampaign(b.r,story,500);
  expect([b.at(32636),b.at(5968),b.stats.get(161)]).toEqual([3,0,3]);
  expect(b.p.save()).toBe(true);
  const c=f.load();expect([c.at(32636),c.at(5968),c.stats.get(161)]).toEqual([3,0,3]);
 }finally{f.sim.dispose();}
});

test('TAXIODD keeps fare 49 between shifts and awards progress and nitro only on fare 50',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  locals.setInt32(52*4,24,true);
  for(let i=0;i<49;i++){a.run(121,18329,1);a.run(121,18699,2,locals);}
  expect(a.run(121,18430,4)).toBe(18538);
  expect(a.p.save()).toBe(true);
  expect(f.progress().save()).toBe(true);
  const b=f.load();
  expect([b.at(720),b.at(5964),b.stats.get(149),b.stats.get(150)]).toEqual([49,0,1176,49]);
  expect(b.r.game.cheats.isActive(91)).toBe(false);
  b.run(121,18329,1);
  expect(b.run(121,18430,4)).toBe(18455);
  b.run(121,18520,2);b.run(121,18699,2,locals);
  expect(b.p.save()).toBe(true);
  const c=f.load();
  expect([c.at(720),c.at(5964),c.stats.get(149),c.stats.get(150)]).toEqual([50,1,1200,50]);
  expect(c.r.game.cheats.isActive(91)).toBe(true);
  c.run(121,18329,1);
  expect(c.run(121,18430,4)).toBe(18538);
  f.edit({sideJobs:undefined});
  const old=f.load();
  expect([old.at(5964),old.at(720),old.stats.get(149),old.stats.get(150)]).toEqual([1,0,0,0]);
 }finally{f.sim.dispose();}
});

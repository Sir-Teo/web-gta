import {beforeAll,expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {restoreOddJobScripts} from '../src/engine/androidMissionOrders';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {STAT_KILLS_SINCE_LAST_CHECKPOINT,STAT_TOTAL_LEGITIMATE_KILLS} from '../src/engine/ScmGameState';
import {Progression,readCheckpointSlot} from '../src/simulation/Progression';
import {updateVehicleTravelStats} from '../src/simulation/nativeVehicleTravel';
import {captureCampaign,restoreCampaign} from '../src/simulation/campaignCheckpoint';
import {NativeWanted} from '../src/simulation/nativeWanted';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponInventory} from '../src/weapons/Inventory';

beforeAll(async()=>{await RAPIER.init();});
const manual='web-gta.progress.v1',key=manual+'.slot9';
const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const quick={kind:2 as const,script:'CRANE3',health:63.5,wanted:2,chaos:218,multiplier:.5,hoursDidntEat:10};
const location={x:705,y:916,z:-19.65,heading:1.23,timeMinutes:1439.5,weekDay:4,armour:9};
function setup(){
 const {runtime:r,header}=ScmRuntime.load(file);
 r.start(header.entry).thread.name='MAIN';
 const records=new Map<string,string>([[manual,JSON.stringify({version:1,money:28,revision:12,savedLocation:location})]]);
 const storage={getItem:(k:string)=>records.get(k)??null,setItem:vi.fn((k:string,v:string)=>{records.set(k,v);})};
 const sim=new Simulation(),inv=new WeaponInventory(),p=new Progression(inv,sim,storage,true,true);
 p.bindHistoryStats(r.game.stats);
 const checkpoint={location:{...location,campaign:captureCampaign(r,1000,true)!}};
 return {r,records,storage,sim,inv,p,checkpoint};
}

test('travel continues across quick resume after restoring the campaign stat arrays',()=>{
 const {r,sim,storage}=setup();
 try{
  const ride={modelId:460,modelFlags:0x4000400},v=[0,.25,0] as const;
  updateVehicleTravelStats(r.game.stats,50/30,ride,14.25,v);
  // A prior build stored only the campaign arrays, without compact travel history.
  const legacy=new Progression(new WeaponInventory(),sim,storage,true,true);
  expect(legacy.saveQuickResume({location:{...location,campaign:captureCampaign(r,1000,true)!}},quick)).toBe(true);
  const loaded=new Progression(new WeaponInventory(),sim,storage,false,true,'resume');
  const {runtime}=ScmRuntime.load(file),stats=runtime.game.stats;
  loaded.bindHistoryStats(stats);
  restoreCampaign(runtime,loaded.savedLocation!.campaign!,2000);
  updateVehicleTravelStats(stats,50/30,ride,1.5,v);
  expect([stats.get(9),stats.get(169)]).toEqual([15.75,52]);
 }finally{sim.dispose();}
});

test('the reserved resume slot carries a full campaign without manual save effects',()=>{
 const {r,records,storage,sim,inv,p,checkpoint}=setup();
 try{
  const before=records.get(manual);
  const stats=r.game.stats;
  stats.set(136,3);stats.set(STAT_KILLS_SINCE_LAST_CHECKPOINT,2);stats.set(STAT_TOTAL_LEGITIMATE_KILLS,18);
  inv.give(22,45);inv.select(22);sim.money=443;sim.displayMoney=319;
  expect(p.saveQuickResume(checkpoint,quick)).toBe(true);
  expect(p.hasQuickResume).toBe(true);
  expect(p.savedLocation).toBeUndefined();
  expect(stats.get(136)).toBe(3);
  expect(stats.get(STAT_KILLS_SINCE_LAST_CHECKPOINT)).toBe(2);
  expect(stats.get(STAT_TOTAL_LEGITIMATE_KILLS)).toBe(18);
  expect(p.checkpointSlots()).toHaveLength(8);
  expect(p.checkpointSlots()!.filter(s=>s.occupied).map(s=>s.number)).toEqual([1]);
  expect(records.get(manual)).toBe(before);
  const record=records.get(key)!;
  expect(JSON.parse(record)).toMatchObject({quick,visits:{safehouse:3},killStats:{pending:2,career:18}});
  sim.money=sim.displayMoney=0;
  const restored=new WeaponInventory(),loaded=new Progression(restored,sim,storage,false,true,'resume');
  expect(loaded.resumed).toEqual(quick);
  expect(loaded.savedLocation).toEqual(expect.objectContaining(location));
  expect(loaded.savedLocation?.campaign).toEqual(checkpoint.location.campaign);
  expect(restored.selected).toBe(22);
  expect(sim.money).toBe(443);expect(sim.displayMoney).toBe(319);
  expect(loaded.save()).toBe(false);
  expect(loaded.save({location},loaded.checkpointSlots()![0])).toBe(true);
  expect(records.get(key)).toBe(record);
  const saved=JSON.parse(records.get(manual)!);
  expect(saved).toMatchObject({revision:13,visits:{safehouse:4},killStats:{pending:0,career:20}});
  expect(saved.quick).toBeUndefined();
 }finally{sim.dispose();}
});

test('failed or stale resume writes retain the last record and keep manual saving available',()=>{
 const {records,storage,sim,p,checkpoint}=setup();
 try{
  const stale=new Progression(new WeaponInventory(),sim,storage,true,true);
  expect(p.saveQuickResume(checkpoint,quick)).toBe(true);
  const previous=records.get(key);
  storage.setItem.mockImplementationOnce(()=>{throw new Error('Quota exceeded');});
  sim.money=312;
  expect(p.saveQuickResume(checkpoint,quick)).toBe(false);
  expect(stale.saveQuickResume(checkpoint,quick)).toBe(false);
  expect(stale.conflict).toBe(false);
  expect(stale.save({location},stale.checkpointSlots()![7])).toBe(true);
  expect(p.saveQuickResume({location},quick)).toBe(false);
  expect(p.saveQuickResume(checkpoint,{...quick,health:0})).toBe(false);
  expect(p.saveQuickResume(checkpoint,{...quick,wanted:7})).toBe(false);
  expect(p.saveQuickResume(checkpoint,{...quick,chaos:NaN})).toBe(false);
  const huge={...checkpoint.location.campaign,globals:'A'.repeat(512*1024)};
  expect(p.saveQuickResume({location:{...location,campaign:huge}},quick)).toBe(false);
  expect(records.get(key)).toBe(previous);
  expect(p.saveQuickResume(checkpoint,quick)).toBe(true);
  expect(JSON.parse(records.get(key)!).money).toBe(312);
 }finally{sim.dispose();}
});

test('a damaged resume cannot hydrate partial progress, redirect to slot one or be edited through a manual slot',()=>{
 const {records,storage,sim,p,checkpoint}=setup();
 try{
  sim.money=800;
  expect(p.saveQuickResume(checkpoint,quick)).toBe(true);
  const record=records.get(key)!,fake={number:9,record,occupied:true};
  expect(readCheckpointSlot('9')).toBeUndefined();
  expect(p.save({location},fake)).toBe(false);
  expect(p.deleteCheckpoint(fake)).toBe(false);
  expect(records.get(key)).toBe(record);
  const data=JSON.parse(record);
  for(const raw of ['{',records.get(manual)!,JSON.stringify({...data,quick:{...quick,kind:3}}),
    record.replace('"money":800','"money":810'),
    JSON.stringify({...data,savedLocation:{...data.savedLocation,campaign:{...data.savedLocation.campaign,threads:[null]}}}),
    JSON.stringify({...data,savedLocation:location}),JSON.stringify({...data,savedLocation:{...location,campaign:{version:1}}})]){
   records.set(key,raw);sim.money=25;
   const bad=new Progression(new WeaponInventory(),sim,storage,false,true,'resume');
   expect(bad.hasQuickResume).toBe(false);
   expect(bad.hadSave).toBe(false);
   expect(bad.savedLocation).toBeUndefined();
   expect(sim.money).toBe(25);
  }
 }finally{sim.dispose();}
});

test('BAR and its silent replacement carry mode 1 while a shop can save without any pending job',()=>{
 const {records,storage,sim,p,checkpoint}=setup();
 try{
  const open=()=>new Progression(new WeaponInventory(),sim,storage,false,true,'resume');
  const atClub={location:{...checkpoint.location,oddJobPending:true as const,oddJobMode:1 as const}};
  const bar={...quick,script:'BAR',kind:1 as const};
  expect(p.saveQuickResume(atClub,bar)).toBe(true);
  expect(open().resumed).toEqual(bar);
  const before=records.get(key);
  for(const invalid of [{...bar,kind:3},{...bar,silent:'false'},{...bar,silent:1}]){
   expect(p.saveQuickResume(atClub,invalid as unknown as typeof bar)).toBe(false);
   expect(records.get(key)).toBe(before);
  }
  const dancing={...bar,script:'DANCE',silent:true as const};
  expect(p.saveQuickResume(atClub,dancing)).toBe(true);
  const resumed=open();
  expect(resumed.resumed).toEqual(dancing);
  expect(resumed.savedLocation).toMatchObject({oddJobPending:true,oddJobMode:1});
  expect(p.saveQuickResume(checkpoint,{...quick,script:'JFUD',silent:true})).toBe(true);
  const shop=open();
  expect(shop.resumed).toMatchObject({script:'JFUD',silent:true});
  expect(shop.savedLocation?.oddJobPending).toBeUndefined();
  expect(shop.savedLocation?.oddJobMode).toBeUndefined();
 }finally{sim.dispose();}
});

test('a running mission suppresses every pause save, only CRANE2 also checks the player flag',()=>{
 const {runtime:r,header}=ScmRuntime.load(file);
 const save=vi.fn();r.onOddJobSave=save;
 const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset);
 r.game.onAMissionFlag=100;globals.setInt32(100,1,true);
 const t=r.start(header.entry).thread;
 t.host!.saveOddJob!(2,'crane2');
 expect(save).not.toHaveBeenCalled();
 t.host!.saveOddJob!(2,'crane3');
 expect(save).toHaveBeenCalledWith(2,'CRANE3');
 globals.setInt32(100,0,true);
 t.host!.saveOddJob!(2,'crane2');
 expect(save).toHaveBeenCalledWith(2,'CRANE2');
 r.game.alreadyRunningAMissionScript=true;
 t.host!.saveOddJob!(2,'CRANE1');
 r.game.alreadyRunningAMissionScript=false;t.thisMustBeTheOnlyMissionRunning=true;
 t.host!.saveOddJob!(2,'POOL');
 expect(save).toHaveBeenCalledTimes(2);
});

test('casino reload releases dealer counts without changing the saved gambling stat or unrelated globals',()=>{
 const {runtime:r}=ScmRuntime.load(file);
 const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset);
 const offsets=[6092,36828,37800,37848];
 for(const offset of offsets)globals.setInt32(offset,4,true);
 r.game.stats.set(81,46);
 restoreOddJobScripts(r,'ROULETE');
 expect(offsets.map(at=>globals.getInt32(at,true))).toEqual([0,0,0,4]);
 expect(r.game.stats.get(81)).toBe(46);
});

test('restoring a wanted level rebuilds police response without counting the same stars again',()=>{
 const law=new NativeWanted(),increment=vi.fn();
 law.stats={increment,set:vi.fn(),setNewRecord:vi.fn()};
 law.restoreCheckpoint(3,611,.5);
 expect(law.snapshot()).toMatchObject({chaos:611,level:3,maxCopsInPursuit:4,maxCopCarsInPursuit:2,chanceOnRoadBlock:12});
 expect(law.multiplier).toBe(.5);
 expect(increment).not.toHaveBeenCalled();
 law.setWantedLevel(4);
 expect(increment).toHaveBeenCalledWith(131,1);
});

const autosave=manual+'.autosave';
const auto={...quick,kind:'mission' as const,script:'INTRO1'};
test('suspension checks both automatic slots and tracks this tab’s own writes without touching the manual slots',()=>{
 const {storage,sim,p,checkpoint,records}=setup();
 try{
  const open=()=>new Progression(new WeaponInventory(),sim,storage,true,true);
  const other=open();
  expect(p.canSaveOnSuspend).toBe(true);
  expect(other.saveMissionAutosave(checkpoint,auto)).toBe(true);
  expect(p.canSaveOnSuspend).toBe(false);
  expect(other.canSaveOnSuspend).toBe(true);
  const current=open();
  const suspend={...quick,script:'SUSPEND',silent:true as const};
  expect(current.saveQuickResume(checkpoint,suspend)).toBe(true);
  expect(other.canSaveOnSuspend).toBe(false);
  expect(current.canSaveOnSuspend).toBe(true);
  vi.spyOn(storage,'getItem').mockImplementationOnce(()=>{throw Error('storage unavailable');});
  expect(current.canSaveOnSuspend).toBe(false);
  expect(current.canSaveOnSuspend).toBe(true);
  expect(JSON.parse(records.get(manual)!).money).toBe(28);
  expect(storage.setItem).toHaveBeenCalledTimes(2);
 }finally{sim.dispose();}
});

test('a mission autosave has an independent Load row and never aliases the eighth manual slot',()=>{
 const {records,storage,sim,inv,p,checkpoint,r}=setup();
 try{
  const eighth=manual+'.slot8';
  records.set(eighth,records.get(manual)!);
  const before=records.get(eighth);
  r.game.stats.set(136,4);
  r.game.stats.set(STAT_KILLS_SINCE_LAST_CHECKPOINT,3);
  sim.money=834;inv.give(22,32);inv.select(22);
  checkpoint.location.campaign.passed='INTRO_1';
  expect(p.saveMissionAutosave(checkpoint,auto)).toBe(true);
  expect(p.missionAutosave).toMatchObject({record:records.get(autosave),passed:'INTRO_1'});
  expect(p.hasQuickResume).toBe(false);
  const data=JSON.parse(records.get(autosave)!);
  expect(data).toMatchObject({auto,visits:{safehouse:4},killStats:{pending:3},money:834});
  expect(data.quick).toBeUndefined();
  expect(p.checkpointSlots()!.filter(s=>s.occupied).map(s=>s.number)).toEqual([1,8]);
  sim.money=0;
  const loaded=new Progression(new WeaponInventory(),sim,storage,false,true,'autosave');
  expect(loaded.resumed).toEqual(auto);
  expect(sim.money).toBe(834);
  expect(loaded.savedLocation?.timeMinutes).toBe(location.timeMinutes);
  expect(loaded.save()).toBe(false);
  expect(records.get(eighth)).toBe(before);
  expect(records.has(key)).toBe(false);
  expect(readCheckpointSlot('autosave')).toBeUndefined();
 }finally{sim.dispose();}
});

test('loading a manual checkpoint preserves a pending activity flag and ignores malformed markers',()=>{
 const {storage,sim,p,records,checkpoint}=setup();
 try{
  expect(p.save({...checkpoint,location:{...checkpoint.location,oddJobPending:true}},p.checkpointSlots()![0])).toBe(true);
  const open=()=>new Progression(new WeaponInventory(),sim,storage,false,true,1).savedLocation;
  expect(open()?.oddJobPending).toBe(true);
  const data=JSON.parse(records.get(manual)!);
  data.savedLocation.oddJobPending='true';
  records.set(manual,JSON.stringify(data));
  expect(open()?.oddJobPending).toBeUndefined();
 }finally{sim.dispose();}
});

test('Resume selects the latest valid checkpoint with mission autosave winning a timestamp tie',()=>{
 const {storage,sim,p,checkpoint}=setup();
 const time=vi.spyOn(Date,'now').mockReturnValue(1000);
 try{
  const open=(source:'autosave'|'resume')=>new Progression(new WeaponInventory(),sim,storage,false,true,source).resumed;
  expect(p.saveQuickResume(checkpoint,quick)).toBe(true);
  expect(open('resume')).toEqual(quick);
  expect(open('autosave')).toBeUndefined();
  expect(p.saveMissionAutosave(checkpoint,auto)).toBe(true);
  expect(open('resume')).toEqual(auto);
  time.mockReturnValue(1100);
  expect(p.saveQuickResume(checkpoint,quick)).toBe(true);
  expect(open('resume')).toEqual(quick);
  expect(open('autosave')).toEqual(auto);
  time.mockReturnValue(1200);
  expect(p.saveMissionAutosave(checkpoint,auto)).toBe(true);
  expect(open('resume')).toEqual(auto);
 }finally{time.mockRestore();sim.dispose();}
});

test('stale or rejected mission writes leave both records usable and an invalid autosave cannot launch',()=>{
 const {records,storage,sim,p,checkpoint}=setup();
 try{
  const stale=new Progression(new WeaponInventory(),sim,storage,true,true);
  expect(p.saveMissionAutosave(checkpoint,auto)).toBe(true);
  const saved=records.get(autosave)!;
  sim.money=986;
  expect(stale.saveMissionAutosave(checkpoint,auto)).toBe(false);
  expect(stale.saveQuickResume(checkpoint,quick)).toBe(true);
  storage.setItem.mockImplementationOnce(()=>{throw Error('quota');});
  expect(p.saveMissionAutosave(checkpoint,auto)).toBe(false);
  expect(p.saveMissionAutosave({location},auto)).toBe(false);
  expect(records.get(autosave)).toBe(saved);
  expect(p.conflict).toBe(false);
  for(const damaged of [records.get(key)!,saved.replace('INTRO1','INTRO2'),'bad json']){
   records.set(autosave,damaged);
   expect(p.missionAutosave).toBeUndefined();
   expect(new Progression(new WeaponInventory(),sim,storage,false,true,'autosave').hadSave).toBe(false);
   expect(new Progression(new WeaponInventory(),sim,storage,false,true,'resume').resumed).toEqual(quick);
  }
 }finally{sim.dispose();}
});

test.each([63.5,176,219.75])('pause preserves current health %s independently of a trained maximum',health=>{
 const {r,storage,sim,p,checkpoint}=setup();
 try{
  p.bindBodyStats(r.game.stats);r.game.stats.set(24,1000);
  expect(p.saveQuickResume(checkpoint,{...quick,health})).toBe(true);
  const loaded=new Progression(new WeaponInventory(),sim,storage,false,true,'resume');
  const {runtime}=ScmRuntime.load(file);
  loaded.bindBodyStats(runtime.game.stats);
  runtime.game.playerInfo.updateMaxHealth(runtime.game.stats.get(24));
  expect(runtime.game.playerInfo.maxHealth).toBe(220);
  expect(loaded.resumed?.health).toBe(health);
 }finally{sim.dispose();}
});

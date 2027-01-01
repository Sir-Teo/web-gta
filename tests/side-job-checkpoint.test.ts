import {WindowsCrtRandom} from '../src/core/WindowsCrtRandom';
import {NativeWanted} from '../src/simulation/nativeWanted';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {captureIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';
import {readFileSync} from 'node:fs';
import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {giveScriptMeleeAttack} from '../src/simulation/nativeMelee';
import {ScmThread,type ScmWorldCommands} from '../src/engine/ScmThread';
import {captureCampaign,restoreCampaign} from '../src/simulation/campaignCheckpoint';
import {Progression} from '../src/simulation/Progression';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponInventory} from '../src/weapons/Inventory';

beforeAll(async()=>{await RAPIER.init();});
const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function fixture(){
 let raw:string|null=null;
 const sim=new Simulation(),storage={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value;}};
 const progress=(fresh=false,inventory=new WeaponInventory())=>new Progression(inventory,sim,storage,fresh);
 const load=(fresh=false,sports=false)=>{
  const inventory=new WeaponInventory(),p=progress(fresh,inventory),{runtime:r,header}=ScmRuntime.load(file);
  const world={givePedMeleeAttack:(_handle:number,style:number,move:number)=>{
   giveScriptMeleeAttack(inventory,style,move);p.save();
  }} as ScmWorldCommands;
  r.game.zones.load(['GAN1','GAN2']);r.start(header.entry).thread.name='MAIN';
  const random=new WindowsCrtRandom(1);
  const run=(id:number,offset:number,count:number,locals=new DataView(new ArrayBuffer(4096)))=>{
   const base=header.missions[id].start;
   const thread=new ScmThread(file,base+offset,base,locals,{game:r.game,world,nextRandom:()=>random.next(),startScript(){}},r.scriptSpace);
   expect(()=>thread.run(0,count)).toThrow(/watchdog/);
   return thread.ip-base;
  };
  if(sports){
   run(0,22124,4); // INITIAL resets both STUNT completion flags and best times.
   run(0,6096,6); // INITIAL starts the Chiliad series at race one.
   run(0,8272,120); // INITIAL seeds best times and places, then completion flags.
   run(0,21072,9);run(1,17791,2);run(1,21902,2);
  }
  p.bindScriptProgress(r);
  const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
  return {p,r,run,world,inventory,stats:r.game.stats,globals,at:(offset:number)=>globals.getInt32(offset,true)};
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

test('the Flint revenue pickup preserves the completed TRUCK route and prevents another progress award',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  a.p.bindScriptAssetRevenue(a.r);
  a.run(0,6407,1); // INITIAL 200532 sets both the daily rate and the cap.
  expect(a.at(7736)).toBe(2000);
  for(let i=0;i<8;i++)a.run(117,16579,1);
  // MAIN 2784821–4881 awards the eighth job and selects the depot cutscene.
  expect(a.run(117,16627,11,locals)).toBe(16687);
  expect([a.at(5968),locals.getInt32(114*4,true),a.stats.get(147),a.stats.get(0)]).toEqual([1,1,1,1]);
  a.run(117,2651,1); // CREATE_PROTECTION_PICKUP at 2770845.
  a.run(117,16579,1); // A later delivery must survive rebinding.
  expect(a.p.save()).toBe(true);
  for(const legacy of [false,true]){
   if(legacy)f.edit({sideJobs:undefined});
   const b=f.load();
   if(legacy)b.run(117,2651,1);
   expect(b.p.bindScriptAssetRevenue(b.r)).toBe(true);
   const assets=[...b.r.game.pickups.protectionPickups()];
   expect(assets).toHaveLength(1);
   expect(assets[0]).toMatchObject({handle:b.at(7732),price:2000,moneyPerDay:2000});
   expect([b.at(5968),b.at(32636)]).toEqual([1,legacy?8:9]);
   expect(b.run(117,47,3)).toBe(67);
   expect(b.run(117,16645,3)).toBe(16687);
   expect([b.stats.get(161),b.stats.get(162)]).toEqual([0,0]);
  }
 }finally{f.sim.dispose();}
});

test('the second TRUCK delivery pays the integer cargo percentage and preserves it across a save',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  const set=(i:number,value:number)=>locals.setInt32(4*i,value,true);
  // Start with one completed delivery. The second job uses a $1500
  // base fee and 500 points of cargo condition above the fire threshold.
  set(83,1000);a.run(117,16579,1);a.run(117,16729,2,locals);
  set(74,1);set(75,2);set(90,500);set(91,1500);set(108,1);
  const health=[0,748.25,732.75];
  a.world.vehicleExists=h=>h===1||h===2;
  a.world.vehicleIsDeadForScript=h=>health[h]<=0;
  a.world.vehicleHealth=h=>health[h];
  a.world.setVehicleHealth=(h,hp)=>{health[h]=hp;};
  // MAIN 2775310. Damage to either half propagates to the other.
  expect(a.run(117,7116,20,locals)).toBe(7269);
  expect(health.slice(1)).toEqual([732,732]);
  expect(a.at(32644)).toBe(96);
  health[1]=649.99;
  expect(a.run(117,7116,21,locals)).toBe(7269);
  expect(health.slice(1)).toEqual([649,649]);
  expect(a.at(32644)).toBe(79);
  // MAIN 2784734 calls the fee subroutine before ADD_SCORE.
  const money=a.r.game.money;
  expect(a.run(117,16540,36,locals)).toBe(16744);
  expect(a.r.game.money-money).toBe(1185);
  expect(a.at(32640)).toBe(1185);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect([b.at(32636),b.at(5968),b.stats.get(161),b.stats.get(162)]).toEqual([2,0,2,2185]);
 }finally{f.sim.dispose();}
});

test('the third TRUCK job starts the pursuit at the trailer, restores its floor and clears it after payment',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096)),wanted=a.r.game.wanted;
  const set=(i:number,value:number)=>locals.setInt32(i*4,value,true);
  for(const fee of [1000,1485]){
   set(83,fee);a.run(117,16579,1);a.run(117,16729,2,locals);
  }
  set(74,1);set(75,2);set(88,4);set(91,2000);set(109,1);
  a.world.vehicleExists=h=>h===1||h===2;
  a.world.vehicleIsDeadForScript=()=>false;
  // MAIN 2770311 tests the trailer inside a 40-unit box and outside a 20-unit box.
  let offset=19;
  a.world.vehiclePosition=h=>({x:-76.1692-(h===2?offset:30),y:-1128.963,z:2});
  for(offset of [19,41]){
   expect(a.run(117,2117,7,locals)).toBe(2284);
   expect(wanted.level).toBe(0);
   expect(locals.getInt32(106*4,true)).toBe(0);
  }
  offset=21;
  expect(a.run(117,2117,16,locals)).toBe(2284);
  expect([wanted.level,locals.getInt32(106*4,true)]).toEqual([3,1]);
  // The active pursuit can raise a lower level without erasing a higher one.
  wanted.setWantedLevel(1);a.run(117,7694,10,locals);
  expect(wanted.level).toBe(3);
  wanted.setWantedLevel(4);a.run(117,7694,9,locals);
  expect(wanted.level).toBe(4);
  const money=a.r.game.money;
  expect(a.run(117,16540,26,locals)).toBe(16744);
  expect(a.r.game.money-money).toBe(2000);
  expect(wanted.level).toBe(4);
  a.run(117,16746,1,locals);
  expect(wanted.level).toBe(0);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect([b.at(32636),b.at(5968),b.stats.get(161),b.stats.get(162)]).toEqual([3,0,3,4485]);
 }finally{f.sim.dispose();}
});

test('TRUCK gives the driver and trailer a single countdown and requires both to restore the route',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  const set=(i:number,value:number)=>locals.setInt32(4*i,value,true),get=(i:number)=>locals.getInt32(4*i,true);
  const run=(at:number,count:number)=>a.run(117,at-2768194,count,locals)+2768194;
  set(74,1);set(75,2);set(47,57833);
  a.world.vehicleExists=h=>h===1||h===2;
  a.world.vehicleIsDeadForScript=()=>false;
  a.world.vehicleHealth=()=>986;
  let driving=true,linked=false;
  a.world.trailerIsAttachedToCab=(load,cab)=>load===2&&cab===1&&linked;
  a.world.pedVehicle=()=>driving?1:undefined;
  expect(run(2773937,8)).toBe(2773994);
  expect([get(105),get(84),get(80)]).toEqual([1,60,58833]);
  // A new second begins strictly after the deadline. A late check
  // subtracts one, then schedules the next tick from the current time.
  set(47,58833);expect(run(2773514,3)).toBe(2773556);
  expect(get(84)).toBe(60);
  set(47,60100);expect(run(2773514,6)).toBe(2773556);
  expect([get(84),get(80)]).toEqual([59,61100]);
  expect(run(2773381,7)).toBe(2773475);
  linked=true;driving=false;
  expect(run(2773381,7)).toBe(2773475);
  driving=true;
  expect(run(2773381,9)).toBe(2773440);
  expect([get(105),get(84)]).toEqual([0,0]);
  // There is still a chance to hitch at zero. Failure starts below zero.
  expect(run(2773556,3)).toBe(2773668);
  set(84,-1);expect(run(2773556,4)).toBe(2773581);
  expect(get(39)).toBe(1);
 }finally{f.sim.dispose();}
});

test('the fourth TRUCK deadline advances only after expiry, halves the fee three times and then fails the job',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  const set=(i:number,value:number)=>locals.setInt32(i*4,value,true),get=(i:number)=>locals.getInt32(i*4,true);
  set(47,500);set(91,3000);set(93,2400);set(107,1);
  // MAIN 2774349. The HUD shows a clock time but the script tests elapsed milliseconds.
  expect(a.run(117,6155,6,locals)).toBe(6365);
  expect([get(92),get(81)]).toEqual([1,336500]);
  for(const [stage,fee] of [[2,1500],[3,750]]){
   const deadline=get(81);
   set(47,deadline);
   expect(a.run(117,7271,3,locals)).toBe(7498);
   expect([get(92),get(91)]).toEqual([stage-1,2*fee]);
   set(47,deadline+1);
   expect(a.run(117,7271,stage===2?36:35,locals)).toBe(7498);
   expect([get(92),get(81),get(91),get(stage+108)]).toEqual([stage,deadline+1+2400*84,fee,1]);
  }
  set(47,get(81)+1);
  expect(a.run(117,7271,56,locals)).toBe(7498);
  expect([get(92),get(81),get(91)]).toEqual([4,get(47)+120000,375]);
  set(47,get(81)+1);
  expect(a.run(117,7271,15,locals)).toBe(7343);
  expect([get(92),get(39),get(81),get(83),get(89)]).toEqual([5,1,0,0,2]);
 }finally{f.sim.dispose();}
});

test('TRUCK switches from the fifth fragile load to an illegal load worth an extra thousand after a reload',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  const set=(n:number,value:number)=>locals.setInt32(4*n,value,true),get=(n:number)=>locals.getInt32(4*n,true);
  for(const fee of [1000,1485,2000,3000]){
   set(83,fee);a.run(117,16579,1);a.run(117,16729,2,locals);
  }
  // MAIN 2776517 chooses the region, 2777180 the cargo, 2777625 the fee.
  expect(a.run(117,8323,4,locals)).toBe(8628);
  expect(a.run(117,8986,4,locals)).toBe(9221);
  expect(a.run(117,9431,10,locals)).toBe(9839);
  expect([get(86),get(88),get(91)]).toEqual([5,3,4000]);
  const health=[0,1000,1000];
  a.world.vehicleExists=h=>h===1||h===2;
  a.world.vehicleIsDeadForScript=h=>health[h]<=0;
  a.world.vehicleHealth=h=>health[h];
  a.world.setVehicleHealth=(h,hp)=>{health[h]=hp;};
  set(74,1);set(75,2);set(108,1);
  expect(a.run(117,5875,13,locals)).toBe(5974);
  expect([get(90),health[1],health[2]]).toEqual([250,500,500]);
  health[2]=498.9;
  a.run(117,7116,20,locals);
  expect(a.at(32644)).toBe(99);
  expect(a.run(117,16540,36,locals)).toBe(16744);
  expect(a.at(32640)).toBe(3960);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect([b.at(32636),b.stats.get(161),b.stats.get(162)]).toEqual([5,5,11445]);
  set(108,0);
  expect(b.run(117,8323,6,locals)).toBe(8628);
  expect([4,5]).toContain(get(86));
  expect(b.run(117,8986,4,locals)).toBe(9221);
  expect(get(88)).toBe(4);
  for(const region of [4,5]){
   set(86,region);
   expect(b.run(117,9431,11,locals)).toBe(9839);
   expect(get(91)).toBe(5000);
  }
 }finally{f.sim.dispose();}
});

test.each([6,7])('TRUCK after %i jobs combines cargo rules before computing the northern fee',jobs=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  const get=(n:number)=>locals.getInt32(n*4,true),set=(n:number,value:number)=>locals.setInt32(n*4,value,true);
  a.globals.setInt32(32636,jobs,true);
  const last=jobs===7;
  expect(a.run(117,8323,last?4:6,locals)).toBe(8628);
  expect(last?[8]:[6,7]).toContain(get(86));
  expect(a.run(117,8986,4,locals)).toBe(9221);
  expect(a.run(117,9221,last?14:15,locals)).toBe(9324);
  expect([get(88),get(107),get(108),get(109)]).toEqual(last?[6,0,0,1]:[5,1,1,0]);
  expect(a.run(117,9431,10,locals)).toBe(9839);
  expect(get(91)).toBe(last?10000:7000);
  set(74,1);set(75,2);
  a.world.vehicleIsDeadForScript=()=>false;
  a.world.vehicleExists=h=>h===1||h===2;
  a.world.vehicleHealth=()=>625;
  if(last){
   const wanted=a.r.game.wanted;
   // MAIN 2770345–2770471. Skipping over the departure band leaves
   // the flag clear even when the cab has travelled through the box.
   let offset=42;
   a.world.vehiclePosition=h=>({x:-76.1692-(h===2?offset:30),y:-1128.963,z:2});
   expect(a.run(117,2117,7,locals)).toBe(2284);
   expect([wanted.level,get(106)]).toEqual([0,0]);
   offset=25;
   expect(a.run(117,2117,16,locals)).toBe(2284);
   expect([wanted.level,get(106)]).toEqual([4,1]);
   // MAIN 2775953 maintains four stars without reducing five.
   wanted.setWantedLevel(1);a.run(117,7694,13,locals);
   expect(wanted.level).toBe(4);
   wanted.setWantedLevel(5);a.run(117,7694,12,locals);
   expect(wanted.level).toBe(5);
  }else{
   // The first late window halves the base. A 75% load then pays $2,625.
   set(90,500);set(92,1);set(93,2400);set(47,1001);set(81,1000);
   a.run(117,7271,36,locals);
   expect(get(91)).toBe(3500);
   a.run(117,7500,17,locals);
   expect(get(83)).toBe(2625);
  }
 }finally{f.sim.dispose();}
});

test.each([
 [3,0,601], // Fourth job in the countryside.
 [4,0,512], // TRK_H18 requires San Fierro.
 [4,1,601],
 [5,1,601],
 [6,1,379], // TRK_H17 requires Las Venturas.
 [6,2,601],
 [7,2,601],
])('TRUCK after %i deliveries with city access %i branches to %i', (jobs,cities,expected)=>{
 const f=fixture();
 try{
  const a=f.load();
  a.globals.setInt32(32636,jobs,true);
  a.stats.set(181,cities);
  const first=a.run(117,335,jobs>=6?7:3);
  const next=first===468?a.run(117,468,jobs>=4?7:3):first;
  expect(next).toBe(expected);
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

test.each([
 // award, revenue limit, pickup, guard, branch, skip
 [15606,7980,7984,7968,15582,15918],
 [15960,7988,7992,7976,15936,16272],
 [15252,7996,8000,7972,15228,15564],
])('BCOUR +%i keeps the store pickup and skips its spent progress award on old and new saves',(award,limit,handle,guard,branch,skip)=>{
 const f=fixture();
 try{
  const a=f.load();a.p.bindScriptAssetRevenue(a.r);
  a.globals.setInt32(limit,2000,true);
  a.run(131,8800,1);a.run(131,award,2);
  expect(a.p.save()).toBe(true);
  for(const legacy of [false,true]){
   if(legacy)f.edit({sideJobs:undefined});
   const b=f.load();
   // Exercise rebinding an existing pickup as well as recreating a missing one.
   if(legacy)b.run(131,award+7,1);
   expect(b.p.bindScriptAssetRevenue(b.r)).toBe(true);
   const assets=[...b.r.game.pickups.protectionPickups()];
   expect(assets).toHaveLength(1);expect(assets[0].handle).toBe(b.at(handle));
   expect(assets[0].price).toBe(2000);
   for(const at of [7968,7972,7976])expect(b.at(at)).toBe(Number(at===guard));
   expect(b.run(131,branch,3)).toBe(skip);
   expect(b.stats.get(154)).toBe(legacy?0:1);
  }
 }finally{f.sim.dispose();}
});

test('basketball keeps the displayed high score and beats it only with a higher score after a compact save',()=>{
 const f=fixture();
 try{
  const run=(v:ReturnType<typeof f.load>,offset:number,count:number)=>{
   const t=new ScmThread(file,offset,0,undefined,{game:v.r.game,startScript(){}},v.r.scriptSpace);
   expect(()=>t.run(0,count)).toThrow(/watchdog/);
   return t.ip;
  };
  const a=f.load();
  a.globals.setInt32(7696,750,true);
  run(a,105261,4); // BBCHAL compares the running score and updates the display.
  run(a,106396,1); // REGISTER_INT_STAT 215 at the end of the game.
  expect([a.at(7688),a.stats.get(215)]).toEqual([750,750]);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect([b.at(7688),b.stats.get(215),b.at(7696),b.at(7692)]).toEqual([750,750,0,0]);
  b.globals.setInt32(7696,749,true);
  expect(run(b,105261,3)).toBe(105295);
  b.globals.setInt32(7696,751,true);
  run(b,105261,4);
  expect(b.at(7688)).toBe(751);
 }finally{f.sim.dispose();}
});

test('compact records preserve the best Inside Track win and loss independently of the current wager',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  locals.setInt32(563*4,8500,true);locals.setInt32(87*4,200,true);
  a.run(7,13216,1,locals);a.run(7,13253,1,locals);
  expect([a.stats.get(38),a.stats.get(39)]).toEqual([8500,200]);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect([b.stats.get(38),b.stats.get(39)]).toEqual([8500,200]);
  locals.setInt32(563*4,7000,true);locals.setInt32(87*4,300,true);
  b.run(7,13216,1,locals);b.run(7,13253,1,locals);
  expect([b.stats.get(38),b.stats.get(39)]).toEqual([8500,300]);
  f.edit({sideJobs:{stats:{38:25.5,39:-20}}});
  const invalid=f.load();
  expect([invalid.stats.get(38),invalid.stats.get(39)]).toEqual([0,0]);
 }finally{f.sim.dispose();}
});

test('compact records keep shot distance and jump records without carrying in-flight state',()=>{
 const f=fixture();
 try{
  const a=f.load(),locals=new DataView(new ArrayBuffer(4096));
  const run=(ip:number)=>{
   const t=new ScmThread(file,ip,0,locals,{game:a.r.game,startScript(){}},a.r.scriptSpace);
   expect(()=>t.run(0,1)).toThrow(/watchdog/);
  };
  locals.setFloat32(17*4,12.75,true);run(103293);
  a.globals.setFloat32(5252,58.75,true);a.globals.setFloat32(5216,17.25,true);
  a.globals.setInt32(5184,2,true);a.globals.setInt32(5200,540,true);
  for(const ip of [161421,161445,161545,161553,161933])run(ip);
  const records=(v:typeof a)=>[2,139,140,141,142,143].map(id=>v.stats.get(id));
  expect(records(a)).toEqual([12.75,58,17,2,540,5]);
  expect(a.p.save()).toBe(true);expect(f.progress().save()).toBe(true);
  const b=f.load();
  expect(records(b)).toEqual(records(a));
  expect([b.at(5252),b.at(5216),b.at(5184),b.at(5200)]).toEqual([0,0,0,0]);
  f.edit({sideJobs:{stats:{2:-1,139:2.5,140:-5,141:0,142:2**31,143:6}}});
  expect(records(f.load())).toEqual([0,0,0,0,0,0]);
 }finally{f.sim.dispose();}
});

test('the BMX and NRG-500 challenges keep independent first-clear awards and fastest times',()=>{
 const f=fixture();
 try{
  const a=f.load(false,true),locals=new DataView(new ArrayBuffer(4096));
  locals.setInt32(124*4,72,true);a.run(133,1716,2,locals);
  expect(a.p.save()).toBe(true);
  const b=f.load(false,true);
  expect([b.at(11180),b.at(11184),b.stats.get(49),b.stats.get(222)]).toEqual([1,0,72,0]);
  expect([b.at(11188),b.at(11192)]).toEqual([72,999999999]);
  expect(b.run(133,1679,3)).toBe(1723);
  locals.setInt32(124*4,80,true);b.run(133,1723,1,locals);b.run(133,1785,2,locals);
  expect(b.p.save()).toBe(true);
  const c=f.load(false,true);
  expect(c.run(133,1748,3)).toBe(1792);
  expect([c.stats.get(49),c.stats.get(222)]).toEqual([72,80]);
  // Only faster runs should show the new record message.
  for(const [variant,seconds] of [[0,72],[1,80]] as const){
   c.globals.setInt32(2904,variant,true);
   locals.setInt32(124*4,seconds+1,true);
   expect(c.run(133,1850,2,locals)).toBe(1957);
   locals.setInt32(124*4,seconds-1,true);
   expect(c.run(133,1850,2,locals)).toBe(1869);
  }
  f.edit({sideJobs:{stats:{49:37.5,222:999999999}}});
  const d=f.load(false,true);
  expect([d.at(11188),d.at(11192),d.stats.get(49),d.stats.get(222)]).toEqual([999999999,999999999,0,0]);
 }finally{f.sim.dispose();}
});

test('8-Track results and prizes survive an opening slot followed by a full campaign save',()=>{
 const f=fixture();
 try{
  const a=f.load(false,true),locals=new DataView(new ArrayBuffer(4096));
  for(const [at,value] of [[260,3],[1792,2],[1808,3],[1408,25]])a.globals.setInt32(at,value,true);
  a.stats.set(147,6);a.stats.set(0,6);a.stats.set(224,17);
  // CPRACE: initialize stat numbers, then store lap, total and finish position.
  for(const offset of [2276,2443])a.run(35,offset,1,locals);
  locals.setInt32(448*4,31,true);locals.setInt32(451*4,425,true);locals.setInt32(450*4,1,true);
  a.run(35,16102,1,locals);a.run(35,16132,1,locals);
  a.run(35,19875,2,locals);a.run(35,19947,2,locals);
  a.run(35,50486,3);
  const intro=captureIntroCheckpoint(a.r,true);
  expect(intro?.parked).toHaveLength(5);
  expect(a.p.save({location:{x:1,y:2,z:3,heading:0,timeMinutes:600,intro}})).toBe(true);
  const check=(b:ReturnType<typeof f.load>)=>{
   expect([b.at(9300),b.at(9304),b.at(8940),b.at(9060),b.at(9180)]).toEqual([1,0,1,425,31]);
   expect([172,48,212].map(id=>b.stats.get(id))).toEqual([1,425,31]);
   expect(b.run(35,50431,3)).toBe(50507); // Skip the $10,000 and progress increment.
   expect([11144,11148,11152].map(at=>b.r.game.carGenerators.at(b.at(at)).generateCount)).toEqual([65535,65535,0]);
  };
  check(a);
  const b=f.load(false,true);restoreIntroCheckpoint(b.r,b.p.savedLocation!.intro!,500);check(b);
  const story=captureCampaign(b.r,600,true)!;
  const c=f.load(false,true);restoreCampaign(c.r,JSON.parse(JSON.stringify(story)),1100);check(c);
 }finally{f.sim.dispose();}
});

test('legacy compact stadium switches recover only matching prizes, and 8-Track needs both vehicles',()=>{
 const f=fixture();
 try{
  const a=f.load(false,true);
  a.run(35,50486,3);a.run(35,50569,2);a.run(128,13153,1);a.run(129,5240,1);
  for(const [at,value] of [[260,3],[1792,2],[1808,3]])a.globals.setInt32(at,value,true);
  a.stats.set(147,9);a.stats.set(0,9);a.stats.set(224,17);
  const intro=captureIntroCheckpoint(a.r,true)!;
  const b=f.load(false,true);restoreIntroCheckpoint(b.r,intro);
  const guards=(s:ReturnType<typeof f.load>)=>[9300,9304,7764,360].map(s.at);
  expect(guards(b)).toEqual([1,1,1,1]);
  const c=f.load(false,true);
  // One prize missing, stale handle, mismatched model and wrong ownership.
  intro.parked=intro.parked!.filter(([,model])=>model!==494);
  c.globals.setInt32(11152,1,true);
  c.r.game.carGenerators.at(c.at(20752)).modelId=505;
  intro.parked.find(([,model])=>model===573)![3]=true;
  restoreIntroCheckpoint(c.r,intro);
  expect(guards(c)).toEqual([0,0,0,0]);
 }finally{f.sim.dispose();}
});

test('Dirt Track, Blood Bowl and Kickstart keep records independently of Los Santos',()=>{
 const f=fixture();
 try{
  const a=f.load(false,true),locals=new DataView(new ArrayBuffer(4096));
  a.globals.setInt32(1408,26,true);
  for(const offset of [2283,2451])a.run(35,offset,1,locals);
  locals.setInt32(448*4,21,true);locals.setInt32(451*4,191,true);locals.setInt32(450*4,1,true);
  a.run(35,16102,1,locals);a.run(35,16158,1,locals);
  a.run(35,19875,2,locals);a.run(35,19947,2,locals);a.run(35,50569,2);
  locals.setInt32(109*4,3,true);locals.setInt32(111*4,8,true);
  a.run(128,12480,2,locals);a.run(128,13191,1);
  a.globals.setInt32(33048,45,true);
  a.run(129,5167,1);a.run(129,5210,1);a.run(129,7534,1);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect([9300,9304,360,7764,7216].map(b.at)).toEqual([0,1,1,1,45]);
  expect([8944,9064,9184].map(b.at)).toEqual([1,191,21]);
  expect([221,220,219,178,179,211].map(id=>b.stats.get(id))).toEqual([1,191,21,8,3,45]);
 }finally{f.sim.dispose();}
});

test('trainer victories and gym visits survive changing style and converting a compact save to a campaign',()=>{
 const f=fixture();
 try{
  const a=f.load();
  for(const [at,value] of [[260,3],[1792,2],[1808,3]])a.globals.setInt32(at,value,true);
  a.stats.set(147,6);a.stats.set(0,6);a.stats.set(224,17);
  a.run(114,94,1);a.run(114,5755,6);a.run(114,5827,3);
  const intro=captureIntroCheckpoint(a.r,true)!;
  expect(a.p.save({location:{x:1,y:2,z:3,heading:0,timeMinutes:600,intro}})).toBe(true);
  const b=f.load();restoreIntroCheckpoint(b.r,b.p.savedLocation!.intro!,500);
  expect(b.run(114,5755,3)).toBe(5784); // Skip the first-time progress award.
  expect([b.at(32620),b.at(32624),b.at(32628),b.stats.get(198)]).toEqual([0,1,0,1]);
  b.run(115,107,1);b.run(115,5221,5);b.run(115,5284,1);b.run(115,5300,3);
  b.run(116,94,1);b.run(116,4854,5);b.run(116,5122,1);
  // GIVE_MELEE_ATTACK_TO_CHAR saves before the script changes its active-style switches.
  const c=f.load();
  const check=(v:typeof a)=>{
   expect([v.run(114,5755,3),v.run(115,5221,3),v.run(116,4854,3)]).toEqual([5784,5250,4883]);
   expect([v.at(32620),v.at(32624),v.at(32628),v.stats.get(198)]).toEqual([0,0,1,3]);
  };
  check(c);
  const story=captureCampaign(c.r,600,true)!;
  const d=f.load(true);restoreCampaign(d.r,JSON.parse(JSON.stringify(story)),1100);check(d);
 }finally{f.sim.dispose();}
});

test('an old compact save identifies only the trainer who taught the equipped fighting style',()=>{
 const f=fixture();
 try{
  expect(f.load().p.save()).toBe(true);
  for(const [fightingStyle,expected] of [[5,[1,0,0,0,1,0]],[6,[0,1,0,1,0,0]],[7,[0,0,1,0,0,1]],[15,[0,0,0,0,0,0]]] as const){
   f.edit({fightingStyle,sideJobs:undefined});
   const b=f.load();
   expect([32612,32616,32632,32620,32624,32628].map(b.at)).toEqual(expected);
   expect(b.stats.get(198)).toBe(0);
  }
 }finally{f.sim.dispose();}
});

test('the shooting range keeps completed rounds, skill gains and its one-time final award',()=>{
 const f=fixture();
 try{
  const load=()=>{
   const v=f.load();
   for(const id of [69,75,72,77])v.stats.bind(id,{
    get:()=>v.inventory.practice.get(id-47)??0,set:n=>{v.inventory.practice.set(id-47,n);},
   });
   return v;
  };
  const win=(v:ReturnType<typeof load>,round:number)=>{
   v.globals.setInt32(32496,round,true);
   // SHRANGE +5617 through SET_INT_STAT, including each weapon's third-round bonus.
   expect(v.run(113,5617,33+(round===11?6:round%3===2?2:1))).toBe(5939);
   expect(v.at(7444)).toBe(round+1);
  };
  const a=load();
  for(const [at,value] of [[260,3],[1792,2],[1808,8],[1816,1],[1820,2],[1824,1],[5372,1],[5384,1]])a.globals.setInt32(at,value,true);
  a.stats.set(147,14);a.stats.set(0,14);a.stats.set(224,86);
  a.run(113,770,1); // Only pistol and Micro SMG before the countryside unlocks.
  for(let i=0;i<6;i++)win(a,i);
  const intro=captureIntroCheckpoint(a.r,true)!;
  expect(intro.stage).toBe(10);
  expect(a.p.save({location:{x:1,y:2,z:3,heading:0,timeMinutes:600,intro}})).toBe(true);
  const b=load();restoreIntroCheckpoint(b.r,b.p.savedLocation!.intro!,500);
  expect([b.stats.get(69),b.stats.get(75),b.stats.get(0)]).toEqual([200,200,16]);
  expect(b.run(113,5617,3)).toBe(5939); // Round zero skips the old skill award.
  expect([b.at(7444),b.stats.get(174),b.at(21092),b.at(21088)]).toEqual([6,6,2,0]);
  b.run(113,795,5); // First visit after opening San Fierro.
  expect([b.at(21092),b.at(21096)]).toEqual([3,1]);
  expect(b.p.save()).toBe(true);
  expect(load().at(21096)).toBe(1);
  b.run(113,4068,1);
  for(let i=6;i<9;i++)win(b,i);
  b.run(113,870,1);
  const money=b.r.game.money;
  for(let i=9;i<12;i++)win(b,i);
  expect(b.r.game.money-money).toBe(10000);
  expect(b.p.save()).toBe(true);
  const c=load();
  expect([c.at(7444),c.stats.get(174),c.at(21092),c.at(21088),c.at(21096)]).toEqual([12,12,4,1,0]);
  const story=captureCampaign(c.r,600,true)!;
  const d=load();restoreCampaign(d.r,JSON.parse(JSON.stringify(story)),1100);
  d.globals.setInt32(32496,11,true);
  expect(d.run(113,5617,3)).toBe(5939); // Skip the final $10,000.
  f.edit({sideJobs:{stats:{174:13},globals:{21092:5}}});
  const invalid=load();
  expect([invalid.at(7444),invalid.at(21092),invalid.stats.get(174)]).toEqual([0,0,0]);
 }finally{f.sim.dispose();}
});

test('the Chiliad challenge keeps all three finish timers, the next course and one progress credit',()=>{
 const f=fixture();
 try{
  const load=()=>{
   const v=f.load(false,true);
   v.p.bindHistoryStats(v.stats);
   return v;
  };
  const finish=(v:ReturnType<typeof load>,timer:number,entry:number)=>{
   v.globals.setInt32(64,timer,true);
   v.run(132,entry,8); // MTBIKER writes the game timer indexed by the current course.
  };
  const a=load();
  for(const [at,value] of [[260,3],[1792,2],[1808,3]])a.globals.setInt32(at,value,true);
  a.stats.set(147,6);a.stats.set(0,6);a.stats.set(224,17);
  a.stats.set(12,36.5); // Also used for the longest two-wheel distance.
  finish(a,163000,10511);a.run(132,14629,4);
  expect(a.at(7232)).toBe(163000);
  const intro=captureIntroCheckpoint(a.r,true)!;
  expect(a.p.save({location:{x:1,y:2,z:3,heading:0,timeMinutes:600,intro}})).toBe(true);
  const b=load();restoreIntroCheckpoint(b.r,b.p.savedLocation!.intro!,500);
  expect([b.at(7196),b.at(7232),b.at(7204)]).toEqual([2,163000,0]);
  finish(b,245000,12603);b.run(132,14629,4);
  expect(b.p.save()).toBe(true);
  const c=load();
  expect(c.at(7196)).toBe(3);
  finish(c,489000,10511);c.run(132,14629,11);
  expect(c.p.save()).toBe(true);
  const d=load();
  expect(d.stats.get(12)).toBe(36.5);
  expect([7196,7204,7232,7236,7240].map(d.at)).toEqual([1,1,163000,245000,489000]);
  const story=captureCampaign(d.r,600,true)!;
  const e=f.load(true);restoreCampaign(e.r,JSON.parse(JSON.stringify(story)),1100);
  expect([e.at(7196),e.at(7204),e.at(7240)]).toEqual([1,1,489000]);
  expect(e.run(132,47,3)).toBe(67); // Already complete, skip REGISTER_MISSION_GIVEN.
  e.run(132,14629,4);e.run(132,14629,4);
  expect(e.run(132,14629,7)).toBe(14685); // No second pass or progress award.
  f.edit({sideJobs:{globals:{7196:4,7232:-1,7204:2}}});
  const bad=load();
  expect([7196,7232,7204].map(bad.at)).toEqual([1,0,0]);
 }finally{f.sim.dispose();}
});

async function streams(){
 const file=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const index=await readImgIndex(file);
 return async(name:string)=>readImgEntry(file,index.find(e=>e.name.toLowerCase()===name+'.scm')!);
}

test('lighter workouts cannot replace a personal best after a compact save',async()=>{
 const f=fixture();
 try{
  const stream=await streams();
  const bench=await stream('gymbench'),dumb=await stream('gymdumb');
  const bike=await stream('gymbike'),tread=await stream('gymtread');
  const workout=(v:ReturnType<typeof f.load>,lighter:boolean)=>{
   const run=(code:Uint8Array,offset:number,count:number,locals=new DataView(new ArrayBuffer(34*4)))=>{
    const t=new ScmThread(code,offset,0,locals,{game:v.r.game,startScript(){}},v.r.scriptSpace);
    expect(()=>t.run(0,count)).toThrow(/watchdog/);
    return t.ip;
   };
   // Use each machine's own weight selection and best-lift comparison.
   if(run(bench,lighter?4101:4231,6)===4272)run(bench,4272,1);
   if(run(dumb,lighter?4265:4391,6)===4431)run(dumb,4431,1);
   const locals=new DataView(new ArrayBuffer(34*4));
   v.globals.setInt32(34876,650,true);locals.setInt32(33*4,80200,true);run(bike,5335,4,locals);
   v.globals.setInt32(35012,370,true);locals.setInt32(32*4,93000,true);run(tread,5451,4,locals);
  };
  const a=f.load();
  for(const [at,value] of [[260,3],[1792,2],[1808,3]])a.globals.setInt32(at,value,true);
  a.stats.set(147,6);a.stats.set(0,6);a.stats.set(224,17);
  workout(a,false);
  const records=(v:typeof a)=>[46,47,28,29,44,45].map(id=>v.stats.get(id));
  expect(records(a)).toEqual([320,110,370,650,93,80]);
  const intro=captureIntroCheckpoint(a.r,true)!;
  expect(a.p.save({location:{x:1,y:2,z:3,heading:0,timeMinutes:600,intro}})).toBe(true);
  const b=f.load();restoreIntroCheckpoint(b.r,b.p.savedLocation!.intro!,500);
  workout(b,true);
  expect(records(b)).toEqual([320,110,740,1300,186,160]);
  const c=f.load(true);
  restoreCampaign(c.r,JSON.parse(JSON.stringify(captureCampaign(b.r,600,true))),1100);
  expect(records(c)).toEqual(records(b));
  f.edit({sideJobs:{stats:{46:321,47:115}}});
  const bad=f.load();
  expect([bad.stats.get(46),bad.stats.get(47)]).toEqual([0,0]);
 }finally{f.sim.dispose();}
});

test('BAR sees the most recent dance score after a compact save without replaying an active round',async()=>{
 const f=fixture();
 try{
  const stream=await streams(),dance=await stream('dance'),bar=await stream('bar_ambience');
  const finish=(v:ReturnType<typeof f.load>,score:number)=>{
   v.globals.setInt32(21184,score,true);
   const t=new ScmThread(dance,16915,0,undefined,{game:v.r.game,startScript(){}},v.r.scriptSpace);
   expect(()=>t.run(0,4)).toThrow(/watchdog/);
   expect(v.p.save()).toBe(true);
  };
  const tier=(v:ReturnType<typeof f.load>)=>{
   const t=new ScmThread(bar,113,0,undefined,{game:v.r.game,startScript(){}},v.r.scriptSpace);
   expect(()=>t.run(0,5)).toThrow(/watchdog/);
   return [t.locals.getInt32(0,true),t.locals.getInt32(15*4,true),v.at(21184)];
  };
  finish(f.load(),7500);
  const b=f.load();expect(tier(b)).toEqual([7500,3,0]);
  const story=captureCampaign(b.r,600,true)!;
  finish(b,7499);
  const c=f.load();expect(tier(c)).toEqual([7499,0,0]);
  restoreCampaign(c.r,JSON.parse(JSON.stringify(story)),1100);
  expect(tier(c)).toEqual([7500,3,0]);
 }finally{f.sim.dispose();}
});

test('an early manual save keeps gambling skill and totals for the first dealer on a later casino visit',async()=>{
 const f=fixture();
 try{
  const stream=await streams(),code=await stream('blackj');
  const run=(v:ReturnType<typeof f.load>,offset:number,count:number)=>{
   const t=new ScmThread(code,offset,0,undefined,{game:v.r.game,startScript(){}},v.r.scriptSpace);
   expect(()=>t.run(0,count)).toThrow(/watchdog/);
   return t;
  };
  const limits=(v:ReturnType<typeof f.load>)=>{
   const t=run(v,444,7); // GET_FLOAT_STAT 81, then the first dealer checks for skill below one.
   expect(()=>t.run(0,t.ip===511?5:2)).toThrow(/watchdog/);
   return [t.locals.getInt32(29*4,true),t.locals.getInt32(30*4,true)];
  };
  const a=f.load();
  for(const [at,value] of [[260,3],[1792,2],[1808,3]])a.globals.setInt32(at,value,true);
  a.stats.set(147,6);a.stats.set(0,6);a.stats.set(224,17);
  expect(limits(a)).toEqual([100,1]);
  for(let i=0;i<13;i++){
   a.globals.setInt32(36768,i<12?100:50,true);
   run(a,9329,4);
  }
  a.globals.setInt32(36796,200,true);a.globals.setInt32(36792,100,true);
  run(a,16980,3);
  const skill=a.stats.get(81);
  expect(skill).toBeCloseTo(1.25);expect(limits(a)).toEqual([1000,10]);
  const intro=captureIntroCheckpoint(a.r,true)!;
  expect(a.p.save({location:{x:1,y:2,z:3,heading:0,timeMinutes:600,intro}})).toBe(true);
  const b=f.load();restoreIntroCheckpoint(b.r,b.p.savedLocation!.intro!,500);
  expect(limits(b)).toEqual([1000,10]);
  expect([b.stats.get(35),b.stats.get(37),b.stats.get(81)]).toEqual([1250,100,skill]);
  b.stats.set(81,0);
  const c=f.load();restoreCampaign(c.r,JSON.parse(JSON.stringify(captureCampaign(b.r,600,true))),1100);
  expect(limits(c)).toEqual([100,1]);
 }finally{f.sim.dispose();}
});

test('a shorter pursuit after reload keeps the best time and adds to lifetime police records',()=>{
 const f=fixture();
 try{
  const chase=(a:ReturnType<typeof f.load>,seconds:number)=>{
   const wanted=new NativeWanted();wanted.stats=a.stats;
   wanted.setWantedLevel(5);
   for(let i=0;i<seconds*60;i++)wanted.update(1/60,true);
   wanted.goOnParole();wanted.update(1/60,true);
  };
  const records=(a:ReturnType<typeof f.load>)=>[51,52,131,132,182].map(id=>a.stats.get(id));
  const a=f.load();chase(a,3.5);a.stats.increment(182,1);
  expect(records(a)).toEqual([3,3,5,5,1]);
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect(records(b)).toEqual(records(a));
  chase(b,1.5);
  expect(records(b)).toEqual([3,1,10,10,1]);
  f.edit({sideJobs:{stats:{51:5.5,52:-1,131:1.5,132:2**31,182:1.5}}});
  expect(records(f.load())).toEqual([0,0,0,0,0]);
 }finally{f.sim.dispose();}
});

test('destruction and casualty totals carry forward once when a compact slot becomes a full campaign',()=>{
 const f=fixture();
 try{
  const ids=[120,122,123,124,125,163,216,239,240];
  const totals=(a:ReturnType<typeof f.load>)=>ids.map(id=>a.stats.get(id));
  const a=f.load();
  ids.forEach((id,i)=>a.stats.increment(id,i+1));
  expect(a.p.save()).toBe(true);
  const b=f.load();
  expect(totals(b)).toEqual(totals(a));
  b.stats.increment(125,450);
  const story=JSON.parse(JSON.stringify(captureCampaign(b.r,0,true)));
  const c=f.load();restoreCampaign(c.r,story,100);
  expect(totals(c)).toEqual(totals(b));
  expect(c.p.save()).toBe(true);
  expect(totals(f.load())).toEqual(totals(b));
 }finally{f.sim.dispose();}
});

test('club spending survives compact saves without repeating either purchase',async()=>{
 const f=fixture();
 try{
  const stream=await streams(),code=await stream('strip_ambience');
  const load=()=>{
   f.sim.money=0;
   const v=f.load();
   v.r.game.bindMoney({get:()=>f.sim.money,set:value=>{f.sim.money=value;}});
   return v;
  };
  const pay=(v:ReturnType<typeof load>,offset:number)=>{
   const t=new ScmThread(code,offset,0,undefined,{game:v.r.game,startScript(){}},v.r.scriptSpace);
   expect(()=>t.run(0,2)).toThrow(/watchdog/);
   expect(v.p.save()).toBe(true);
  };
  const a=load();a.r.game.money=300;
  pay(a,1200);
  expect([a.r.game.money,a.stats.get(54)]).toEqual([200,100]);
  const b=load();
  expect([b.r.game.money,b.stats.get(54)]).toEqual([200,100]);
  pay(b,5726);
  expect([b.r.game.money,b.stats.get(54)]).toEqual([180,120]);
  const c=load();
  expect([c.r.game.money,c.stats.get(54)]).toEqual([180,120]);
  f.edit({sideJobs:{stats:{54:99.5}}});
  expect(f.load().stats.get(54)).toBe(0);
 }finally{f.sim.dispose();}
});

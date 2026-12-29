import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmThread} from '../src/engine/ScmThread';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../src/engine/ScmGameState';
import {captureIntroCheckpoint,readIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';
import {captureCampaign,restoreCampaign} from '../src/simulation/campaignCheckpoint';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
function setup(){
 const gangs:number[][]=[];
 const {runtime:r,header}=ScmRuntime.load(file,{fade(){},findNumberTagsTagged:()=>100,
  setGangWeapons:(...weapons)=>gangs.push(weapons)});
 const g=new DataView(r.scriptSpace.buffer),stats=r.game.stats;
 r.game.zones.load(['GAN1','GAN2']);r.start(header.entry).thread.name='MAIN';
 const run=(from:number,to:number)=>{
  const code=r.scriptSpace.slice();code.set([1,0,4,0],header.entry+to);
  const t=new ScmThread(code,header.entry+from,0,undefined,{game:r.game,world:r.world,startScript(){}},r.scriptSpace);
  expect(t.run(0,500)).toBe('waiting');
 };
 run(83819,84679); // GFINIT's six relationship records
 for(const [id,n] of [[65,3],[448,2],[452,1]])g.setInt32(id*4,n,true);
 stats.set(STAT_MISSIONS_PASSED,3);stats.set(STAT_PROGRESS_MADE,3);stats.set(STAT_RESPECT_MISSION,9);
 const values=(from:number,n:number)=>Array.from({length:n},(_,i)=>g.getInt32(from+4*i,true));
 const awards=()=>{for(const id of [231,241,243])stats.set(id,50);run(29635,30446);};
 const gear=()=>values(3212,12).map(h=>{
  const p=r.game.pickups.at(h)!;return [p.model,p.type,p.ammo,p.position];
 });
 return {r,g,stats,gangs,values,awards,gear};
}

test('COLLS preserves all four awards through compact and full saves without paying twice',()=>{
 const a=setup(),b=setup(),c=setup();
 a.g.setInt32(1444,82,true);a.g.setInt32(1452,-100,true);
 a.awards();
 expect(a.values(6064,4)).toEqual([1,1,1,1]);
 expect(a.values(1440,4)).toEqual([45,82,45,45]);
 expect(a.stats.get(STAT_PROGRESS_MADE)).toBe(7);
 expect(a.gangs).toEqual([[1,24,29,4]]);
 // A later date can change the rating or end the relationship. Its stat floors at zero.
 a.g.setInt32(1448,-999,true);
 for(const [i,v] of [45,82,0,45].entries())a.stats.set(253+i,v);
 restoreIntroCheckpoint(b.r,readIntroCheckpoint(copy(captureIntroCheckpoint(a.r,true)!))!);
 expect(b.values(1412,18)).toEqual(a.values(1412,18));
 expect(b.stats.get(225)).toBe(1000);
 expect([253,254,255,256].map(id=>b.stats.get(id))).toEqual([45,82,0,45]);
 expect(b.gangs).toEqual(a.gangs);
 expect(b.gear()).toEqual(a.gear());
 b.awards();
 expect(b.stats.get(STAT_PROGRESS_MADE)).toBe(7);
 expect(b.gangs).toEqual(a.gangs);
 restoreCampaign(c.r,copy(captureCampaign(b.r,0,true)!),200);
 expect(c.values(1412,18)).toEqual(a.values(1412,18));
 expect(c.gear()).toEqual(a.gear());
 c.awards();
 expect(c.stats.get(STAT_PROGRESS_MADE)).toBe(7);
});

test('an old oyster award recovers the four conditional ratings and all six requirements',()=>{
 const a=setup(),b=setup();
 a.awards();
 restoreIntroCheckpoint(b.r,{stage:3,tutorial:3,passes:3,progress:4,respect:9,flags:['oystersAwarded']});
 expect(b.values(1412,18)).toEqual(a.values(1412,18));
 expect(b.stats.get(225)).toBe(1000);
 expect(b.stats.get(STAT_PROGRESS_MADE)).toBe(4);
});

test('a pending oyster reward stays eligible and malformed optional history cannot reverse it',()=>{
 const a=setup(),b=setup();
 a.stats.set(243,50);
 const old=copy(captureIntroCheckpoint(a.r,true)!);
 const invalid={...old,oysterDates:[[99,99],[20,20],[45,45],[50,50]]};
 restoreIntroCheckpoint(b.r,readIntroCheckpoint(invalid)!);
 expect(b.g.getInt32(6064,true)).toBe(0);
 expect(b.values(1412,18)).toEqual(a.values(1412,18));
 b.awards();
 expect(b.values(1440,4)).toEqual([45,45,45,45]);
 const saved=copy(captureIntroCheckpoint(b.r,true)!);
 expect(readIntroCheckpoint({...saved,oysterDates:[[5,101],[0,0],[0,0],[0,0]]})?.oysterDates).toBeUndefined();
});

test('saving after the GF_DATE bonus keeps the other oyster ratings and respects GFAGNT’s cap',async()=>{
 const a=setup(),b=setup();
 a.awards();
 a.g.setInt32(1556,1,true);a.g.setInt32(1440,100,true);
 a.g.setInt32(1444,87,true);a.g.setInt32(1448,-999,true);
 const img=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const stream=await readImgEntry(img,(await readImgIndex(img)).find(e=>e.name.toLowerCase()==='gf_date.scm')!);
 stream.set([1,0,4,0],14093);
 const date=new ScmThread(stream,14082,0,undefined,{game:a.r.game,startScript(){}},a.r.scriptSpace);
 expect(date.run(0,5)).toBe('waiting');
 expect(a.g.getInt32(1440,true)).toBe(105);
 const saved=copy(captureIntroCheckpoint(a.r,true)!);
 const code=a.r.scriptSpace.slice();code.set([1,0,4,0],152228);
 const agent=new ScmThread(code,150899,0,undefined,{game:a.r.game,startScript(){}},a.r.scriptSpace);
 expect(agent.run(0,100)).toBe('waiting');
 expect(a.g.getInt32(1440,true)).toBe(100);
 expect(a.stats.get(253)).toBe(100);
 restoreIntroCheckpoint(b.r,readIntroCheckpoint(saved)!);
 expect(b.values(1440,4)).toEqual(a.values(1440,4));
 expect(b.stats.get(253)).toBe(100);
});

test('GFAGNT still sees the last oyster after COLLS stops polling that stat',()=>{
 const a=setup(),b=setup();
 a.awards();
 expect(a.g.getInt32(3192,true)).toBe(50);
 restoreIntroCheckpoint(b.r,readIntroCheckpoint(copy(captureIntroCheckpoint(a.r,true)!))!);
 b.awards(); // Pickup totals alone cannot refill the cache after the award.
 const code=b.r.scriptSpace.slice();code.set([1,0,4,0],144911);
 for(const partner of [0,1,2,3,4,5]){
  const rating=1436+partner*4;
  b.g.setInt32(1556,partner,true);b.g.setInt32(rating,-99,true);
  const agent=new ScmThread(code,144846,0,undefined,{game:b.r.game,startScript(){}},b.r.scriptSpace);
  expect(agent.run(0,20)).toBe('waiting');
  expect(b.g.getInt32(rating,true)).toBe(partner===0||partner===5?-99:45);
 }
});

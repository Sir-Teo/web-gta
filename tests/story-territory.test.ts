import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {WeaponInventory} from '../src/weapons/Inventory';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../src/engine/ScmGameState';
import {captureIntroCheckpoint,readIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function session(labels=['GLN1','GAN1']){
 const doors=new Map<string,boolean>();
 let active=false;
 const {runtime:r}=ScmRuntime.load(file,{fade(){},switchEntryExit:(key,on)=>doors.set(key,on),
  setGangWarsActive:state=>{active=state;},getTerritoryUnderControlPercentage:()=>35,
  updatePickupMoneyPerDay:(id,rate)=>{r.game.pickups.at(id)!.moneyPerDay=rate;}});
 const pop=labels.map(()=>({gangStrength:Array(10).fill(0),dealerStrength:0}));
 r.game.zones.load(labels,pop);
 const g=new DataView(r.scriptSpace.buffer),put=(at:number,n:number)=>g.setInt32(at,n,true),get=(at:number)=>g.getInt32(at,true);
 put(1768,11);
 return {r,pop,doors,put,get,active:()=>active};
}
function staged(stage:number){
 const s=session(),{r,put}=s;
 const complete=stage===12;
 for(const [at,n] of [[260,3],[1792,2],[1808,Math.min(stage-2,9)],[1812,complete?3:0],[1816,complete?4:1],[1820,complete?5:2],
  [1824,complete?2:1],[1828,complete?1:0],[1832,complete?1:0],[228,complete?1:0],[5372,1],[5384,1],[10308,1],[268,1]])put(at,n);
 const stats=r.game.stats,count=complete?26:stage+4;
 stats.set(STAT_MISSIONS_PASSED,count);stats.set(STAT_PROGRESS_MADE,count);
 stats.set(STAT_RESPECT_MISSION,complete?159:stage===10?86:96);
 stats.set(68,107.5);stats.set(234,3);stats.set(235,1);stats.set(237,8);
 r.game.zones.setGangStrength('GLN1',1,40);r.game.zones.setGangStrength('GAN1',0,16);
 r.game.zones.setDealerStrength('GAN1',7);
 return s;
}

test.each([10,11,12])('the Los Santos story can be saved at stage %i and keeps territory and only the open contacts',stage=>{
 const {r,put}=staged(stage);
 put(21152,1);
 const checkpoint=captureIntroCheckpoint(r,true);
 expect(checkpoint).toMatchObject({stage});
 const copy=readIntroCheckpoint(JSON.parse(JSON.stringify(checkpoint)));
 expect(copy).toEqual(checkpoint);
 r.game.zones.setGangStrength('GLN1',1,0);
 const loaded=session(['GAN1','GLN1']),{r:next,get,pop,doors}=loaded;
 restoreIntroCheckpoint(next,copy!);
 const starts=(ip:number)=>next.active.filter(s=>s.thread.ip===ip).length;
 expect(pop[1].gangStrength[1]).toBe(40);
 expect(pop[0].gangStrength[0]).toBe(16);expect(pop[0].dealerStrength).toBe(7);
 expect(loaded.active()).toBe(true);
 expect([68,234,235,237].map(i=>next.game.stats.get(i))).toEqual([107.5,3,1,8]);
 expect([get(1808),get(1832),get(10308),get(268)]).toEqual([Math.min(stage-2,9),Number(stage===12),1,1]);
 expect(starts(62069)).toBe(Number(stage===10));expect(starts(64792)).toBe(Number(stage===12));
 expect(get(21152)).toBe(Number(stage===12));
 expect(get(228)).toBe(Number(stage===12));
 expect(next.game.stats.get(314)).toBe(Number(stage===12));
 const marker=(offset:number)=>next.game.radar.traces[next.game.radar.index(get(offset))];
 if(stage===11)expect(get(1740)).toBe(0);
 else expect(marker(1740)).toMatchObject({sprite:11,tracking:true});
 expect(doors.get('AMMUN1')).toBe(true);
 for(const at of [1652,...Array.from({length:10},(_,i)=>10312+4*i)])expect(marker(at)).toMatchObject({tracking:true,shortRange:true,sprite:6});
 expect(starts(86591)).toBe(1);
 const site=next.game.pickups.at(get(2840));
 expect(site).toMatchObject({price:10000});
 const cash=next.active.find(slot=>slot.thread.ip===86591)!.thread;
 cash.run(1,500);cash.run(20002,500);
 expect(site?.moneyPerDay).toBe(1750);
 expect(captureIntroCheckpoint(next,true)).toMatchObject({stage,passes:copy!.passes,respect:copy!.respect});
});
test('a later story state cannot silently resume at a previous Los Santos marker',()=>{
 const {r,put}=staged(12);
 put(1832,2);expect(captureIntroCheckpoint(r,true)).toBeUndefined();
 put(1832,1);put(1828,0);expect(captureIntroCheckpoint(r,true)).toBeUndefined();
 put(1828,1);put(1808,8);expect(captureIntroCheckpoint(r,true)).toBeUndefined();
});

test.each([false,true])('Doberman training restrictions expire with the mission (interrupted %s)',interrupted=>{
 const {r,active}=session();
 const space=Uint8Array.from([...file.slice(681392,681407),...file.slice(681414,681422),1,0,4,10,0x4e,0]);
 const {thread}=r.start(0,[],{mission:true,space});
 r.process(1000,20);
 expect(r.game.gangWarsTrainingMission).toBe(true);
 expect(r.game.canTriggerGangWarWhenOnAMission).toBe(true);
 expect(active()).toBe(true);
 if(interrupted)r.terminateAllWithName(thread.name);else r.process(1050,20);
 expect(r.missionRunning).toBe(false);
 expect(r.game.gangWarsTrainingMission).toBe(false);
 expect(r.game.canTriggerGangWarWhenOnAMission).toBe(false);
 expect(active()).toBe(true);
});

test('bad territory rows or impossible event history cannot grant a later story stage',()=>{
 const {r}=staged(12);
 const saved=captureIntroCheckpoint(r,true,750000)!;
 const territory=saved.territory!,first=territory.zones[0];
 expect(territory.nextAttackMs).toBe(750000);
 for(const bad of [{zones:[first,first]},{zones:[first.slice(1)]},{zones:[[first[0],-1,...first.slice(2)]]},
    {zones:[['bad label',...first.slice(1)]]},{zones:[[...first.slice(0,-1),256]]},
    {record:-1},{taken:1.1},{lost:NaN},{nextAttackMs:Infinity}]){
  expect(readIntroCheckpoint({...saved,territory:{...territory,...bad}})).toBeUndefined();
 }
 for(const bad of [{ryder:2},{smoke:3},{loc:4},{crash:1},{streetRespect:Infinity},{flags:['crashContact','dobermanCall']}]){
  expect(readIntroCheckpoint({...saved,...bad})).toBeUndefined();
 }
});

test('an earned street respect value above 1000 does not cost the player a story save',()=>{
 const {r}=staged(10);
 r.game.stats.set(68,990);r.game.stats.increment(68,45);
 expect(r.game.stats.get(68)).toBe(1035);
 expect(captureIntroCheckpoint(r,true)).toMatchObject({streetRespect:1035,stage:10});
});

test('replaying the Lowrider Race results after a checkpoint cannot register a second CESAR_1 pass',()=>{
 const {r}=staged(12);
 const saved=captureIntroCheckpoint(r,true)!;
 expect(saved.flags).toContain('raceWon');
 const {r:next,get}=session();
 restoreIntroCheckpoint(next,saved);
 next.loadAndLaunchMission(35);
 const t=next.active[0].thread;
 // CPRACE case 0 is the first race. Run its original results subroutine
 // and return to a WAIT before the next part of the race script.
 t.ip=t.base+1091097-1042178;
 t.stack.push(t.base+1042270-1042178);
 expect(t.run(40)).toBe('waiting');
 expect(t.registeredMissionPass).toBeUndefined();
 expect(next.game.stats.get(STAT_MISSIONS_PASSED)).toBe(saved.passes);
 expect(next.game.stats.get(STAT_PROGRESS_MADE)).toBe(saved.progress);
 expect([get(9200),get(9320)]).toEqual([1,1]);
});

function angelPine(){
 const s=staged(12);
 s.put(1832,2);s.put(3540,14);
 s.r.game.stats.set(181,1);
 s.r.game.stats.set(STAT_MISSIONS_PASSED,27);s.r.game.stats.set(STAT_PROGRESS_MADE,27);
 return s;
}

test.each([0,1])('Badlands retry with drive flag %i offers only the earned skip',seen=>{
 const {r,put}=angelPine();
 put(8832,seen);
 const saved=readIntroCheckpoint(JSON.parse(JSON.stringify(captureIntroCheckpoint(r,true))));
 expect(saved?.stage).toBe(13);
 const offers:number[][]=[];
 const {runtime,header}=ScmRuntime.load(file,{fade(){},setUpSkip:(...args)=>offers.push(args)});
 restoreIntroCheckpoint(runtime,saved!);
 runtime.loadAndLaunchMission(39);
 const thread=runtime.active[0].thread,base=thread.base-header.missions[39].start;
 runtime.scriptSpace.set([1,0,4,0],base+1194906);
 thread.ip=base+1194866;
 expect(thread.run(0)).toBe('waiting');
 expect(offers).toEqual(seen?[[-2767.8828,-1634.1143,140.3939,.0569].map(Math.fround)]:[]);
 expect(runtime.game.stats.get(STAT_MISSIONS_PASSED)).toBe(27);
 expect(new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset).getInt32(1972,true)).toBe(0);
});

test('Badlands clears the proof film before the award and returns 36 shots in cleanup',()=>{
 const inventory=new WeaponInventory(),writes:number[][]=[];
 inventory.give(43,59999);
 const {runtime,header}=ScmRuntime.load(file,{
  fade(){},isPlayerPlaying:()=>true,pedExists:()=>true,pedIsDeadForScript:()=>false,markModelNotNeeded(){},
  pedHasWeapon:(_,id)=>inventory.owned.has(id),
  setPedAmmo:(_,id,total)=>{
   inventory.setScriptAmmo(id,total);
   const {clip,reserve}=inventory.ammo.get(id)!;
   writes.push([runtime.game.stats.get(STAT_MISSIONS_PASSED),id,clip,reserve]);
  }
 });
 runtime.game.stats.set(STAT_MISSIONS_PASSED,27);
 runtime.loadAndLaunchMission(39);
 const t=runtime.active[0].thread,base=t.base-header.missions[39].start;
 // Resume the first GOSUB at the successful on-foot check. Follow its
 // RETURN into the shared cleanup and stop before the bike is released.
 t.restoreMainStack([base+1190789]);
 t.ip=base+1203391;
 runtime.scriptSpace.set([1,0,4,0],base+1204531);
 expect(t.run(0)).toBe('waiting');
 expect(writes).toEqual([[27,43,0,0],[28,43,0,36]]);
 expect(runtime.game.missionPassedKey).toBe('BCRASH1');
 expect(runtime.game.stats.get(319)).toBe(1);
 expect(new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset).getInt32(5680,true)).toBe(15000);
});

test('leaving Los Santos retires only the pending Grove Street revenue site',()=>{
 const {r}=angelPine();
 const next=session(),pickups=next.r.game.pickups;
 const grove=pickups.createProtectionPickup({x:2502.1,y:-1686.38,z:13},10000,1);
 const other=pickups.createProtectionPickup({x:5,y:15,z:1},5000,7);
 restoreIntroCheckpoint(next.r,captureIntroCheckpoint(r,true)!);
 expect(pickups.at(grove)).toBeFalsy();
 expect(pickups.at(other)).toMatchObject({moneyPerDay:7});
 expect(next.get(2840)).toBe(0);
 expect(next.r.active.some(s=>s.thread.ip===86591)).toBe(false);
 expect(next.active()).toBe(false);
});

test('the Badlands pass closes the retry and later story changes cannot roll back to it',()=>{
 const {r,put,get}=angelPine();
 put(1972,1);put(8832,1);
 r.game.stats.set(STAT_MISSIONS_PASSED,28);r.game.stats.set(STAT_PROGRESS_MADE,28);
 const saved=captureIntroCheckpoint(r,true)!;
 expect(saved.stage).toBe(14);
 expect(saved.flags).not.toContain('badlandsDrive');
 for(const [at,value] of [[256,1],[1964,1],[1968,1],[3540,15]]){
  const previous=get(at);
  put(at,value);
  expect(captureIntroCheckpoint(r,true)).toBeUndefined();
  put(at,previous);
 }
});

test.each([[11,3,113],[12,1,86]])('stage %i keeps the Lowrider Race menu and player records without changing the award',(stage,position,seconds)=>{
 const {r,put}=staged(stage);
 put(7384,1);put(8840,position);put(8960,seconds);
 r.game.stats.registerLowest(258,position);r.game.stats.registerLowest(259,seconds);
 const saved=readIntroCheckpoint(JSON.parse(JSON.stringify(captureIntroCheckpoint(r,true))))!;
 expect(saved.lowriderRace).toEqual({position,seconds});
 const {r:next,get}=session();
 restoreIntroCheckpoint(next,saved);
 expect([get(8840),get(8960)]).toEqual([position,seconds]);
 expect([258,259].map(n=>next.game.stats.get(n))).toEqual([position,seconds]);
 expect([get(1828),get(9200),get(9320)]).toEqual(Array(3).fill(Number(position===1)));
 expect(next.game.stats.get(STAT_MISSIONS_PASSED)).toBe(saved.passes);
 expect(next.game.stats.get(STAT_PROGRESS_MADE)).toBe(saved.progress);
});

test('invalid race records do not corrupt an older checkpoint or unlock a win',()=>{
 const won=captureIntroCheckpoint(staged(12).r,true)!;
 expect(won.lowriderRace).toBeUndefined();
 for(const [position,seconds] of [[1,-1],[1,5.5],[1,999999999],[1,'60'],[0,12],[2,91],[7,42]])
  expect(readIntroCheckpoint({...won,lowriderRace:{position,seconds}})).toEqual(won);
 const open=captureIntroCheckpoint(staged(11).r,true)!;
 expect(readIntroCheckpoint({...open,lowriderRace:{position:1,seconds:78}})).toEqual(open);
});

test('Angel Pine keeps a pending call across two game clocks and rings only after the remaining delay',()=>{
 const {r,put}=angelPine();
 put(1972,1);put(5652,1);put(736,3600000);
 r.game.stats.set(STAT_MISSIONS_PASSED,28);r.game.stats.set(STAT_PROGRESS_MADE,28);
 const save=readIntroCheckpoint(JSON.parse(JSON.stringify(captureIntroCheckpoint(r,true,undefined,3609000))))!;
 const first=session();
 restoreIntroCheckpoint(first.r,save,100);
 expect(first.get(5652)).toBe(1);
 expect(first.get(736)).toBe(-8900);
 expect(first.get(5680)).toBe(15000);
 const again=captureIntroCheckpoint(first.r,true,undefined,1100)!;
 const next=session();
 restoreIntroCheckpoint(next.r,again,25);
 const due=(now:number)=>{
  // MAIN calculates elapsed game time, then MOB_CAT makes its strict comparison.
  const space=Uint8Array.from([...file.slice(99673,99694),...file.slice(181980,181992),0x4e,0]);
  const {thread}=next.r.start(0,[],{space});
  thread.run(now,16);
  return thread.condition;
 };
 expect(due(5025)).toBe(false);
 expect(due(5026)).toBe(true);
});

test('a compact save keeps the remaining post-mission mood and ignores missing or damaged clock values',()=>{
 const {r,put}=staged(12);
 r.game.restoreMissionPassedAge(1000,90000);
 put(5652,1);put(736,1500);
 const saved=captureIntroCheckpoint(r,true,undefined,2000)!;
 const next=session();
 restoreIntroCheckpoint(next.r,readIntroCheckpoint(JSON.parse(JSON.stringify(saved)))!,200);
 expect(next.r.game.currentCJMood(89199)).toBe(9);
 expect(next.r.game.currentCJMood(89200)).toBe(5);
 put(5652,0);
 expect(captureIntroCheckpoint(r,true,undefined,2000)?.phoneTimerAge).toBeUndefined();
 for(const age of [undefined,-1,1.1,0x100000000,'500']){
  const copy=readIntroCheckpoint({...saved,phoneTimerAge:age,missionPassedAge:age})!;
  const legacy=session();
  restoreIntroCheckpoint(legacy.r,copy,100);
  expect(legacy.get(5652)).toBe(0);
  expect(legacy.r.game.currentCJMood(100)).toBe(5);
 }
});

test('a taken car keeps the time left and the distance check in a compact story save',()=>{
 const {r}=staged(12),pool=r.game.carGenerators;
 const spec={modelId:600,position:[12,-34,56] as const,angle:270,primaryColour:84,secondaryColour:-1,
  forceSpawn:true,alarmChance:12,doorLockChance:33,minDelay:100,maxDelay:1200};
 const slot=pool.create(spec,50);
 pool.switch(slot,101,100);
 pool.at(slot).waitUntilFarFromPlayer=true;
 pool.at(slot).nextGenTime+=60000;
 const save=captureIntroCheckpoint(r,true,undefined,5000)!;
 expect(save.parked).toEqual([[slot,600,65535,false,true,55104]]);
 const next=session().r;
 next.game.carGenerators.create(spec,10);
 restoreIntroCheckpoint(next,readIntroCheckpoint(JSON.parse(JSON.stringify(save)))!,200);
 expect(next.game.carGenerators.at(slot)).toMatchObject({waitUntilFarFromPlayer:true,nextGenTime:55304,generateCount:65535});
 const old=[slot,600,0,true];
 expect(readIntroCheckpoint({...save,parked:[old]})?.parked).toEqual([old]);
 for(const tail of [[true],[1,40],[false,-1],[true,1.25],[true,2**32]]){
  expect(readIntroCheckpoint({...save,parked:[[...old,...tail]]})?.parked).toBeUndefined();
 }
});

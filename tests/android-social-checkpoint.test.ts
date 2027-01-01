import {ScmMission} from '../src/simulation/ScmMission';
import {ScmThread} from '../src/engine/ScmThread';
import {captureIntroCheckpoint,readIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';
import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {decodeScmInstruction} from '../src/assets/scm';
import {restoreOddJobScripts} from '../src/engine/androidMissionOrders';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {captureCampaign,restoreCampaign,type CampaignCheckpoint} from '../src/simulation/campaignCheckpoint';

const bytes=(name:string)=>new Uint8Array(readFileSync('public/play/world/files/scripts/'+name));
const main=bytes('main.scm'),stream=26,active=1<<5;
function setup(){
 const {runtime:r,header}=ScmRuntime.load(main,{fade(){},isPlayerPlaying:()=>true,pedExists:()=>true,pedIsDeadForScript:()=>false});
 const scripts=r.game.streamedScripts;
 for(const item of header.streamed)scripts.registerScript(item.name);
 scripts.readStreamedScriptData(header.streamed,header.largestStreamedSize);
 r.game.onAMissionFlag=1636;
 return {r,header,scripts,flags:new DataView(r.scriptSpace.buffer)};
}

test.each([0,1])('GFAGNT releases the omitted stream after a silent checkpoint, bit 14 = %i',async bit=>{
 const {r,header,scripts,flags}=setup(),img=new Blob([bytes('script.img')]);
 const entry=(await readImgIndex(img)).find(e=>e.name.toLowerCase()===header.streamed[stream].name.toLowerCase()+'.scm')!;
 const block=await readImgEntry(img,entry),start=decodeScmInstruction(block,11);
 expect(start.name).toBe('SET_MINIGAME_IN_PROGRESS');
 // Run only the actual name and save request, stopping at a WAIT before any scene setup.
 block.set([1,0,4,0],start.end);
 scripts.loadStreamedScript(stream,block);
 const before=(1<<3)|(bit<<14);
 flags.setInt32(1560,before,true);
 const agent=r.start(141385,[1,3]).thread; // GFAGNT just after its loop WAIT
 agent.name='GFAGNT';
 r.process(10,10);
 const external=r.active[0].thread;
 expect(external.isExternal).toBe(true);
 expect(external.locals.getInt32(4,true)).toBe(bit); // +143185 or +143217
 expect(scripts.at(stream).users).toBe(1);
 expect(flags.getInt32(1560,true)).toBe(before|active);
 let saved:CampaignCheckpoint|undefined;
 r.onPauseSave=script=>{
  expect(script).toBe('GFSEX');
  expect(r.game.miniGameInProgress).toBe(false);
  saved=captureCampaign(r,20,true);
 };
 r.process(20,10);
 // Live 0926 has one user and leaves bit 5 set.
 expect(flags.getInt32(1560,true)).toBe(before|active);
 expect(saved?.threads.map(t=>t.name)).toEqual(['GFAGNT']);
 if(!saved)throw new Error('No campaign snapshot');
 const restored=setup();
 restoreCampaign(restored.r,JSON.parse(JSON.stringify(saved)),1000);
 restoreOddJobScripts(restored.r,'GFSEX',false);
 const t=restored.r.active[0].thread;
 const state=()=>[t.locals.getInt32(0,true),t.locals.getInt32(4,true),restored.flags.getInt32(1560,true)];
 expect(restored.scripts.at(stream).users).toBe(0);
 expect(restored.r.game.miniGameInProgress).toBe(false);
 expect(restored.r.oddJobPending).toBe(false);
 expect(state()).toEqual([1,4,before|active]);
 restored.r.process(1010,10); // +143302 finds zero instances and +143327 clears bit 5.
 expect(state()).toEqual([1,4,before]);
 restored.r.process(1020,10); // +143267 now branches into +143281/288.
 expect(state()).toEqual([2,0,before]);
 expect(restored.r.active).toHaveLength(1);
});

function losSantos(){
 const {r,header,flags}=setup();
 r.game.zones.load(['GAN1','GAN2']);r.start(header.entry).thread.name='MAIN';
 const at=(offset:number)=>flags.getInt32(offset,true);
 const run=(offset:number,count:number,id?:number)=>{
  const base=id===undefined?0:header.missions[id].start;
  const t=new ScmThread(id===undefined?r.scriptSpace:main,(base||header.entry)+offset,base,
   undefined,{game:r.game,startScript(){}},r.scriptSpace);
  expect(()=>t.run(0,count)).toThrow(/watchdog/);
  return t.ip-header.entry;
 };
 run(83819,3); // GFINIT sets Denise’s rating to 15.
 for(const offset of [23599,23857,24175,24217,24259])run(offset,1,0);
 return {r,flags,at,run};
}

test('Denise keeps her rating, car access and one-time help when an early save becomes a campaign',()=>{
 const a=losSantos();
 for(const [at,value] of [[260,3],[1792,2],[1808,8],[1816,1],[1820,2],[1824,1],[5372,1],[5384,1]])a.flags.setInt32(at,value,true);
 a.r.game.stats.set(147,14);a.r.game.stats.set(0,14);a.r.game.stats.set(224,86);
 a.run(41340,1,22); // Burning Desire
 for(let i=0;i<7;i++)a.run(93843,1); // GFAGNT +5 after a good date.
 a.run(94986,13);a.run(90952,1);
 expect([a.at(1436),a.r.game.stats.get(252)]).toEqual([50,50]);
 const intro=captureIntroCheckpoint(a.r,true)!;
 expect(readIntroCheckpoint({...intro,denise:undefined})?.denise).toBeUndefined();
 for(const bad of [{rating:101},{rating:-101},{rating:50.5},{progress:101},{progress:-1}]){
  const saved=readIntroCheckpoint({...intro,denise:{...intro.denise,...bad}});
  expect(saved?.stage).toBe(10);expect(saved?.denise).toBeUndefined();
 }
 const b=losSantos();
 restoreIntroCheckpoint(b.r,JSON.parse(JSON.stringify(intro)),100);
 expect([b.at(1436),b.r.game.stats.get(252)]).toEqual([50,50]);
 expect(b.run(90923,3)).toBe(90959);
 b.run(90708,8); // The 50% branch switches on the HOMEGIRL generator.
 const count=(at:number)=>b.r.game.carGenerators.at(b.at(at)).generateCount;
 expect([count(11272),count(11296)]).toEqual([0,65535]);
 const c=losSantos();
 restoreCampaign(c.r,JSON.parse(JSON.stringify(captureCampaign(b.r,100,true))),200);
 expect([c.at(1436),c.r.game.stats.get(252)]).toEqual([50,50]);
 // A one-point loss restores the ordinary generator on the next visit.
 a.run(93927,1);a.r.game.stats.set(252,49);
 const low=losSantos();
 restoreIntroCheckpoint(low.r,captureIntroCheckpoint(a.r,true)!,300);
 expect([low.at(1436),low.r.game.stats.get(252)]).toEqual([49,49]);
 low.run(90708,8);
 expect(low.r.game.carGenerators.at(low.at(11272)).generateCount).toBe(65535);
 expect(low.r.game.carGenerators.at(low.at(11296)).generateCount).toBe(0);
 a.run(94119,1);a.r.game.stats.set(252,0);
 expect(captureIntroCheckpoint(a.r,true)?.denise).toMatchObject({rating:-99,progress:0});
 a.flags.setInt32(1436,100,true);a.run(94986,13);
 const high=losSantos();
 high.flags.setUint32(1624,1<<23,true);
 restoreIntroCheckpoint(high.r,captureIntroCheckpoint(a.r,true)!,400);
 expect([high.at(1436),high.r.game.stats.get(252)]).toEqual([100,100]);
 expect(high.at(1624)).toBe((1<<23)|(1<<25)|1);
 a.flags.setInt32(1436,-100,true);a.r.game.stats.set(252,0);a.run(87481,1);
 const ended=losSantos();
 restoreIntroCheckpoint(ended.r,captureIntroCheckpoint(a.r,true)!,500);
 expect([ended.at(1436),ended.at(1624)&1]).toEqual([-100,0]);
});

test.each([3,4])('an early save keeps optional partner %i, her home blip and restart benefit',async partner=>{
 const a=losSantos(),b=losSantos();
 for(const [at,value] of [[260,3],[1792,2],[1808,1]])a.flags.setInt32(at,value,true);
 const stats=a.r.game.stats;
 stats.set(147,3);stats.set(0,3);stats.set(224,9);
 expect(captureIntroCheckpoint(a.r,true)).toBeDefined();
 const img=new Blob([bytes('script.img')]);
 const stream=await readImgEntry(img,(await readImgIndex(img)).find(e=>e.name.toLowerCase()==='gf_meeting.scm')!);
 stream.set([1,0,4,0],1223); // accepting her offer sets bit l0
 const meeting=new ScmThread(stream,1196,0,undefined,{game:a.r.game,startScript(){}},a.r.scriptSpace);
 meeting.locals.setInt32(0,partner,true);
 expect(meeting.run(0,8)).toBe('waiting');
 expect(a.at(1624)).toBe(1<<partner);
 expect(captureIntroCheckpoint(a.r,true)).toBeUndefined(); // before GFAGNT awards the benefit
 const benefits:boolean[]=[];
 for(const r of [a.r,b.r])Object.assign(r.world!,{switchArrestPenalties:(on:boolean)=>benefits.push(on),switchDeathPenalties:(on:boolean)=>benefits.push(on)});
 a.flags.setInt32(1556,partner,true);
 const code=a.r.scriptSpace.slice();code.set([1,0,4,0],144844);
 const grant=(r:ScmRuntime)=>{
  const agent=new ScmThread(code,144025,0,undefined,{game:r.game,world:r.world,startScript(){}},r.scriptSpace);
  expect(agent.run(0,80)).toBe('waiting');
 };
 grant(a.r);
 const flags=(1<<partner)|(1<<(20+partner));
 expect(a.at(1624)).toBe(flags);
 expect(stats.get(184)).toBe(1);expect(stats.get(186)).toBe(1);
 expect(captureIntroCheckpoint(a.r,true)).toBeUndefined();
 restoreCampaign(b.r,JSON.parse(JSON.stringify(captureCampaign(a.r,0,true))),100);
 expect(b.at(1624)).toBe(flags);
 grant(b.r); // already owns a home blip and benefits, so no duplicate counters
 const restart=b.r.game.restart;
 expect((partner===3?restart.extraPolice:restart.extraHospital).radius).toBe(1500);
 expect(benefits).toEqual([false,false]);
 const handle=b.at(1592+4*partner);
 expect(b.r.game.radar.index(handle)).toBeGreaterThanOrEqual(0);
 expect(b.r.game.stats.get(184)).toBe(1);expect(b.r.game.stats.get(186)).toBe(1);
});

test('the optional partner reward and one-time hint survive between GFAGNT visits',()=>{
 const a=losSantos();
 for(const [at,value] of [[260,3],[1792,2],[1808,1]])a.flags.setInt32(at,value,true);
 const stats=a.r.game.stats;
 stats.set(147,3);stats.set(0,3);stats.set(224,9);
 for(const partner of [1,2,3,4])for(const base of [0,20,25]){
  a.flags.setInt32(1624,1<<(base+partner),true);
  expect(captureIntroCheckpoint(a.r,true)).toBeUndefined();
 }
 a.flags.setInt32(1624,0,true);
 expect(captureIntroCheckpoint(a.r,true)).toBeDefined();
});

test('GFAGNT keeps Denise’s date history through a breakup and a campaign reload',()=>{
 const a=losSantos();
 for(const [at,value] of [[260,3],[1792,2],[1808,8],[1816,1],[1820,2],[1824,1],[5372,1],[5384,1]])a.flags.setInt32(at,value,true);
 a.r.game.stats.set(147,14);a.r.game.stats.set(0,14);a.r.game.stats.set(224,86);
 a.run(41340,1,22);
 const agent=(r:ScmRuntime,from:number,stop:number)=>{
  const code=r.scriptSpace.slice();code.set([1,0,4,0],55976+stop); // WAIT in place of RETURN
  const t=new ScmThread(code,55976+from,0,undefined,{game:r.game,world:r.world,startScript(){}},r.scriptSpace);
  expect(t.run(0,256)).toBe('waiting');
 };
 const history=(r:ScmRuntime)=>[184,185,186,187,188,189].map(id=>r.game.stats.get(id));
 expect(captureIntroCheckpoint(a.r,true)?.stage).toBe(10); // unlock pending
 a.run(83840,1); // GFINIT +139816 sets the respect bonus
 agent(a.r,88049,88868); // first home marker
 expect(history(a.r)).toEqual([1,0,1,0,0,0]);
 expect(captureIntroCheckpoint(a.r,true)).toBeUndefined();
 const first=losSantos();
 restoreCampaign(first.r,JSON.parse(JSON.stringify(captureCampaign(a.r,0,true))),100);
 const home=first.at(1592);
 expect(first.r.game.radar.index(home)).toBeGreaterThanOrEqual(0);
 expect(history(first.r)).toEqual([1,0,1,0,0,0]);
 expect(first.r.game.stats.get(65)).toBe(200);
 agent(first.r,88049,88868); // first visit after load must see the marker
 expect(first.at(1592)).toBe(home);
 expect(history(first.r)).toEqual([1,0,1,0,0,0]);
 expect(first.r.game.stats.get(65)).toBe(200);
 for(const bits of [1<<2,(1<<2)|(1<<4),0]){
  a.flags.setInt32(1560,bits,true);agent(a.r,93763,94137);
 }
 expect(history(a.r)).toEqual([1,1,1,1,2,0]);
 expect(captureIntroCheckpoint(a.r,true)).toBeUndefined();
 const b=losSantos();
 restoreCampaign(b.r,JSON.parse(JSON.stringify(captureCampaign(a.r,0,true))),100);
 agent(b.r,88049,88868);
 expect(history(b.r)).toEqual([1,1,1,1,2,0]);
 agent(b.r,88870,89425); // remove the marker and count a breakup
 expect(history(b.r)).toEqual([0,1,1,1,2,1]);
 expect(captureIntroCheckpoint(b.r,true)).toBeUndefined();
 const c=losSantos();
 restoreCampaign(c.r,JSON.parse(JSON.stringify(captureCampaign(b.r,100,true))),200);
 expect(history(c.r)).toEqual([0,1,1,1,2,1]);
});

test.each([true,false])('a story call waits for the date fade and exactly one result, liked=%s',liked=>{
 const open={statePlaying:true,inControl:true,alive:true},fades:number[]=[];
 const m=new ScmMission(main,{infoLabels:['TEST'],population:[]} as any,{playerMissionGates:()=>open,clearScriptSkip(){}} as any);
 const r=m.runtime,g=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
 Object.assign(r.world!,{isPlayerPlaying:()=>true,pedExists:()=>true,pedIsDeadForScript:()=>false,
  fade:(_ms:number,direction:number)=>fades.push(direction),markModelNotNeeded(){},deletePed(){}});
 g.setInt32(1436,15,true);
 g.setInt32(1624,1,true);
 const agent=r.start(141385,[1,2,123]).thread;
 agent.name='GFAGNT';
 // MOB_LA1 calls +99466 before taking the mission flag at +191606.
 const check=new ScmThread(r.scriptSpace,99614,0,undefined,{game:r.game,world:r.world,startScript(){}},r.scriptSpace);
 const canCall=()=>{
  check.ip=99614;
  expect(()=>check.run(0,1)).toThrow(/watchdog/);
  return check.condition;
 };
 expect(canCall()).toBe(true);
 // GFDATE +32978 sets the return bit and +33037 clears the active bit.
 g.setInt32(1560,(1<<21)|(1<<6)|(liked?1<<2:0),true);
 expect(canCall()).toBe(false);
 expect(agent.run(100,500)).toBe('waiting');
 expect(fades).toEqual([1]);
 expect(g.getInt32(1436,true)).toBe(15);
 expect(canCall()).toBe(false);
 expect(agent.run(134,500)).toBe('waiting');
 expect(g.getInt32(1436,true)).toBe(liked?20:10);
 expect(r.game.stats.get(252)).toBe(liked?20:10);
 expect(r.game.stats.get(188)).toBe(Number(liked));
 expect(r.game.stats.get(185)).toBe(Number(!liked));
 expect(canCall()).toBe(true);
 g.setInt32(1636,1,true);
 agent.run(168,500);
 expect(r.game.stats.get(188)+r.game.stats.get(185)).toBe(1);
});

test('stale date flags never hold up new missions without a pending GFAGNT result',()=>{
 const {r,flags}=setup(),returned=1<<21;
 flags.setInt32(1560,returned,true);
 expect(r.dateResultPending()).toBe(false);
 const agent=r.start(141385,[0,0]).thread;
 agent.name='GFAGNT';
 expect(r.dateResultPending()).toBe(false);
 agent.locals.setInt32(0,1,true);
 agent.locals.setInt32(4,2,true);
 flags.setInt32(1560,returned|2,true);
 expect(r.dateResultPending()).toBe(false);
 flags.setInt32(1560,returned,true);
 expect(r.dateResultPending()).toBe(true);
 agent.terminated=true;
 expect(r.dateResultPending()).toBe(false);
});

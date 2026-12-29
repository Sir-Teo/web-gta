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

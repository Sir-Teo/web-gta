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

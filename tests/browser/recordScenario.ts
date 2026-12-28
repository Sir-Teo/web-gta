import {test as base,expect,type Page} from '@playwright/test';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {readScmHeader,decodeScmInstructions} from '../../src/assets/scm';
import {missionReferences,checkAlignment} from '../missionAlignment';
import {captureSubsystemFaults} from './behaviorSetup';

// Reuse the existing player strategies without duplicating their mission
// logic in the general bot. Only opt in for complete scenarios.
const dir=process.env.SWEEP_SCENARIO_DIR;
export const scenarioTimeout=(ms:number)=>dir?ms+120000:ms;
const recordings=new WeakMap<Page,()=>Promise<void>>();
export const test=base.extend({
 page:async({page},use)=>{
  await use(page);
  await finishScenario(page);
 }
});

export async function finishScenario(page:Page){
 const finish=recordings.get(page);
 recordings.delete(page);
 await finish?.();
}

export async function recordScenario(page:Page,id:number,setup:string,tournament?:{raceIndex:number}){
 if(!dir)return;
 const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {start,end}=readScmHeader(bytes).missions[id],ops=decodeScmInstructions(bytes,start,end);
 const name=ops.find(op=>op.name==='SCRIPT_NAME')?.parameters[0].value;
 if(typeof name!=='string')throw Error('No mission name for block '+id);
 const pageErrors:string[]=[];
 captureSubsystemFaults(page,pageErrors);
 page.on('pageerror',e=>pageErrors.push(e.message));
 await page.evaluate(async ({id,tournament})=>{
  const w=window as any,m=w.__game.missionForProfiling(),r=m.runtime,game=r.game;
  const path='/tests/missionBehavior.ts';
  const {observeBehavior}=await import(/* @vite-ignore */ path);
  const scenes:unknown[]=[],passed=game.stats.get(147),failed=m.gaveUp.length;
  const skipped=new Map([...m.skipped].map(([k,v])=>[k,v.count] as const));
  const stop=observeBehavior(m);
  const launch=r.loadAndLaunchMission;
  const readSkip=r.world.isCutsceneSkipButtonBeingPressed;
  let skipInput=false;
  r.world.isCutsceneSkipButtonBeingPressed=()=>{
   const pressed=readSkip.call(r.world);
   if(pressed)skipInput=true;
   return pressed;
  };
  let thread:any;
  r.loadAndLaunchMission=function(block:number){
   const result=launch.call(this,block);
   // A tournament win immediately reopens the selector. Keep the winning thread
   // when recording the subsequent Back action that returns CJ to free roam.
   if(block===id&&!(tournament&&thread?.registeredMissionPass))thread=this.active.find(({thread:t}:any)=>t.base>0&&t.thisMustBeTheOnlyMissionRunning)?.thread;
   return result;
  };
  game.cutscene.onPlayback=(scene:unknown)=>scenes.push(scene);
  w.__recordScenario=true;
  w.__finishScenario=()=>({
   touchControls:r.touchControls,skipInput,started:!!thread,ended:!!thread&&!r.active.some((a:any)=>a.thread===thread),
   passed:thread?.registeredMissionPass??null,passDelta:game.stats.get(147)-passed,scenes,
   pending:game.cutscene.hasFinished?undefined:game.cutscene.name,
   gaveUp:m.gaveUp.slice(failed),skipped:[...m.skipped].filter(([k,v])=>v.count>(skipped.get(k)??0)).map(([,v])=>v.command),
   trace:stop()
  });
 },{id,tournament});
 recordings.set(page,async()=>{
  const {trace,...sample}=await page.evaluate(()=>(window as any).__finishScenario());
  const evidence={...sample,pageErrors};
  const {passDelta,scenes,pending,skipInput}=sample;
  const alignment={...checkAlignment(missionReferences(ops),evidence),passDelta,scenes,pending,skipInput};
  const result={id,name,setup,...tournament,...evidence,alignment};
  const folder=tournament?join(dir,'RACE'+String(tournament.raceIndex).padStart(2,'0')):dir;
  const file=join(folder,id+'.json'),{events,...summary}=trace;
  mkdirSync(folder,{recursive:true});
  writeFileSync(file,JSON.stringify({...result,...trace,scenario:true})+'\n');
  writeFileSync(join(folder,id+'.report.json'),JSON.stringify({results:[{...result,behavior:{...summary,file,events:events.length}}]})+'\n');
  expect([...trace.issues,...sample.gaveUp,...sample.skipped,...pageErrors]).toEqual([]);
  expect(trace.dropped).toBeFalsy();
 });
}

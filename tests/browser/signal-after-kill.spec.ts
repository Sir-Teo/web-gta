import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('09B5 suppresses one attacker while the other finishes the same kill task with a sign and a talk clip',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{position:p,heading:h}=g.sim.player;
  const at=(side:number,distance:number)=>({x:p.x+Math.sin(h)*distance+Math.cos(h)*side,y:-(p.z+Math.cos(h)*distance-Math.sin(h)*side),z:p.y});
  return {normal:m.peds.create(7,102,at(1,3)),quiet:m.peds.create(7,102,at(-1,3)),target:m.peds.create(4,7,at(0,7))};
 });
 await page.waitForFunction(ids=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=g.pedestrians();
  return Object.values(ids).every(h=>m.peds.entity(h)?.actor?.player.grounded)&&!c.populationStreamingBusy()&&c.onScreen(m.peds.entity(ids.normal));
 },ids);
 const attack=scmOpcode('TASK_KILL_CHAR_ON_FOOT');
 const command=(op:number,...args:number[])=>[op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255])];
 const bytes=[...command(0x9b5,ids.quiet,0),...command(attack,ids.quiet,ids.target),...command(attack,ids.normal,ids.target),78,0];
 const trace=await page.evaluateHandle(({ids,bytes,attack})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,c=g.pedestrians();
  const read=(h:number)=>{
   const p=m.peds.entity(h),clips:string[]=[],speech:number[]=[],play=p.view.playReaction.bind(p.view);
   p.view.playReaction=(clip:string,...args:any[])=>{play(clip,...args);if(p.view.reactionName===clip)clips.push(clip);};
   return {p,clips,speech,status:()=>r.world.scriptTaskStatus(h,attack)};
  };
  const normal=read(ids.normal),quiet=read(ids.quiet),speak=c.onAfterKillSpeech;
  c.onAfterKillSpeech=(p:any,context:number)=>{
   for(const a of [normal,quiet])if(a.p===p)a.speech.push(context);
   speak?.(p,context);
  };
  const {thread}=r.start(0,[],{space:new Uint8Array(bytes)});
  thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
  const snapshot=(a:typeof normal)=>({order:a.p.order?.kind,phase:a.p.order?.phase,clip:a.p.view.reactionName,clips:a.clips,
   speech:a.speech,flag:a.p.flags?.signalAfterKill,status:a.status(),looks:a.p.lookTarget===m.peds.entity(ids.target)});
  return {state:()=>({normal:snapshot(normal),quiet:snapshot(quiet)}),kill:()=>r.world.killPed(ids.target)};
 },{ids,bytes,attack});
 const read=()=>trace.evaluate(t=>t.state());
 await expect.poll(read).toMatchObject({normal:{order:'killPed',status:1},quiet:{order:'killPed',status:1,flag:false}});
 // A third party deals the lethal damage. Both actors see the same target die.
 await trace.evaluate(t=>t.kill());
 await expect.poll(read,{timeout:12000}).toMatchObject({
  normal:{order:'afterKill',status:1,looks:true,speech:[258],clip:expect.stringMatching(/^gsign[1-5]$/)},
  quiet:{status:7,speech:[]},
 });
 await expect.poll(read,{timeout:15000}).toMatchObject({normal:{status:7},quiet:{status:7}});
 const result=await read();
 await info.attach('after-kill',{body:JSON.stringify(result),contentType:'application/json'});
 const signalClips=(clips:string[])=>clips.filter(s=>/^(gsign|prtial_gngtlk)/.test(s));
 expect(signalClips(result.normal.clips)).toEqual([expect.stringMatching(/^gsign[1-5]$/),expect.stringMatching(/^prtial_gngtlk[a-h]$/)]);
 expect(signalClips(result.quiet.clips)).toEqual([]);
 expect(result.normal.speech).toEqual([258]);expect(result.quiet.speech).toEqual([]);
 expect(errors).toEqual([]);
});

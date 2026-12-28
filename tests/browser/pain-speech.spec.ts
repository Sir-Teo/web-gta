import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
/** The first onPain event loads the female voice's requested PAIN_A clip into the first NPC speech slot and plays it. */
test('a hurt ped cries in her PAIN_A voice on the first hit',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const fetched:string[]=[];page.on('request',r=>{const u=r.url();if(u.includes('/play/audio/pain/'))fetched.push(u.split('/play/audio/pain/')[1]);});
 const bank=new Uint8Array(readFileSync('public/play/audio/pain/bank-146.bin')),sounds=new DataView(bank.buffer).getUint16(0,true);
 const fingerprints=Array.from({length:sounds},(_,i)=>{const clip=scriptSpeechMp3(bank,i)!;return [clip.length,...clip.subarray(0,32)].join(',');});
 await page.addInitScript(fingerprints=>{
  const state=window as typeof window&{painDecodes:number};state.painDecodes=0;
  const clips=new Set(fingerprints),decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   const prefix=new Uint8Array(bytes,0,Math.min(bytes.byteLength,32));
   if(clips.has([bytes.byteLength,...prefix].join(',')))state.painDecodes++;
   return decode.call(this,bytes,success,failure);
  };
 },fingerprints);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 // Ordinary NPC pain is silent during widescreen scenes, including the opening.
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.missionForProfiling().runtime.game.widescreenOn&&!g.pedestrians().populationStreamingBusy();
 });
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.state().fadeAlpha),{timeout:90000}).toBe(0);
 const native=()=>page.evaluate(()=>(window as any).__game.state().audio.native);
 await expect.poll(async()=>(await native())?.banks?.slots?.length??0,{timeout:30000}).toBeGreaterThan(0);
 expect(fetched).toEqual([]);
 await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position,peds=g.pedestrians();
  peds.onPain({pedType:'CIVFEMALE'},{x:p.x+1,y:p.y,z:p.z});});
 await expect.poll(async()=>((await native()).banks.slots as number[][]).some(([slot,bank])=>slot===20&&bank===146),{timeout:20000}).toBe(true);
 expect(fetched).toEqual(['pain.json','bank-146.bin']);
 await expect.poll(async()=>(await native()).painCries,{timeout:5000}).toBe(1);
 expect(await page.evaluate(()=>(window as any).painDecodes)).toBe(1);
 await expect.poll(async()=>(await page.evaluate(()=>(window as any).__game.state().audio)).rms,{timeout:5000}).toBeGreaterThan(.0005);
 expect(errors).toEqual([]);
});

test('a sprayed pedestrian coughs and completes the tired recovery before the stagger ends',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const h=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return m.peds.create(4,'MALE01',{...p,x:p.x+3});
 });
 await page.waitForFunction(h=>{
  // Spawning above the pavement can still trigger FALL_land, which legitimately interrupts choking.
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return p?.groundContactDue&&!p.air&&!p.landing&&!p.view.reactionName&&g.state().audio.native?.banks?.slots?.length>0;
 },h);
 const hit=await page.evaluate(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  const count=g.state().audio.native.painCries;
  g.pedestrians().damageCollider(p.collider.handle,1,{x:0,z:-1},'spray',{weapon:41,byPlayer:false,point:p.actor.player.position});
  return {count,clip:p.view.reactionName};
 },h);
 expect(hit.clip).toBe('gas_cwr');
 const status=()=>page.evaluate(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h),audio=g.state().audio.native;
  return {clip:p.view.reactionName,phase:p.choking?.phase??null,stagger:p.stagger,count:audio.painCries,slots:audio.banks.slots};
 },h);
 await expect.poll(status,{intervals:[25,50,100],timeout:12000}).toMatchObject({clip:'idle_tired',phase:'idle_tired'});
 await expect.poll(status,{timeout:10000}).toMatchObject({phase:null,stagger:0});
 const done=await status();
 expect(done.count).toBeGreaterThan(hit.count);
 expect(done.slots.some(([slot,bank]:number[])=>slot>=20&&slot<=24&&bank===145)).toBe(true);
});

import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a running male pedestrian decodes a PAIN_A panic phrase from context 347',async({page})=>{
 test.setTimeout(90000);
 const bank=readFileSync('public/play/audio/pain/bank-145.bin');
 const samples=Array.from({length:17},(_,i)=>{
  const clip=scriptSpeechMp3(bank,103+i)!;
  return [clip.length,...clip.subarray(0,64)].join(',');
 });
 await page.addInitScript(samples=>{
  const host=window as typeof window&{panicSamples:number[]};
  host.panicSamples=[];
  const decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   const key=[bytes.byteLength,...new Uint8Array(bytes,0,Math.min(64,bytes.byteLength))].join(',');
   const index=samples.indexOf(key);
   if(index!==-1)host.panicSamples.push(103+index);
   return decode.call(this,bytes,success,failure);
  };
 },samples);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const h=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return m.peds.create(4,'MALE01',{...p,x:p.x+3});
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return p?.groundContactDue&&!p.air&&!p.landing&&!p.view.reactionName&&g.state().audio.native?.banks?.slots?.length>0;
 },h);
 const start=await page.evaluate(h=>{
  const host=window as any,g=host.__game,p=g.missionForProfiling().peds.entity(h),crowd=g.pedestrians();
  host.fallback=0;
  const old=crowd.onFlee;
  crowd.onFlee=(who:object,position:object)=>{if(who===p)host.fallback++;old(who,position);};
  const q=p.actor.player.position;
  crowd.giveOrder(p,{kind:'smartFlee',from:{x:q.x-3,y:-q.z},seconds:8,safe:60});
  return {count:g.state().audio.native.painCries,enabled:p.fleePlayer.scream};
 },h);
 expect(start.enabled).toBe(true);
 await expect.poll(()=>page.evaluate(()=>{
  const host=window as any;
  return {count:host.__game.state().audio.native.painCries,decoded:host.panicSamples.length,fallback:host.fallback};
 }),{timeout:15000}).toEqual({count:start.count+1,decoded:1,fallback:0});
});

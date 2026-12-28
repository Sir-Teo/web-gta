import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import casino from '../../src/audio/native/casinoVoices.json' with {type:'json'};
import {games,stageCasinoTable} from './casinoTable';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('touch roulette plays CJ’s win and loss responses on Continue in his own speech slot',async({page})=>{
 test.setTimeout(120000);
 await stageCasinoTable(page,games.find(g=>g.name==='roulette')!,true);
 const controls=page.locator('.touch-controls');
 const button=(name:string)=>controls.getByRole('button',{name,exact:true});
 const tap=(name:string)=>button(name).tap({timeout:15000});
 await controls.locator('.enter').tap();
 await expect(button('Increase wager')).toBeVisible({timeout:10000});
 const cash=()=>page.evaluate(()=>(window as any).__game.sim.money);
 const actor=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.game.miniGameOwner,w=r.world;
  if(t.name!=='ROULETE')throw Error('Missing roulette thread');
  const original=t.host.nextRandom;
  // Pin only the winning number (+4703) and the choice of speaker on Continue.
  // The starting chip covers 1. The web range uses trunc(sample * (max-1) / 32767),
  // so only 32767 selects CJ (2) out of 0..2 on a win. On a loss CJ speaks on 0.
  let spins=0;
  t.host.nextRandom=()=>{
   if(t.ip===4703)return spins++===0?1024:0;
   if(t.ip===5247)return 32767;
   if(t.ip===5425)return 0;
   return original();
  };
  // The separate PEDROUL brain can request the same contexts for an NPC.
  // Track the script's player handle and check the actual playback count too.
  const player=t.globals.getInt32(12,true),say=w.pedSayContext;
  g.casinoRequests=[];
  w.pedSayContext=(handle:number,id:number)=>{
   const phrase=say.call(w,handle,id);
   if(handle===player&&(id===100||id===101))g.casinoRequests.push({handle,id,phrase,ip:t.ip,talking:w.pedIsTalking(handle)});
   return phrase;
  };
  const decode=AudioContext.prototype.decodeAudioData;
  g.casinoDecodes=[];
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   g.casinoDecodes.push(crypto.subtle.digest('SHA-256',bytes).then(hash=>
    Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')));
   return decode.call(this,bytes,success,failure);
  };
  return player;
 });
 expect(actor).toBe(1);
 for(const round of [{id:100,ip:5408,number:1,payout:72},{id:101,ip:5452,number:0,payout:0}] as const){
  const start=await cash();
  await tap('Increase wager');
  await expect.poll(cash).toBe(start-2);
  await tap('Spin');
  await expect(button('Continue')).toBeVisible({timeout:45000});
  await page.waitForFunction(player=>{
   const g=(window as any).__game;
   return g.gameTimeMs()>=7000&&!g.missionForProfiling().runtime.world.pedIsTalking(player);
  },actor);
  const before=await page.evaluate(()=>{
   const g=(window as any).__game,t=g.missionForProfiling().runtime.game.miniGameOwner;
   g.casinoDecodes=[];
   return {number:t.locals.getInt32(18*4,true),payout:t.globals.getInt32(34200,true),requests:g.casinoRequests.length,played:g.state().audio.native.casinoComments};
  });
  const prior=round.id-100;
  expect(before).toEqual({number:round.number,payout:round.payout,requests:prior,played:prior});
  await tap('Continue');
  // On a loss the wallet already reflects the result before Continue.
  await page.waitForFunction(n=>(window as any).__game.casinoRequests.length>n,prior,{timeout:10000});
  await expect.poll(cash).toBe(start-2+round.payout);
  const request=await page.evaluate(()=>(window as any).__game.casinoRequests.at(-1));
  expect(request).toMatchObject({handle:actor,id:round.id,ip:round.ip,talking:true});
  expect(request.phrase).toBeGreaterThanOrEqual(0);
  await page.waitForFunction(count=>(window as any).__game.state().audio.native.casinoComments===count,prior+1);
  const speech=await page.evaluate(async banks=>{
   const g=(window as any).__game,a=g.state().audio.native;
   return {slots:a.banks.slots.filter(([,bank]:number[])=>banks.includes(bank)),hashes:await Promise.all(g.casinoDecodes)};
  },casino.models.player);
  expect(speech.slots).toEqual([[25,expect.any(Number)]]);
  const bankId=speech.slots[0][1] as keyof typeof casino.ranges,range=casino.ranges[bankId];
  const [first,last]=range[round.id];
  expect(request.phrase).toBeLessThanOrEqual(last-first);
  const bank=readFileSync(`public/play/audio/casino/bank-${bankId}.bin`);
  const mp3=scriptSpeechMp3(bank,first-range[101][0]+request.phrase)!;
  expect(speech.hashes).toContain(createHash('sha256').update(mp3).digest('hex'));
 }
 await tap('Exit');
 await expect(button('Jump')).toBeVisible();
 expect(await page.evaluate(()=>{
  const g=(window as any).__game;
  return [g.casinoRequests.length,g.state().audio.native.casinoComments,g.missionForProfiling().snapshot().gaveUp,g.state().subsystemFaults];
 })).toEqual([2,2,[],[]]);
});

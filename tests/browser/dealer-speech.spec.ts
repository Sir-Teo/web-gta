import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import {games,stageCasinoTable} from './casinoTable';

for(const game of games)test(`the ${game.name} dealer speaks the SCRIPT greeting when the player joins`,async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const seat=await stageCasinoTable(page,game);
 const hints=page.locator('.onboarding');
 await expect(hints).toBeVisible();
 const before=await page.evaluate(dealer=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const requests:number[]=[],hashes:Promise<string>[]=[];
  const original=w.pedSayScript;
  w.pedSayScript=(handle:number,sample:number,...flags:boolean[])=>{
   if(handle===dealer)requests.push(sample);
   return original.call(w,handle,sample,...flags);
  };
  const decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   hashes.push(crypto.subtle.digest('SHA-256',bytes).then(value=>
    Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('')));
   return decode.call(this,bytes,success,failure);
  };
  g.dealerReport=async()=>({requests,hashes:await Promise.all(hashes)});
  return {dealer,count:g.state().audio.native.dealerComments};
 },seat.dealer);
 await page.keyboard.down('KeyF');await page.waitForTimeout(170);await page.keyboard.up('KeyF');
 await page.waitForFunction(({dealer,count})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const view=g.missionForProfiling().peds.entity(dealer)?.view;
  return r.game.miniGameInProgress&&g.state().audio.native.dealerComments>count&&r.world.pedIsTalking(dealer)&&view?.talkingJaw?.applied;
 },before,{timeout:12000});
 await expect(hints).toBeHidden();
 await expect(page.locator('.help-box')).toBeVisible();
 await page.screenshot({path:info.outputPath(game.name+'.png')});
 const {requests,hashes}=await page.evaluate(()=>(window as any).__game.dealerReport());
 // Roulette chooses its greeting array by dealer model (local 23).
 const [bankId,base,greetings]=game.name==='blackjack'?[166,5800,[5809,5810,5811]] as const:
  game.name==='roulette'&&seat.voice===11?[164,5400,[5400,5401]] as const:[355,43600,[43600,43601]] as const;
 expect(greetings).toContain(requests[0]);
 const bank=readFileSync(`public/play/audio/script/bank-${bankId}.bin`);
 const mp3=scriptSpeechMp3(bank,requests[0]-base)!;
 expect(hashes).toContain(createHash('sha256').update(mp3).digest('hex'));
 await page.waitForFunction(dealer=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(dealer),before.dealer,{timeout:10000});
 await page.keyboard.down('KeyF');
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.game.miniGameInProgress,undefined,{timeout:10000});
 await page.keyboard.up('KeyF');
 await expect(hints).toBeVisible();
 await expect(hints).toHaveCSS('opacity','0.85');
 expect(await page.evaluate(()=>{const g=(window as any).__game;return [g.missionForProfiling().snapshot().gaveUp,g.state().subsystemFaults];})).toEqual([[],[]]);
 expect(errors).toEqual([]);
});

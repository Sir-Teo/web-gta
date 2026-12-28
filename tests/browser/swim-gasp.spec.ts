import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import {endStoryMission} from './freeRoam';

test('low breath while treading water plays one PAIN_A gasp during recovery',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await page.evaluate(()=>(window as any).__game.placePlayer(2600,2,2600));
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return !s.terrainHold&&s.fadeAlpha===0&&s.player.swimming&&s.player.swimState===0&&s.audio.native?.banks.slots.length>0;
 },undefined,{timeout:60000});
 const bank=readFileSync('public/play/audio/pain/bank-144.bin');
 const gasps=Array.from({length:6},(_,i)=>createHash('sha256').update(scriptSpeechMp3(bank,163+i)!).digest('hex'));
 const before=await page.evaluate(gasps=>{
  const g=(window as any).__game,decode=AudioContext.prototype.decodeAudioData;
  g.gasps=0;
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   void crypto.subtle.digest('SHA-256',bytes).then(data=>{
    const hash=Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('');
    if(gasps.includes(hash))g.gasps++;
   });
   return decode.call(this,bytes,success,failure);
  };
  // Stage the breath level only. The swim task issues the call and keeps
  // retrying it until CJ recovers to half of his lung capacity.
  g.sim.player.breath=.35*g.sim.playerLungCapacity();
  return g.state().audio.native.painCries;
 },gasps);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gasps>0&&g.sim.player.breath>=.5*g.sim.playerLungCapacity();
 },undefined,{timeout:20000});
 const after=await page.evaluate(()=>{
  const g=(window as any).__game,s=g.state();
  return {decoded:g.gasps,started:s.audio.native.painCries,swimming:s.player.swimming,slots:s.audio.native.banks.slots};
 });
 expect(after).toMatchObject({decoded:1,started:before+1,swimming:true});
 expect(after.slots).toContainEqual([25,144]);
});

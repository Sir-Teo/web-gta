import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import groups from '../../src/audio/native/groupVoices.json' with {type:'json'};
import {endStoryMission,stageGroveStreet} from './freeRoam';

const ranges:Record<number,Record<number,number[]>>=groups.ranges;

for(const model of ['FAM1','FAM3'] as const)test(`CJ’s punch replaces ${model}’s pending answer with ${model==='FAM1'?'a hit response':'a pain cry'}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const handle=await page.evaluate(model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  m.runtime.game.stats.set(68,400);m.runtime.game.stats.set(64,400);
  return m.peds.create(8,model,{x:p.x,y:-p.z-1,z:-100});
 },model);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(h);
  return g.gameTimeMs()>=7000&&p?.view.hasHitSpheres&&!p.collisionWait&&g.weapons().inventory.info(0)&&
   !g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
 },handle);
 const request=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(h),w=g.weapons(),crowd=g.pedestrians();
  // Hold the target one metre ahead while the first swing reaches its authored contact frame.
  m.runtime.world.freezePedPosition(h,true);g.turnPlayer(0);w.inventory.give(0,1);w.inventory.select(0);
  const [audio,manager]=await Promise.all(['/src/audio/native/NativeAudioEngine.ts','/src/audio/native/NativeSoundManager.ts'].map(src=>import(src)));
  const engine=audio.NativeAudioEngine.prototype,say=engine.scriptSpeechContext,proto=manager.NativeSoundManager.prototype,play=proto.playSound;
  g.requests=[];g.lines=[];
  engine.scriptSpeechContext=function(this:any,...args:any[]){
   const phrase=say.apply(this,args);
   g.requests.push({at:g.gameTimeMs(),id:args[0],actor:args[2]===p,delay:args[7]??0,phrase});
   return phrase;
  };
  proto.playSound=function(this:any,params:any){
   const sound=play.call(this,params),{slot,entity}=params;
   if(sound&&slot>=20&&slot<=25)g.lines.push({at:g.gameTimeMs(),slot,bank:this.bank.loadedBank(slot),sample:params.sound,actor:entity.owner?.deref()===p});
   return sound;
  };
  const decode=AudioContext.prototype.decodeAudioData;
  g.decodes=[];
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   g.decodes.push(crypto.subtle.digest('SHA-256',bytes).then(hash=>
    Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')));
   return decode.call(this,bytes,success,failure);
  };
  const damage=crowd.damageCollider;
  crowd.damageCollider=function(...args:any[]){
   const before=p.health,queued=m.runtime.world.pedIsTalking(h),r=damage.apply(this,args);
   if(args[0]===p.collider.handle)g.hit={at:g.gameTimeMs(),before,after:p.health,queued,kind:args[3],weapon:args[4]?.weapon,
    down:p.down,full:p.view.gettingHit};
   return r;
  };
  const joined=crowd.groupControl('forward',{handle:p.collider.handle});
  return {joined,queued:m.runtime.world.pedIsTalking(h),at:g.gameTimeMs()};
 },handle);
 expect(request).toMatchObject({joined:'joined',queued:true});
 const fallback=model==='FAM3';
 const banks=fallback?groups.models.fam3:groups.models.fam1;
 // Confirm the delayed join answer has reached its native slot before CJ swings.
 const pending=await (await page.waitForFunction(banks=>{
  const slots=(window as any).__game.state().audio.native.banks.slots as number[][];
  return slots.find(([slot,bank])=>slot>=20&&slot<=24&&banks.includes(bank));
 },banks)).jsonValue();
 const fired=await page.evaluate(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h),a=g.sim.player.position,b=p.actor.player.position;
  const heading=Math.atan2(b.x-a.x,b.z-a.z);g.turnPlayer(heading);
  return g.weapons().fire({origin:{...a,y:a.y+1.3},direction:{x:Math.sin(heading),y:0,z:Math.cos(heading)}});
 },handle);
 expect(fired).toBe(true);
 // Observe beyond the original 2500 ms deadline so a stale reply also fails the case.
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t+3500,request.at);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,a=g.state().audio.native;
  return {hit:g.hit,requests:g.requests,lines:g.lines,decoded:await Promise.all(g.decodes),comments:a.groupComments,cries:a.painCries,faults:g.state().subsystemFaults};
 });
 const {hit,requests,lines}=result;
 expect(hit).toMatchObject({kind:'melee',weapon:0,queued:true,full:true,down:0});
 expect(hit.after).toBeLessThan(hit.before);
 expect(hit.at-request.at).toBeLessThan(2500);
 expect(requests.map((r:any)=>r.id)).toEqual(fallback?[127,126,16,345]:[127,126,16]);
 expect(requests[1]).toMatchObject({actor:true,delay:2500});
 expect(requests[1].phrase).toBeGreaterThanOrEqual(0);
 expect(requests[2]).toMatchObject({actor:true,at:hit.at,delay:1000});
 if(fallback){
  expect(requests[2].phrase).toBe(-1);
  expect(requests[3]).toMatchObject({actor:true,at:hit.at,delay:0});
 }
 const phrase=requests.at(-1).phrase;
 expect(phrase).toBeGreaterThanOrEqual(0);
 expect(result).toMatchObject({comments:fallback?1:2,cries:fallback?1:0,faults:[]});
 expect(lines).toHaveLength(2);
 expect(lines[0].slot).toBe(25);
 const response=lines[1];
 expect(response.actor).toBe(true);
 expect([20,21,22,23,24]).toContain(response.slot);
 expect(response.at-hit.at).toBeGreaterThanOrEqual(fallback?0:1000);
 expect(response.at-hit.at).toBeLessThan(fallback?1000:1500);
 const bank=pending![1];
 expect(response.bank).toBe(fallback?145:bank);
 const [first,last]=fallback?[46,87]:ranges[bank][16];
 expect(response.sample).toBe(first+phrase);
 expect(response.sample).toBeLessThanOrEqual(last);
 // Context 16 is first in the compact Families pack. PAIN_A keeps its native indices.
 const bytes=readFileSync(`public/play/audio/${fallback?'pain':'group-gangs'}/bank-${response.bank}.bin`);
 const mp3=scriptSpeechMp3(bytes,fallback?response.sample:phrase)!;
 expect(result.decoded).toContain(createHash('sha256').update(mp3).digest('hex'));
});

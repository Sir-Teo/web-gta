import {test,expect,type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import groups from '../../src/audio/native/groupVoices.json' with {type:'json'};
import {SLOT} from '../../src/audio/native/NativeBankLoader';
import {speechSample} from '../../src/audio/native/radioSpeech';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

type Line={at:number;bank:number;sound:number;slot:number;recruit:boolean;seatError?:number};
const ranges:Record<number,Record<number,number[]>>=groups.ranges;
function checkLine(line:Line,context:number,decoded:string[]){
 const reply=context===125||context===126;
 expect(line.recruit).toBe(reply);
 expect(reply?groups.models.fam1:[698,699]).toContain(line.bank);
 expect(reply?[20,21,22,23,24]:[25]).toContain(line.slot);
 const rows=ranges[line.bank],[first,last]=rows[context];
 expect(line.sound).toBeGreaterThanOrEqual(first);
 expect(line.sound).toBeLessThanOrEqual(last);
 // The two packs omit gaps between contexts, keeping the recordings in native sample order.
 const index=Object.values(rows).reduce((n,[lo,hi])=>n+Math.max(0,Math.min(line.sound,hi+1)-lo),0);
 const bank=readFileSync(`public/play/audio/group-${reply?'gangs':'player'}/bank-${line.bank}.bin`);
 const mp3=scriptSpeechMp3(bank,index)!;
 expect(decoded).toContain(createHash('sha256').update(mp3).digest('hex'));
}

async function recruit(page:Page,join:boolean,boarding=false){
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>=7000&&g.pedestrians().catalog&&!g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
 });
 await page.evaluate(async({join,boarding,fallbackSlot,greeting})=>{
  const g=(window as any).__game,crowd=g.pedestrians(),p=g.sim.player.position;
  const {stats,playerInfo}=g.missionForProfiling().runtime.game;
  stats.set(68,join?400:0);stats.set(64,join?400:0);playerInfo.groupStuffDisabled=false;
  if(boarding){
   // Put the Greenwood's right front door in reach of the recruit.
   g.groupCar=await g.fleet().spawnScriptCar(492,{x:p.x-3,y:p.y+.5,z:p.z-2.5},0);
   await g.carEntry().clips.load(g.groupCar.animGroup);
  }
  const recruit=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   if(!crowd.spawnParkedDriver('FAM1',{x:p.x,y:p.y,z:p.z-2.5},0,1,undefined,resolve))reject(new Error('Could not place the recruit.'));
  });
  if(!recruit)throw new Error('The recruit did not stream in.');
  g.homie=recruit;g.turnPlayer(Math.PI);
  const say=crowd.onGroupSpeech;
  crowd.onGroupSpeech=(context:number,member?:object,delay=0)=>{
   if(context===127)g.offer=g.gameTimeMs();
   if(context===125||context===126)g.reply={context,delay};
   return say(context,member,delay);
  };
  // Observe when a speech slot really starts, independently of fetching or decoding a delayed line.
  const src='/src/audio/native/NativeSoundManager.ts';
  const {NativeSoundManager}=await import(/* @vite-ignore */ src);
  const proto=NativeSoundManager.prototype,play=proto.playSound;
  g.groupLines=[];g.greetings=0;
  proto.playSound=function(this:any,params:any){
   const result=play.call(this,params),{slot,sound,entity}=params;
   if(result&&slot===fallbackSlot&&sound===greeting)g.greetings++;
   if(result&&slot>=20&&slot<=25){
    const owner=entity.owner?.deref();
    const seat=owner&&g.carEntry().recruitedPassengers().find((r:any)=>r.keep.id===recruit.id&&r.keep.speaker===owner);
    let seatError:number|undefined;
    if(seat){
     // A seat is already the ped origin. Only a walking ped needs the height above his feet.
     const q=g.groupCar.worldPoint(g.groupCar.seatPose(seat.seat-1).local),p=params.position;
     seatError=Math.hypot(p.x-q.x,p.y+q.z,p.z-q.y);
    }
    const speaker=!!owner&&(owner===recruit||owner===g.returned||!!seat);
    g.groupLines.push({at:g.gameTimeMs(),slot,sound,bank:this.bank.loadedBank(slot),recruit:speaker,seatError});
   }
   return result;
  };
  const decode=AudioContext.prototype.decodeAudioData;
  g.groupDecodes=[];
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   g.groupDecodes.push(crypto.subtle.digest('SHA-256',bytes).then(hash=>
    Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')));
   return decode.call(this,bytes,success,failure);
  };
 },{join,boarding,fallbackSlot:SLOT.weaponGen,greeting:speechSample('greet',0).sample});
 await page.mouse.move(700,450);await page.mouse.down({button:'right'});
 const aiming=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t+120,aiming);
 await page.keyboard.press('KeyG');await page.waitForFunction(()=>(window as any).__game.offer);
 await page.mouse.up({button:'right'});
 const offer=await page.evaluate(()=>(window as any).__game.offer as number);
 expect(await page.evaluate(()=>(window as any).__game.reply)).toEqual({context:join?126:125,delay:2500});
 const heard=async(count:number)=>{
  await page.waitForFunction(n=>(window as any).__game.state().audio.native.groupComments>=n,count,{timeout:12000});
  return page.evaluate(async()=>{
   const g=(window as any).__game;
   return {lines:g.groupLines as Line[],decoded:await Promise.all(g.groupDecodes) as string[],following:!!g.homie.follow,holding:!!g.homie.holdPosition};
  });
 };
 return {offer,heard};
}

for(const join of [true,false])test(join?'CJ recruits a Families member, then orders stay, follow and disband':'a Families member refuses after CJ asks with insufficient respect',async({page})=>{
 const {offer,heard}=await recruit(page,join);
 const conversation=await heard(2);
 expect(await page.evaluate(()=>(window as any).__game.greetings)).toBe(0);
 expect(conversation.following).toBe(join);
 expect(conversation.lines).toHaveLength(2);
 const [ask,reply]=conversation.lines;
 checkLine(ask,127,conversation.decoded);
 checkLine(reply,join?126:125,conversation.decoded);
 expect(ask.at-offer).toBeLessThan(2500);
 expect(reply.at-offer).toBeGreaterThanOrEqual(2500);
 if(join){
  let count=2;
  for(const [key,context] of [['KeyH',160],['KeyG',156],['KeyG',150]] as const){
   await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(1));
   // Hold the same order while its repeat timer is active. Only disband can speak on this press.
   if(context===150)await page.keyboard.down(key);else await page.keyboard.press(key);
   const report=await heard(++count);
   if(context===150)await page.keyboard.up(key);
   expect(report.lines).toHaveLength(count);
   expect(report.following).toBe(context!==150);
   expect(report.holding).toBe(context===160);
   checkLine(report.lines.at(-1)!,context,report.decoded);
  }
 }
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});

test('a recruit who boards before answering keeps his pending reply and his voice on exit',async({page})=>{
 const {offer,heard}=await recruit(page,true,true);
 // Load the reply on foot, then let the regular passenger task take the front seat.
 const pending=await (await page.waitForFunction(()=>{
  const slots=(window as any).__game.state().audio.native.banks.slots as number[][];
  return slots.find(([slot,bank])=>slot>=20&&slot<25&&(bank===650||bank===651));
 })).jsonValue();
 await page.evaluate(()=>{const g=(window as any).__game;g.carEntry().warpIn(g.groupCar);});
 await page.waitForFunction(()=>(window as any).__game.carEntry().recruitedPassengers().length===1,undefined,{timeout:6000});
 const boarded=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.carEntry().recruitedPassengers()[0];
  return {elapsed:g.gameTimeMs()-g.offer,seated:r.keep.id===g.homie.id,street:g.pedestrians().streetGroupMembers().length};
 });
 expect(boarded).toMatchObject({seated:true,street:0});
 expect(boarded.elapsed).toBeLessThan(2500);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  const key=`passenger:${g.groupCar.car.body.handle}:1`;
  return g.state().audio.native.groupComments===2&&g.occupants().views.get(key)?.view.talkingJaw?.applied;
 },undefined,{timeout:12000});
 const seated=await heard(2);
 const reply=seated.lines[1];
 expect([reply.slot,reply.bank]).toEqual(pending);
 expect(reply.seatError).toBeLessThan(.001);
 expect(reply.at-offer).toBeGreaterThanOrEqual(2500);
 checkLine(reply,126,seated.decoded);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.carEntry().active&&g.pedestrians().streetGroupMembers().some((p:Pedestrian)=>p.id===g.homie.id);
 });
 // A different on-foot body represents the same passenger. Dismiss and
 // recruit him by his new collider to request a fresh answer.
 expect(await page.evaluate(()=>{
  const g=(window as any).__game,c=g.pedestrians();
  g.returned=c.streetGroupMembers().find((p:Pedestrian)=>p.id===g.homie.id);
  return c.disbandGroup();
 })).toBe(true);
 await page.waitForFunction(()=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(1));
 const next=await page.evaluate(()=>{
  const g=(window as any).__game,count=g.state().audio.native.groupComments;
  const joined=g.pedestrians().groupControl('forward',{handle:g.returned.collider.handle});
  return {joined,count,offer:g.offer};
 });
 expect(next.joined).toBe('joined');
 const later=await heard(next.count+2);
 checkLine(later.lines.at(-2)!,127,later.decoded);
 const answer=later.lines.at(-1)!;
 expect(answer.at-next.offer).toBeGreaterThanOrEqual(2500);
 expect(answer.bank).toBe(reply.bank);
 checkLine(answer,126,later.decoded);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});

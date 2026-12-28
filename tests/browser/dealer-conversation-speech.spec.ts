import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import voices from '../../src/audio/native/conversationVoices.json' with {type:'json'};
import {endStoryMission} from './freeRoam';
import {spawnStreetDealer} from './streetDealer';

for(const yes of [true,false])test(`dealer.scm voices DEAL1, CJ's ${yes?'yes':'no'} and the dealer's reply`,async({page},info)=>{
 test.setTimeout(90000);
 const requests:string[]=[];
 page.on('request',req=>{
  const url=new URL(req.url()).pathname;
  if(url.includes('/conversation-')&&url.endsWith('.bin'))requests.push(url);
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.pedestrians()?.catalog?.dealers?.length&&g.state().audio.native;
 });
 await page.evaluate(async()=>{
  const g=(window as any).__game,c=g.pedestrians().catalog;
  // A street buyer can make dealer.scm disable its conversation with CJ.
  g.missionForProfiling().world.pedModelBuysDrugs=()=>false;
  await c.character(c.dealers[0]);
 });
 const dealer=await spawnStreetDealer(page);
 await page.waitForFunction(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),ped=g.pedestrians().people.find((p:any)=>p.id===id);
  const c=m.runtime.game.conversations.forPed(m.peds.handleOf(ped));
  return ped?.view.reactionName==='dealer_idle'&&c?.enabled&&!c.inPosition&&m.clockMs-c.lastCloseEnough>10000;
 },dealer.id);
 const reply=await page.evaluate(async({id,yes})=>{
  const path='/src/audio/native/NativeAudioEngine.ts';
  const {NativeAudioEngine}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),ped=g.pedestrians().people.find((p:any)=>p.id===id);
  const c=m.runtime.game.conversations.forPed(m.peds.handleOf(ped));
  const reply=c.nodes.find((n:any)=>n.name===(yes?'DEAL2':'DEAL3')).speech;
  const before=g.state().audio.native.conversationComments;
  const decode=AudioContext.prototype.decodeAudioData;
  g.dealerDecodes=[];
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   g.dealerDecodes.push(crypto.subtle.digest('SHA-256',bytes).then(hash=>
    Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')));
   return decode.call(this,bytes,success,failure);
  };
  const proto=NativeAudioEngine.prototype,say=proto.scriptSpeechContext;
  const lines:{context:number;phrase:number;player:boolean;bank?:number;sound?:number}[]=[];
  // Observe real speech selection and check that the decoded slice reaches a physical channel.
  proto.scriptSpeechContext=function(this:any,...args:any[]){
   const phrase=say.apply(this,args),[context,,actor]=args;
   if([192,77,78,reply].includes(context)&&(actor===undefined||actor===ped)){
    const player=actor===undefined,deadline=performance.now()+10000;
    const line={context,phrase,player};lines.push(line);
    const observe=()=>{
     const sound=this.manager.sounds.find((s:any)=>s.inUse&&s.physicallyPlaying&&s.slot>=20&&s.slot<=25&&
      (player?s.entity===this.playerVoice:s.entity.owner?.deref()===ped));
     if(sound)Object.assign(line,{bank:this.bank.loadedBank(sound.slot),sound:sound.sound});
     else if(lines.at(-1)===line&&performance.now()<deadline)requestAnimationFrame(observe);
    };
    if(phrase>=0)requestAnimationFrame(observe);
   }
   return phrase;
  };
  g.dealerDialogue=()=>({lines,node:c.currentNode,status:c.status,played:g.state().audio.native.conversationComments-before});
  const {position:q,heading:h}=ped.actor.player;
  const x=q.x+Math.sin(h)*1.8,z=q.z+Math.cos(h)*1.8,y=g.groundAt(x,z,q.y+3);
  if(y===null)throw Error('Missing ground in front of the dealer');
  g.placePlayer(x,y+.03,z);g.turnPlayer(h+Math.PI);
  return reply;
 },{id:dealer.id,yes});
 expect(yes?[79,80]:[75,76]).toContain(reply);
 const dialogue=()=>page.evaluate(()=>(window as any).__game.dealerDialogue());
 await expect.poll(dialogue,{timeout:15000}).toMatchObject({status:3,node:'DEAL1',played:1});
 await page.keyboard.press(yes?'KeyY':'KeyN');
 await expect.poll(dialogue,{timeout:15000}).toMatchObject({node:yes?'DEAL2':'DEAL3',played:3,
  lines:[192,yes?77:78,reply].map((context,i)=>({context,player:i===1,bank:expect.any(Number)}))});
 const result=await dialogue();
 const decoded=await page.evaluate(()=>Promise.all((window as any).__game.dealerDecodes));
 console.log('Dealer speech',JSON.stringify({...result,requests}));
 await info.attach('dealer-speech.json',{body:JSON.stringify({...result,requests}),contentType:'application/json'});
 for(const {player,context,bank,phrase,sound} of result.lines){
  const available:Record<string,number[]>=voices.models;
  expect(available[player?'player':dealer.model]).toContain(bank);
  const ranges:Record<number,Record<number,number[]>>=voices.ranges;
  const [first,last]=ranges[bank][context];
  expect(phrase).toBeGreaterThanOrEqual(0);
  expect(sound).toBe(first+phrase);
  expect(sound).toBeLessThanOrEqual(last);
  const url=`/play/audio/conversation-${player?'player':'gen'}/bank-${bank}.bin`;
  expect(requests).toContain(url);
  // Banks omit unused samples and keep the remaining slices in native ID order.
  const index=Object.values(ranges[bank]).reduce((n,[lo,hi])=>n+Math.max(0,Math.min(sound,hi+1)-lo),0);
  const mp3=scriptSpeechMp3(readFileSync('public'+url),index)!;
  expect(decoded).toContain(createHash('sha256').update(mp3).digest('hex'));
 }
});

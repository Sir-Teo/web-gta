import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {readImgEntry,readImgIndex} from '../../src/assets/img';
import {decodeScmInstruction} from '../../src/assets/scm';
import type {Pedestrian} from '../../src/simulation/WorldPedestrians';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('DEALER releases a Families buyer who refuses recruitment until 09A7 is cleared',async({page})=>{
 test.setTimeout(120000);
 const file=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const script=await readImgEntry(file,(await readImgIndex(file)).find(e=>e.name.toLowerCase()==='dealer.scm')!);
 const release=decodeScmInstruction(script,641);
 expect(release.name).toBe('MARK_CHAR_AS_NO_LONGER_NEEDED');
 expect(decodeScmInstruction(script,2599).name).toBe('SET_CHAR_DRUGGED_UP');
 // Run the end of the sale, including the GOSUB into the buyer cleanup.
 script.set([0x4e,0],release.end);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async bytes=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const crowd=g.pedestrians(),p=g.sim.player.position,stats=r.game.stats;
  const ped=await new Promise<Pedestrian|undefined>((resolve,reject)=>{
   if(!crowd.spawnParkedDriver('FAM1',{x:p.x+3,y:p.y,z:p.z},0,1,undefined,resolve))
    reject(new Error('Could not place the buyer'));
  });
  if(!ped)throw new Error('Buyer failed to load');
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  const at=ped.actor.player.position,target={handle:ped.collider.handle,range:10};
  const buyer=w.randomDrugsBuyerInSphere(at.x,-at.z,at.y+1,.1);
  if(m.peds.entity(buyer)!==ped||!ped.mission)throw new Error('089E did not pick the street buyer');
  const {thread}=r.startStreamed(Uint8Array.from(bytes),-1,[...Array(11).fill(0),buyer]);
  thread.ip=2599;
  const status=thread.run(g.gameTimeMs(),20,1);
  const speech=crowd.onGroupSpeech,cues:number[]=[];
  let refusalPlayed:boolean|undefined;
  crowd.onGroupSpeech=(id:number,...args:unknown[])=>{
   const played=speech(id,...args);cues.push(id);
   if(id===82)refusalPlayed=played;
   return played;
  };
  try{
   const first={status,released:m.peds.entity(buyer)===ped&&!ped.mission,
    outcome:crowd.groupControl('forward',target),followers:w.pedFollowerCount(1),cues:cues.splice(0),refusalPlayed};
   w.setPedDruggedUp(buyer,false);
   return {first,second:crowd.groupControl('forward',target),followers:w.pedFollowerCount(1),cues};
  }finally{crowd.onGroupSpeech=speech;}
 },Array.from(script));
 expect(result).toEqual({first:{status:'terminated',released:true,outcome:'none',followers:0,cues:[82],refusalPlayed:false},
  second:'joined',followers:1,cues:[127,126]});
});

test('a marked buyer plays his Families comment on the seeded game frame',async({page},info)=>{
 test.setTimeout(120000);
 const requests:string[]=[];
 page.on('request',r=>{if(r.url().includes('/play/audio/drugged-gangs/'))requests.push(new URL(r.url()).pathname);});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const buyer=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(8,'FAM1',{x:p.x+3,y:-p.z,z:p.y}) as number;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  // The speech engine starts every context on a 3–7 second cooldown.
  return g.gameTimeMs()>=7000&&g.pedestrians().pendingPopulationModels()<=5
   &&g.missionForProfiling().peds.entity(h)?.actor?.player.grounded&&g.state().audio.native?.banks?.slots?.length>0;
 },buyer);
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,ped=m.peds.entity(h);
  const path='/src/audio/native/NativeAudioEngine.ts';
  const {NativeAudioEngine}=await import(/* @vite-ignore */ path);
  const proto=NativeAudioEngine.prototype,say=proto.scriptSpeechContext;
  const before=g.state().audio.native.druggedComments,calls:{frame:number;phrase:number}[]=[];
  let engine:any,played:{slot:number;bank:number;sound:number}|undefined;
  proto.scriptSpeechContext=function(this:any,...args:any[]){
   const phrase=say.apply(this,args);
   if(args[0]===81&&args[2]===ped){
    engine=this;calls.push({frame:g.gameFrame(),phrase});
   }
   return phrase;
  };
  try{
   // Advance the seed, leaving the frame counter and real speech cooldown untouched.
   const due=g.gameFrame()+5;
   ped.seed=(-due)&0x3fff;
   w.setPedDruggedUp(h,true);
   while(g.gameFrame()<due+150&&!played){
    await new Promise(requestAnimationFrame);
    for(const s of engine?.manager.sounds??[]){
     if(!s.inUse||!s.physicallyPlaying||s.slot<20||s.slot>=25||s.entity.owner?.deref()!==ped)continue;
     played={slot:s.slot,bank:engine.bank.loadedBank(s.slot),sound:s.sound};
    }
   }
   w.setPedDruggedUp(h,false);
   const cleared=g.gameFrame()+3;
   ped.seed=(-cleared)&0x3fff;
   while(g.gameFrame()<=cleared)await new Promise(requestAnimationFrame);
   return {due,calls,played,count:g.state().audio.native.druggedComments-before};
  }finally{proto.scriptSpeechContext=say;}
 },buyer);
 await info.attach('buyer-comment.json',{body:JSON.stringify({requests,...result}),contentType:'application/json'});
 expect(result.calls).toEqual([{frame:result.due,phrase:expect.any(Number)}]);
 expect(result.calls[0].phrase).toBeGreaterThanOrEqual(0);
 expect(result.count).toBe(1);
 expect([650,651]).toContain(result.played?.bank);
 const bank=result.played!.bank;
 expect(result.played?.sound).toBe((bank===650?195:211)+result.calls[0].phrase);
 expect(requests).toContain('/play/audio/drugged-gangs/bank-'+bank+'.bin');
});

test('a buyer keeps his comment schedule when the script seats him in a car',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const car=m.vehicles.create(492,{x:p.x+6,y:-p.z,z:p.y+.3},270);
  const buyer=m.peds.create(8,'FAM1',{x:p.x+3,y:-p.z,z:p.y});
  return {buyer,car};
 });
 await page.waitForFunction(({buyer,car})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(car)&&m.peds.entity(buyer)?.actor;
 },ids);
 const result=await page.evaluate(async({buyer,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const due=g.gameFrame()+30,calls:number[]=[],speech=crowd.onGroupSpeech;
  m.peds.entity(buyer).seed=(-due)&0x3fff;
  w.setPedDruggedUp(buyer,true);
  crowd.onGroupSpeech=(id:number,member:any,delay:number)=>{
   if(id===81&&member.ped===m.peds.entity(buyer)&&member.ped.rider)calls.push(g.gameFrame());
   return speech(id,member,delay);
  };
  try{
   w.warpPedIntoCarAsPassenger(buyer,car,0);
   while(g.gameFrame()<=due+1)await new Promise(requestAnimationFrame);
   return {due,calls,ride:m.peds.rideOf(buyer)?.vehicle};
  }finally{crowd.onGroupSpeech=speech;}
 },ids);
 expect(result.ride).toBe(ids.car);
 expect(result.calls).toEqual([result.due]);
});

import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../../src/audio/ScriptSpeech';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a gang staring at CJ plays the BALLAS3 abuse recording and leaves BALLAS1 silent',async({page})=>{
 test.setTimeout(90000);
 const root='public/play/audio/gangs/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(root+'gangs.json','utf8'));
 expect(manifest.firstBank).toBe(638);
 const entry=manifest.banks.find(b=>b.id===642)!;
 expect(entry).toMatchObject({sounds:11,path:'bank-642.bin'});
 const bank=readFileSync(root+entry.path);
 const clips=Array.from({length:entry.sounds},(_,i)=>scriptSpeechMp3(bank,i)!);
 const hashes=clips.map(mp3=>createHash('sha256').update(mp3).digest('hex'));
 const fetched:string[]=[];
 page.on('request',request=>{
  const file=request.url().split('/play/audio/gangs/')[1];
  if(file?.endsWith('.bin'))fetched.push(file);
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const handles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return {leader:m.peds.create(7,'BALLAS1',{...p,x:p.x+4}),member:m.peds.create(7,'BALLAS3',{...p,x:p.x+4,y:p.y+2})};
 });
 await page.waitForFunction(({leader,member})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.gameTimeMs()>=7000&&m.peds.entity(leader)?.actor&&m.peds.entity(member)?.actor
   &&g.pedestrians().pendingPopulationModels()<=5&&g.state().audio.native?.banks?.slots?.length>0;
 },handles,{timeout:45000});
 await page.evaluate(({handles,sizes})=>{
  const g=(window as any).__game,crowd=g.pedestrians(),m=g.missionForProfiling();
  const leader=m.peds.entity(handles.leader),member=m.peds.entity(handles.member);
  // Let the real stare task make its requests. Start the unsupported model
  // first so the shared repeat timer cannot be responsible for its silence.
  const say=crowd.onGangAbuse,threat=crowd.onThreat;
  g.requests=[0,0];g.threats=0;
  crowd.onGangAbuse=(ped:object,pos:object)=>{
   if(ped===leader||ped===member)g.requests[Number(ped===member)]++;
   return say(ped,pos);
  };
  crowd.onThreat=(ped:object,pos:object)=>{
   if(ped===leader||ped===member)g.threats++;
   return threat(ped,pos);
  };
  const decode=AudioContext.prototype.decodeAudioData;
  g.gangDecodes=[];
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   if(sizes.includes(bytes.byteLength))g.gangDecodes.push(crypto.subtle.digest('SHA-256',bytes)
    .then(hash=>Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')));
   return decode.call(this,bytes,success,failure);
  };
  leader.party={leader,members:[leader]};
  leader.hangout={phase:'stand',time:5,scanAt:Infinity};
 },{handles,sizes:clips.map(c=>c.length)});
 await page.waitForFunction(()=>(window as any).__game.requests[0]>=2,undefined,{timeout:5000});
 expect(fetched).toEqual([]);
 const first=await page.evaluate(({leader,member})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(leader),q=m.peds.entity(member);
  const result={models:[p.modelRef,q.modelRef],stare:!!p.stare,spoken:g.state().audio.native.gangComments,
   talking:m.runtime.world.pedIsTalking(leader),threats:g.threats};
  g.pedestrians().addPartyFollower(p.party,q);
  return result;
 },handles);
 expect(first).toEqual({models:['BALLAS1','BALLAS3'],stare:true,spoken:0,talking:false,threats:0});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.requests[1]>=2&&g.state().audio.native.gangComments>0;
 },undefined,{timeout:12000});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,a=g.state().audio.native;
  return {played:a.gangComments,threats:g.threats,decoded:await Promise.all(g.gangDecodes),
   loaded:a.banks.slots.some(([slot,id]:number[])=>slot>=20&&slot<25&&id===642)};
 });
 expect(result).toMatchObject({played:1,threats:0,loaded:true});
 expect(fetched).toEqual([entry.path]);
 expect(result.decoded).toHaveLength(1);
 expect(hashes).toContain(result.decoded[0]);
});

test('an LSV1 passenger keeps his voice on exit without advancing the next LSV1 voice',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),at=m.runtime.world.pedPosition(1);
  m.runtime.world.setTimeScale(4);
  return m.vehicles.create(400,{...at,x:at.x+6,z:at.z+.7},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const rider=await page.evaluate(h=>(window as any).__game.missionForProfiling().peds.createInCar(9,'LSV1',h,0),car);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.rider,rider);
 const onFoot=async(offset:number)=>{
  const handle=await page.evaluate(offset=>{
   const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
   return m.peds.create(9,'LSV1',{...p,x:p.x+offset});
  },offset);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,handle);
  return handle;
 };
 const second=await onFoot(-3);
 // Context 4 has one shared timer. Wait out the full 7 s plus up to 1 s
 // of jitter, measuring simulation time even under accelerated gameplay.
 let next=7000;
 const say=async(handle:number)=>{
  await page.waitForFunction(({handle,next})=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
   return g.gameTimeMs()>=next&&!w.pedIsTalking(handle)&&!g.pedestrians().populationStreamingBusy()
    &&g.state().audio.native?.banks?.slots?.length>0;
  },{handle,next});
  const request=await page.evaluate(h=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
   const {gangComments,banks}=g.state().audio.native;
   return {time:g.gameTimeMs(),phrase:w.pedSayContext(h,4),gangComments,slots:banks.slots as number[][]};
  },handle);
  expect(request.phrase).toBeGreaterThanOrEqual(0);
  next=request.time+8000;
  await page.waitForFunction(({handle,count})=>{
   const g=(window as any).__game;
   return g.state().audio.native.gangComments>count&&!g.missionForProfiling().runtime.world.pedIsTalking(handle);
  },{handle,count:request.gangComments});
  const loaded=await page.evaluate(previous=>{
   const {banks}=(window as any).__game.state().audio.native;
   return banks.slots.filter(([slot,id]:number[])=>slot>=20&&slot<25&&!previous.some(([s,b])=>s===slot&&b===id));
  },request.slots);
  expect(loaded).toHaveLength(1);
  return loaded[0][1] as number;
 };
 // Speaking in reverse order exposes a voice assigned on first use instead of creation.
 const walking=await say(second),seated=await say(rider);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  w.warpPedFromCarToCoord(h,p.x+3,p.y,-100);
 },rider);
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(h)?.actor&&!m.peds.rideOf(h);
 },rider);
 const exited=await say(rider);
 const third=await say(await onFoot(-5));
 // Two LSV1 voices rotate on creation. Whichever bank came first, the
 // replacement body retains it and the third genuine creation gets it too.
 expect([seated,walking].sort()).toEqual([656,657]);
 expect({exited,third}).toEqual({exited:seated,third:seated});
});

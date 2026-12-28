import {expect,test} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import {endStoryMission} from './freeRoam';

test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});

// Use the actual IPL entrances and streamed scripts. The barber, tattoo artist
// and clothes clerk greet CJ on entry. Food and gun clerks wait for the marker.
// Each span is the first packed MP3 index and the number of phrases in
// this cue. The script receives a zero-based offset within that span.
const visits=[
 {door:'BARBERS',thread:'BARB',model:'bmobar',bank:412,context:330,span:[16,6]},
 {door:'TATTOO',thread:'TATTO',model:'bmytatt',bank:414,context:330,span:[25,10]},
 {door:'CSCHP',thread:'CLOTH',model:'wfyclot',bank:423,context:332,span:[20,8]},
 {door:'FDCHICK',thread:'JFUD',model:'wmybell',bank:426,context:333,span:[23,9],counter:[368.79,-6.86],
  checkout:{price:2,refuse:[12,2],sale:[4,8]}},
 // The pizza clerk lacks 324 and the sports shop clerk lacks 323.
 {door:'FDPIZA',thread:'JFUD',model:'wmypizz',bank:428,context:333,span:[27,10],counter:[374,-119.64],
  checkout:{price:2,refuse:null,sale:[5,10]}},
 {door:'CSSPRT',thread:'CLOTH',model:'wmyclot',bank:427,context:332,span:[14,6],
  checkout:{price:150,refuse:[0,2],sale:null}},
 {door:'AMMUN1',thread:'AMUNAT',model:'wmyammo',bank:424,context:333,span:[43,15],counter:[296.5,-38.17]},
] as const;

for(const visit of visits)test(visit.door+('checkout' in visit
 ?' checks clerk speech and cash on refusal and purchase'
 :' streams the clerk’s assigned voice on the shop script’s cue'),async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[],fetched:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>{
  const file=request.url().split('/play/audio/clerks/')[1];
  if(file)fetched.push(file);
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  // Staged travel can reach the shop during the global 3–7s startup
  // delay. The greeting on entry is a single request with no retry.
  return g.gameTimeMs()>=7000&&s.player.grounded&&s.entryExits?.count===376&&s.audio.native?.banks.slots.length>0;
 });
 expect(fetched).toEqual([]);
 const bank=readFileSync('public/play/audio/clerks/bank-'+visit.bank+'.bin');
 const unpack=(span:readonly [number,number]|null)=>span?Array.from({length:span[1]},(_,i)=>scriptSpeechMp3(bank,span[0]+i)!):[];
 const clips=unpack(visit.span);
 const checkout='checkout' in visit?visit.checkout:undefined;
 const refuse=unpack(checkout?.refuse??null),sale=unpack(checkout?.sale??null);
 const area=await page.evaluate(({name,sizes})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  if(name==='CSCHP'||name==='CSSPRT')r.globals.setInt32(2656*4,1,true); // clothes story unlock
  r.world.switchEntryExit(name,true);
  g.sim.money=5000;
  // Record the script's actual return value. The speech and bank loaders
  // run unmodified, including any duplicate or unsupported requests.
  // Fingerprint the exact MP3 passed to Web Audio before decode detaches it.
  const decode=AudioContext.prototype.decodeAudioData;
  g.clerkDecodes=[];
  AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
   if(sizes.includes(bytes.byteLength)){
    g.clerkDecodes.push(crypto.subtle.digest('SHA-256',bytes).then(value=>
     Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,'0')).join('')));
   }
   return decode.call(this,bytes,success,failure);
  };
  const say=m.world.sayPedContext.bind(m.world);
  g.clerkLines=[];
  m.world.sayPedContext=(cue:number,pos:unknown,ped:any,force:boolean,front:boolean)=>{
   const result=say(cue,pos,ped,force,front);
   g.clerkLines.push({model:ped?.modelRef,cue,front,result});
   return result;
  };
  const door=g.entryExits().pool.find((e:any)=>e.name===name&&e.area===0);
  const [x0,y0,x1,y1]=door.rect;
  r.world.setPedCoordinates(1,(x0+x1)/2,(y0+y1)/2,door.entranceZ-1);
  return door.link.area;
 },{name:visit.door,sizes:[...clips,...refuse,...sale].map(clip=>clip.byteLength)});
 await page.waitForFunction(({area,thread})=>{
  const g=(window as any).__game,s=g.state();
  return s.lighting.area===area&&!s.entryExits.loading&&s.player.grounded&&!s.fadeAlpha&&g.missionForProfiling().runtime.hasNamedThread(thread);
 },{area,thread:visit.thread});
 const stand=(xy:readonly [number,number])=>page.evaluate(([x,y])=>{
  const g=(window as any).__game,p=g.state().player.position;
  g.placePlayer(x,g.groundAt(x,-y,p.y+1.5)??p.y,-y);
 },xy);
 if('counter' in visit){
  expect(fetched).toEqual([]);
  await stand(visit.counter);
 }
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,s=g.state(),audio=s.audio.native;
  return {lines:g.clerkLines,played:audio.clerkComments,cash:g.sim.money,
   speaking:[20,21,22,23,24].some(slot=>audio.slots[slot]),
   banks:audio.banks.slots.filter(([slot]:number[])=>slot>=20&&slot<=24).map(([,bank]:number[])=>bank),
   faults:s.subsystemFaults,gaveUp:g.missionForProfiling().snapshot().gaveUp};
 });
 await expect.poll(read,{timeout:15000}).toMatchObject({played:1,banks:expect.arrayContaining([visit.bank]),faults:[],gaveUp:[]});
 const accepted=(await read()).lines.filter((line:{result:number})=>line.result>=0);
 expect(accepted).toEqual([{model:visit.model,cue:visit.context,front:visit.door==='AMMUN1',result:expect.any(Number)}]);
 const verifyClip=async(samples:typeof clips,result:number)=>{
  expect(result).toBeGreaterThanOrEqual(0);
  expect(result).toBeLessThan(samples.length);
  const decoded=await page.evaluate(()=>Promise.all((window as any).__game.clerkDecodes));
  expect(decoded).toContain(createHash('sha256').update(samples[result]).digest('hex'));
 };
 await verifyClip(clips,accepted[0].result);
 if(checkout){
  const menu=(help:string)=>page.waitForFunction(help=>(window as any).__game.missionForProfiling().runtime.game.help.message===help,help);
  const select=()=>page.locator('.store-accept').tap();
  if(visit.door==='CSSPRT'){
   await stand([201.969,-131.41]);
   await menu('CLOTHA');await select();
   await menu('CLOTHB');await select();
   await menu('CLOTHC');
  }else await menu('FOOD_H');
  // A busy clerk rejects even a supported context. Let each line finish
  // before selecting the same item first a dollar short, then with cash.
  // Keeping some cash on refusal also catches a debit clamped to zero.
  const short=checkout.price-1;
  for(const [cue,samples,cash,remaining] of [[324,refuse,short,short],[323,sale,5000,5000-checkout.price]] as const){
   await expect.poll(read,{timeout:15000}).toMatchObject({speaking:false});
   const before=await read();
   await page.evaluate(money=>{(window as any).__game.sim.money=money;},cash);
   await select();
   await expect.poll(read,{timeout:15000}).toMatchObject({
    lines:expect.arrayContaining([expect.objectContaining({model:visit.model,cue,result:samples.length?expect.any(Number):-1})]),
    cash:remaining,played:before.played+(samples.length?1:0),gaveUp:[],faults:[]
   });
   if(samples.length){
    const line=(await read()).lines.find((l:{cue:number})=>l.cue===cue);
    await verifyClip(samples,line.result);
   }
  }
 }
 expect(fetched).toEqual(['clerks.json','bank-'+visit.bank+'.bin']);
 expect(errors).toEqual([]);
});

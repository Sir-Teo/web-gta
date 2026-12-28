import {expect,test} from '@playwright/test';
import voices from '../../src/audio/native/armedVoices.json' with {type:'json'};
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const hangar={x:-1409.1536865234375,y:506.4637145996094,z:10.195300102233887};
const ranges:Record<number,Record<number,number[]>>=voices.ranges;

test('an armed cop challenges CJ on pursuit and CJ answers in his own voice after 3500 ms',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedProofs(1,{bullet:true,explosion:false,fire:false,collision:false,melee:false});
  w.setPedCurrentWeapon(1,0);w.setPedCoordinates(1,x+31,y,z);
 },hangar);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,cj=g.sim.player;
  return Math.hypot(cj.position.x-x-31,cj.position.z+y)<.2&&cj.grounded&&!g.state().terrainHold;
 },hangar);
 // All five LVPD1 voices record the challenge for fewer than two pursuing cops.
 const guard=await page.evaluate(point=>(window as any).__game.missionForProfiling().peds.create(6,282,point) as number,hangar);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,guard);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setCharHeading(h,270);w.givePedWeapon(h,31,300);
 },guard);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(h);
  return g.gameTimeMs()>=7000&&p.weapon?.info.type===31&&p.actor.player.grounded
   &&g.pedestrians().pendingPopulationModels()<=5&&g.state().audio.native?.banks?.slots?.length>0;
 },guard);
 const opcode=scmOpcode('TASK_KILL_CHAR_ON_FOOT');
 const script=[opcode&255,opcode>>8,...[guard,1].flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255]),78,0];
 const result=await page.evaluate(async({guard,script})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=m.peds.entity(guard);
  const crowd=g.pedestrians(),prior=crowd.armedMoveRandom;
  const path='/src/audio/native/NativeAudioEngine.ts';
  const {NativeAudioEngine}=await import(/* @vite-ignore */ path);
  const proto=NativeAudioEngine.prototype,say=proto.scriptSpeechContext;
  const calls:{id:number;phrase:number;at:number;delay:number}[]=[];
  const played:{slot:number;sound:number;bank:number;at:number}[]=[];
  let engine:any;
  proto.scriptSpeechContext=function(this:any,...args:any[]){
   const phrase=say.apply(this,args);
   if(args[0]===199&&args[2]===p||args[0]===44&&!args[2]){
    engine=this;
    calls.push({id:args[0],phrase,at:this.speechClock(),delay:args[7]??0});
   }
   return phrase;
  };
  const start=g.gameTimeMs(),before=g.state().audio.native.armedComments;
  const until=async(deadline:number,done:()=>boolean)=>{
   while(g.gameTimeMs()<deadline&&!done()){
    await new Promise(requestAnimationFrame);
    for(const s of engine?.manager.sounds??[]){
     if(!s.inUse||!s.physicallyPlaying||s.slot<20||s.slot>25)continue;
     if(s.slot!==25&&s.entity.owner?.deref()!==p)continue;
     const bank=engine.bank.loadedBank(s.slot);
     if(!played.some(row=>row.bank===bank&&row.sound===s.sound))
      played.push({slot:s.slot,sound:s.sound,bank,at:g.gameTimeMs()});
    }
   }
  };
  try{
   crowd.armedMoveRandom=()=>.9;
   const slot=r.start(0,[],{space:new Uint8Array(script)});
   slot.thread.usesMissionCleanup=false;slot.thread.run(start,20,1);
   await until(start+5000,()=>played.some(row=>row.slot===25));
   const blocked=w.pedSayContext(guard,199);
   await until(start+11000,()=>!!calls.length&&g.gameTimeMs()-calls[0].at>8000&&!w.pedIsTalking(guard));
   const again=w.pedSayContext(guard,199);
   await until(start+13000,()=>played.filter(row=>row.slot!==25).length>=2);
   return {calls,played,blocked,again,count:g.state().audio.native.armedComments-before};
  }finally{proto.scriptSpeechContext=say;crowd.armedMoveRandom=prior;}
 },{guard,script});
 await info.attach('armed-speech.json',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.calls.slice(0,2)).toMatchObject([{id:199,delay:0},{id:44,delay:3500}]);
 expect(result.blocked).toBe(-1);
 expect(result.again).toBeGreaterThanOrEqual(0);
 const accepted=result.calls.filter(row=>row.phrase>=0);
 expect(accepted.map(row=>row.id)).toEqual([199,44,199]);
 expect(result.count).toBeGreaterThanOrEqual(3);
 expect(result.played).toHaveLength(3);
 const [challenge,reply,second]=result.played;
 expect(challenge.slot).toBeLessThan(25);
 expect(voices.models.lvpd1).toContain(challenge.bank);
 expect(reply.slot).toBe(25);
 expect(voices.models.player).toContain(reply.bank);
 expect(reply.at-accepted[1].at).toBeGreaterThanOrEqual(3500);
 expect(second.bank).toBe(challenge.bank);
 expect(second.sound).not.toBe(challenge.sound);
 for(const [index,{bank,sound}] of result.played.entries()){
  const {id,phrase}=accepted[index],[first,last]=ranges[bank][id];
  expect(sound).toBe(first+phrase);
  expect(sound).toBeLessThanOrEqual(last);
 }
 expect(errors).toEqual([]);
});

test('after-kill speech 14, 258 and 259 reaches Web Audio through each actor’s armed bank',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[],downloads:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.ok()&&/armed-(emergency|gangs)\/bank-\d+\.bin$/.test(r.url()))downloads.push(r.url());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const actors=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),q=g.sim.player.position;
  const spawn=(type:number,model:number,side:number)=>m.peds.create(type,model,{x:q.x+side,y:-q.z+3,z:q.y}) as number;
  return [{id:14,h:spawn(6,282,-2)},{id:258,h:spawn(7,102,0)},{id:259,h:spawn(7,103,2)}];
 });
 // Let the initial per-context cooldowns expire. Keep the three speakers
 // independent so each request can own a speech slot while the others load.
 await page.waitForFunction(actors=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.gameTimeMs()>=7500&&g.state().audio.native?.banks?.slots?.length>0&&g.pedestrians().pendingPopulationModels()<=5&&
   actors.every(({h})=>m.peds.entity(h)?.actor?.player.grounded&&!m.runtime.world.pedIsTalking(h));
 },actors);
 const result=await page.evaluate(async actors=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians();
  const path='/src/audio/native/NativeAudioEngine.ts';
  const {NativeAudioEngine}=await import(/* @vite-ignore */ path);
  const events=actors.map(({h,id})=>({id,ped:m.peds.entity(h),phrase:-1}));
  const proto=NativeAudioEngine.prototype,say=proto.scriptSpeechContext;
  let engine:any;
  proto.scriptSpeechContext=function(this:any,...args:any[]){
   const phrase=say.apply(this,args);
   const e=events.find(e=>e.id===args[0]&&e.ped===args[2]);
   if(e){engine=this;e.phrase=phrase;}
   return phrase;
  };
  // Exercise the live callback installed by main.ts. The paired task test
  // verifies when KillPedOnFoot chooses to call it.
  try{for(const {ped,id} of events)crowd.onAfterKillSpeech(ped,id);}
  finally{proto.scriptSpeechContext=say;}
  const played:{id:number;phrase:number;slot:number;bank:number;sound:number;seconds:number;peak:number;gain:number}[]=[];
  const deadline=g.gameTimeMs()+6000;
  while(engine&&g.gameTimeMs()<deadline&&played.length<events.length){
   await new Promise(requestAnimationFrame);
   const {hardware,physical,sounds}=engine.manager;
   for(const [ch,ref] of physical.entries()){
    const s=sounds[ref];
    if(!s?.physicallyPlaying||s.slot<20||s.slot>=25)continue;
    const e=events.find(e=>e.ped===s.entity.owner?.deref());
    if(!e||played.some(row=>row.id===e.id))continue;
    const voice=hardware.renderer?.voices[ch],buffer=voice?.source.buffer as AudioBuffer|undefined;
    if(!buffer||!(voice.set.gain>0))continue;
    let peak=0;
    for(const value of buffer.getChannelData(0))peak=Math.max(peak,Math.abs(value));
    played.push({id:e.id,phrase:e.phrase,slot:s.slot,bank:engine.bank.loadedBank(s.slot),sound:s.sound,
     seconds:buffer.duration,peak,gain:voice.set.gain});
   }
  }
  return {requested:events.map(({id,phrase})=>({id,phrase})),played};
 },actors);
 await info.attach('after-kill-audio.json',{body:JSON.stringify({...result,downloads}),contentType:'application/json'});
 expect(result.requested.every(e=>e.phrase>=0)).toBe(true);
 expect(result.played.map(row=>row.id).sort((a,b)=>a-b)).toEqual([14,258,259]);
 for(const {id,phrase,bank,sound,seconds,peak} of result.played){
  expect(id===14?voices.models.lvpd1:id===258?voices.models.ballas1:voices.models.ballas2).toContain(bank);
  const [first,last]=ranges[bank][id];
  expect(sound).toBe(first+phrase);expect(sound).toBeLessThanOrEqual(last);
  expect(downloads.some(url=>url.endsWith(`/armed-${id===14?'emergency':'gangs'}/bank-${bank}.bin`))).toBe(true);
  expect(seconds).toBeGreaterThan(.1);expect(peak).toBeGreaterThan(.001);
 }
 expect(errors).toEqual([]);
});

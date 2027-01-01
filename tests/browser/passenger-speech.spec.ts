import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scriptSpeechMp3} from '../../src/audio/ScriptSpeech';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,type,pack,bank] of [['FAM3',8,'passenger-gangs',654],['GANGRL3',5,'passenger-gfd',416]] as const){
 test('MAIN asks '+model+' for one recorded passenger reaction past the 20 m jump threshold',async({page})=>{
  test.setTimeout(90000);
  const path=pack+'/bank-'+bank+'.bin',bytes=readFileSync('public/play/audio/'+path);
  const clips=Array.from({length:bytes.readUInt16LE()},(_,i)=>scriptSpeechMp3(bytes,i)!);
  const hashes=clips.map(mp3=>createHash('sha256').update(mp3).digest('hex'));
  const fetched:string[]=[];
  page.on('request',request=>{
   const file=request.url().split('/play/audio/')[1];
   if(file?.startsWith('passenger-')&&file.endsWith('.bin'))fetched.push(file);
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);await stageGroveStreet(page);
  const ids=await page.evaluate(({model,type})=>{
   const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
   const car=m.vehicles.create(492,{...p,x:p.x-4,z:-100},0);
   return {car,ped:m.peds.createInCar(type,model,car,0)};
  },{model,type});
  await page.waitForFunction(({ped,car})=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   return g.gameTimeMs()>=7000&&m.peds.entity(ped)?.rider&&m.vehicles.entity(car)
    &&!g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
  },ids,{timeout:45000});
  const result=await page.evaluate(async({ids:{car,ped},sizes})=>{
   const path='/src/engine/ScmThread.ts',{ScmThread}=await import(/* @vite-ignore */path);
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const decode=AudioContext.prototype.decodeAudioData;
   g.jumpDecodes=[];
   AudioContext.prototype.decodeAudioData=function(bytes,success,failure){
    if(sizes.includes(bytes.byteLength))g.jumpDecodes.push(crypto.subtle.digest('SHA-256',bytes)
     .then(hash=>Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')));
    return decode.call(this,bytes,success,failure);
   };
   // Run the unmodified HJ branch in a private copy of MAIN, stopping at the loop back edge.
   const space=r.scriptSpace.slice(0,161339),vars=new DataView(space.buffer);
   space.set([0x4e,0],161337);vars.setInt32(5160,car,true);
   const at=w.vehiclePosition(car);
   const run=(distance:number,flag=0)=>{
    vars.setFloat32(5232,at.x-distance,true);vars.setFloat32(5236,at.y,true);
    vars.setInt32(5360,flag,true);
    new ScmThread(space,161253,0,undefined,r).run(g.gameTimeMs(),24);
    return [vars.getInt32(5360,true),w.pedIsTalking(ped)];
   };
   const edge=run(20);
   w.disablePedSpeech(ped,true);
   const muted=run(21);
   w.enablePedSpeech(ped);
   const latched=run(21,1),above=run(21);
   return {edge,muted,latched,above};
  },{ids,sizes:clips.map(c=>c.length)});
  expect(result).toEqual({edge:[0,false],muted:[1,false],latched:[1,false],above:[1,true]});
  await page.waitForFunction(({car,ped})=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   const key='script:'+m.vehicles.entity(car).car.body.handle+':0';
   return g.state().audio.native.passengerComments===1&&m.runtime.world.pedIsTalking(ped)
    &&g.occupants().views.get(key)?.view?.talkingJaw?.applied;
  },ids,{timeout:12000});
  expect(fetched).toEqual([path]);
  const decoded=await page.evaluate(()=>Promise.all((window as any).__game.jumpDecodes));
  expect(decoded.filter(h=>hashes.includes(h))).toHaveLength(1);
  await page.waitForFunction(ped=>!(window as any).__game.missionForProfiling().runtime.world.pedIsTalking(ped),ids.ped);
  expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
 });
}

test('the live HJ thread detects takeoff and asks the passenger once during a long jump',async({page})=>{
 test.setTimeout(90000);
 const banks:string[]=[];
 page.on('request',request=>{
  const file=request.url().split('/play/audio/passenger-gangs/')[1];
  if(file?.endsWith('.bin'))banks.push(file);
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  const car=m.vehicles.create(492,{...p,x:p.x-4,z:-100},90);
  return {car,ped:m.peds.createInCar(8,'SWEET',car,1)};
 });
 await page.waitForFunction(({car,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(car)?.car.body.isEnabled()&&m.vehicles.positionOf(car).z>-50&&m.peds.entity(ped)?.rider;
 },ids);
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,car),ids.car);
 await page.waitForFunction(car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return g.gameTimeMs()>=7000&&r.world.pedVehicle(1)===car&&!r.world.vehicleIsInAirProper(car)
   &&r.active.some(({thread:t}:any)=>t.name==='HJ'&&t.ip===159716)
   &&!g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
 },ids.car,{timeout:30000});
 await page.evaluate(car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const requests:{handle:number;cue:number;distance:number;air:boolean}[]=[],say=w.randomPassengerSay;
  g.jumpFollow=g.state().following;
  g.jumpRequests=requests;
  w.randomPassengerSay=(handle:number,cue:number)=>{
   const vars=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset);
   requests.push({handle,cue,distance:vars.getFloat32(5364,true),air:w.vehicleIsInAirProper(handle)});
   say(handle,cue);
  };
  // The initial velocity is staged. Rapier, HJ's measurement loop and speech processing keep running.
  const body=m.vehicles.entity(car).car.body;
  body.setLinvel({x:-24,y:13,z:0},true);
 },ids.car);
 await page.waitForFunction(({ped})=>{
  const g=(window as any).__game;
  return g.state().audio.native.passengerComments===1&&g.missionForProfiling().runtime.world.pedIsTalking(ped);
 },ids,{timeout:10000});
 await page.waitForFunction(car=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return !r.world.vehicleIsInAirProper(car)&&r.active.some(({thread:t}:any)=>t.name==='HJ'&&t.ip===159716);
 },ids.car,{timeout:13000});
 const state=await page.evaluate(()=>{
  const g=(window as any).__game;
  const {following,audio,subsystemFaults}=g.state();
  return {calls:g.jumpRequests,comments:audio.native.passengerComments,faults:subsystemFaults,
   overrides:following.supportOverrides-g.jumpFollow.supportOverrides,installed:following.region.x!==g.jumpFollow.region.x};
 });
 expect(state.calls).toEqual([{handle:ids.car,cue:37,distance:expect.any(Number),air:true}]);
 expect(state.calls[0].distance).toBeGreaterThan(20);
 expect(state.comments).toBe(1);
 expect(state.faults).toEqual([]);
 expect(banks).toEqual(['bank-675.bin']);
 expect(state).toMatchObject({installed:true,overrides:0});
});

test('a close police ram requests the passenger pursuit context only over the planar speed limit',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  const car=m.vehicles.create(492,{...p,x:p.x-4,z:-100},0);
  const patrol=m.vehicles.create(596,{...p,x:p.x-4,y:p.y-8,z:-100},0);
  return {car,patrol,ped:m.peds.createInCar(8,'FAM3',car,0)};
 });
 await page.waitForFunction(({car,patrol,ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return [car,patrol].every(h=>m.vehicles.entity(h)?.car.body.isEnabled()&&m.vehicles.positionOf(h).z>-50)
   &&m.peds.entity(ped)?.rider;
 },ids);
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,car),ids.car);
 await page.waitForFunction(car=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===car,ids.car);
 const result=await page.evaluate(({car,patrol,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,controller=g.scriptCars();
  const calls:unknown[]=[],original=m.world.sayPedContext,body=m.vehicles.entity(car).car.body;
  const cop=m.vehicles.entity(patrol);
  cop.randomSeed=128;cop.lawEnforcer=true;
  controller.carMission(cop,{mission:3,cruise:20,style:2});
  // Observe the selected speaker even when optional voice recordings are absent.
  m.world.sayPedContext=(cue:number,_position:unknown,key:unknown,force:boolean,front:boolean)=>{
   calls.push([cue,key===m.peds.entity(ped),force,front]);return -1;
  };
  const tick=(z:number)=>{
   body.setLinvel({x:0,y:35,z},true);controller.step(1/60);
   return calls.length;
  };
  try{
   const edge=tick(-20);
   w.disablePedSpeech(ped,true);
   const muted=tick(-20.01);
   w.enablePedSpeech(ped);
   const above=tick(-20.01);
   return {edge,muted,above,calls,mission:controller.mission(cop),shared:g.police()?.onPursuitPassenger===controller.onPursuitPassenger};
  }finally{m.world.sayPedContext=original;}
 },ids);
 expect(result).toEqual({edge:0,muted:0,above:1,calls:[[38,true,false,true]],mission:'ramPlayerClose',shared:true});
});

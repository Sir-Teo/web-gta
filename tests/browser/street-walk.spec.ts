import {writeFile} from 'node:fs/promises';
import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({viewport:{width:800,height:500}});
test('ambient pedestrians walk, freeze during pause and resume on game time',async({page},info)=>{
 test.setTimeout(240000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const capture=async(name:string)=>{
  const path=info.outputPath(name+'.png');
  await page.screenshot({path});
  await info.attach(name,{path,contentType:'image/png'});
 };
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2494,-1678,-100));
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,s=g.state();
  return {time:g.gameTimeMs(),crowdMs:g.pedestrians()?.clock*1000,paused:s.paused,ready:s.player.grounded&&!s.terrainHold,
   player:s.player.position,cars:s.fleet?.cars.length,error:s.pedestrians?.error,
   people:(s.pedestrians?.people??[]).filter((p:any)=>!p.officer).map((p:any)=>({id:p.id,model:p.model,x:p.position.x,z:p.position.z})) as {id:number;model:string;x:number;z:number}[]};
 });
 await expect.poll(async()=>{
  const s=await sample();
  return s.ready&&Math.abs(s.player.x-2494)<2&&s.people.length>=4;
 },{timeout:90000}).toBe(true);
 // Face the closest ambient pedestrian without changing the population or its routes.
 await page.evaluate(()=>{
  const g=(window as any).__game,s=g.state(),p=s.player.position;
  const distance=(q:any)=>Math.hypot(q.position.x-p.x,q.position.z-p.z);
  const nearest=s.pedestrians.people.filter((q:any)=>!q.officer).sort((a:any,b:any)=>distance(a)-distance(b))[0];
  if(nearest)g.turnPlayer(Math.atan2(nearest.position.x-p.x,nearest.position.z-p.z));
 });
 const start=await sample();
 await capture('arrival');
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>{
   const {player}=await sample();
   return Math.hypot(player.x-start.player.x,player.z-start.player.z);
  },{timeout:30000}).toBeGreaterThan(1);
 }finally{await page.keyboard.up('KeyW');}
 const moved=async(before:typeof start)=>{
  const now=await sample();
  return now.people.filter(p=>before.people.some(q=>q.id===p.id&&Math.hypot(q.x-p.x,q.z-p.z)>.5)).length;
 };
 await expect.poll(()=>moved(start),{timeout:30000}).toBeGreaterThan(0);
 await capture('walking');
 await page.keyboard.press('Escape');
 await expect.poll(async()=>(await sample()).paused).toBe(true);
 const paused=await sample();
 await page.waitForTimeout(600);
 expect((await sample()).people).toEqual(paused.people);
 await page.getByRole('button',{name:'Resume game',exact:true}).click();
 await expect.poll(()=>moved(paused),{timeout:30000}).toBeGreaterThan(0);
 const end=await sample();
 await capture('resumed');
 const path=info.outputPath('population.json');
 await writeFile(path,JSON.stringify({start,paused,end},null,2));
 await info.attach('population',{path,contentType:'application/json'});
 // A wall-clock deadline would silently age every off-screen pedestrian during the menu.
 const drift=(end.crowdMs-paused.crowdMs)-(end.time-paused.time);
 info.annotations.push({type:"clock",description:JSON.stringify({drift,pedestrians:start.people.length,cars:start.cars})});
 expect(Math.abs(drift),'pedestrian clock drift after pause, in milliseconds').toBeLessThan(20);
 expect(end.error).toBeNull();
 expect(errors).toEqual([]);
});

test('script cutscene processing keeps nearby pedestrians, retires distant ones and defers new street spawns',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.state().player.grounded&&g.pedestrians()?.people.filter((p:any)=>!p.mission&&!p.officer).length>=4;
 },undefined,{timeout:60000});
 const setup=await page.evaluate(async()=>{
  const g=(window as any).__game,c=g.pedestrians(),game=g.missionForProfiling().runtime.game;
  game.playerInfo.cutsceneProcessing=true;
  const player=c.sim.player.position;
  const spawn=async(distance:number)=>{
   const p=await c.spawnScripted('bmyst',{x:player.x+distance,y:player.y,z:player.z},0);
   if(!p)throw new Error('Missing street pedestrian');
   return p;
  };
  const near=await spawn(4),far=await spawn(120);
  c.removeAllRandomPeds();
  c.releaseScripted(near);c.releaseScripted(far);
  return {near:near.id,far:far.id,time:g.gameTimeMs()};
 });
 const sample=()=>page.evaluate(({near,far})=>{
  const g=(window as any).__game,c=g.pedestrians();
  const ids=c.people.filter((p:any)=>!p.mission&&!p.officer).map((p:any)=>p.id);
  return {near:ids.includes(near),far:ids.includes(far),others:ids.filter((id:number)=>id!==near&&id!==far).length,blocked:c.ambientCreationBlocked()};
 },setup);
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>=start+2500,setup.time);
 expect(await sample()).toEqual({near:true,far:false,others:0,blocked:true});
 await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.playerInfo.cutsceneProcessing=false;});
 await expect.poll(async()=>(await sample()).others,{timeout:45000}).toBeGreaterThan(0);
});

test('opening mission blocks street spawns until the prologue hands control to the BMX tutorial',async({page},info)=>{
 const full=process.env.SWEEP_FULL_PROLOGUE==='1';
 test.setTimeout(full?480000:180000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>{
  const s=(window as any).__game?.missionForProfiling()?.runtime.game.cutscene;
  return s?.name==='PROLOG1'&&s.running&&s.time>0;
 },undefined,{timeout:90000});
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,c=g.pedestrians(),f=g.fleet(),m=g.missionForProfiling(),r=m.runtime;
  const bike=r.globals.getInt32(60*4,true);
  return {time:g.gameTimeMs(),scene:r.game.cutscene.name,running:r.game.cutscene.running,
   renderer:g.cutscene()?.state,script:r.game.playerInfo.cutsceneProcessing,
   pedsBlocked:c.ambientCreationBlocked(),parkingBlocked:f.generatorsSuspended(),frames:f.closeCounter,
   ambient:c.people.filter((p:any)=>!p.mission).map((p:any)=>p.id),
   parked:[...f.generated.values(),...f.generatedOther.values(),...f.generatedPlanes.values()],
   control:m.playerControl,bmx:m.vehicles.exists(bike)&&r.world.vehicleModel(bike)===481};
 });
 const start=await sample();
 await page.waitForFunction(time=>(window as any).__game.gameTimeMs()>time+1000,start.time);
 const during=await sample();
 let later;
 if(full){
  await page.waitForFunction(()=>{
   const s=(window as any).__game.missionForProfiling().runtime.game.cutscene;
   return s.name==='PROLOG3'&&s.running&&s.time>0;
  },undefined,{timeout:300000});
  later=await sample();
  expect(later).toMatchObject({running:true,pedsBlocked:true,parkingBlocked:true});
 }else await page.keyboard.press('Space',{delay:150});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return m.playerControl&&r.game.displayAreaName&&r.world.vehicleModel(r.globals.getInt32(60*4,true))===481;
 },undefined,{timeout:full?240000:70000});
 const resume=await sample();
 await expect.poll(async()=>(await sample()).ambient.length,{timeout:45000}).toBeGreaterThan(0);
 await expect.poll(async()=>(await sample()).parked.length,{timeout:45000}).toBeGreaterThan(0);
 const street=await sample();
 await page.screenshot({path:info.outputPath('tutorial.png')});
 await info.attach('intro.json',{body:JSON.stringify({start,during,later,resume,street}),contentType:'application/json'});
 expect(start).toMatchObject({running:true,pedsBlocked:true,parkingBlocked:true});
 expect(during).toMatchObject({running:true,pedsBlocked:true,parkingBlocked:true,frames:start.frames});
 expect(during.ambient.filter((id:number)=>!start.ambient.includes(id))).toEqual([]);
 expect(during.parked.filter(id=>!start.parked.includes(id))).toEqual([]);
 expect(resume).toMatchObject({control:true,bmx:true,pedsBlocked:false,parkingBlocked:false});
 expect(errors).toEqual([]);
});

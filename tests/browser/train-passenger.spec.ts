import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function unityStation(page:Page,touch:boolean){
 await page.goto('/?campaign'+(touch?'&touch=1':''));
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&!s.fadeAlpha&&s.player.grounded&&g.missionForProfiling().playerControl;
 });
 await page.evaluate(async touch=>{
  const g=(window as any).__game,f=g.fleet(),r=g.missionForProfiling().runtime;
  // In a new game the line beyond Market is locked. Exercise the other
  // path as well, with SF and LV open for the touch trip.
  if(touch)r.game.stats.set(181,2);
  r.game.disableRandomTrains=true;
  // Sample Unity's real line, the clockwise approach and the top cruise roll.
  let i=0;f.trainPopulation.randomInt=()=>[330,1,29][i++%3];
  await f.trainTracks();
  g.placePlayer(1725,24,1932);
 },touch);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),[x,,z]=s.camera.position;
  return s.player.grounded&&!s.terrainHold&&Math.hypot(x-1725,z-1954)<45;
 },undefined,{timeout:55000});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.disableRandomTrains=false;r.world.setTimeScale(4);
 });
 // The initial braking hold has the same flag and a zero stop timer.
 await page.waitForFunction(()=>{
  const f=(window as any).__game.fleet(),head=[...f.trains].find((t:any)=>t.carriage.isFront)?.carriage;
  return head?.timeWhenStoppedAtStation>0&&Math.abs(head.speed)<.0001;
 },undefined,{timeout:100000});
 const arrival=await page.evaluate(()=>{
  const g=(window as any).__game,f=g.fleet(),w=g.missionForProfiling().runtime.world;
  w.setTimeScale(1);
  const head=[...f.trains].find((t:any)=>t.carriage.isFront).carriage;
  const t=f.trainFor(head.next.next),c=t.carriage;
  g.passengerTrain={t,head,skips:[]};
  // Observe the actual TRAINS command, including its carriage argument and
  // the clock jump. The streamed script and station availability stay live.
  const skip=w.skipTrainToNextStation;
  w.skipTrainToNextStation=(h:number)=>{
   const before=Math.floor(g.sim.timeMinutes),[x,y]=head.position,stop=head.timeWhenStoppedAtStation;
   const ip=g.missionForProfiling().runtime.active.find((a:any)=>a.thread.name==='TRAINS')?.thread.ip;
   const allowed=w.isNextStationAllowed(h);
   const [tx,ty]=allowed?[814.997,-1366.51]:[1725.12,-1953.81];
   const expectedMinutes=Math.trunc(23+Math.hypot(Math.fround(tx)-x,Math.fround(ty)-y)/20);
   skip(h);
   g.passengerTrain.skips.push({handle:h,ip,allowed,at:g.gameTimeMs(),from:[x,y],rail:head.railDistance,target:Math.fround(f.stationDist[allowed?3:2]-20),
    stop,stopAfter:head.timeWhenStoppedAtStation,speed:head.speed,minutes:(g.sim.timeMinutes-before+1440)%1440,expectedMinutes});
  };
  const [x,y,z]=c.position,side=t.nativeBody.boundsMax.x+.9;
  const along=t.asset.model.frames.find((v:any)=>v.name==='door_rf_dummy').matrix[13];
  const px=x+c.right[0]*side+c.forward[0]*along,pz=-y-c.right[1]*side-c.forward[1]*along;
  g.placePlayer(px,g.groundAt(px,pz,z+1)+.05,pz);
  return {consist:[head,head.next,c].map(a=>a.model.model),x,y,station:c.stoppedAtStation,open:c.passengersCanEnterAndLeave,
   mission:c.missionTrain,clockwise:c.clockwise,cruise:head.cruiseSpeed};
 });
 expect(arrival).toMatchObject({consist:[538,570,570],station:true,open:true,mission:false,clockwise:true,cruise:44});
 expect(Math.hypot(arrival.x-1725,arrival.y+1954)).toBeLessThan(10);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&g.missionForProfiling().playerControl;});
}

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,f=g.fleet(),s=g.state();
 const {t,head,skips}=g.passengerTrain,handle=m.vehicles.handleOf(t),player=m.world.playerPed();
 const saved=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null');
 return {selected:f.trainForEntry()===t,touch:g.touchEntryVehicle()===t,riding:f.occupiedTrain===t,accelerate:head.padAccelerate,
  slot:f.vehicleSlot(t),occupied:t.occupied,driver:handle!==undefined&&r.world.vehicleDriver(handle),
  clock:g.gameTimeMs(),stop:head.timeWhenStoppedAtStation,speed:head.speed,rail:head.railDistance,open:t.carriage.passengersCanEnterAndLeave,
  tail:t.carriage.railDistance,lengths:[head.next.length,t.carriage.length],
  available:!t.disposed,control:m.playerControl,collider:g.sim.playerCollider.isEnabled(),passenger:!!player.vehicle?.passenger,
  handle,script:r.active.some((a:any)=>a.thread.name==='TRAINS'),scriptCar:handle!==undefined&&r.globals.getInt32(38096,true)===handle,moving:r.globals.getInt32(38092,true),
  quick:saved?.quick,skips,fade:s.fadeAlpha,loading:s.terrainHold,position:t.carriage.position,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

for(const touch of [false,true])test.describe(touch?'touch':'keyboard',()=>{
 if(touch)test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 test(touch?'board the last Streak carriage and skip to Market on release':
  'ride from Unity to Market and automatically skip the locked stops',async({page})=>{
  test.setTimeout(210000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await unityStation(page,touch);
  const state=()=>read(page);
  await expect.poll(state,{timeout:5000}).toMatchObject({selected:true,open:true,collider:true});
  const enter=page.locator('.touch-button.enter'),next=page.getByRole('button',{name:'Next station',exact:true});
  if(touch){
   await expect.poll(state).toMatchObject({touch:true});
   await enter.tap();
  }else await page.keyboard.press('KeyF');
  // The carriage owns CJ's driver slot, but the locomotive keeps its AI controls.
  const aboard={riding:true,occupied:true,available:true,control:true,collider:false,script:true,scriptCar:true,passenger:false,driver:1,accelerate:0,faults:[]};
  await expect.poll(state,{timeout:12000}).toMatchObject(aboard);
  const boarded=await state();
  console.log('Unity',JSON.stringify(boarded));
  expect(boarded.handle).toBeGreaterThan(0);
  expect(boarded.moving).toBe(0);
  if(touch)await expect(next).toBeHidden();
  const saved=await page.evaluate(()=>{
   const record=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!);
   const v=record?.savedLocation.campaign.vehicles;
   return {quick:record?.quick,row:v?.rows.find((a:any)=>a.handle===v.driver)};
  });
  expect(saved).toMatchObject({quick:{kind:2,script:'TRAIN'},row:{model:570,slot:boarded.slot}});
  expect(saved.quick.silent).toBeUndefined();
  const scale=(n:number)=>page.evaluate(n=>(window as any).__game.missionForProfiling().runtime.world.setTimeScale(n),n);
  await scale(4);
  await expect.poll(async()=>(await state()).speed,{timeout:55000}).toBeGreaterThan(.03);
  await scale(1);
  const moving=await state();
  expect(moving).toMatchObject({...aboard,open:false,moving:1,skips:[]});
  expect(moving.rail).toBeGreaterThan(boarded.rail);
  if(touch){
   await expect(enter).toHaveAccessibleName('Exit');
   await expect(page.locator('.prompt')).toHaveText('Tap NEXT STATION to skip to the next station.');
   for(const name of ['Gas','Brake','Fire'])await expect(page.getByRole('button',{name,exact:true})).toBeHidden();
   await expect(next).toBeVisible();
   const b=(await next.boundingBox())!,cdp=await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:b.x+b.width/2,y:b.y+b.height/2}]});
   try{
    await page.waitForTimeout(450);
    expect(await state()).toMatchObject({...aboard,fade:0,skips:[]});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }else await page.keyboard.press('KeyW');
  await expect.poll(state,{timeout:25000}).toMatchObject({...aboard,skips:[{handle:boarded.handle,speed:Math.fround(.1)}]});
  const skipped=await state();
  console.log('TRAINS',JSON.stringify(skipped));
  const [jump]=skipped.skips;
  expect(jump).toMatchObject({ip:345,allowed:true});
  expect(jump.rail).toBe(jump.target);
  expect(jump.stop).toBe(boarded.stop);
  expect(jump.stopAfter).toBe(jump.stop);
  expect(jump.minutes).toBe(jump.expectedMinutes);
  if(touch)await expect(next).toBeHidden();
  await scale(3);
  // On the locked route TRAINS +542 issues the next skip itself. No
  // second key press or manual station change drives the return journey.
  const stops=touch?[jump]:[jump,{handle:boarded.handle,ip:542,allowed:false,speed:Math.fround(.1)}];
  await expect.poll(state,{timeout:65000}).toMatchObject({...aboard,open:true,loading:false,fade:0,skips:stops});
  await expect.poll(async()=>(await state()).speed,{timeout:18000}).toBeLessThan(.0001);
  await scale(1);
  const arrived=await state();
  console.log('arrival',JSON.stringify(arrived));
  expect(arrived.stop).toBeGreaterThan(boarded.stop);
  const [middle,tail]=arrived.lengths,f=Math.fround;
  expect(arrived.tail).toBe(f(f(arrived.rail+f(middle))+f(tail)));
  if(touch){
   expect(Math.hypot(arrived.position[0]-815,arrived.position[1]+1366.5)).toBeLessThan(20);
  }else{
   // The automatic jump preserves Market's open-door timer. The engine
   // brakes from the new rail target, short of its usual Unity halt.
   const second=arrived.skips[1];
   expect(second.rail).toBe(second.target);
   expect(second.stopAfter).toBe(second.stop);
   expect(arrived.stop).toBe(second.stop);
   expect(arrived.rail-second.rail).toBeGreaterThan(0);
   expect(arrived.rail-second.rail).toBeLessThan(6);
   expect(Math.abs(arrived.position[0]-boarded.position[0]-(boarded.tail-arrived.tail))).toBeLessThan(.5);
   expect(Math.abs(arrived.position[1]-boarded.position[1])).toBeLessThan(.5);
   expect(second.minutes).toBe(second.expectedMinutes);
   expect(Math.hypot(second.from[0]-815,second.from[1]+1366.5)).toBeLessThan(60);
  }
  if(touch)await enter.tap();else await page.keyboard.press('KeyF');
  await expect.poll(state,{timeout:12000}).toMatchObject({riding:false,control:true,collider:true,script:false,faults:[]});
  expect(errors).toEqual([]);
 });
});

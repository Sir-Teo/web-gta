import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function unityStation(page:Page,touch:boolean,overlap=false){
 await page.goto('/?campaign'+(touch?'&touch=1':''));
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&!s.fadeAlpha&&s.player.grounded&&g.missionForProfiling().playerControl;
 });
 await page.evaluate(async ({touch,overlap})=>{
  const g=(window as any).__game,f=g.fleet(),r=g.missionForProfiling().runtime;
  // In a new game the line beyond Market is locked. Exercise the other
  // path as well, with SF and LV open for the touch trip.
  if(touch)r.game.stats.set(181,2);
  r.game.disableRandomTrains=true;
  // Sample Unity's real line, the clockwise approach and the top cruise roll.
  let i=0;f.trainPopulation.randomInt=()=>[330,1,29][i++%3];
  if(overlap)f.trainPassengerRandom=()=>0; // One real passenger gets off at each coach.
  await f.trainTracks();
  g.placePlayer(1725,24,1932);
 },{touch,overlap});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),[x,,z]=s.camera.position;
  return s.player.grounded&&!s.terrainHold&&Math.hypot(x-1725,z-1954)<45;
 },undefined,{timeout:55000});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.disableRandomTrains=false;r.world.setTimeScale(4);
 });
 // The initial braking hold has the same flag and a zero stop timer.
 await page.waitForFunction(overlap=>{
  const g=(window as any).__game,f=g.fleet(),head=[...f.trains].find((t:any)=>t.carriage.isFront)?.carriage;
  if(!head?.timeWhenStoppedAtStation)return false;
  const coach=f.trainFor(head.next.next),task=coach.turnover.current;
  if(overlap){
   // Catch the last part of the outgoing passenger's actual door close before pressing F.
   const exit=task?.actor.coachExit;
   if(exit?.phase!=='closeOutside')return false;
   g.missionForProfiling().runtime.world.setTimeScale(.25);
   return exit.elapsed>=.55;
  }
  // Let the platform clear. Reaching the speed threshold can coincide with a passenger stepping out.
  if(Math.abs(head.speed)>=.0001||coach.turnover.phase<2||task?.kind==='alight')return false;
  const door=coach.coachExitFoot(g.sim.world);
  return !g.pedestrians().people.some((p:any)=>Math.hypot(p.actor.player.position.x-door.x,p.actor.player.position.z-door.z)<1.25);
 },overlap,{timeout:100000});
 const arrival=await page.evaluate(overlap=>{
  const g=(window as any).__game,f=g.fleet(),w=g.missionForProfiling().runtime.world;
  if(!overlap)w.setTimeScale(1);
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
  return {placed:g.gameTimeMs(),consist:[head,head.next,c].map(a=>a.model.model),x,y,station:c.stoppedAtStation,open:c.passengersCanEnterAndLeave,
   mission:c.missionTrain,clockwise:c.clockwise,cruise:head.cruiseSpeed};
 },overlap);
 expect(arrival).toMatchObject({consist:[538,570,570],station:true,open:true,mission:false,clockwise:true,cruise:44});
 expect(Math.hypot(arrival.x-1725,arrival.y+1954)).toBeLessThan(10);
 await page.waitForFunction(placed=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>placed&&g.sim.player.grounded&&!g.sim.knockdown&&g.missionForProfiling().playerControl;
 },arrival.placed);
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

// Sample rendered frames, including the short shuffle. Polling the final
// occupied bit alone also succeeds for an instantaneous warp.
async function watchDoor(page:Page,entering:boolean){
 await page.evaluate(entering=>{
  const g=(window as any).__game,{t}=g.passengerTrain;
  const panel=t.root.getObjectByName(entering?'door_rf_dummy':'door_lf_dummy').matrix.elements;
  const frames:{clip:string;y:number;held:boolean}[]=[];
  const group=g.pedestrians().soundEvents,post=group.postQuiet;
  const sounds:{frame:number;phase:string;level:number}[]=[];
  group.postQuiet=(event:any)=>{
   const task=entering?t.cabEntry:t.cabExit;
   if(task&&event.source==='player'&&(event.level===60||event.level===120)){
    sounds.push({frame:g.gameFrame(),phase:task.phase,level:event.level});
   }
   return post.call(group,event);
  };
  const sample=()=>{
   if(entering?t.cabEntry?.pinned:t.cabExit){
    const cj=g.render().nativeCharacter,clip=cj?.root.visible&&cj.snapshot().vehicleClip;
    if(clip)frames.push({clip,y:panel[13],held:!g.sim.playerCollider.isEnabled()&&t.occupied===!entering});
   }
   id=requestAnimationFrame(sample);
  };
  let id=requestAnimationFrame(sample);
  g.passengerTrain.stop=()=>{cancelAnimationFrame(id);group.postQuiet=post;return {frames,sounds};};
 },entering);
}

async function checkDoor(page:Page,first:string,last:string){
 const {frames,sounds}:{frames:{clip:string;y:number;held:boolean}[];sounds:{frame:number;phase:string;level:number}[]}=
  await page.evaluate(()=>(window as any).__game.passengerTrain.stop());
 console.log('CJ coach sounds',JSON.stringify(sounds));
 // Model 570 compares a stored angle to .25 even at the zero endpoint.
 // Repeated zero requests can post once per game frame.
 if(first==='coach_inr')expect(sounds).toEqual([{frame:expect.any(Number),phase:'getIn',level:120}]);
 else{
  const closing=sounds.filter(s=>s.phase==='closeOutside'&&s.level===120);
  expect(closing.length).toBeGreaterThan(1);
  expect(new Set(closing.map(s=>s.frame)).size).toBe(closing.length);
  expect(sounds.some(s=>s.phase==='getOut'&&s.level===120)).toBe(true);
 }
 const clips=frames.map(f=>f.clip).filter((c,i)=>c!==frames[i-1]?.clip);
 const opening=frames.filter(f=>f.clip===first),closing=frames.filter(f=>f.clip===last);
 console.log('CJ coach door',JSON.stringify({clips,open:opening.map(f=>f.y).filter((y,i,a)=>y!==a[i-1]),
  close:closing.map(f=>f.y).filter((y,i,a)=>y!==a[i-1])}));
 expect(clips.indexOf(first)).toBeGreaterThanOrEqual(0);
 expect(clips.indexOf(last)).toBeGreaterThan(clips.indexOf(first));
 expect([...opening,...closing].every(f=>f.held)).toBe(true);
 expect(opening.some(f=>f.y===1.25)).toBe(true);
 expect(closing.some(f=>f.y===.25)).toBe(true);
 if(first==='coach_inr'){
  expect(clips).not.toContain('coach_opnr');
  expect(clips).not.toContain('car_closedoor_rhs');
  expect(opening.every(f=>f.y===1.25)).toBe(true);
  expect(closing.every(f=>f.y===.25)).toBe(true);
 }else expect(opening.some(f=>f.y>.25&&f.y<1.25)).toBe(true);
}

test('CJ can board at Unity while a passenger steps out through the same door',async({page})=>{
 test.setTimeout(145000);
 await unityStation(page,false,true);
 await watchDoor(page,true);
 const before=await page.evaluate(()=>{
  const g=(window as any).__game,{t}=g.passengerTrain,task=t.turnover.current,crowd=g.pedestrians();
  // Observe set-out before either actor moves away. A later snapshot can hide an overlapping placement.
  const mark=crowd.markTrainAlighter.bind(crowd);
  crowd.markTrainAlighter=(ped:any)=>{
   mark(ped);
   if(ped.lastVehicle!==t)return;
   const at=ped.actor.player.position,door=t.coachExitFoot(g.sim.world),player=g.sim.player.position;
   g.passengerTrain.alighted={phase:t.cabEntry?.phase,clearance:Math.hypot(at.x-door.x,at.z-door.z),
    separation:Math.hypot(at.x-player.x,at.z-player.z),height:Math.abs(at.y-door.y)};
  };
  return {hp:g.sim.player.health,selected:g.fleet().trainForEntry()===t,kind:task?.kind,clip:task?.actor.coachExit?.pose().key};
 });
 expect(before).toMatchObject({selected:true,kind:'alight',clip:'car_close_rhs'});
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet().entryTrain===g.passengerTrain.t;});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setTimeScale(1));
 const landing=await page.waitForFunction(()=>(window as any).__game.passengerTrain.alighted).then(h=>h.jsonValue());
 console.log('Unity shared door',JSON.stringify(landing));
 expect(landing.phase).toBeTruthy();
 expect(landing.clearance).toBeGreaterThan(.6);
 expect(landing.separation).toBeGreaterThan(.6);
 expect(landing.height).toBeLessThan(.5);
 await expect.poll(()=>read(page),{timeout:12000}).toMatchObject({riding:true,driver:1,collider:false,faults:[]});
 await checkDoor(page,'coach_inr','car_shuffle_rhs');
 const after=await page.evaluate(()=>{
  const g=(window as any).__game,{t}=g.passengerTrain;
  return {hp:g.sim.player.health,alighted:g.pedestrians().people.filter((p:any)=>p.trainAlighter&&p.lastVehicle===t).length};
 });
 expect(after).toEqual({hp:before.hp,alighted:1});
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
  await watchDoor(page,true);
  if(touch){
   await expect.poll(state).toMatchObject({touch:true});
   await enter.tap();
  }else await page.keyboard.press('KeyF');
  // The carriage owns CJ's driver slot, but the locomotive keeps its AI controls.
  const aboard={riding:true,occupied:true,available:true,control:true,collider:false,script:true,scriptCar:true,passenger:false,driver:1,accelerate:0,faults:[]};
  await expect.poll(state,{timeout:12000}).toMatchObject(aboard);
  await checkDoor(page,'coach_inr','car_shuffle_rhs');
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
  await watchDoor(page,false);
  if(touch)await enter.tap();else await page.keyboard.press('KeyF');
  await expect.poll(state,{timeout:12000}).toMatchObject({riding:false,control:true,collider:true,script:false,faults:[]});
  await checkDoor(page,'coach_outl','car_close_lhs');
  expect(errors).toEqual([]);
 });
});

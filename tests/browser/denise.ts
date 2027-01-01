import {expect,type Page,type TestInfo} from '@playwright/test';

export function foodDateState(page:Page,venue:string){
 return ()=>page.evaluate(venue=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,s=g.state(),t=r.namedThread('GFDATE');
  const i=(n:number)=>r.globals.getInt32(n,true),l=(n:number)=>t?.locals.getInt32(n*4,true);
  return {at:r.world.pedPosition(1),partner:l(0)&&m.peds.exists(l(0))?r.world.pedPosition(l(0)):null,
   area:r.game.currentArea,stack:s.entryExits.stack,grounded:s.player.grounded,visible:!s.fadeAlpha&&!s.terrainHold,
   success:r.game.stats.get(188),failed:r.game.stats.get(185),rating:i(1436),progress:r.game.stats.get(252),cash:r.game.money,control:m.playerControl,help:r.game.help.message,
   rendered:g.cutscene(),offset:r.game.cutscene.offset,cast:r.game.cutscene.objects,skipped:r.game.cutscene.wasSkipped,failure:r.game.cutscene.failure,
   dateDoor:g.entryExits().pool.some((e:any)=>e.name===venue&&!!(e.flags&512)),
   brief:r.game.messages.briefs[0]?.key,scene:r.game.cutscene.name,playing:r.game.cutscene.running,
   active:!!t,stage:l(1),step:l(2),food:!!(i(1560)&(1<<11)),ped:l(0),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },venue);
}

interface DinnerRoute {venue:string;area:number;clip:string;liked:boolean;skip:boolean;interaction?:string}
export async function finishDinner(page:Page,info:TestInfo,{venue,area,clip,liked,skip,interaction}:DinnerRoute){
 const read=foodDateState(page,venue);
 // GFDATE alternates steps while following CJ. The nearby interaction prompt
 // can replace GF_0036 before the next poll, so observe the message separately.
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.help.message==='GF_0036',undefined,{timeout:30000});
 await expect.poll(read,{timeout:10000}).toMatchObject({stage:1,food:true,control:true,faults:[]});
 const pickup=await read();
 console.log('pickup',JSON.stringify(pickup));
 await page.screenshot({path:info.outputPath('pickup.png')});
 if(interaction)await interact(page,info,pickup.ped,interaction==='gift');
 const door=await page.evaluate(({h,venue,drive})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  const locations:Record<string,[number,number]>={
   FDPIZA:[2105.32,-1806.49],FDBURG:[811.982,-1616.02],BAR1:[1836.9,-1681.75],DINER1:[386.918,-1817.79],
   FDCHICK:[2397.83,-1898.65],DINER2:[2863.23,-1439.44],FDREST1:[419.19,-1428.71]};
  const [east,north]=locations[venue];
  const e=g.entryExits().pool.find((d:any)=>d.name===venue&&d.area===0&&Math.abs(d.rect[0]+d.rect[2]-2*east)<1&&Math.abs(d.rect[1]+d.rect[3]-2*north)<1);
  const x=(e.rect[0]+e.rect[2])/2,y=(e.rect[1]+e.rect[3])/2;
  if(!drive){
   w.setPedCoordinates(h,x+2,y,e.entranceZ-1);
   w.setPedCoordinates(1,x,y,e.entranceZ-1);
  }
  return {x,y,z:e.entranceZ};
 },{h:pickup.ped,venue,drive:skip});
 const car=skip?await driveLeg(page,info,pickup.ped,door):undefined;
 const atRestaurant=(s:Awaited<ReturnType<typeof read>>)=>{
  for(const p of [s.at,s.partner]){
   expect(p).toBeTruthy();
   expect(Math.hypot(p.x-door.x,p.y-door.y,p.z-door.z)).toBeLessThan(5);
  }
 };
 await expect.poll(read,{timeout:23000}).toMatchObject({stage:2,step:5,area,stack:[venue],scene:clip,playing:true,faults:[]});
 const scene=await read();
 console.log('meal',JSON.stringify(scene));
 expect(scene.cast).toContainEqual({object:'gangrl3',anim:'gfriend'});
 expect(scene.rendered.cast).toContainEqual(expect.stringMatching(/^gangrl3:[1-9]\d*$/));
 const props=venue==='FDPIZA'?['gfpiz1','gfpiz2']:venue==='FDBURG'?['burg_pa','burg_ga']:[];
 expect(scene.rendered.cast.map((entry:string)=>entry.split(':')[0])).toEqual(expect.arrayContaining(props));
 expect(scene.dateDoor).toBe(true);
 atRestaurant(scene);
 if(skip)await page.getByRole('button',{name:'Skip',exact:true}).tap({timeout:3000});
 else{
  await expect.poll(read).toMatchObject({visible:true,playing:true});
  await page.waitForTimeout(2500);
  const meal=await read(),{camera}=meal.rendered;
  console.log('frame',JSON.stringify(meal.rendered));
  expect(Math.hypot(camera.x-meal.offset.x,camera.y-meal.offset.y,camera.z-meal.offset.z)).toBeLessThan(10);
  await page.screenshot({path:info.outputPath('dinner.png')});
  await page.waitForTimeout(3500);
  await page.screenshot({path:info.outputPath('dinner-late.png')});
 }
 await expect.poll(read,{timeout:36000}).toMatchObject({stage:1,area:0,stack:[],grounded:true,visible:true,playing:false,control:true,ped:pickup.ped,faults:[]});
 const outside=await read();
 console.log('outside',JSON.stringify(outside));
 expect(outside.skipped).toBe(skip);
 expect(outside.failure).toBeUndefined();
 atRestaurant(outside);
 await page.screenshot({path:info.outputPath('outside.png')});
 // The home trigger checks Denise's stopped position, not CJ's alone.
 if(car)await driveLeg(page,info,pickup.ped,{x:2402.012,y:-1719.65,z:13.62},car);
 else await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,2401.965,-1721.5,12.6);
  w.setPedCoordinates(h,2402.012,-1719.65,12.62);
 },pickup.ped);
 await expect.poll(read,{timeout:32000,intervals:[300]}).toMatchObject({stage:3});
 console.log('home',JSON.stringify(await read()));
 await page.screenshot({path:info.outputPath('home.png')});
 const rating=pickup.rating+(liked?5:-5)+Number(!!interaction);
 const result={rating,progress:rating,success:pickup.success+Number(liked),failed:pickup.failed+Number(!liked)};
 await expect.poll(read,{timeout:25000,intervals:[300]}).toMatchObject({active:false,...result,area:0,control:true,visible:true,grounded:true,dateDoor:false,faults:[]});
 await page.screenshot({path:info.outputPath('result.png')});
 const end=await read();
 console.log('end',JSON.stringify(end));
 return {end,result};
}

// The Greenwood is staged at pickup. After CJ taps Enter, the group and passenger
// systems handle Denise. Use the normal driver and walking tasks for the journey.
async function driveLeg(page:Page,info:TestInfo,partner:number,door:{x:number;y:number;z:number},existing?:number){
 const prefix=existing?'return-':'';
 const vehicle=await page.evaluate(async({x,y,z,existing})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const h=existing??m.vehicles.create(492,{x:2402,y:-1728,z:-100},90);
  await m.vehicles.whenSettled(h);
  const car=m.vehicles.entity(h);
  await entry.clips.load(car.animGroup);
  const pt=car.worldPoint(entry.seatDoorPoint(car,'driver'));
  return {h,to:w.nthClosestVehicleNode(x,y,z,1),pt};
 },{...door,existing});
 const ride=()=>page.evaluate(({h,partner})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {ms:g.gameTimeMs(),at:w.pedPosition(1),player:w.pedVehicle(1)??null,driver:w.vehicleDriver(h),
   partner:m.peds.exists(partner)?w.pedPosition(partner):null,passenger:w.pedVehicle(partner)??null,
   phase:g.carEntry().phase,errors:g.state().subsystemFaults};
 },{h:vehicle.h,partner});
 const enter=page.locator('.touch-button.enter:not([hidden])');
 const goTo=(x:number,y:number,z=13.6)=>page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(1,
  {kind:'goStraightToCoord',x,y,z,speed:4,time:-1},0x05d3),{x,y,z});
 const walk=async(x:number,y:number,reach=.8)=>{
  await goTo(x,y);
  await expect.poll(async()=>{const p=(await ride()).at;return Math.hypot(p.x-x,p.y-y);},{timeout:15000,intervals:[300]}).toBeLessThan(reach);
 };
 if(!existing){
  // Walk around the back of the car to reach the driver's side.
  await walk(2406,-1725.8);
  await walk(2406,-1730);
 }
 await walk(vehicle.pt.x,-vehicle.pt.z,1.2);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(1));
 await enter.tap({timeout:8000});
 const aboard={driver:1,player:vehicle.h,passenger:vehicle.h,phase:'seated',errors:[]};
 await expect.poll(async()=>{
  const choice=page.locator('.touch-steering-choice [data-steering=stick]');
  if(await choice.isVisible())await choice.tap();
  return ride();
 },{timeout:20000,intervals:[250]}).toMatchObject(aboard);
 const start=await ride();
 console.log(prefix+'boarded',JSON.stringify(start));
 await page.screenshot({path:info.outputPath(prefix+'boarded.png')});
 await page.evaluate(({h,to})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(1,{kind:'carDriveToCoord',vehicle:h,x:to.x,y:to.y,z:to.z,speed:13,driveStyle:1,model:-1,drivingStyle:2},0x05d1);
 },vehicle);
 let crossed=false;
 for(;;){
  await page.waitForTimeout(300);
  const s=await ride();
  expect(s).toMatchObject(aboard);
  expect(s.ms-start.ms,'time to reach the destination').toBeLessThan(55000);
  if(!crossed&&Math.abs(s.at.y-start.at.y)>74){
   crossed=true;
   console.log(prefix+'bridge',JSON.stringify(s));
   await page.screenshot({path:info.outputPath(prefix+'bridge.png')});
  }
  if(Math.hypot(s.at.x-vehicle.to.x,s.at.y-vehicle.to.y)<7)break;
 }
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(1,
  {kind:'carTempAction',vehicle:h,actionId:24,time:2500},0x0822),vehicle.h);
 await page.waitForTimeout(2100);
 const stop=await ride();
 expect(stop).toMatchObject(aboard);
 expect(Math.abs(start.at.y-stop.at.y)).toBeGreaterThan(150);
 expect(Math.hypot(stop.at.x-door.x,stop.at.y-door.y)).toBeLessThan(existing?24:15);
 console.log(prefix+'parked',JSON.stringify(stop));
 await page.screenshot({path:info.outputPath(prefix+'parked.png')});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(1));
 await enter.tap({timeout:8000});
 await expect.poll(ride,{timeout:15000}).toMatchObject({driver:-1,player:null,passenger:null,partner:expect.anything(),errors:[]});
 const exit=await ride();
 console.log(prefix+'exit',JSON.stringify(exit));
 await page.screenshot({path:info.outputPath(prefix+'exit.png')});
 if(existing){
  await walk(exit.at.x+5.5,exit.at.y-.7);
  await walk(2401.5,-1726.5);
  await goTo(door.x,door.y,door.z);
 }else{
  // The 0.38 m door is narrower than the walk task's 0.5 m stop radius.
  // Continue along the approach line so the last step enters the rectangle.
  await goTo(door.x+(door.x-exit.at.x)*.035,door.y+(door.y-exit.at.y)*.035,door.z);
 }
 return vehicle.h as number;
}

async function interact(page:Page,info:TestInfo,h:number,gift:boolean){
 // Stage the inventory, then face each other once Denise has joined the group.
 if(gift)await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedWeapon(1,14,1);w.setPedCurrentWeapon(1,14);
 });
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,t=r.namedThread('GFDATE');
  const player=g.render().nativeCharacter,partner=m.peds.entity(h)?.view;
  // The kiss clips last different lengths. Compare seconds on the two clocks.
  const elapsed=(view:any)=>view?.reactionName?view.reactionProgress*view.reactionDuration(view.reactionName):undefined;
  return {stage:t?.locals.getInt32(4,true),rating:r.globals.getInt32(1436,true),control:m.playerControl,
   help:r.game.help.message,offered:r.game.pads.dateActionOffered,
   player:player?.reactionName,partner:partner?.reactionName,playerTime:elapsed(player),partnerTime:elapsed(partner),
   weapon:w.pedActiveWeapon(1)?.type,gift:w.pedActiveWeapon(h)?.type,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },h);
 await page.waitForFunction(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1),d=w.pedPosition(h);
  return Math.hypot(p.x-d.x,p.y-d.y)<1.8&&Math.abs(p.z-d.z)<.02&&w.pedIsStopped(h);
 },h,{timeout:15000});
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1),d=w.pedPosition(h);
  const facing=Math.atan2(p.x-d.x,d.y-p.y)*180/Math.PI;
  w.setCharHeading(1,facing);w.setCharHeading(h,facing+180);
 },h);
 await expect.poll(read,{timeout:24000,intervals:[150]}).toMatchObject({
  stage:1,control:true,help:gift?'GF_H013':'GF_0021',offered:true,rating:15,weapon:gift?14:0,gift:0,faults:[]});
 console.log('offer',JSON.stringify(await read()));
 await page.screenshot({path:info.outputPath('offer.png')});
 // Tap just after a poll so a short touch ends before the next scripted read.
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.pads.dateActionOffered&&r.globals.getInt32(4844,true)===1;
 },undefined,{timeout:5000});
 await page.getByRole('button',{name:'Action',exact:true}).tap({timeout:3000});
 const playing={stage:gift?11:6,control:false,player:gift?'gift_give':'playa_kiss_01',partner:gift?'gift_get':'grlfrd_kiss_01',faults:[]};
 await expect.poll(read,{timeout:7000,intervals:[100]}).toMatchObject({...playing,weapon:gift?14:0,gift:0});
 console.log('action',JSON.stringify(await read()));
 await expect.poll(async()=>(await read()).playerTime,{timeout:5500,intervals:[100]}).toBeGreaterThan(2);
 const mid=await read();
 console.log('midpoint',JSON.stringify(mid));
 expect(mid).toMatchObject(playing);
 if(mid.playerTime===undefined||mid.partnerTime===undefined)throw new Error("Missing animation clock during date interaction");
 expect(Math.abs(mid.playerTime-mid.partnerTime)).toBeLessThan(1/30);
 await page.screenshot({path:info.outputPath('action.png')});
 if(gift){
  await expect.poll(read,{timeout:6000,intervals:[80]}).toMatchObject({...playing,weapon:0,gift:14,rating:15});
  console.log('handoff',JSON.stringify(await read()));
  await page.screenshot({path:info.outputPath('handoff.png')});
 }
 await expect.poll(read,{timeout:10000}).toMatchObject({stage:1,control:true,weapon:0,gift:0,rating:16,faults:[]});
 console.log('back',JSON.stringify(await read()));
}

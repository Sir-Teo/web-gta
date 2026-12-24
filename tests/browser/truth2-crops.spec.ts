import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function startFarm(page:Page){
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(47));
 const crop={x:-1062.1,y:-1631.7,z:75.3};
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{runtime:r}=m;
  if(r.game.cutscene.running){g.skipCutscene();return false;}
  const t=r.active.find((slot:any)=>slot.thread.name==='TRUTH2')?.thread;
  const marker=t?.locals.getInt32(43*4,true);
  return m.playerControl&&marker>0&&r.game.radar.index(marker)>=0&&r.world.pedWeaponAmmo(1,37)>0;
 },undefined,{timeout:45000});
 await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game;
  g.placePlayer(x-4,z,-y);
 },crop);
 await page.waitForFunction(crop=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.state().player.grounded&&m.world.closestWorldObjectOfType(crop,1,'grassplant');
 },crop,{timeout:20000});
 return crop;
}

test('TRUTH2 counts a crop damaged by the flamethrower it issues',async({page},info)=>{
 const crop=await startFarm(page);
 const sample=(fire:boolean)=>page.evaluate(({crop,fire})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,world,active,scriptSpace}=m.runtime;
  const t=active.find((slot:any)=>slot.thread.name==='TRUTH2')?.thread;
  if(fire){world.setPedCurrentWeapon(1,37);g.fireAt(crop.x,crop.z+.6,-crop.y);}
  const marker=t?.locals.getInt32(43*4,true);
  return {remaining:new DataView(scriptSpace.buffer,scriptSpace.byteOffset).getInt32(7011*4,true),
   damaged:t?.locals.getInt32(91*4,true),marker:marker>0&&game.radar.index(marker)>=0,
   ammo:world.pedWeaponAmmo(1,37),fires:g.emergency().fires.active.length};
 },{crop,fire});
 const before=await sample(false);
 expect(before).toMatchObject({remaining:44,damaged:0,marker:true});
 try{
  await expect.poll(()=>sample(true),{timeout:18000,intervals:[50]}).toMatchObject({remaining:43,damaged:1,marker:false});
 }catch(error){console.log('Final crop state',await sample(false));throw error;}
 await info.attach('Original damaged crop',{body:await page.screenshot(),contentType:'image/png'});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.setIplGroup('TRUTHSFARM',false));
 await page.waitForFunction(crop=>!(window as any).__game.missionForProfiling().world.closestWorldObjectOfType(crop,1,'grassplant'),crop);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.setIplGroup('TRUTHSFARM',true));
 await page.waitForFunction(crop=>{
  const plant=(window as any).__game.missionForProfiling().world.closestWorldObjectOfType(crop,1,'grassplant');
  return plant&&!plant.damaged;
 },crop);
});

test('a moving combine cuts a marked TRUTH2 plant and turns its reel while the stationary combine leaves it intact',async({page},info)=>{
 const crop=await startFarm(page);
 const h=await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.vehicles.create(532,{x,y:y-6.5,z:z+.5},0);
 },crop);
 await page.waitForFunction(h=>{
  const v=(window as any).__game.missionForProfiling().vehicles.entity(h);
  return v&&!v.waitingForCollision&&v.wheelsOnGround>=2;
 },h,{timeout:20000});
 const peds=await page.evaluate(({h,crop})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.warpPedIntoCar(1,h);
  w.setVehicleHeading(h,0);
  w.setCarCoordinatesNoOffset(h,crop.x,crop.y-4.5,crop.z+2.05);
  w.freezeVehiclePosition(h,true);
  return [2.5,6].map(dx=>m.peds.create(4,7,{x:crop.x+dx,y:crop.y,z:crop.z+.9}) as number);
 },{h,crop});
 await page.waitForFunction(peds=>peds.every(id=>(window as any).__game.missionForProfiling().peds.entity(id)),peds);
 await page.evaluate(peds=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  for(const h of peds)w.freezePedPosition(h,true);
 },peds);
 const sample=()=>page.evaluate(({h,crop,peds})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(h),w=m.runtime.world;
  const t=m.runtime.active.find((slot:any)=>slot.thread.name==='TRUTH2')?.thread;
  const frame=(name:string)=>v.car.nativeFrameMatrix(name)?.elements.slice(0,12);
  // Sample in the header's frame so a suspension change alone cannot pass this check.
  const local=v.car.nativeFrameMatrix('misc_a').invert().multiply(v.car.nativeFrameMatrix('misc_b')).elements;
  const velocity=v.car.body.linvel();
  return {time:g.gameTimeMs(),angle:Math.atan2(local[6],local[5]),speed:Math.hypot(velocity.x,velocity.z),position:w.vehiclePosition(h),seated:w.pedVehicle(1)===h,
   actors:peds.map(id=>m.peds.exists(id)),header:frame('misc_a'),reel:frame('misc_b'),chassis:frame('chassis'),
   plant:m.world.closestWorldObjectOfType(crop,1,'grassplant'),remaining:m.runtime.globals.getInt32(28044,true),
   damaged:t?.locals.getInt32(91*4,true),marker:m.runtime.game.radar.index(t?.locals.getInt32(43*4,true))>=0,
   faults:g.state().subsystemFaults};
 },{h,crop,peds});
 const start=await sample();
 await expect.poll(async()=>(await sample()).time-start.time).toBeGreaterThan(900);
 const before=await sample();
 console.log('parked',JSON.stringify(before));
 expect(before).toMatchObject({seated:true,actors:[true,true],plant:{damaged:false},damaged:0,remaining:44,marker:true,faults:[]});
 expect(before.speed).toBeLessThan(.5);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezeVehiclePosition(h,false);
  w.setVehicleForwardSpeed(h,3);
 },h);
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(sample,{timeout:6500,intervals:[90]}).toMatchObject({seated:true,actors:[false,true],plant:{damaged:true},damaged:1,remaining:43,marker:false,faults:[]});
  const cut=await sample();
  console.log('cut',JSON.stringify(cut));
  const delta=cut.angle-before.angle;
  expect(Math.atan2(Math.sin(delta),Math.cos(delta))).toBeLessThan(-.01);
  await page.screenshot({path:info.outputPath('harvest.png')});
 }finally{await page.keyboard.up('KeyW');}
});

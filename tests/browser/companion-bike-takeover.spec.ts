import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function prepare(page:Page){
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  const smoke=m.peds.create(24,'SMOKE',{x:2497,y:-1680,z:-100});
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id);
  await g.bikeMount().clips.load(bike.assets.animGroup);
  const end=g.gameTimeMs()+6000;
  while(!bike.body.isEnabled()||!m.peds.entity(smoke)?.actor.player.grounded){
   if(g.gameTimeMs()>end)throw Error('Bike and Smoke did not settle');
   await new Promise(requestAnimationFrame);
  }
  m.runtime.world.freezeVehiclePosition(id,true);
  const p=bike.body.translation();
  g.placePlayer(p.x+1.4,g.groundAt(p.x+1.4,p.z,p.y+5)+.025,p.z);
  return {id,smoke};
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 return {...ids,errors};
}

test('036A holds Smoke in the saddle until CJ finishes his jump-on and takes over',async({page})=>{
 const {errors,...ids}=await prepare(page);
 await page.keyboard.press('KeyC');
 await page.waitForFunction(()=>(window as any).__game.sim.player.crouched,undefined,{timeout:5000});
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async({id,smoke})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=m.vehicles.entity(id);
  const mount=g.bikeMount(),cj=g.render().nativeCharacter,collider=g.sim.playerCollider;
  const frame=()=>new Promise(requestAnimationFrame);
  const end=g.gameTimeMs()+5000;
  while(mount.bike!==bike||mount.phase!=='mount'||mount.time<.1||!cj.inVehiclePose){
   if(g.gameTimeMs()>end)throw Error('CJ did not start mounting the bike');
   await frame();
  }
  const duration=mount.clipFor().clip.duration;
  const before={collider:collider.isEnabled(),vacant:!bike.hasDriver,clip:cj.snapshot().vehicleClip};
  w.setPedHealth(smoke,73);w.addArmourToPed(smoke,13);w.setPedCantBeDraggedOut(smoke,true);
  w.warpPedIntoCar(smoke,id);
  const immediate=w.vehicleDriver(id)===smoke;
  const targets=()=>g.weapons().seatedPeds(false,bike.body.handle).filter((s:any)=>s.car===bike);
  // 812 checks the live driver on the final 807 update. Observe every
  // physics step so an early unseat cannot hide between rendered frames.
  let retained=true,unique=false,hit=false,seatedAt=0;
  const step=mount.step;
  mount.step=function(dt:number,...args:any[]){
   const jumping=this.phase==='mount'&&this.bike===bike,time=this.time;
   if(jumping)retained&&=w.vehicleDriver(id)===smoke&&!bike.occupied&&!collider.isEnabled();
   const motion=step.call(this,dt,...args);
   if(jumping&&bike.occupied)seatedAt=time+dt;
   return motion;
  };
  try{
   const until=g.gameTimeMs()+1000*(duration-mount.time)+750;
   while(g.gameTimeMs()<until){
    await frame();
    const p=m.peds.entity(smoke);
    if(mount.active&&p){
     const seats=targets();
     unique||=seats.length===1&&seats[0].rider===p&&m.peds.occupantsOf(id).length===1&&w.pedIsSittingInCar(smoke,id);
    }
    hit||=!!p?.bikeExit||p?.down>0;
   }
  }finally{mount.step=step;}
  const walker=m.peds.entity(smoke);
  return {before,immediate,retained,unique,hit,seatedAt,duration,
   driver:bike.occupied&&g.fleet().occupiedBike===bike&&w.vehicleDriver(id)===1&&w.pedVehicle(1)===id,
   clear:targets().length===0&&m.peds.occupantsOf(id).length===0&&m.peds.driverOf(id)===undefined,
   walking:!!walker?.actor&&walker.collider.isEnabled()&&m.peds.handleOf(walker)===smoke&&w.pedVehicle(smoke)==null,
   health:w.pedHealth(smoke),armour:m.peds.armourOf(smoke),
   released:!mount.active&&!mount.bike&&!mount.pinned,collider:collider.isEnabled(),
   crouched:g.sim.player.crouched,pose:cj.inVehiclePose,clip:cj.snapshot().vehicleClip,
   faults:g.state().subsystemFaults};
 },ids);
 console.log('036A during jump-on',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({collider:false,vacant:true,clip:expect.stringMatching(/^bikes_jumpon/)});
 expect(result).toMatchObject({immediate:true,retained:true,unique:true,hit:false,driver:true,clear:true,walking:true,
  health:73,armour:13,released:true,collider:false,crouched:false,pose:true,faults:[]});
 expect(result.seatedAt).toBeCloseTo(result.duration,4);
});

test('036A leaves the protected rider in place until a scripted 05CB entrant finishes his jump-on',async({page})=>{
 const {errors,...ids}=await prepare(page);
 const result=await page.evaluate(async({id,smoke})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=m.vehicles.entity(id),mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame),end=g.gameTimeMs()+8000;
  const entrant=m.peds.create(4,'MALE01',{x:2498,y:-1680,z:-100});
  while(!m.peds.entity(entrant)?.actor.player.grounded){
   if(g.gameTimeMs()>end)throw Error('Expected an on-foot entrant');
   await frame();
  }
  const ped=m.peds.entity(entrant);
  w.givePedScriptedTask(entrant,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  while(ped.order?.bikeEntry?.phase!=='mount'||ped.order.bikeEntry.time<.1||!ped.view.inVehiclePose){
   if(g.gameTimeMs()>end)throw Error('Expected a scripted jump-on');
   await frame();
  }
  const entry=ped.order.bikeEntry,clip=ped.view.snapshot().vehicleClip,vacant=!bike.hasDriver;
  w.setPedHealth(smoke,73);w.addArmourToPed(smoke,13);w.setPedCantBeDraggedOut(smoke,true);
  w.warpPedIntoCar(smoke,id);
  let hit=false,retained=true;
  const stepEntry=mount.stepEntry;
  mount.stepEntry=function(task:any,...args:any[]){
   if(task===entry)retained&&=w.vehicleDriver(id)===smoke&&task.phase==='mount';
   return stepEntry.call(this,task,...args);
  };
  try{
   const until=g.gameTimeMs()+2000;
   while(g.gameTimeMs()<until){
    const p=m.peds.entity(smoke);
    hit||=!!p?.bikeExit||p?.down>0;
    await frame();
   }
  }finally{mount.stepEntry=stepEntry;}
  const walker=m.peds.entity(smoke),seats=g.weapons().seatedPeds(false,bike.body.handle).filter((s:any)=>s.car===bike);
  return {vacant,clip,hit,retained,time:entry.time,duration:entry.clip.clip.duration,status:w.scriptTaskStatus(entrant,0x05cb),
   driver:w.vehicleDriver(id)===entrant&&w.pedVehicle(entrant)===id&&!bike.occupied,
   unique:m.peds.occupantsOf(id).length===1&&seats.length===1&&seats[0].rider===m.peds.entity(entrant),
   walking:!!walker?.actor&&walker.collider.isEnabled()&&m.peds.handleOf(walker)===smoke&&w.pedVehicle(smoke)==null,
   health:w.pedHealth(smoke),armour:m.peds.armourOf(smoke),faults:g.state().subsystemFaults};
 },ids);
 console.log('036A during NPC jump-on',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({vacant:true,clip:expect.stringMatching(/^bikes_jumpon/),hit:false,retained:true,
  status:7,driver:true,unique:true,walking:true,health:73,armour:13,faults:[]});
 expect(result.time).toBeCloseTo(result.duration,4);
});

for(const protectedDriver of [false,true])test('ControlLeft during 820 after 036A installs a '+(protectedDriver?'protected':'normal')+' driver',async({page})=>{
 const {id,smoke,errors}=await prepare(page);
 const driver=await page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const until=g.gameTimeMs()+6000;
  while(!m.peds.entity(driver)){
   if(g.gameTimeMs()>until)throw Error('Missing incumbent rider');
   await new Promise(requestAnimationFrame);
  }
  return driver;
 },id);
 await page.keyboard.press('KeyF');
 await page.evaluate(async({id,driver,smoke,protectedDriver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const end=g.gameTimeMs()+5000;
  while(mount.phase!=='pullout'){
   if(g.gameTimeMs()>end)throw Error('Expected an elbow opener');
   await new Promise(requestAnimationFrame);
  }
  w.deletePed(driver);
  w.setPedCantBeDraggedOut(smoke,protectedDriver);
  w.warpPedIntoCar(smoke,id);
  window.addEventListener('keydown',e=>{
   if(e.code==='ControlLeft'&&mount.phase==='pullout'&&w.vehicleDriver(id)===smoke&&m.peds.entity(smoke)?.cantBeDraggedOut===protectedDriver)
    g.pressedDuringElbow=mount.time;
  },{capture:true,once:true});
 },{id,driver,smoke,protectedDriver});
 await page.keyboard.press('ControlLeft');
 const result=await page.evaluate(async({id,smoke})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const until=g.gameTimeMs()+2600;
  let hit=false,jumped=false;
  while(g.gameTimeMs()<until){
   const p=m.peds.entity(smoke);
   hit||=!!p?.bikeExit||p?.down>0;
   jumped||=mount.phase==='mount';
   await new Promise(requestAnimationFrame);
  }
  return {pressed:g.pressedDuringElbow,hit,jumped,driver:w.vehicleDriver(id),active:mount.active,
   onFoot:!!m.peds.entity(smoke)?.actor&&w.pedVehicle(smoke)==null,collider:g.sim.playerCollider.isEnabled(),faults:g.state().subsystemFaults};
 },{id,smoke});
 console.log('036A during elbow',protectedDriver,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.pressed).toBeLessThan(58/60);
 expect(result).toMatchObject({hit:false,jumped:protectedDriver,driver:protectedDriver?1:smoke,
  active:false,onFoot:protectedDriver,collider:!protectedDriver,faults:[]});
});

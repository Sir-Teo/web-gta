import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function stagePillion(page:Page,model:number,touch=false){
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(touch?'/?touch=1':'/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const actors=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(model,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const deadline=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!g.occupants().views.get(`script:${bike.body.handle}:driver`)?.view.root.visible){
   if(g.gameTimeMs()>deadline)throw Error('Missing bike or script driver');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,true);
  m.runtime.game.playerInfo.canDoDriveBy=true;
  w.givePedWeapon(1,28,300);
  w.setPedCurrentWeapon(1,28);
  w.warpPedIntoCarAsPassenger(1,id,0);
  return {id,driver,ammo:w.pedWeaponAmmo(1,28)};
 },model);
 expect(actors.ammo).toBeGreaterThan(20);
 return {actors,errors};
}

for(const model of [522,471])test(`0713 gives CJ free aim from the ${model} pillion without taking the wheel`,async({page})=>{
 const {actors,errors}=await stagePillion(page,model);
 // Keep the trigger down across each gate so a fresh press cannot hide a leaked task.
 await page.keyboard.down('ControlLeft');
 const result=await page.evaluate(async({id,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,gun=g.weapons(),render=g.render();
  const bike=m.vehicles.entity(id),original=m.peds.entity(driver),trace=gun.onTrace;
  const q=bike.body.rotation(),forward=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
  const task=()=>w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
  const ammo=()=>w.pedWeaponAmmo(1,28);
  const seated=()=>w.pedVehicle(1)===id&&bike.playerPassengerSeat===1&&w.pedInPassengerSeat(id,0)===1&&w.vehiclePassengerCount(id)===1;
  const sameDriver=()=>!bike.occupied&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original;
  let traces=0,flagged=0,retained=true;
  gun.onTrace=(from:any,to:any,source:string)=>{
   if(source==='player'){
    if(Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)>0)traces++;
    if(w.pedIsShooting(1))flagged++;
    retained&&=seated()&&sameDriver();
   }
   trace?.(from,to,source);
  };
  const sample=async(ms:number)=>{
   const until=g.gameTimeMs()+ms,clips=new Set<string>();
   while(g.gameTimeMs()<until){
    await new Promise(requestAnimationFrame);
    retained&&=seated()&&sameDriver();
    clips.add(render.nativeCharacter.snapshot().vehicleClip);
   }
   return {ammo:ammo(),traces,flagged,aim:render.passengerAim,driverAllowed:m.runtime.game.playerInfo.canDoDriveBy,clips:[...clips]};
  };
  try{
   const idle=await sample(350);
   w.setPlayerControl(0,false);
   task();
   const disabled=await sample(400);
   m.runtime.game.pads.setDisabled(0,'fireWeapon',true);
   w.setPlayerControl(0,true);
   const blocked=await sample(400);
   m.runtime.game.pads.setDisabled(0,'fireWeapon',false);
   render.yaw=forward;
   const active=await sample(1100);
   w.clearPedTasks(1);
   const cleared=await sample(500);
   task();
   render.yaw=forward-Math.PI/2;
   const resumed=await sample(850);
   // A new ride on the same bike must not inherit the old passenger task.
   w.setPlayerControl(0,false);
   w.warpPedFromCarToCoord(1,2497,-1680,g.groundAt(2497,1680,25)+.05);
   const outside=w.pedVehicle(1)==null&&bike.playerPassengerSeat===0&&sameDriver();
   w.warpPedIntoCarAsPassenger(1,id,0);
   w.setPlayerControl(0,true);
   const reboarded=await sample(500);
   return {idle,disabled,blocked,active,cleared,resumed,reboarded,outside,retained,faults:g.state().subsystemFaults};
  }finally{
   gun.onTrace=trace;
   m.runtime.game.pads.setDisabled(0,'fireWeapon',false);
  }
 },actors);
 await page.keyboard.up('ControlLeft');
 console.log(model,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({outside:true,retained:true,faults:[]});
 for(const phase of [result.idle,result.disabled,result.blocked])
  expect(phase).toMatchObject({ammo:actors.ammo,traces:0,flagged:0});
 for(const [phase,face] of [[result.active,'fwd'],[result.resumed,'rhs']] as const){
  expect(phase).toMatchObject({aim:true,driverAllowed:false});
  const prefix=model===471?'quad_dbz:':'';
  expect(phase.clips).toContain(prefix+'pass_driveby_'+face);
  expect(phase.traces).toBeGreaterThan(1);
  expect(phase.flagged).toBe(phase.traces);
  expect(phase.ammo).toBe(actors.ammo-phase.traces);
 }
 expect(result.resumed.traces).toBeGreaterThan(result.active.traces);
 for(const [off,on] of [[result.cleared,result.active],[result.reboarded,result.resumed]])
  expect(off).toMatchObject({ammo:on.ammo,traces:on.traces,aim:false,driverAllowed:true});
});

test.describe('touch pillion fire',()=>{
 test.use({hasTouch:true});
 for(const model of [522,471])test(`one Fire tap spends one round on the ${model} pillion`,async({page},testInfo)=>{
  const {actors,errors}=await stagePillion(page,model,true);
  await page.evaluate(()=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
  });
  await expect(page.locator('.weapon-crosshair')).toBeVisible();
  await page.locator('.touch-button[aria-label="Fire"]:not([hidden])').tap();
  await page.waitForFunction(before=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,28)<before,actors.ammo);
  // Let several fire loops elapse so a tap that stuck down would spend extra rounds.
  const after=await page.evaluate(async id=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world,until=g.gameTimeMs()+700;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   return {ammo:w.pedWeaponAmmo(1,28),passenger:w.pedInPassengerSeat(id,0),driver:w.vehicleDriver(id),aim:g.render().passengerAim};
  },actors.id);
  console.log(model,'touch Fire',actors.ammo,after);
  await page.screenshot({path:testInfo.outputPath(`touch-fire-${model}.png`)});
  expect(after).toEqual({ammo:actors.ammo-1,passenger:1,driver:actors.driver,aim:true});
  expect(errors).toEqual([]);
 });
});

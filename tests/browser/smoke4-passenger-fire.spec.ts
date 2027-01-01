import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function startRide(page:Page,touch=false){
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(touch?'/?touch=1':'/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(252));
 await page.waitForFunction(()=>(window as any).__game.carRecordings().framesOf(252)?.length>1);
 // The mission reaches tape 252 on the previous two recordings. Stream
 // the same street on foot before creating the bike at the first sample.
 await page.evaluate(()=>{
  const g=(window as any).__game,[x,y,z]=g.carRecordings().framesOf(252)[0].position;
  g.placePlayer(x+2,z,-y);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),[x,y,z]=g.carRecordings().framesOf(252)[0].position;
  return !s.terrainHold&&s.following?.pending===null&&s.player.grounded&&g.groundAt(x,-y,z+1)!==null;
 });
 const start=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const [x,y,z]=g.carRecordings().framesOf(252)[0].position;
  const vehicle=m.vehicles.create(581,{x,y,z},0);
  await m.vehicles.whenSettled(vehicle);
  const smoke=m.peds.createInCar(23,'SMOKE',vehicle,'driver');
  const deadline=g.gameTimeMs()+6000;
  while(!m.peds.entity(smoke)?.rider){
   if(g.gameTimeMs()>deadline)throw Error('Smoke did not take the driver seat');
   await new Promise(requestAnimationFrame);
  }
  // Mission 30 is SMOKE4 on Android and DRUGS1 in the packaged SCM.
  // Keep the weapon grants on both sides of boarding. The second grant,
  // 0713, camera reset and return of player control are one contiguous run.
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const run=(begin:number,end:number)=>{
   const base=916824,space=new Uint8Array(end+2);
   space.set(bytes.subarray(base+begin,base+end),begin);
   space[end]=0x4e;
   const t=r.start(begin,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.locals.setInt32(161*4,vehicle,true);
   t.run(g.gameTimeMs(),1000,0);
  };
  w.setPlayerControl(0,false);
  run(16241,16253);
  w.warpPedIntoCarAsPassenger(1,vehicle,0);
  run(18569,18587);
  run(18711,18788);
  return {x,y,vehicle,smoke,driver:w.vehicleDriver(vehicle),passenger:w.pedInPassengerSeat(vehicle,0),
   weapon:g.weapons().inventory.snapshot(),headingPending:!w.isAttachedPlayerHeadingAchieved(0)};
 });
 return {start,errors};
}

test('Just Business lets CJ fire the mission Micro SMG from Smoke’s moving BF-400',async({page})=>{
 test.setTimeout(90000);
 const {start,errors}=await startRide(page);
 console.log('DRUGS1 chase start',JSON.stringify(start));
 expect(start).toMatchObject({driver:start.smoke,passenger:1,weapon:{id:28,shots:0},headingPending:true});
 await page.keyboard.down('ControlLeft');
 const fired=await page.evaluate(async({x,y,vehicle})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,inv=g.weapons().inventory;
  const limit=g.gameTimeMs()+5000;
  while(inv.shots<3&&g.gameTimeMs()<limit)await new Promise(requestAnimationFrame);
  const at=m.vehicles.positionOf(vehicle),play=r.game.vehicleRecordings.playbacks.find((p:any)=>p?.fileNumber===252);
  const camera=g.render().camera,front=camera.getWorldDirection(camera.position.clone());
  return {weapon:inv.snapshot(),driver:w.vehicleDriver(vehicle),passenger:w.pedInPassengerSeat(vehicle,0),
   headingDone:w.isAttachedPlayerHeadingAchieved(0),yaw:g.render().yaw,view:Math.atan2(-front.x,-front.z),
   ride:w.pedVehicle(1),collision:g.sim.playerCollider.isEnabled(),clip:g.render().nativeCharacter.snapshot().vehicleClip,
   aim:g.render().passengerAim,time:play?.runningTime,moved:Math.hypot(at.x-x,at.y-y),
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },start);
 await page.keyboard.up('ControlLeft');
 console.log('DRUGS1 chase fire',JSON.stringify(fired));
 expect(fired).toMatchObject({driver:start.smoke,passenger:1,ride:start.vehicle,collision:false,aim:true,weapon:{id:28},faults:[],headingDone:true});
 // 0858 sets the absolute camera angle. Its 200 degree turn reaches
 // 95.5 degrees in one update, even with SET_CAMERA_BEHIND_PLAYER queued.
 const target=(95.5+90)*Math.PI/180;
 for(const yaw of [fired.yaw,fired.view])expect(Math.cos(yaw-target)).toBeCloseTo(1,5);
 expect(fired.clip).toMatch(/^pass_driveby_(fwd|bwd|lhs|rhs)$/);
 expect(fired.time).toBeGreaterThan(0);
 expect(fired.moved).toBeGreaterThan(1);
 expect(fired.weapon.shots).toBeGreaterThanOrEqual(3);
 expect(fired.weapon.clip).toBe(start.weapon.clip-fired.weapon.shots);
 expect(errors).toEqual([]);
});

test.describe('Just Business on touch',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:667,height:375}});
 test('the two riding prompts teach Fire and a temporary rear view',async({page})=>{
  test.setTimeout(100000);
  const {errors}=await startRide(page,true);
  const help=page.locator('.help-box');
  const show=(at:number)=>page.evaluate(at=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   r.world.loadMissionText('SMOKE4');
   // Both PRINT_HELP instructions carry an eight-byte text label.
   const space=new Uint8Array([...r.scriptArchive.subarray(at,at+11),0x4e,0]);
   const {thread}=r.start(0,[],{space,mission:true});
   thread.usesMissionCleanup=false;
   thread.run(g.gameTimeMs(),100,0);
  },at);
  await page.waitForFunction(()=>(window as any).__game.render().passengerAim);
  await show(935821);
  await expect(help).toContainText('Hold FIRE');
  const shots=()=>page.evaluate(()=>(window as any).__game.weapons().inventory.shots);
  const before=await shots();
  await page.getByRole('button',{name:'Fire',exact:true}).tap();
  await expect.poll(shots).toBeGreaterThan(before);
  await show(935940);
  await expect(help).toContainText('Hold LOOK BACK');
  const back=page.getByRole('button',{name:'Look back',exact:true});
  const glance=()=>page.evaluate(()=>(window as any).__game.render().glance);
  const yaw=()=>page.evaluate(()=>(window as any).__game.render().yaw);
  const normal=await yaw();
  await back.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:7});
  await expect.poll(glance).toBe('behind');
  await back.dispatchEvent('pointerup',{pointerType:'touch',pointerId:7});
  await expect.poll(glance).toBe('none');
  expect(Math.cos(await yaw()-normal)).toBeCloseTo(1,4);
  expect(errors).toEqual([]);
 });
});

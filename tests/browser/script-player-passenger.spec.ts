import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function enterAsPassenger(page:Page){
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:480},
 })));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:30000});
 const handle=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(596,{x:2499,y:-1662,z:-100},0));
 await page.waitForFunction(handle=>{
  const {vehicles}=(window as any).__game.missionForProfiling();
  return vehicles.entity(handle)?.canStepOut()&&vehicles.positionOf(handle).z>-50;
 },handle,{timeout:60000});
 await page.evaluate(handle=>{
  const mission=(window as any).__game.missionForProfiling();
  mission.vehicles.entity(handle).contactBrightness=()=>Math.fround(.203);
  mission.runtime.world.warpPedIntoCarAsPassenger(1,handle,0);
 },handle);
 await page.waitForFunction(handle=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===handle,handle);
 return handle;
}

test('all three bike door requests put a returning rider on the pillion',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const bike=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.state().player.position;
  return g.missionForProfiling().vehicles.create(522,{x:p.x+4,y:-p.z,z:-100},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),bike);
 const warp=(seat:number)=>page.evaluate(({bike,seat})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world;
  world.warpPedIntoCarAsPassenger(1,bike,seat);
  return {ride:world.pedVehicle(1),seat:m.vehicles.entity(bike).playerPassengerSeat,collision:g.sim.playerCollider.isEnabled()};
 },{bike,seat});
 const aboard={ride:bike,seat:1,collision:false};
 expect(await warp(0)).toEqual(aboard);
 expect(await warp(0)).toEqual(aboard);
 expect(await warp(1)).toEqual(aboard);
 expect(await warp(2)).toEqual(aboard);
 expect(await warp(0)).toEqual(aboard);
});

test('a passenger gets the moving vehicle radar range and city audio velocity',async({page})=>{
 test.setTimeout(120000);
 const handle=await enterAsPassenger(page);
 const state=await page.evaluate(async handle=>{
  const g=(window as any).__game,body=g.missionForProfiling().vehicles.entity(handle).car.body;
  const path='/src/audio/native/NativeWeatherAudio.ts';
  const {NativeWeatherAudio}=await import(path);
  const proto=NativeWeatherAudio.prototype,service=proto.service;
  let city:any;
  proto.service=function(input:any){city=input.city;return service.call(this,input);};
  try{
   const p=body.translation();
   body.setTranslation({...p,y:p.y+3},true);
   body.setLinvel({x:22,y:0,z:0},true);
   const start=g.gameTimeMs();
   while((!city||g.gameTimeMs()-start<100)&&g.gameTimeMs()-start<500)await new Promise(requestAnimationFrame);
   return {range:g.state().radar.range,city:city?.inVehicle,vx:city?.moveSpeed.x};
  }finally{proto.service=service;}
 },handle);
 console.log('Passenger motion',state);
 expect(state.range).toBeGreaterThan(200);
 expect(state.city).toBe(true);
 expect(state.vx).toBeGreaterThan(.35);
});

test('jumping from a moving passenger seat keeps the door height and the car’s velocity',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const handle=await enterAsPassenger(page);
 await expect.poll(()=>page.evaluate(()=>{
  const render=(window as any).__game.render(),ambient=render.lighting.nativeWorldAmbient;
  const brightness=render.contactSurfaceBrightness;
  const expected=(ambient[0]+ambient[1]+ambient[2])/3*.95+Math.fround(.203)*.95+.05;
  return {brightness,shadeApplied:Math.abs(render.nativeCharacter.ambientInput.contact-expected)<1e-6};
 })).toEqual({brightness:Math.fround(.203),shadeApplied:true});
 // The car leaps as the key goes down, and the player is read on the first frame he is out of it, so the time between
 // is the game's own and not the test's round trips.
 await page.evaluate(handle=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),car=mission.vehicles.entity(handle),body=car.car.body;
  addEventListener('keydown',()=>{
   const position=body.translation(),before={floor:game.groundAt(position.x,position.z,300),time:game.gameTimeMs()};
   body.setTranslation({...position,y:position.y+3},true);
   body.setLinvel({x:22,y:5,z:0},true);
   const look=()=>{
    if(mission.runtime.world.pedVehicle(1)!=null){requestAnimationFrame(look);return;}
    const player=game.sim.player,render=game.render();
    (window as any).__jump={before,out:{time:game.gameTimeMs(),height:player.position.y,carHeight:body.translation().y,
     grounded:player.grounded,upwardSpeed:player.verticalSpeed,sidewaysSpeed:player.jumpMomentum.x,
     brightness:render.contactSurfaceBrightness,vehicleLight:!!render.contactVehicle}};
   };
   requestAnimationFrame(look);
  },{once:true,capture:true});
 },handle);
 await page.keyboard.press('KeyF');
 const {before,out}=await (await page.waitForFunction(()=>(window as any).__jump)).jsonValue();
 expect(out.time-before.time).toBeLessThan(220);
 expect(out.height-before.floor).toBeGreaterThan(2.5);
 expect(Math.abs(out.height-out.carHeight)).toBeLessThan(1);
 expect(out.grounded).toBe(false);
 // The car's 5 m/s upward, less gravity's 20 m/s² for the time that has passed (up to two slow frames).
 const lift=5-20*(out.time-before.time)/1000;
 expect(out.upwardSpeed).toBeGreaterThan(lift-.3);expect(out.upwardSpeed).toBeLessThan(lift+.8);
 expect(out.sidewaysSpeed).toBeGreaterThan(16);
 expect(out.brightness).toBe(Math.fround(.203));expect(out.vehicleLight).toBe(false);
 await page.waitForFunction(()=>{
  const game=(window as any).__game;
  return game.sim.player.grounded&&game.render().contactSurfaceBrightness!==Math.fround(.203);
 });
 expect(errors).toEqual([]);
});

/** WARP_CHAR_INTO_CAR_AS_PASSENGER on the player (INTRO seats CJ in the back of Tenpenny's car): he rides in the
 * seat as the car goes, the script sees him in it, and the exit button sets him down beside it. */
test('the player rides a script car as a passenger and gets out beside it',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(596,{x:p.x+6,y:-p.z+7,z:-100},0);});
 await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car,{timeout:60000});
 await page.evaluate(c=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,c,2),car);
 const inside=await page.evaluate(c=>{const w=(window as any).__game.missionForProfiling().runtime.world;return {inCar:w.pedIsInCar?.(1,c),car:w.pedVehicle(1)};},car);
 expect(inside.car).toBe(car);
 // The script's car is asked for at z -100 (placed on the ground when it arrives): move it only once it stands there,
 // or it is carried on from below the world and falls, and the leave below waits for a car that never slows.
 await page.waitForFunction(c=>(window as any).__game.missionForProfiling().vehicles.positionOf(c).z>-50,car,{timeout:30000});
 // The car moves on (set down from a little above, so ground there that rises is not inside it); the player goes with it.
 const target=await page.evaluate(c=>{const m=(window as any).__game.missionForProfiling(),at=m.vehicles.positionOf(c);m.runtime.world.setVehicleCoordinates(c,at.x+25,at.y,at.z+1.5);return {x:at.x+25,y:at.y};},car);
 await expect.poll(async()=>{const p=await page.evaluate(()=>(window as any).__game.state().player.position);return Math.hypot(p.x-target.x,-p.z-target.y);},{timeout:15000}).toBeLessThan(4);
 const centerGap=await page.evaluate(c=>{
  const g=(window as any).__game,body=g.missionForProfiling().vehicles.entity(c).car.body;
  const at=body.translation(),center=g.pedestrians().populationCenter();
  return Math.hypot(center.x-at.x,center.y-at.y,center.z-at.z);
 },car);
 expect(centerGap).toBeLessThan(.001);
 await page.waitForTimeout(800);
 // CTaskSimpleCarWaitToSlowDown: the passenger gets out once the car has settled enough to step out of.
 await page.keyboard.press('KeyF');
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)??null),{timeout:20000}).toBeNull();
 const out=await page.evaluate(c=>{const g=(window as any).__game,p=g.state().player.position,at=g.missionForProfiling().vehicles.positionOf(c);return {d:Math.hypot(p.x-at.x,-p.z-at.y),grounded:g.state().player.grounded};},car);
 expect(out.d).toBeLessThan(5);expect(out.d).toBeGreaterThan(1);
 expect(await page.evaluate(()=>{const g=(window as any).__game;return g.pedestrians().populationCenter()===g.sim.player.position;})).toBe(true);
 expect(errors).toEqual([]);
});

/** INTRO's end of the ride: TASK_LEAVE_CAR_IMMEDIATELY takes CJ out of his passenger seat, and a car deleted with
 * him still in it (CPed::FlagToDestroyWhenNextProcessed clears the player's vehicle) leaves him where he sat. */
test('the leave task and a deleted car both put the passenger on foot',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const make=()=>page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(596,{x:p.x+6,y:-p.z+7,z:-100},0);});
 const seat=async(car:number)=>{
  await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car,{timeout:60000});
  await page.evaluate(c=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,c,2),car);
  expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1))).toBe(car);
 };
 const first=await make();await seat(first);
 await page.evaluate(c=>(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(1,{kind:'leaveCarImmediately',vehicle:c},0x0622),first);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)??null),{timeout:10000}).toBeNull();
 const second=await make();
 await page.waitForFunction(c=>{
  const {vehicles}=(window as any).__game.missionForProfiling();
  return !!vehicles.entity(c)&&vehicles.positionOf(c).z>-50;
 },second,{timeout:60000});
 // Consecutive script commands can warp and delete the car before any physics tick.
 const transition=await page.evaluate(c=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),world=mission.runtime.world;
  const car={...mission.vehicles.entity(c).car.body.translation()},before={...game.sim.player.position};
  world.warpPedIntoCarAsPassenger(1,c,2);
  const occupant=world.pedVehicle(1),seated={...game.sim.player.position};
  world.deleteVehicle(c);
  return {car,before,occupant,seated,exited:{...game.sim.player.position}};
 },second);
 const distance=(position:{x:number;z:number})=>Math.hypot(position.x-transition.car.x,position.z-transition.car.z);
 expect(transition.occupant).toBe(second);
 expect(distance(transition.before)).toBeGreaterThan(4);
 expect(distance(transition.seated)).toBeLessThan(.1);
 expect(distance(transition.exited)).toBeLessThan(.1);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)??null),{timeout:10000}).toBeNull();
 await expect.poll(async()=>distance(await page.evaluate(()=>(window as any).__game.state().player.position))).toBeLessThan(2);
 expect(errors).toEqual([]);
});

/** IsRoomForPedToLeaveCar: a passenger whose own side of the car is walled off gets out on the other side. */
test('a passenger walled in on his side gets out on the other',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(596,{x:p.x+6,y:-p.z+7,z:-100},0);});
 await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car,{timeout:60000});
 await page.waitForFunction(c=>(window as any).__game.missionForProfiling().vehicles.positionOf(c).z>-50,car,{timeout:30000});
 // Rear left seat; a block stands where he would step out on the left.
 await page.evaluate(c=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,c,1),car);
 await page.waitForTimeout(1500);
 const blocked=await page.evaluate(async c=>{
  const dependencies='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ dependencies);
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(c),b=v.assets.collision.bounds,half=Math.max(Math.abs(b.min[0]),Math.abs(b.max[0]))+.6;
  // Balls along the car's left flank (y runs along the car in its own frame), clear of its body.
  for(const y of [-1.5,-.75,0,.75,1.5]){const w=v.worldPoint({x:-half,y,z:0});g.sim.world.createCollider(RAPIER.ColliderDesc.ball(.5).setTranslation(w.x,w.y+.5,w.z));}
  const w=v.worldPoint({x:-half,y:0,z:0});return {x:w.x,z:w.z};
 },car);
 await page.keyboard.press('KeyF');
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)??null),{timeout:20000}).toBeNull();
 const p=await page.evaluate(()=>(window as any).__game.state().player.position);
 // Out on the far side: well clear of the block.
 expect(Math.hypot(p.x-blocked.x,p.z-blocked.z)).toBeGreaterThan(2.5);
 expect(errors).toEqual([]);
});

/** CTaskSimpleCarWaitToSlowDown's SLOW_ENOUGH_TO_STEP_OR_JUMP for the player: a passenger in a car fast enough to jump
 * from rolls out of it (CTaskSimpleCarJumpOut) rather than riding on until it stops. */
test('the player bails out of a fast car from a passenger seat',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(596,{x:p.x+6,y:-p.z+7,z:-100},0);});
 await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car,{timeout:60000});
 await page.waitForFunction(c=>(window as any).__game.missionForProfiling().vehicles.positionOf(c).z>-50,car,{timeout:30000});
 await page.evaluate(c=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,c,0),car);
 await page.waitForTimeout(1000);
 await page.evaluate(c=>{const v=(window as any).__game.missionForProfiling().vehicles.entity(c);const h=v.heading();v.car.body.setLinvel({x:Math.sin(h)*24,y:0,z:Math.cos(h)*24},true);},car);
 await page.keyboard.press('KeyF');
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)??null),{timeout:3000}).toBeNull();
 const out=await page.evaluate(()=>{const g=(window as any).__game;return {reaction:g.render().nativeCharacter?.reactionName??null,knockdown:g.state().knockdown};});
 expect(out.reaction).toMatch(/car_rollout_(lhs|rhs)/);
 expect(out.knockdown).toBeGreaterThan(0);
 expect(errors).toEqual([]);
});

test('the FINALEC drive-by task gives the passenger a gun without taking the wheel',async({page})=>{
 test.setTimeout(90000);
 const car=await enterAsPassenger(page);
 const ammo=()=>page.evaluate(()=>{
  const a=(window as any).__game.weapons().inventory.ammo.get(28);
  return a.clip+a.reserve;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,inv=g.weapons().inventory;
  inv.give(28,300);inv.select(28);
 });
 const start=await ammo();
 await page.keyboard.down('ControlLeft');
 await page.waitForTimeout(320);
 expect(await ammo()).toBe(start);
 // FINALEC at 2691584 and 2707988. FREE_AIM, no target, CJ in the right front seat.
 await page.evaluate(()=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
 });
 await page.waitForTimeout(320);
 expect(await ammo()).toBe(start);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,true));
 await expect.poll(ammo,{timeout:4000}).toBeLessThan(start-1);
 const after=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.clearPedTasks(1);
  const a=g.weapons().inventory.ammo.get(28);
  return {ammo:a.clip+a.reserve,ride:w.pedVehicle(1),driver:w.vehicleDriver(w.pedVehicle(1))};
 });
 expect(after.ride).toBe(car);expect(after.driver).not.toBe(1);
 await page.waitForTimeout(400);
 expect(await ammo()).toBe(after.ammo);
 await page.keyboard.up('ControlLeft');
});

test('passenger free aim holds a side shot until the drive-by task ends',async({page})=>{
 test.setTimeout(90000);
 await enterAsPassenger(page);
 await page.evaluate(()=>(window as any).__game.render().cameraSettings.vehicle='bumper');
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.render().bumperView&&Math.cos(g.render().yaw-g.sim.player.heading)<-.999;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.weapons().inventory.give(28,300);g.weapons().inventory.select(28);
  w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
 });
 const view=()=>page.evaluate(()=>{
  const g=(window as any).__game;
  return {yaw:g.render().yaw,pitch:g.render().pitch,t:g.gameTimeMs(),bumper:g.render().bumperView};
 });
 await expect.poll(async()=>(await view()).bumper).toBe(false);
 const start=await view();
 await page.mouse.move(200,530);
 await page.mouse.down({button:'right'});
 await page.mouse.move(680,50,{steps:6});
 await page.mouse.up({button:'right'});
 await expect.poll(async()=>Math.abs((await view()).yaw-start.yaw)).toBeGreaterThan(1);
 await expect.poll(async()=>(await view()).pitch).toBeCloseTo(-35*Math.PI/180,3);
 const aimed=await view();
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+3000,aimed.t);
 expect((await view()).yaw).toBeCloseTo(aimed.yaw,2);
 // TargetJustDown twice within 500 game milliseconds reverses the view.
 const frame=async()=>page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t,(await view()).t);
 const tap=async()=>{
  await page.mouse.down({button:'right'});await frame();
  await page.mouse.up({button:'right'});await frame();
 };
 await tap();
 expect((await view()).yaw).toBeCloseTo(aimed.yaw,2);
 await tap();
 await expect.poll(async()=>Math.cos((await view()).yaw-aimed.yaw)).toBeCloseTo(-1,3);
 expect((await view()).pitch).toBeCloseTo(aimed.pitch,2);
 // A right click can begin and end between camera updates. Count one press, even without a held frame.
 const rear=await view();
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+600,rear.t);
 const quickTap=async()=>{
  await page.locator('canvas.world').evaluate(canvas=>{
   for(const type of ['mousedown','mouseup'])canvas.dispatchEvent(new MouseEvent(type,{button:2,bubbles:true}));
  });
  await frame();
 };
 await quickTap();
 expect((await view()).yaw).toBeCloseTo(rear.yaw,2);
 await quickTap();
 await expect.poll(async()=>Math.cos((await view()).yaw-rear.yaw)).toBeCloseTo(-1,3);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(1));
 await expect.poll(async()=>(await view()).bumper).toBe(true);
 expect((await view()).pitch).toBeCloseTo(-.18,3);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return Math.cos(g.render().yaw-g.sim.player.heading)<-.999;
 });
});

test('FINALEC can freeze and resume both seat-switch clips without losing the driver',async({page})=>{
 test.setTimeout(90000);
 const car=await enterAsPassenger(page);
 const driver=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return m.peds.create(24,280,{x:p.x+3,y:p.y,z:p.z});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),driver);
 await page.evaluate(({car,driver})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPlayerControl(0,false);w.warpPedIntoCar(driver,car);
 },{car,driver});
 await page.waitForFunction(({driver,car})=>(window as any).__game.missionForProfiling().runtime.world.vehicleDriver(car)===driver,{driver,car});
 await page.evaluate(async driver=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Both original TASK_PLAY_ANIM_NON_INTERRUPTABLE instructions, followed by TERMINATE_THIS_SCRIPT.
  const code=new Uint8Array([...bytes.slice(2690516,2690602),0x4e,0]);
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;
  const old=r.globals.getInt32(131*4,true);
  r.globals.setInt32(131*4,driver,true);
  try{t.run(g.gameTimeMs(),100,1);}finally{r.globals.setInt32(131*4,old,true);}
 },driver);
 const progress=()=>page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  return [w.pedAnimProgress(h,'FIN_SWITCH_S'),w.pedAnimProgress(1,'FIN_SWITCH_P')];
 },driver);
 await expect.poll(async()=>{
  const v=await progress();
  return v.every(p=>p>0);
 },{intervals:[100],timeout:2400}).toBe(true);
 const speed=(rate:number)=>page.evaluate(({h,rate})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedAnimSpeed(h,'fin_switch_s',rate);w.setPedAnimSpeed(1,'fin_switch_p',rate);
 },{h:driver,rate});
 await speed(0);
 const frozen=await progress();
 await page.waitForTimeout(500);
 expect(await progress()).toEqual(frozen);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPedAnimPlayingFlag(h,'FIN_SWITCH_S',false);
  w.setPedAnimProgress(h,'FIN_SWITCH_S',.25);
  w.setPedAnimSpeed(h,'OTHER',1);
 },driver);
 await speed(1);
 await page.waitForTimeout(150);
 const [still,player]=await progress();
 expect(still).toBeCloseTo(.25,5);expect(player).toBeGreaterThan(frozen[1]);
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.setPedAnimPlayingFlag(h,'FIN_SWITCH_S',true),driver);
 await expect.poll(async()=>(await progress())[0]).toBeGreaterThan(.25);
});

test('locking the player inside discards an exit press and cleanup can unlock a removed car',async({page})=>{
 test.setTimeout(120000);
 const h=await enterAsPassenger(page);
 const lock=(mode:number)=>page.evaluate(({h,mode})=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setVehicleDoorLock(h,mode);
  return g.gameTimeMs();
 },{h,mode});
 const ride=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1));
 await lock(4);
 await page.keyboard.press('KeyF');
 const until=async(start:number)=>page.waitForFunction(ms=>(window as any).__game.gameTimeMs()>ms+500,start);
 await until(await page.evaluate(()=>(window as any).__game.gameTimeMs()));
 expect(await ride()).toBe(h);
 // A lock denying entry does not trap an occupant. The stale press must not fire on unlock.
 await until(await lock(2));
 expect(await ride()).toBe(h);
 await page.keyboard.press('KeyF');
 await expect.poll(ride,{timeout:8000}).toBeUndefined();
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(h),h);
 await lock(1);
 await expect(lock(4)).rejects.toThrow(/vehicle/);
});

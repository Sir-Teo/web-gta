import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CASINO2 turns CJ’s car under the handbrake while his pad is disabled',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(483,{x:2470,y:-1664,z:-100},0));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,car);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleTraction(h,2);w.warpPedIntoCar(1,h);
 },car);
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(h);
  return {occupied:c.occupied,gas:c.gasPedal,handbrake:c.audio.handbrake,physics:c.input.tires.vehicleGrip.physicsStatus,
   temp:g.scriptCars().inTempAction(c),steer:c.steerAngle};
 },car);
 await page.keyboard.down('KeyW');
 await expect.poll(read).toMatchObject({occupied:true,gas:1,physics:false});
 // CASINO2 at 2091305 and 2091372. No ped driving task is assigned.
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setPlayerControl(0,false);w.setVehicleStatus(h,3);w.setVehicleTempAction(h,5,1500);
 },car);
 await expect.poll(read,{intervals:[50]}).toEqual({occupied:true,gas:0,handbrake:true,physics:true,temp:true,steer:-1});
 await expect.poll(read).toMatchObject({occupied:true,gas:0,physics:true,temp:false});
 // Also exercise an explicit STATUS_PLAYER return without changing seats.
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleStatus(h,0);w.setPlayerControl(0,true);
 },car);
 await expect.poll(read).toEqual({occupied:true,gas:1,handbrake:false,physics:false,temp:false,steer:0});
 // An interrupted mission must release the same car even with time left on the action.
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleStatus(h,3);w.setVehicleTempAction(h,5,1500);
 },car);
 await expect.poll(read,{intervals:[50]}).toMatchObject({temp:true,steer:-1,physics:true});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.missionCleanUp());
 await expect.poll(read).toEqual({occupied:true,gas:1,handbrake:false,physics:false,temp:false,steer:0});
 await page.keyboard.up('KeyW');
 expect(errors).toEqual([]);
});

/** CVehicle::ProcessControlInputs holds the player's car on its brakes while a script has his controls. The brake used to
 * be put on through the pad, where one held at a standstill is the reverse gear: the car backed away for as long as the
 * scene lasted, and CASINO5's closing scene waited for a man it had pushed off his mark. */
for(const flat of [true,false])test(flat?'a car stays still on level ground with script controls':'taking controls on a street holds the brakes without engaging reverse',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const car=await page.evaluate(async flat=>{
  const g=(window as any).__game,p=g.sim.player.position;
  if(flat){
   // Isolate the drivetrain from street camber, traffic and pedestrians.
   const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(path);
   g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(25,1,25).setTranslation(p.x+5,99,p.z));
  }
  // A fixed lane on Grove Street. The INTRO spawn can leave a vehicle five metres east inside a porch.
  const position=flat?{x:p.x+5,y:-p.z,z:102}:{x:2470,y:-1664,z:-100};
  return g.missionForProfiling().vehicles.create(416,position,0);
 },flat);
 await page.waitForFunction(car=>(window as any).__game.missionForProfiling().vehicles.entity(car)?.wheelsOnGround===4,car,{timeout:30000});
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,car),car);
 const read=()=>page.evaluate(car=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(car),{x,z}=c.body.translation(),v=c.body.linvel();
  return {time:g.gameTimeMs(),x,z,gas:c.gasPedal,brake:c.audio.brakePedal,handbrake:c.audio.handbrake,occupied:c.occupied,disabled:c.controlsDisabled,speed:Math.hypot(v.x,v.y,v.z)};
 },car);
 await expect.poll(async()=>(await read()).occupied).toBe(true);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,false));
 await expect.poll(read,{timeout:15000}).toMatchObject({disabled:true,occupied:true});
 await expect.poll(async()=>(await read()).speed,{timeout:15000}).toBeLessThan(.3);
 await expect.poll(read).toMatchObject({gas:0,brake:1,handbrake:true});
 if(flat)await expect.poll(async()=>(await read()).speed).toBeLessThan(.01);
 const before=await read();
 await expect.poll(async()=>(await read()).time,{timeout:30000}).toBeGreaterThan(before.time+3000);
 const after=await read();
 expect(after).toMatchObject({occupied:true,disabled:true,gas:0,brake:1,handbrake:true});
 if(flat)expect(Math.hypot(after.x-before.x,after.z-before.z)).toBeLessThan(.05);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,true));
 await page.keyboard.down('KeyS');
 await expect.poll(read).toMatchObject({disabled:false,gas:-1,handbrake:false});
 await page.keyboard.up('KeyS');
 expect(errors).toEqual([]);
});

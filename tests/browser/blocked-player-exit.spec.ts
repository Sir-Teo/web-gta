import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [scenario,title] of [
 ['driver','CJ exits through the clear passenger door when his driver door is blocked'],
 ['occupied','CJ is placed clear of a blocked driver door without displacing the passenger'],
 ['inverted','CJ cannot crawl across an overturned Greenwood through an occupied passenger seat'],
 ['passenger','CJ crosses from a blocked passenger seat to the clear driver door'],
 ['late','CJ clears a wall moved to the driver door during the get-out animation'],
] as const)test(title,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async scenario=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),world=g.sim.world;
  const frame=()=>new Promise(requestAnimationFrame),passenger=scenario==='passenger';
  const vehicle=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const car=m.vehicles.entity(vehicle);
  await entry.clips.load(car.animGroup);
  const occupied=scenario==='occupied'||scenario==='inverted';
  const rider=occupied?w.createCharInsideCar(vehicle,4,7,0):-1;
  if(occupied){
   const deadline=g.gameTimeMs()+6000;
   while(!m.peds.entity(rider)&&g.gameTimeMs()<deadline)await frame();
   if(!m.peds.entity(rider))throw Error('Passenger did not load');
  }
  if(passenger)w.warpPedIntoCarAsPassenger(1,vehicle,0);
  else w.warpPedIntoCar(1,vehicle);
  if(scenario==='inverted'){
   w.setPedFlag(rider,'getOutUpsideDownCar',false);
   w.setUpsideDownVehicleNotDamaged(vehicle,true);
   const q={x:0,y:0,z:1,w:0};
   car.car.body.setRotation(q,true);car.car.body.setNextKinematicRotation(q);
   if(!car.upsideDownForCheck())throw Error('Car did not invert');
  }
  const door=(seat:number|'driver')=>car.worldPoint(entry.seatDoorPoint(car,seat));
  const own=door(passenger?0:'driver'),opposite=door(passenger?'driver':0);
  const body=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(own.x,own.y,own.z+(scenario==='late'?5:0)));
  const wall=world.createCollider(g.RAPIER.ColliderDesc.cuboid(.35,2,.6),body);
  const placed=g.gameFrame();
  while(g.gameFrame()===placed)await frame();
  if(w.pedVehicle(1)!==vehicle||w.vehicleDriver(vehicle)!==(passenger?-1:1)||w.pedInPassengerSeat(vehicle,0)!==(passenger?1:rider)
   ||occupied&&rider<=1||wall.containsPoint(own)===(scenario==='late'))throw Error('Wrong initial seats or wall');
  const occupant=rider===-1?undefined:m.peds.entity(rider);
  // Install the observer before F so even a single-frame forced exit is observed.
  g.exitCheck=(async()=>{
   const deadline=g.gameTimeMs()+6000;
   let sample,moved=false,retained=true;
   while(g.gameTimeMs()<deadline&&(entry.active||w.pedVehicle(1)===vehicle)){
    await frame();
    if(rider!==-1)retained&&=w.pedInPassengerSeat(vehicle,0)===rider&&m.peds.entity(rider)===occupant;
    const state=entry.snapshot();
    if((state.phase!=='getOut'&&state.phase!=='crawlOut')||state.time<.1||sample)continue;
    sample={clip:state.clip,side:state.side,left:entry.isSeatDoorInUse(car,'driver'),right:entry.isSeatDoorInUse(car,0),
     driver:w.vehicleDriver(vehicle),passenger:w.pedInPassengerSeat(vehicle,0)};
    if(scenario==='late'){
     body.setTranslation(own,true);
     moved=true;
    }
   }
   const at=g.sim.player.position;
   return {sample:sample??null,moved,retained,wall:wall.containsPoint(own),released:!entry.active&&w.pedVehicle(1)==null&&
    g.sim.playerCollider.isEnabled()&&w.vehicleDriver(vehicle)===-1&&w.pedInPassengerSeat(vehicle,0)===rider,
    clear:!wall.containsPoint({x:at.x,y:own.y,z:at.z}),aboveDoor:at.y-own.y,
    own:Math.hypot(at.x-own.x,at.z-own.z),opposite:Math.hypot(at.x-opposite.x,at.z-opposite.z)};
  })();
 },scenario);
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(()=>(window as any).__game.exitCheck);
 console.log('Player blocked exit',scenario,JSON.stringify(result));
 expect(result).toMatchObject({retained:true,wall:true,released:true,clear:true});
 expect(result.aboveDoor).toBeLessThan(.2);
 if(scenario==='driver'||scenario==='passenger')expect(result.opposite).toBeLessThan(.1);
 if(scenario==='driver')expect(result.sample).toEqual({clip:'car_getout_rhs',side:'right',left:false,right:true,driver:1,passenger:-1});
 if(scenario==='passenger')expect(result.sample).toEqual({clip:'car_getout_lhs',side:'left',left:true,right:false,driver:-1,passenger:1});
 if(scenario==='occupied'||scenario==='inverted'){
  expect(result.sample).toBeNull();
  expect(result.opposite).toBeGreaterThan(1);
 }
 if(scenario==='late'){
  expect(result).toMatchObject({moved:true,sample:{clip:'car_getout_lhs',side:'left',left:true,right:false,driver:1,passenger:-1}});
  expect(result.own).toBeGreaterThan(.6);
 }
});

// LeaveCar skips the stopped-car door search when CanPedJumpOutCar succeeds.
// The driver still rolls left, with the wall corrected at the mid-clip set-out.
test('a moving driver rolls out on the blocked left even with a clear right door',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),world=g.sim.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),body=car.car.body;
  await entry.clips.load(car.animGroup);
  w.warpPedIntoCar(1,vehicle);
  const ready=g.gameTimeMs()+4000;
  while((!entry.seated||!car.canStepOut()||!car.wheelGround.some(Boolean))&&g.gameTimeMs()<ready)await frame();
  const door=(side:string)=>car.worldPoint(entry.doorPoint(car,side));
  const at=door('left'),fixed=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(at.x,at.y,at.z));
  const wall=world.createCollider(g.RAPIER.ColliderDesc.cuboid(.25,2,12),fixed);
  const placed=g.gameFrame();
  while(g.gameFrame()===placed)await frame();
  if(!entry.seated||!wall.containsPoint(door('left'))||!entry.room(car,'right',true)||!w.vehiclePassengerSeatIsFree(vehicle,0))
   throw Error('Expected CJ at the wheel, wall on the left and a clear empty passenger side');
  addEventListener('keydown',()=>{
   const heading=car.heading(),start=body.translation();
   body.setLinvel({x:22*Math.sin(heading),y:0,z:22*Math.cos(heading)},true);
   g.exitCheck=(async()=>{
    const deadline=g.gameTimeMs()+3000;
    while(w.pedVehicle(1)===vehicle&&g.gameTimeMs()<deadline)await frame();
    const state=entry.snapshot(),foot=g.sim.player.position,carAt=body.translation();
    return {clip:state.clip,side:state.side,phase:state.phase,released:w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled(),
     travel:Math.hypot(carAt.x-start.x,carAt.z-start.z),blocked:wall.containsPoint(door('left')),
     clear:!wall.containsPoint({x:foot.x,y:at.y,z:foot.z}),above:foot.y-at.y};
   })();
  },{once:true,capture:true});
 });
 await page.keyboard.press('KeyF');
 const out=await page.evaluate(()=>(window as any).__game.exitCheck);
 console.log('Driver bailout',JSON.stringify(out));
 expect(out).toMatchObject({clip:'car_rollout_lhs',side:'left',phase:'jumpOut',released:true,blocked:true,clear:true});
 expect(out.travel).toBeGreaterThan(1);
 expect(out.above).toBeLessThan(.4);
});

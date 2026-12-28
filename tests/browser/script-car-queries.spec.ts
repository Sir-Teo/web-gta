import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** CREATE_CAR faces the car along the script's heading. TURN_CAR_TO_FACE_COORD turns a car where it stands; GET_MAXIMUM_NUMBER_OF_PASSENGERS counts the model's door
 * frames less one (a Landstalker has four); GET_NUMBER_OF_PASSENGERS counts who sits in the passenger seats. */
test('a script car turns to face a point and reports its seats',async({page})=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>await page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(400,{x:p.x+8,y:-p.z,z:p.y},90);});
 await page.waitForFunction(car=>!!(window as any).__game.missionForProfiling().vehicles.entity(car),car,{timeout:45000});
 const w=(fn:string,...args:number[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 // CREATE_CAR's heading of 90 faces the car west: its front, the body's -z, along native -x.
 const front=await page.evaluate(car=>{const q=(window as any).__game.missionForProfiling().vehicles.entity(car).car.body.rotation();return {x:-2*(q.x*q.z+q.w*q.y),y:1-2*(q.x*q.x+q.y*q.y)};},car);
 expect(front.x).toBeLessThan(-.95);
 expect(await w('vehicleHeading',car)).toBeCloseTo(90,-1);
 const before=await w('vehiclePosition',car);
 // A point due north (script +y) is a heading of nothing; due east is 270.
 // Read in the same instant: the springs turn the car a little as it settles.
 const turn=(x:number,y:number)=>page.evaluate(({car,x,y})=>{
  const world=(window as any).__game.missionForProfiling().runtime.world;
  world.turnVehicleToFaceCoord(car,x,y);return world.vehicleHeading(car) as number;
 },{car,x,y});
 const north=await turn(before.x,before.y+20);expect(Math.min(north,360-north)).toBeLessThan(.5);
 expect(await turn(before.x+20,before.y)).toBeCloseTo(270,0);
 const after=await w('vehiclePosition',car);
 expect(Math.hypot(after.x-before.x,after.y-before.y)).toBeLessThan(.5);
 // SetCoordsOfScriptCar lifts by the model base before PlaceOnRoadProperly
 // sets the final height from both axles. Mission peds survive the clearance.
 const offset=await page.evaluate(car=>-(window as any).__game.missionForProfiling().vehicles.entity(car).assets.collision.bounds.min[2],car);
 const bystander=await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().peds.create(4,'male01',{x:x+4,y,z}),after);
 await page.waitForFunction(ped=>!!(window as any).__game.missionForProfiling().peds.entity(ped),bystander,{timeout:45000});
 const ground=after.z-offset;
 const {moved,roadZ}=await page.evaluate(({car,after,ground})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.setVehicleCoordinates(car,after.x+4,after.y,ground);
  const moved=w.vehiclePosition(car),{frontY,rearY,frontHeight,rearHeight}=m.vehicles.entity(car).car.roadPose;
  const heading=w.vehicleHeading(car)*Math.PI/180;
  const axle=(distance:number)=>g.groundAt(moved.x-distance*Math.sin(heading),-moved.y-distance*Math.cos(heading),20);
  const roadZ=((axle(frontY)+frontHeight)*rearY+(axle(-rearY)+rearHeight)*frontY)/(frontY+rearY);
  return {moved,roadZ};
 },{car,after,ground});
 expect(moved.x).toBeCloseTo(after.x+4,1);expect(moved.z).toBeCloseTo(roadZ,2);
 // The heading it had (settled a little off 270 on the springs) goes with it.
 expect(Math.abs(await w('vehicleHeading',car)-270)).toBeLessThan(5);
 expect(await page.evaluate(ped=>(window as any).__game.missionForProfiling().peds.exists(ped),bystander)).toBe(true);
 expect(await w('vehicleMaximumPassengers',car)).toBe(3);
 expect(await w('vehiclePassengerCount',car)).toBe(0);
 const rider=await page.evaluate(car=>(window as any).__game.missionForProfiling().peds.createInCar(4,'male01',car,0),car);
 await page.waitForFunction(rider=>!!(window as any).__game.missionForProfiling().peds.entity(rider),rider,{timeout:45000});
 expect(await w('vehiclePassengerCount',car)).toBe(1);
 // BURST_CAR_TYRE 0: the front left tyre (eCarWheel 0).
 await w('burstVehicleTyre',car,0);
 expect(await page.evaluate(car=>(window as any).__game.missionForProfiling().vehicles.entity(car).damageState.wheels[0],car)).toBe(1);
 expect(errors).toEqual([]);
});

test('CASINO4’s driver query keeps a traffic driver’s handle through a parking exit',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game?.pedestrians()?.catalog,undefined,{timeout:30000});
 const selected=await page.waitForFunction(()=>{
  const game=(window as any).__game,fleet=game?.fleet(),traffic=game?.traffic();
  if(!fleet||!traffic)return;
  const mission=game.missionForProfiling(),world=mission.runtime.world;
  for(const car of fleet.cars){
   if(car.missionCar||car.occupied||car.driverOut||!car.autopilot||!traffic.driverOf(car))continue;
   const at=car.car.body.translation();
   const handle=world.getRandomCarOfTypeInAreaNoSave(at.x-.3,-at.z-.3,at.x+.3,-at.z+.3,car.modelId);
   if(mission.vehicles.entity(handle)===car)return handle as number;
  }
 },undefined,{timeout:45000});
 const car=await selected.jsonValue();
 if(car===undefined)throw new Error('The borrowed traffic car was unavailable');
 const seated=await page.evaluate(async car=>{
  const threadPath='/src/engine/ScmThread.ts',decoderPath='/src/assets/scm.ts';
  const {ScmThread}=await import(threadPath),{decodeScmInstruction}=await import(decoderPath);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const command=decodeScmInstruction(bytes,2166683);
  if(command.name!=='GET_DRIVER_OF_CAR')throw new Error(`Unexpected CASINO4 opcode ${command.name}`);
  const code=new Uint8Array(command.end-command.offset+2);
  code.set(bytes.subarray(command.offset,command.end));code[code.length-2]=0x4e; // TERMINATE_THIS_SCRIPT
  const game=(window as any).__game,mission=game.missionForProfiling(),runtime=mission.runtime,world=runtime.world;
  const vehicle=mission.vehicles.entity(car),traffic=game.traffic(),original=traffic.driverOf(vehicle),autopilot=vehicle.autopilot;
  const model=game.pedestrians().modelNameForRef(original.model);
  const expectedModelId=game.pedestrians().modelIdByName(model),beforeBodies=game.sim.world.bodies.len();
  const locals=new DataView(new ArrayBuffer(1024*4));locals.setInt32(79*4,car,true);
  const thread=new ScmThread(code,0,0,locals,runtime,runtime.scriptSpace);
  thread.run(10,4);
  const driver=locals.getInt32(303*4,true),again=world.vehicleDriver(car);
  if(driver<0)return {driver,again};
  const body=mission.peds.entity(driver);
  game.trafficDriverScan=mission.world.scriptPedCarried(body)?.driveScan;
  const tracked=game.trafficDriverScan?.body===body;
  const pose=world.pedPosition(driver),position=world.vehiclePosition(car);
  const occupant={model:mission.peds.modelOf(driver),modelId:world.pedModelId(driver),vehicle:world.pedVehicle(driver),health:mission.peds.healthOf(driver),atCar:pose.x===position.x&&pose.y===position.y};
  world.setPedHealth(driver,61);mission.peds.setArmour(driver,24);
  const active=traffic.driverOf(vehicle).vitals;
  const sameAutopilot=vehicle.autopilot===autopilot,newBodies=game.sim.world.bodies.len()-beforeBodies;
  // The parking exit returns the driver to population control. Keep the chosen car close enough
  // for the walker to remain in the world after the handoff.
  const ground=game.groundAt(2510,1680,30);
  if(ground===null||!game.placeFleetCar(`handle:${vehicle.body.handle}`,2510,ground+.7,1680,0))throw Error('Cannot stage the borrowed car at Grove Street');
  world.freezeVehiclePosition(car,true);
  traffic.onParked(vehicle);
  return {driver,again,occupant,original,model,expectedModelId,sameAutopilot,newBodies,active,tracked};
 },car);
 expect(seated.driver).toBeGreaterThan(1);
 expect(seated.expectedModelId).toBeGreaterThan(0);
 expect(seated).toMatchObject({again:seated.driver,sameAutopilot:true,newBodies:0,tracked:true,
  occupant:{model:seated.model,modelId:seated.expectedModelId,vehicle:car,health:100,atCar:true},active:{health:61,armour:24}});
 await expect.poll(()=>page.evaluate(({car,driver})=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),ped=mission.peds.entity(driver),world=mission.runtime.world;
  if(!ped?.actor)return undefined;
  const current=mission.world.scriptPedCarried(ped)?.driveScan;
  return {handle:mission.peds.handleOf(ped),carDriver:world.vehicleDriver(car),ride:world.pedVehicle(driver)??null,
   present:game.pedestrians().hasPed(ped)&&mission.peds.exists(driver),
   sameScan:current===game.trafficDriverScan&&current?.body===ped,
   health:mission.peds.healthOf(driver),armour:mission.peds.armourOf(driver),model:mission.peds.modelOf(driver),mission:!!ped.mission};
 },{car,driver:seated.driver}),{timeout:20000}).toEqual({handle:seated.driver,carDriver:-1,ride:null,health:61,armour:24,model:seated.model,mission:false,present:true,sameScan:true});
 expect(await page.evaluate(driver=>{
  const m=(window as any).__game.missionForProfiling(),body=m.peds.entity(driver);
  m.runtime.world.deletePed(driver);
  return !!body&&!m.peds.exists(driver)&&m.world.scriptPedCarried(body)?.driveScan===undefined;
 },seated.driver)).toBe(true);
 expect(errors).toEqual([]);
});

async function stageScannedTrafficDriver(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const traffic=g.traffic(),ground=g.groundAt(2510,1680,30);
  if(!traffic||!g.pedestrians()?.catalog||ground===null)return false;
  const car=[...g.fleet().cars].find(c=>!c.missionCar&&!c.occupied&&!c.driverOut&&c.autopilot&&traffic.driverOf(c));
  if(!car||!g.placeFleetCar(`handle:${car.body.handle}`,2510,ground+.7,1680,0))return false;
  const vehicle=m.vehicles.handleFor(car,car.modelId);
  w.freezeVehiclePosition(vehicle,true);
  const driver=w.vehicleDriver(vehicle),seat=m.peds.entity(driver);
  if(!seat?.rider)throw Error('Missing borrowed traffic driver');
  g.parkingExit={car,vehicle,seat,ref:m.world.scriptPedCarried(seat).driveScan};
  return true;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,{ref}=g.parkingExit;
  return !!ref&&g.pedestrians().playerPedScanner.references.includes(ref);
 });
}

test('a borrowed car reports an empty seat immediately when traffic removes its driver',async({page})=>{
 test.setTimeout(90000);
 await stageScannedTrafficDriver(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const {car,vehicle,ref}=g.parkingExit,view=g.pedestrians().playerPedScanner;
  const slots=view.references,index=slots.indexOf(ref),start=g.gameFrame();
  g.traffic().removeScriptDriver(car);
  const immediate=w.vehicleDriver(vehicle);
  // Read at the very next script tick, even if the renderer advances several game frames at once.
  let next:{elapsed:number;carPresent:boolean;cleared:boolean;driver:number}|undefined;
  const step=m.step;
  m.step=function(...args:unknown[]){
   if(!next&&g.gameFrame()>start)next={
    elapsed:g.gameFrame()-start,carPresent:m.vehicles.entity(vehicle)===car&&!car.disposed,
    cleared:index>=0&&slots[index]===undefined&&!view.references.includes(ref),driver:w.vehicleDriver(vehicle),
   };
   return step.apply(this,args);
  };
  try{while(!next)await new Promise(requestAnimationFrame);}
  finally{m.step=step;}
  return {immediate,next};
 });
 expect(result).toEqual({immediate:-1,next:{elapsed:1,carPresent:true,cleared:true,driver:-1}});
});

test('a parking driver culled before the script handoff leaves no scanner reference',async({page})=>{
 test.setTimeout(90000);
 await stageScannedTrafficDriver(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians(),view=crowd.playerPedScanner;
  const {car,seat,ref}=g.parkingExit,carry=m.world.carryScriptPed;
  let handoff;
  // A distant parked driver can be culled between the model arriving and the
  // pool's queued carry callback. Force the same removal at that exact boundary.
  m.world.carryScriptPed=(walker:any,kept:any)=>{
   if(kept.driveScan!==ref)return carry(walker,kept);
   const slots=view.references,index=slots.indexOf(ref);
   const removed=crowd.removeScripted(walker);
   carry(walker,kept);
   handoff={removed,present:crowd.hasPed(walker),retired:m.world.scriptPedCarried(seat)?.driveScan===undefined,
    mapped:m.world.scriptPedCarried(walker)?.driveScan!==undefined,
    cleared:index>=0&&slots[index]===undefined&&view.entities[index]===undefined};
  };
  const frame=()=>new Promise(requestAnimationFrame);
  try{
   g.traffic().onParked(car);
   const until=g.gameTimeMs()+5000;
   while(!handoff&&g.gameTimeMs()<until)await frame();
  }finally{m.world.carryScriptPed=carry;}
  const held=view.references;
  while(view.references===held)await frame();
  return {handoff,reappeared:view.references.includes(ref)};
 });
 expect(result).toEqual({handoff:{removed:true,present:false,retired:true,mapped:false,cleared:true},reappeared:false});
});

test('a patrol driver keeps his script handle through exiting and returning to the wheel',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.police()?.paths&&g.police().defaultPoliceCar()&&g.pedestrians()?.catalog&&g.state().player.grounded;
 },undefined,{timeout:45000});
 const driver=await page.evaluate(async()=>{
  const g=(window as any).__game,police=g.police(),mission=g.missionForProfiling(),world=mission.runtime.world;
  police.canSpawn=()=>true;
  const z=1668,x=2480,y=g.groundAt(x,z,40),car=await police.spawnPatrol({x,y,z},Math.PI/2);
  if(!car)throw new Error('The patrol car could not spawn');
  const unit=police.units.find((u:any)=>u.car===car),vehicle=mission.vehicles.handleFor(car,car.modelId);
  world.freezeVehiclePosition(vehicle,true);
  const before=g.sim.world.bodies.len(),ped=world.vehicleDriver(vehicle);
  if(ped<0)return {ped,vehicle,model:unit.member.model};
  const body=mission.peds.entity(ped);
  g.patrolDriverScan=mission.world.scriptPedCarried(body)?.driveScan;
  const tracked=g.patrolDriverScan?.body===body;
  const again=world.vehicleDriver(vehicle),model=mission.peds.modelOf(ped),held=world.pedVehicle(ped);
  world.setPedHealth(ped,71);mission.peds.setArmour(ped,23);
  const health=unit.seatHealth[0],armour=unit.seatArmour[0],newBodies=g.sim.world.bodies.len()-before;
  // Start the patrol's own exit task and let the patrol recall its officer after the on-foot check.
  g.policeOfficerReturn=police.crew.list;
  police.crew.list=()=>[];
  police.beginExit(unit,0);
  return {ped,again,model,expected:unit.member.model,vehicle,held,health,armour,newBodies,tracked};
 });
 expect(driver.ped).toBeGreaterThan(1);
 expect(driver).toMatchObject({again:driver.ped,model:driver.expected,held:driver.vehicle,health:71,armour:23,newBodies:0,tracked:true});
 const state=()=>page.evaluate(({ped,vehicle})=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),{world}=mission.runtime,entity=mission.peds.entity(ped);
  if(!entity)return undefined;
  const current=mission.world.scriptPedCarried(entity)?.driveScan;
  return {driver:world.vehicleDriver(vehicle),ride:world.pedVehicle(ped)??null,officer:!!entity.officer,
   sameScan:current===g.patrolDriverScan&&current?.body===entity,
   health:mission.peds.healthOf(ped),armour:mission.peds.armourOf(ped),model:mission.peds.modelOf(ped),handle:mission.peds.handleOf(entity)};
 },driver);
 await expect.poll(state,{timeout:18000}).toMatchObject({driver:-1,ride:null,officer:true,health:71,armour:23,handle:driver.ped,model:driver.model,sameScan:true});
 await page.evaluate(()=>{const g=(window as any).__game;g.police().crew.list=g.policeOfficerReturn;});
 await expect.poll(state,{timeout:22000}).toMatchObject({driver:driver.ped,ride:driver.vehicle,officer:false,health:71,armour:23,handle:driver.ped,model:driver.model,sameScan:true});
 const deleted=await page.evaluate(({ped,vehicle})=>{
  const g=(window as any).__game,mission=g.missionForProfiling(),{world}=mission.runtime;
  const car=mission.vehicles.entity(vehicle),body=mission.peds.entity(ped);
  world.deletePed(ped);
  const removed=mission.world.scriptPedCarried(body)?.driveScan===undefined;
  return {driver:world.vehicleDriver(vehicle),seated:g.police().driverSeated(car),exists:mission.peds.exists(ped),autopilot:!!car.autopilot,removed};
 },driver);
 expect(deleted).toEqual({driver:-1,seated:false,exists:false,autopilot:false,removed:true});
 expect(errors).toEqual([]);
});

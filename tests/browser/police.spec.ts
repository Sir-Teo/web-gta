import {test,expect} from '@playwright/test';

test('a close rammer slows at short range and reverses only after contact with the suspect car',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},{WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER}]=await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts','/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base)),road=await loadWorldRoadMaterials(base);
  const sim=new Simulation(),scene=new THREE.Scene();
  const position=(z:number)=>({x:0,y:2,z}),velocity=(z:number)=>({x:0,y:0,z});
  const spawn=async(modelId:number,z:number)=>new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1}),position(z),road,0);
  const car=await spawn(596,20),suspect=await spawn(492,0),fleet={cars:new Set([car,suspect]),removeTrafficCar:()=>{}} as any;
  const law=new WantedSystem();law.setLevel(2);
  const clips=new VehicleAnimationLibrary(base);await clips.load(car.animGroup);
  const police=new WorldPolice(sim,fleet,law,clips,base,()=>.99);
  car.randomSeed=128;car.lawEnforcer=true;
  const unit={car,wanted:2,member:{model:'lapd1',weapon:22,accuracy:60},seats:[true,false,false,false],seatHealth:[100,100,100,100],deadSeats:[false,false,false,false],mission:'far',pursuit:'ram',siren:false,cruise:34,
   slowTimer:0,leaving:[],entering:[],returning:new Map(),stuck:0,recoveryMode:0,lastRecovery:-Infinity,route:[],routeAt:-Infinity,seconds:0} as any;
  police.units.push(unit);
  const move=(distance:number,policeSpeed:number,suspectSpeed:number)=>{
   car.car.body.setTranslation(position(distance),true);suspect.car.body.setTranslation(position(0),true);
   car.car.body.setLinvel(velocity(policeSpeed),true);suspect.car.body.setLinvel(velocity(suspectSpeed),true);
  };
  const tick=(dt=1/60)=>{
   police.beforeStep(dt,suspect);
   if(!car.autopilot?.native)throw new Error(`Missing native pursuit controls in ${unit.mission}`);
   return car.autopilot.native;
  };
  let rhino:Awaited<ReturnType<typeof spawn>>|undefined;
  try{
   let warnings=0;
   police.onPursuitPassenger=()=>{warnings++;};
   move(20,-25,-20);tick();const boundary=unit.mission;
   move(19.99,-25,-20);const entered=tick(),close=unit.mission;
   move(8,-25,-20);tick();const aim=unit.aim;
   const closeControls=tick(),noContact=car.hasBodyContact(suspect);
   const nearCruise=unit.cruise;
   suspect.car.body.setTranslation({x:0,y:10,z:0},true);
   const raised=tick(),raisedCruise=unit.cruise;
   const atLimit=warnings;
   move(8,-25,-20.01);tick();
   const aboveLimit=warnings;
   move(2,0,0);sim.world.step();car.afterStep();
   const contact=car.hasBodyContact(suspect);
   suspect.car.body.setLinvel(velocity(-10),true);car.car.body.setLinvel(velocity(0),true);
   const fastReverse=tick(),fastDuration=unit.reverseUntil-unit.seconds;
   suspect.car.body.setLinvel(velocity(0),true);
   const slowReverse=tick(),slowDuration=unit.reverseUntil-unit.seconds;
   move(8,0,-10);sim.world.step();car.afterStep();
   const separated=!car.hasBodyContact(suspect),clearing=tick(.81);
   const reset=unit.jam.timeToStartMission===police.gameTimeMs&&unit.reverseUntil===undefined;
   const resumed=tick();
   unit.pursuit='block';
   move(8,0,0);const blocking=tick();
   move(5,0,0);tick();const onBlockBoundary=!!unit.blockStop;
   move(4.99,0,0);const finalApproach=tick(),holding=tick();
   unit.slowTimer=2500;
   move(10,0,0);police.beforeStep(1/60,suspect);
   const onStopBoundary={mission:unit.mission,stop:unit.blockStop,timer:unit.slowTimer,exits:unit.leaving.length};
   unit.slowTimer=0;
   move(11,0,0);const leaving=tick(),blockingAgain=tick();
   // The blocker aims ahead of a runner, then checks the real gap while braking.
   sim.player.position=position(0);sim.player.previous=position(-8/60);
   move(12,0,0);police.beforeStep(1/60);
   const sprint={aim:unit.aim,stop:unit.blockStop};
   move(10,0,0);police.beforeStep(1/60);
   const footHold={stop:unit.blockStop,brake:car.autopilot?.native?.handbrake,mission:unit.mission};
   move(11,0,0);police.beforeStep(1/60);
   const footRelease={stop:unit.blockStop,brake:car.autopilot?.native?.handbrake};
   sim.player.previous=position(0);
   police.startPursuit(unit);
   const selected={mission:unit.mission,pursuit:unit.pursuit,stop:unit.blockStop};
   move(4,0,0);const selectedClose=tick(),selectedMission=unit.mission;
   police.startPursuit(unit);
   move(80,0,0);const distantResume=tick(),distantMission=unit.mission;
   const [{NativeCullZones},{readCullZoneLine}]=await Promise.all(['/src/world/nativeCullZones.ts','/src/assets/ipl.ts'].map(p=>import(p)));
   const zones=new NativeCullZones();
   const cullFile=await (await fetch(new URL('files/ipl/cull.ipl',base))).text();
   zones.load(cullFile.split(/\r?\n/).map(readCullZoneLine).filter((row:unknown)=>!!row));
   const waterfront=[-2625.47,1416.23,8],elsewhere=[0,0,5];
   police.playerCloseInZone=()=>zones.camCloseInForPlayer;
   car.lawEnforcer=true;
   zones.update(2,waterfront,elsewhere,false);tick();const cameraOnly=unit.mission;
   zones.update(6,elsewhere,waterfront,false);unit.seats[1]=true;
   car.lawEnforcer=false;tick();const inactiveCloseZone={mission:unit.mission,exits:unit.leaving.length};
   car.lawEnforcer=true;
   police.beforeStep(1/60,suspect);
   const closeZone={mission:unit.mission,cruise:unit.cruise,exits:unit.leaving.map((l:{seat:number})=>l.seat),brake:car.autopilot?.brake};
   zones.update(14,elsewhere,elsewhere,false);
   rhino=await spawn(432,19.99);fleet.cars.add(rhino);
   rhino.randomSeed=10000;
   const tank={...unit,car:rhino,mission:'far',siren:false,seats:[true,false,false,false],leaving:[],entering:[],returning:new Map(),driverExitAt:undefined};
   police.units.push(tank);
   police.beforeStep(1/60);
   const tankApproach={mission:tank.mission,siren:tank.siren};
   rhino.car.body.setTranslation(position(9.99),true);
   rhino.lawEnforcer=true;
   police.beforeStep(1/60);
   const tankAtCutoff=tank.mission;
   rhino.randomSeed=10001;rhino.lawEnforcer=false;police.beforeStep(1/60);
   const inactiveTank=tank.mission;
   rhino.lawEnforcer=true;rhino.car.body.setTranslation(position(10),true);
   police.beforeStep(1/60);const tankAtExitDistance=tank.mission;
   rhino.car.body.setTranslation(position(9.99),true);police.beforeStep(1/60);
   const tankAboveCutoff={mission:tank.mission,cruise:tank.cruise};
   fleet.occupiedBike={body:suspect.body,wrecked:false};
   Object.assign(unit,{mission:'close',pursuit:'ram',seats:[true,true,false,false],leaving:[],driverExitAt:undefined,slowTimer:2490});
   move(8,0,-6);police.beforeStep(1/60);
   const movingBike={mission:unit.mission,pursuit:unit.pursuit,slowTimer:unit.slowTimer,exits:unit.leaving.length};
   unit.slowTimer=2487;
   move(8,0,0);police.beforeStep(1/60);
   const bikeAtCutoff={mission:unit.mission,slowTimer:unit.slowTimer,exits:unit.leaving.length};
   const passengerBike={...fleet.occupiedBike,riderPose:()=>undefined};
   fleet.occupiedBike=undefined;
   police.beforeStep(1/60,undefined,undefined,passengerBike);
   const stoppedBike={mission:unit.mission,exits:unit.leaving.map((l:{seat:number})=>l.seat)};
   return {atLimit,aboveLimit,sprint,footHold,footRelease,nearCruise,raised,raisedCruise,boundary,onBlockBoundary,onStopBoundary,tankAtExitDistance,close,aim,entered,closeControls,noContact,contact,fastReverse,fastDuration,slowReverse,slowDuration,separated,clearing,reset,resumed,
    blocking,finalApproach,holding,leaving,blockingAgain,selected,selectedClose,selectedMission,distantResume,distantMission,cameraOnly,inactiveCloseZone,closeZone,tankApproach,tankAtCutoff,inactiveTank,tankAboveCutoff,movingBike,bikeAtCutoff,stoppedBike};
  }finally{police.dispose();rhino?.dispose();car.dispose();suspect.dispose();sim.dispose();}
 });
 expect(result.boundary).toBe('far');
 expect(result.close).toBe('close');
 expect(result.aim).toEqual({x:0,z:0});
 expect(result.entered.gas).toBeGreaterThan(0);
 expect([result.atLimit,result.aboveLimit]).toEqual([0,1]);
 expect(result.nearCruise).toBe(27);
 expect(result.closeControls.gas).toBe(0);
 expect(result.closeControls.brake).toBeCloseTo(.15,5);
 expect(result.raisedCruise).toBe(30);
 expect(result.raised.brake).toBeCloseTo(0,5);
 expect(result.noContact).toBe(false);
 expect(result.contact).toBe(true);
 expect(result.fastReverse.gas).toBe(-.5);
 expect(result.fastDuration).toBeCloseTo(.05,5);
 expect(result.slowReverse.gas).toBe(-.5);
 expect(result.slowDuration).toBeCloseTo(.8,5);
 expect(result.separated).toBe(true);
 expect(result.clearing.gas).toBe(-.5);
 expect(result.reset).toBe(true);
 expect(result.resumed.gas).toBeGreaterThan(0);
 expect(result.blocking.handbrake).toBe(false);
 expect(result.onBlockBoundary).toBe(false);
 expect(result.onStopBoundary).toEqual({mission:'close',stop:true,timer:2513,exits:0});
 expect(result.finalApproach.handbrake).toBe(false);
 expect(result.holding).toMatchObject({gas:0,brake:1,handbrake:true});
 expect(result.leaving.handbrake).toBe(true);
 expect(result.blockingAgain.handbrake).toBe(false);
 expect(result.sprint).toMatchObject({aim:{x:0,z:7.8},stop:true});
 expect(result.footHold).toEqual({stop:true,brake:true,mission:'close'});
 expect(result.footRelease).toEqual({stop:false,brake:true});
 expect(result.selected).toEqual({mission:'far',pursuit:'ram',stop:false});
 expect(result.selectedMission).toBe('close');
 expect(result.selectedClose.handbrake).toBe(false);
 expect(result.selectedClose.gas).toBeGreaterThan(0);
 expect(result.distantMission).toBe('far');
 expect(result.distantResume.handbrake).toBe(false);
 expect(result.distantResume.gas).toBeGreaterThan(0);
 expect(result.cameraOnly).toBe('far');
 expect(result.inactiveCloseZone).toEqual({mission:'far',exits:0});
 expect(result.closeZone).toEqual({mission:'stopped',cruise:0,exits:[0,1],brake:1});
 expect(result.tankApproach).toEqual({mission:'close',siren:false});
 expect(result.tankAtCutoff).toBe('close');
 expect(result.inactiveTank).toBe('close');
 expect(result.tankAtExitDistance).toBe('close');
 expect(result.tankAboveCutoff).toEqual({mission:'stopped',cruise:0});
 expect(result.movingBike).toEqual({mission:'close',pursuit:'block',slowTimer:0,exits:0});
 expect(result.bikeAtCutoff).toEqual({mission:'close',slowTimer:2500,exits:0});
 expect(result.stoppedBike).toEqual({mission:'stopped',exits:[1]});
});

test('a native cop car chases the player, switches to close pursuit, stops within 10 units and its crew climbs out',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},{WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER}]=await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts','/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base)),road=await loadWorldRoadMaterials(base);
  const sim=new Simulation(),scene=new THREE.Scene();sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(0,-.5,0));sim.world.step();
  sim.respawn={x:0,y:0,z:0};sim.resetPlayer();
  const assets=await loadFixedWorldCar(catalog,{modelId:596,primaryColor:-1,secondaryColor:-1}),car=new WorldCar(sim,scene,assets,{x:0,y:1.2,z:80},road,0);
  const cars=new Set([car]),fleet={cars,bikes:new Set(),planes:new Set(),removeTrafficCar:()=>{},spawnTrafficCar:async()=>undefined} as any;
  const law=new WantedSystem();law.setLevel(2);
  const clips=new VehicleAnimationLibrary(base);await clips.load(car.animGroup);
  const police=new WorldPolice(sim,fleet,law,clips,base);const officers:any[]=[];police.spawnOfficer=(model:string,weapon:number,position:any)=>officers.push({model,weapon,position});
  const unit={car,wanted:2,member:{model:'lapd1',weapon:22},seats:[true,true,false,false],mission:'far' as const,siren:false,cruise:34,slowTimer:0,leaving:[],entering:[],returning:new Map(),stuck:0,recoveryMode:0,lastRecovery:-Infinity,route:[],routeAt:-Infinity,seconds:0,seatHealth:[100,100,100,100],deadSeats:[false,false,false,false]};
  police.units.push(unit);car.lawEnforcer=true;
  const point=car.body.translation(),withCrew=police.presence(point,18),fromPassenger=police.presence(point,18,car);
  unit.seatHealth[1]=0;
  const withCasualty=police.presence(point,18);
  unit.seatHealth[1]=100;
  car.autopilot={throttle:0,brake:0,steering:0,handbrake:false};car.activeRadius=250;
  const log:any[]=[];let closeAt:number|undefined,stoppedAt:number|undefined;
  for(let i=0;i<60*30;i++){
   police.beforeStep(1/60);car.beforeStep(1/60,{x:0,y:0},false);sim.world.step();car.afterStep(1/60);law.tick(1/60,true);
   const u=police.units[0],p=car.car.body.translation(),d=Math.hypot(p.x,p.z);
   if(u.mission==='close'&&closeAt===undefined)closeAt=i/60;if(u.mission==='stopped'&&stoppedAt===undefined)stoppedAt=i/60;
   if(i%60===0)log.push({t:i/60,mission:u.mission,d:+d.toFixed(1),speed:+Math.hypot(car.car.body.linvel().x,car.car.body.linvel().z).toFixed(1),crew:u.seats.filter(Boolean).length,leaving:u.leaving.length});
   if(officers.length===2)break;
  }
  const presence=police.presence({x:0,y:1,z:0},18),u=police.units[0];
  return {log,closeAt,stoppedAt,officers,presence,withCrew,fromPassenger,withCasualty,siren:u.siren,finalDistance:Math.hypot(car.car.body.translation().x,car.car.body.translation().z),door:car.doors[2].ratio};
 });
 console.log(JSON.stringify(result));
 expect(result.closeAt).toBeDefined();expect(result.stoppedAt).toBeDefined();expect(result.finalDistance).toBeLessThanOrEqual(12);
 expect(result.officers.map((o:any)=>o.model)).toEqual(['lapd1','lapd1']);expect(result.presence).toBe(0);expect(errors).toEqual([]);
 expect([result.withCrew,result.fromPassenger,result.withCasualty]).toEqual([3,2,2]);
});

test('cops who climbed out run back to their car and drive off when the suspect escapes in another vehicle',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},{WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER}]=await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts','/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base)),road=await loadWorldRoadMaterials(base);
  const sim=new Simulation(),scene=new THREE.Scene();sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(0,-.5,0));sim.world.step();
  sim.respawn={x:0,y:0,z:0};sim.resetPlayer();
  const car=new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId:596,primaryColor:-1,secondaryColor:-1}),{x:0,y:1.2,z:12},road,0);
  const getaway=new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId:492,primaryColor:-1,secondaryColor:-1}),{x:40,y:1.2,z:-40},road,0);
  const fleet={cars:new Set([car,getaway]),bikes:new Set(),planes:new Set(),removeTrafficCar:()=>{},spawnTrafficCar:async()=>undefined} as any;
  const law=new WantedSystem();law.setLevel(2);
  const clips=new VehicleAnimationLibrary(base);await clips.load(car.animGroup);
  const police=new WorldPolice(sim,fleet,law,clips,base);
  // Stand-in street crew: each officer stands where it climbed out and runs (3.8) or walks (1.2) toward any door point it is sent to.
  let nextId=0;const officers:any[]=[],events:string[]=[];
  police.spawnOfficer=(_model:string,_weapon:number,position:any,_heading:number,crew:any)=>{officers.push({id:nextId++,seat:crew.seat,unit:crew.unit,position:{...position},down:false,pursuing:true});events.push(`out:${crew.seat}`);};
  police.crew={list:(unit:object)=>officers.filter(o=>o.unit===unit),goTo:(id:number,point?:any,walk?:boolean)=>{const o=officers.find(o=>o.id===id);if(o)o.goal=point&&{...point,walk};},board:(id:number)=>{const i=officers.findIndex(o=>o.id===id);if(i<0)return false;events.push(`in:${officers[i].seat}`);officers.splice(i,1);return true;}};
  police.units.push({car,wanted:2,member:{model:'lapd1',weapon:22},seats:[true,true,false,false],mission:'far',siren:false,cruise:34,slowTimer:0,leaving:[],entering:[],returning:new Map(),stuck:0,recoveryMode:0,lastRecovery:-Infinity,route:[],routeAt:-Infinity,seconds:0,seatHealth:[100,100,100,100],deadSeats:[false,false,false,false]});
  car.lawEnforcer=true;car.autopilot={throttle:0,brake:0,steering:0,handbrake:false};car.activeRadius=250;getaway.activeRadius=250;
  const u=police.units[0],phases=new Set<string>(),step=(playerCar?:any)=>{
   police.beforeStep(1/60,playerCar);for(const c of fleet.cars)c.beforeStep(1/60,{x:0,y:0},false);sim.world.step();for(const c of fleet.cars)c.afterStep(1/60);law.tick(1/60,true);
   for(const o of officers)if(o.goal){const dx=o.goal.x-o.position.x,dz=o.goal.z-o.position.z,d=Math.hypot(dx,dz),m=Math.min(d,(o.goal.walk?1.2:3.8)/60);if(d>0){o.position.x+=dx/d*m;o.position.z+=dz/d*m;}}
   for(const e of u.entering)phases.add(`${e.seat}:${e.phase}`);
  };
  // On foot beside the car: the crew climbs out.
  for(let i=0;i<60*20&&officers.length<2;i++)step();
  const out={officers:officers.length,seats:[...u.seats],driverOut:car.driverOut,lawEnforcer:car.lawEnforcer};
  const parkedAt=car.car.body.translation();
  getaway.car.body.setTranslation({x:parkedAt.x+25,y:1.2,z:parkedAt.z},true);
  let alarmDivertedCrew=false;
  for(let i=0;i<60*4;i++){
   getaway.alarm=10000;
   step();
   if(officers.some(o=>o.goal))alarmDivertedCrew=true;
  }
  getaway.alarm=0;
  // Sitting still in a car right next to them, the suspect is not escaping.
  sim.player.position={...getaway.car.body.translation()};getaway.car.body.setTranslation({x:car.car.body.translation().x+6,y:1.2,z:car.car.body.translation().z},true);
  for(let i=0;i<60;i++)step(getaway);
  const parked={returning:u.returning.size,officers:officers.length};
  // Driving away at 12 m/s.
  const driver=officers.find(o=>o.seat===0),partner=officers.find(o=>o.seat===1);
  for(let i=0;i<30&&!u.returning.size;i++){getaway.car.body.setLinvel({x:12,y:0,z:0},true);step(getaway);}
  const firstReturn={driver:u.returning.get(driver.id)?.seat??null,partner:u.returning.get(partner.id)?.seat??null};
  getaway.body.setLinvel({x:12,y:0,z:0},true);step(getaway);
  const partnerWasApproaching=!!partner.goal;
  const health=sim.player.health;
  sim.player.health=0;
  for(let i=0;i<3;i++){getaway.body.setLinvel({x:12,y:0,z:0},true);step(getaway);}
  const cancelledForDeadSuspect=partnerWasApproaching&&!partner.goal&&u.returning.size===0;
  sim.player.health=health;
  for(let i=0;i<30&&!u.returning.size;i++){getaway.body.setLinvel({x:12,y:0,z:0},true);step(getaway);}
  driver.pursuing=false;
  let doorOpened=0,boardingFrames=0,missingWitnesses=0;
  for(let i=0;i<60*12&&(officers.length||u.entering.length);i++){
   getaway.car.body.setLinvel({x:12,y:0,z:0},true);step(getaway);doorOpened=Math.max(doorOpened,car.doors[2].ratio);
   if(u.entering.length){
    boardingFrames++;
    const inOrAtCar=police.presence(car.body.translation(),20,car);
    if(inOrAtCar+officers.length!==2)missingWitnesses++;
    if(!u.seats.some(Boolean)&&car.lawEnforcer)throw new Error('The cruiser became active before either cop returned');
   }
  }
  for(let i=0;i<30;i++)step(getaway);
  const returned={out,parked,events,phases:[...phases],seats:[...u.seats],mission:u.mission,driverOut:car.driverOut,lawEnforcer:car.lawEnforcer,autopilot:!!car.autopilot,doorOpened,doorClosed:car.doors[2].ratio,snapshot:police.snapshot().units[0]};
  const driverPosition=car.worldPoint(car.seatPose('driver').local);
  u.mission='stopped';u.driverExitAt=u.seconds+3;
  getaway.body.setTranslation({...driverPosition,x:driverPosition.x+6},true);
  getaway.body.setLinvel({x:0,y:0,z:0},true);
  police.beforeStep(1/60,getaway);
  const waitsForStillCar=u.driverExitAt!==undefined;
  getaway.body.setLinvel({x:0,y:8,z:0},true);
  police.beforeStep(1/60,getaway);
  const resumesForVerticalMotion=u.driverExitAt===undefined&&u.firstStop===false;
  u.mission='stopped';u.driverExitAt=u.seconds+3;
  getaway.body.setTranslation({...driverPosition,y:driverPosition.y+11},true);
  getaway.body.setLinvel({x:0,y:0,z:0},true);
  police.beforeStep(1/60,getaway);
  const resumesBeyondVerticalRange=u.driverExitAt===undefined;
  fleet.cars.delete(car);car.dispose();
  const unitsBeforePoliceTick=police.snapshot().units.length;
  const enforcer=new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId:427,primaryColor:-1,secondaryColor:-1}),{x:0,y:1.2,z:12},road,0);
  fleet.cars.add(enforcer);
  const swat={...u,car:enforcer,wanted:4,member:{model:'swat',weapon:28,accuracy:68},mission:'stopped',seats:[false,false,false,false],leaving:[],entering:[],returning:new Map()} as typeof u;
  police.units.push(swat);
  officers.push({id:nextId++,seat:0,unit:swat,position:{x:1,y:1.2,z:12},down:false});
  getaway.car.body.setLinvel({x:12,y:0,z:0},true);
  step(getaway);
  const swatReturning=swat.returning.size;
  police.dispose();enforcer.dispose();getaway.dispose();sim.dispose();
  return {...returned,alarmDivertedCrew,unitsBeforePoliceTick,swatReturning,boardingFrames,missingWitnesses,firstReturn,
   waitsForStillCar,resumesForVerticalMotion,resumesBeyondVerticalRange,cancelledForDeadSuspect};
 });
 console.log(JSON.stringify(result));
 expect(result.out).toEqual({officers:2,seats:[false,false,false,false],driverOut:true,lawEnforcer:false});
 expect(result.alarmDivertedCrew).toBe(false);
 expect(result.swatReturning).toBe(0);
 expect(result.parked).toEqual({returning:0,officers:2});
 expect(result.firstReturn).toEqual({driver:null,partner:0});
 expect(result.cancelledForDeadSuspect).toBe(true);
 expect(result.waitsForStillCar).toBe(true);
 expect(result.resumesForVerticalMotion).toBe(true);
 expect(result.resumesBeyondVerticalRange).toBe(true);
 // The partner takes the wheel through the door the driver left open; the car resumes the chase at once.
 expect(result.events.slice(0,2).sort()).toEqual(['out:0','out:1']);expect(result.events).toContain('in:0');
 expect(result.phases).toEqual(expect.arrayContaining(['0:align','0:getIn','0:closeInside']));
 expect(result.boardingFrames).toBeGreaterThan(0);
 expect(result.missingWitnesses).toBe(0);
 expect(result.seats[0]).toBe(true);expect(result.driverOut).toBe(false);expect(result.autopilot).toBe(true);expect(['far','close']).toContain(result.mission);
 expect(result.lawEnforcer).toBe(true);
 expect(result.doorOpened).toBeGreaterThan(.9);expect(result.doorClosed).toBe(0);
 expect(result.snapshot?.crew).toBeGreaterThan(0);
 expect(result.unitsBeforePoliceTick).toBe(0);expect(errors).toEqual([]);
});

test('a chasing cop car goes back to cruising when the police back off, though the wanted level stays',async({page})=>{
 test.setTimeout(180000);await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},{WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER}]=await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts','/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base)),road=await loadWorldRoadMaterials(base);
  const sim=new Simulation(),scene=new THREE.Scene();sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(0,-.5,0));sim.world.step();
  sim.respawn={x:0,y:0,z:0};sim.resetPlayer();
  const assets=await loadFixedWorldCar(catalog,{modelId:596,primaryColor:-1,secondaryColor:-1}),car=new WorldCar(sim,scene,assets,{x:0,y:1.2,z:80},road,0);
  const cars=new Set([car]),fleet={cars,removeTrafficCar:()=>{},spawnTrafficCar:async()=>undefined} as any;
  const law=new WantedSystem();law.setLevel(2);
  const clips=new VehicleAnimationLibrary(base);await clips.load(car.animGroup);
  const police=new WorldPolice(sim,fleet,law,clips,base);const officers:any[]=[];police.spawnOfficer=(model:string,weapon:number,position:any)=>officers.push({model,weapon,position});
  police.units.push({car,wanted:2,member:{model:'lapd1',weapon:22},seats:[true,true,false,false],mission:'far',siren:false,cruise:34,slowTimer:0,leaving:[],entering:[],returning:new Map(),stuck:0,recoveryMode:0,lastRecovery:-Infinity,route:[],routeAt:-Infinity,seconds:0,seatHealth:[100,100,100,100],deadSeats:[false,false,false,false]});
  for(let i=0;i<30;i++){police.beforeStep(1/60);car.beforeStep(1/60,{x:0,y:0},false);sim.world.step();car.afterStep(1/60);}
  const chasing=police.units[0].mission;
  car.lawEnforcer=true;
  const step=(now:number,swimming:boolean)=>{
   sim.player.swimming=swimming;
   police.beforeStep(1/60,undefined,now);
   return car.autopilot?.native;
  };
  const shore=[step(550,true),step(950,true),step(1600,false),step(1950,false),step(1951,false)];
  const resumed=step(1968,false);
  law.native.policeBackOff=true;police.beforeStep(1/60);
  const backedOff={mission:police.units[0].mission,level:law.level};
  law.native.policeBackOff=false;police.noPoliceZone=()=>true;police.beforeStep(1/60);
  return {chasing,shore,resumed,backedOff,noPolice:police.units[0].mission,brake:car.autopilot?.brake};
 });
 expect(result.chasing).not.toBe('cruise');
 const wait={gas:0,steerAngle:0,brake:.2,handbrake:false};
 expect(result.shore).toEqual(Array(5).fill(wait));
 expect(result.resumed).toBeDefined();
 expect(result.resumed).not.toEqual(wait);
 expect(result.backedOff).toEqual({mission:'cruise',level:2});
 expect(result.noPolice).toBe('cruise');expect(result.brake).toBe(1);
});

test('a cruising patrol breaks a head-on standoff once the blocking car carries no player',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},
   {WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER},{trafficLinks,travelLink},{lanePoint}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts',
   '/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts',
   '/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts','/src/simulation/trafficRoute.ts','/src/vehicle/nativeCarCtrl.ts'
  ].map(path=>import(path)));
  await RAPIER.init();
  const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const road=await loadWorldRoadMaterials(base),sim=new Simulation(),scene=new THREE.Scene();
  const nodes=[0,40,80,120].map((y,node)=>({address:{area:0,node},position:[0,y,0],kind:'vehicle',baseLink:node,linkCount:node<3?1:0}));
  const navigation=nodes.slice(1).map((node,i)=>({position:[0,(nodes[i].position[1]+node.position[1])/2],attachedTo:node.address,
   direction:[0,1],width:5,sameLanes:1,oppositeLanes:1,trafficLightDirection:false,trafficLightState:0,bridgeLights:false,flags:0}));
  const addresses=navigation.map((_,node)=>({area:0,node}));
  const areas=new Map([[0,{nodes,navigation,links:nodes.slice(1).map(node=>node.address),navigationLinks:addresses}]]);
  const [link]=trafficLinks(areas,nodes[0],true),[next]=trafficLinks(areas,nodes[1],true);
  const lane=lanePoint(travelLink(link),0),at={x:lane.x,y:1,z:-lane.y+6};
  const spawn=async(modelId:number)=>new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1}),at,road,0);
  const car=await spawn(596),blocker=await spawn(492);
  const noseSeparation=car.nativeBody.boundsMax.y+blocker.nativeBody.boundsMax.y+.2;
  blocker.car.body.setTranslation({...at,z:at.z-noseSeparation},true);
  blocker.car.body.setRotation({x:0,y:1,z:0,w:0},true);
  const police=new WorldPolice(sim,{cars:new Set([car,blocker]),bikes:new Set()},new WantedSystem(),new VehicleAnimationLibrary(base),base);
  police.paths={areas};
  car.randomSeed=0;
  const unit={car,member:{model:'lapd1',weapon:22},seats:[true,false,false,false],seatHealth:[100,100,100,100],
   deadSeats:[false,false,false,false],mission:'cruise',avoidTraffic:false,cruise:12,slowTimer:0,leaving:[],entering:[],returning:new Map(),
   link,cruiseNext:next,lane:0,nextLane:0,laneCountdown:2,speedCode:-1,speedMult:.5,stuck:0,recoveryMode:0,route:[],routeAt:-Infinity,seconds:0};
  police.units.push(unit);
  const tick=(now:number)=>{
   police.beforeStep(.02,undefined,now);
   return {avoids:!!unit.avoidTraffic,gas:car.autopilot?.native?.gas,blocking:car.obstructingEntity===blocker};
  };
  try{
   blocker.playerPassengerSeat=1;
   const initial=tick(1000),exactly15s=tick(16000),withPlayer=tick(16001);
   blocker.playerPassengerSeat=0;
   const proceeds=tick(16002),nextFrame=tick(16022);
   car.body.setTranslation({...at,z:-lane.y},true);
   tick(16042);
   const longLink={node:unit.link.to.address.node,countdown:unit.laneCountdown};
   return {initial,exactly15s,withPlayer,proceeds,nextFrame,longLink};
  }finally{blocker.dispose();car.dispose();sim.dispose();}
 });
 const stopped={avoids:false,gas:0,blocking:true};
 expect(result.initial).toEqual(stopped);
 expect(result.exactly15s).toEqual(stopped);
 expect(result.withPlayer).toEqual(stopped);
 // The 20% floor averages with the uncapped limit because the scan has selected AVOID_CARS.
 expect(result.proceeds).toEqual({avoids:true,gas:expect.closeTo(12*.5*.6*.25),blocking:true});
 expect(result.nextFrame).toEqual({avoids:true,gas:1,blocking:false});
 expect(result.longLink).toEqual({node:2,countdown:1});
});

test('a desert patrol rejects the long detour and waits for a valid road before resuming pursuit',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},{WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER},{worldPaths},{trafficLinks},{WEATHER_REGION}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts',
   '/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts',
   '/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts','/src/assets/worldPaths.ts','/src/simulation/trafficRoute.ts','/src/world/weatherRegion.ts',
  ].map(p=>import(p)));
  await RAPIER.init();
  const base=new URL('/play/world/',location.href).href,archive=await openStaticWorld(base),paths=worldPaths(archive);
  await paths.loadAround(625,-2485);
  const catalog=await openStaticWorldVehicles(archive),road=await loadWorldRoadMaterials(base);
  const assets=await loadFixedWorldCar(catalog,{modelId:596,primaryColor:-1,secondaryColor:-1});
  const sim=new Simulation(),car=new WorldCar(sim,new THREE.Scene(),assets,{x:625.125,y:30.25,z:-2485.5},road,0);
  const law=new WantedSystem();law.setLevel(2);
  const police=new WorldPolice(sim,{cars:new Set([car]),removeTrafficCar:()=>{}},law,new VehicleAnimationLibrary(base),base,()=>.99);
  const link=trafficLinks(paths.areas,paths.areas.get(60).nodes[112],true).find((l:any)=>l.to.address.node===113);
  const unit:any={car,wanted:2,member:{model:'lapd1',weapon:22},seats:[true,false,false,false],mission:'far',pursuit:'block',siren:false,cruise:34,
   slowTimer:0,leaving:[],entering:[],returning:new Map(),route:[],routeAt:-Infinity,seconds:0,link,seatHealth:[100,100,100,100],deadSeats:[false,false,false,false]};
  car.lawEnforcer=true;police.units.push(unit);police.paths=paths;
  let region=WEATHER_REGION.desert;
  police.weatherRegion=()=>region;
  const tick=(x:number)=>{
   sim.player.previous=sim.player.position={x,y:30.05,z:-2451.375};
   police.beforeStep(1/60);
   return {mission:unit.mission,siren:unit.siren,aim:unit.aim,route:unit.route.length,from:unit.link?.from.address.node,to:unit.link?.to.address.node,horn:car.horn.counter};
  };
  try{
   const shortcut=tick(640.75);
   // Put the chase across a missing path area. A failed coordinate join
   // preserves the close mission, siren and horn. Restore the same roads.
   unit.siren=true;car.horn.counter=12;
   police.paths={areas:new Map(),hasArea:()=>false,loadAround:async()=>{}};
   const waiting=tick(680);
   police.paths=paths;region=WEATHER_REGION.la;
   const joined=tick(680);
   return {shortcut,waiting,joined};
  }finally{police.dispose();car.dispose();sim.dispose();}
 });
 expect(result.shortcut).toMatchObject({mission:'close',siren:false,route:0,aim:{x:640.8,z:-2451.4}});
 expect(result.waiting).toMatchObject({mission:'close',siren:true,horn:12,route:0});
 expect(result.joined).toMatchObject({mission:'far',siren:false,horn:0});
 expect(result.joined.route).toBeGreaterThan(0);
});

test('traffic patrol and scripted rammer agree on overtakes, velocity boosts and oncoming turns',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},{WorldCar},{Simulation},{WantedSystem},{WorldPolice},{VehicleAnimationLibrary},{THREE,RAPIER}]=await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts','/src/simulation/Simulation.ts','/src/simulation/WantedSystem.ts','/src/simulation/WorldPolice.ts','/src/assets/vehicleAnimations.ts','/tests/fixtures/native-render-dependencies.ts'].map(p=>import(p)));
  await RAPIER.init();const base=new URL('/play/world/',location.href).href,catalog=await openStaticWorldVehicles(await openStaticWorld(base)),road=await loadWorldRoadMaterials(base);
  const sim=new Simulation(),scene=new THREE.Scene();
  const position=(z:number)=>({x:0,y:2,z}),velocity=(z:number)=>({x:0,y:0,z});
  const spawn=async(modelId:number,z:number)=>new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId,primaryColor:-1,secondaryColor:-1}),position(z),road,0);
  const car=await spawn(596,20),suspect=await spawn(492,0),fleet={cars:new Set([car,suspect]),removeTrafficCar:()=>{}} as any;
  const law=new WantedSystem();law.setLevel(2);
  const clips=new VehicleAnimationLibrary(base);await clips.load(car.animGroup);
  const police=new WorldPolice(sim,fleet,law,clips,base,()=>.99);
  car.randomSeed=128;car.lawEnforcer=true;
  const unit={car,wanted:2,member:{model:'lapd1',weapon:22,accuracy:60},seats:[true,false,false,false],seatHealth:[100,100,100,100],deadSeats:[false,false,false,false],mission:'far',pursuit:'ram',siren:false,cruise:34,
   slowTimer:0,leaving:[],entering:[],returning:new Map(),stuck:0,recoveryMode:0,lastRecovery:-Infinity,route:[],routeAt:-Infinity,seconds:0} as any;
  police.units.push(unit);
  const move=(distance:number,policeSpeed:number,suspectSpeed:number)=>{
   car.car.body.setTranslation(position(distance),true);suspect.car.body.setTranslation(position(0),true);
   car.car.body.setLinvel(velocity(policeSpeed),true);suspect.car.body.setLinvel(velocity(suspectSpeed),true);
  };
  const path='/src/simulation/ScriptCarMissions.ts',{ScriptCarMissions}=await import(/* @vite-ignore */path);
  const check=(script:boolean)=>{
   const missions=new ScriptCarMissions(()=>undefined);
   missions.player=()=>({vehicle:suspect,position:suspect.body.translation(),velocity:suspect.body.linvel()});
   const tick=(dt:number)=>{
    if(script)missions.step(dt);else police.beforeStep(dt,suspect);
    const active=script?missions.inTempAction(car):!!unit.maneuver;
    return {active,...car.autopilot?.native,speed:-car.body.linvel().z};
   };
   move(-14,-15,-25);
   if(script)missions.carMission(car,{mission:3,cruise:25,style:2});
   const waiting=tick(.02);
   move(8,-15,-15);
   const clear=tick(.26),resume=tick(.02);
   move(-14,-15,-40);
   const boost=tick(.02);
   suspect.body.setTranslation({x:3,y:2,z:0},true);
   const redirect=tick(.02);
   move(8,-15,-15);
   const end=tick(.26);
   move(18,-26,16);
   suspect.body.setRotation({x:0,y:1,z:0,w:0},true);
   suspect.body.setTranslation({x:-1,y:2,z:0},true);
   const turn=tick(.02);
   suspect.body.setRotation({x:0,y:0,z:0,w:1},true);
   move(8,-15,-15);
   const held=tick(1.99),release=tick(.02),after=tick(.02);
   car.body.setRotation({x:1,y:0,z:0,w:0},true);
   const rollover=tick(.02);
   tick(1.2);
   car.body.setRotation({x:0,y:0,z:0,w:1},true);
   const upright=tick(.99),done=tick(.02),driving=tick(.02);
   return {waiting,clear,resume,boost,redirect,end,turn,held,release,after,rollover,upright,done,driving};
  };
  try{return [check(false),check(true)];}
  finally{police.dispose();car.dispose();suspect.dispose();sim.dispose();}
 });
 for(const s of result){
  expect(s.waiting).toMatchObject({active:true,brake:.2,gas:0,handbrake:false});
  expect(s.clear).toMatchObject({active:false,brake:.2,gas:0});
  expect(s.resume.gas).toBeGreaterThan(0);
  expect(s.boost).toMatchObject({active:true,gas:1,brake:0,steerAngle:0});
  expect(s.boost.speed).toBeCloseTo(15.6,5);
  expect(s.redirect.steerAngle).toBeCloseTo(-Math.atan(3/82),6);
  expect(s.redirect.speed).toBeCloseTo(16.2,5);
  expect(s.end.active).toBe(false);
  for(const frame of [s.turn,s.held,s.release])expect(frame).toMatchObject({handbrake:true,gas:0,brake:0,steerAngle:1});
  expect([s.turn.active,s.held.active,s.release.active]).toEqual([true,true,false]);
  expect(s.after.handbrake).toBe(false);
  for(const frame of [s.rollover,s.upright,s.done])expect(frame).toMatchObject({brake:.2,gas:0,handbrake:false});
  expect([s.rollover.active,s.upright.active,s.done.active]).toEqual([true,true,false]);
  expect(s.driving.gas).toBeGreaterThan(0);
 }
});

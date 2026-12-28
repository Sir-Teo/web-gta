import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {stageTraffic} from './ambientDriver';

test('03A2 keeps nearby traffic on rails collidable until another car touches its hull',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await stageTraffic(page,400);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,traffic=g.traffic();
  const car=g.scanVehicle,id=m.vehicles.handleFor(car,car.modelId),driver=w.vehicleDriver(id);
  const blocker=m.vehicles.create(400,{x:2503,y:-1673,z:-100},0);
  await m.vehicles.whenSettled(blocker);
  const other=m.vehicles.entity(blocker);
  const advance=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
  };
  const d=traffic.drivers.find((v:any)=>v.car===car);
  // stageTraffic moved the driver off their original road. Drop a
  // pending parking approach there, which otherwise owns the controls.
  if(d.parking)traffic.cancelParking(d);
  const sample=()=>{
   const p=car.body.translation(),q=g.sim.worldFocus;
   return {status:car.scriptStatus,rails:traffic.isOnRails(car),enabled:car.body.isEnabled(),
    near:Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<car.activeRadius,loaded:g.sim.collisionLoaded(p.x,p.z),
    driver:w.vehicleDriver(id),ambient:car.trafficOrigin&&!car.missionCar&&!m.vehicles.scriptOwned(id)};
  };
  // Keep the existing ambient driver at rest on the rails. The contact
  // must be sufficient to switch controllers without a speed threshold.
  m.world.setScriptVehicleFrozen(car,false);
  w.setVehicleStatus(id,2);
  d.temp={action:'wait',from:'node',until:traffic.simulationMs+10000};
  const timeout=g.gameTimeMs()+3000;
  while(!traffic.isOnRails(car)){
   if(g.gameTimeMs()>timeout)throw Error('Waiting for traffic rail startup '+JSON.stringify({
    ...sample(),origin:car.trafficOrigin,auto:!!car.autopilot,parking:d.parking?.phase,held:car.holdForEntry,
    gone:d.gone,dead:d.dead,frozen:car.frozen,temp:d.temp?.action}));
   await advance(30);
  }
  await advance(100);
  const before=sample(),old=car.afterStep;
  let hit:ReturnType<typeof sample>|undefined;
  car.afterStep=function(...args:any[]){
   const value=old.apply(this,args);
   if(!hit&&this.hasBodyContact(other))hit=sample();
   return value;
  };
  try{
   // Put the second Landstalker alongside with a shallow overlap.
   const p=car.body.translation();
   other.body.setRotation(car.body.rotation(),true);
   other.body.setTranslation({...p,x:p.x+1.65},true);
   other.body.setLinvel({x:0,y:0,z:0},true);
   other.body.setAngvel({x:0,y:0,z:0},true);
   await advance(350);
   return {driver,before,hit,after:sample(),faults:g.state().subsystemFaults};
  }finally{car.afterStep=old;}
 });
 console.log('Near SIMPLE traffic',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.driver).toBeGreaterThan(1);
 const shared={driver:result.driver,near:true,loaded:true,enabled:true,ambient:true};
 expect(result.before).toMatchObject({...shared,status:2,rails:true});
 expect(result.hit).toMatchObject({...shared,status:3,rails:false});
 expect(result.after).toMatchObject({...shared,status:3,rails:false});
});

test('03A2 switches a moving ambient car from rails to real physics and back with its driver',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.traffic()?.paths);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,traffic=g.traffic();
  const frame=()=>new Promise(requestAnimationFrame);
  const advance=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<until)await frame();
  };
  // A smaller simulation radius puts the road on rails inside the
  // loaded map. Leave traffic generation, speed and route untouched.
  traffic.physicsRadius=32;
  for(const car of g.fleet().cars)if(car.trafficOrigin)car.activeRadius=32;
  const distance=(a:any,b:any)=>Math.hypot(a.x-b.x,a.z-b.z);
  const limit=g.gameTimeMs()+40000;
  let d;
  while(!d){
   if(g.gameTimeMs()>limit)throw Error('No moving ambient driver on a streamed road');
   await frame();
   d=traffic.drivers.find(({car,rails,next,parking}:any)=>{
    if(!rails||!next||parking||!car.autopilot||car.disposed||car.missionCar||car.driverOut||car.driverDead||car.occupied)return false;
    const body=car.car.body,p=body.translation(),v=body.linvel();
    return !body.isEnabled()&&distance(p,g.sim.worldFocus)>car.activeRadius+12&&
     g.sim.collisionLoaded(p.x,p.z)&&Math.hypot(v.x,v.z)>3;
   });
  }
  const car=d.car,body=car.car.body,id=m.vehicles.handleFor(car,car.modelId),driver=w.vehicleDriver(id);
  const sample=()=>{
   const p=body.translation();
   return {rails:traffic.isOnRails(car),status:car.scriptStatus,enabled:body.isEnabled(),
    outside:distance(p,g.sim.worldFocus)>car.activeRadius,loaded:g.sim.collisionLoaded(p.x,p.z),
    position:{x:p.x,z:p.z},velocity:{...body.linvel()},driver:w.vehicleDriver(id),
    same:traffic.drivers.includes(d)&&m.vehicles.entity(id)===car,ambient:!car.missionCar&&!m.vehicles.scriptOwned(id)};
  };
  // Seed a pending node wait just before the opcode. Check synchronously,
  // before ordinary traffic movement can age or replace the temporary action.
  const now=traffic.simulationMs>>>0;
  d.temp={action:'wait',from:'node',until:now+10000};
  const before=sample();
  w.setVehicleStatus(id,3);
  const immediate={...sample(),temp:d.temp?.action??null,switched:d.timeSwitchedToRealPhysics,start:d.timeToStartMission};
  await advance(300);
  const physical=sample();
  w.setVehicleStatus(id,2);
  await advance(100);
  const simple=sample();
  await advance(200);
  const rolling=sample();
  // A second departure from SIMPLE can also relinquish control.
  // Even outside the ordinary radius, a live driver must not advance
  // the road curve while the script has set STATUS_ABANDONED.
  w.setVehicleStatus(id,4);
  await advance(100);
  const parked={...sample(),gas:car.gasPedal,handbrake:car.audio.handbrake};
  return {driver,now,before,immediate,physical,simple,rolling,parked,physicalTravel:distance(before.position,physical.position),
   railTravel:distance(simple.position,rolling.position),faults:g.state().subsystemFaults};
 });
 console.log('Traffic status',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 expect(result.driver).toBeGreaterThan(1);
 for(const state of [result.before,result.immediate,result.physical,result.simple,result.rolling]){
  expect(state).toMatchObject({driver:result.driver,same:true,ambient:true,outside:true,loaded:true});
 }
 expect(result.before).toMatchObject({rails:true,status:2,enabled:false});
 expect(result.immediate).toMatchObject({rails:false,status:3,velocity:result.before.velocity,position:result.before.position,
  temp:null,switched:result.now,start:(result.now+2000)>>>0});
 expect(result.physical).toMatchObject({rails:false,status:3,enabled:true});
 expect(result.physicalTravel).toBeGreaterThan(.1);
 for(const state of [result.simple,result.rolling])expect(state).toMatchObject({rails:true,status:2,enabled:false});
 expect(result.railTravel).toBeGreaterThan(.1);
 expect(result.parked).toMatchObject({driver:result.driver,rails:false,enabled:true,status:4,gas:0,handbrake:false});
});

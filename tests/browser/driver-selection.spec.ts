import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.beforeEach(()=>test.setTimeout(90000));

async function street(page:Page,model=400,alternative=400){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(({model,alternative})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const make=(id:number,x:number)=>m.vehicles.create(id,{x,y:-1732.25,z:-100},0);
  return {ped:m.peds.create(4,18,{x:2485,y:-1732.25,z:g.sim.player.position.y}),near:make(model,2481),far:make(alternative,2474)};
 },{model,alternative});
 await page.waitForFunction(({ped,near,far})=>{
  const m=(window as any).__game.missionForProfiling(),scan=m.peds.entity(ped)?.vehicleScanner;
  return scan?.entities[0]===m.vehicles.entity(near)&&[near,far].every(h=>{
   const car=m.vehicles.entity(h);
   return car?.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(car)&&scan.entities.includes(car);
  });
 },ids,{timeout:12000});
 await page.evaluate(({far})=>(window as any).__game.missionForProfiling().vehicles.markNoLongerNeeded(far),ids);
 return ids;
}

test('automatic selection protects a mission car while a named order can still use it',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(({ped,near,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const choose=(vehicle:number)=>{
   w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle,x:2450,y:-1732.25,z:13,speed:11,driveStyle:2,model:-1,drivingStyle:1},0x05d1);
   const car=m.peds.entity(ped)?.order?.vehicle;
   w.clearPedTasksImmediately(ped);
   return car;
  };
  const auto=choose(-1),named=choose(near);
  return {near,far,auto,named,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 console.log('mission protection',result);
 expect(result).toMatchObject({auto:ids.far,named:ids.near,errors:[],faults:[]});
});

test('an overturned named car sends a driver to a usable car and preserves the drive',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(({ped,near,far})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  m.vehicles.markNoLongerNeeded(near);
  w.freezeVehiclePosition(near,true);
  w.setVehicleQuaternion(near,0,1,0,0);
  const flipped=w.vehicleIsUpsideDownForCheck(near);
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:near,x:2440,y:-1732.25,z:13,speed:11,driveStyle:2,model:-1,drivingStyle:1},0x05d1);
  return {near,far,flipped,selected:m.peds.entity(ped)?.order?.vehicle};
 },ids);
 console.log('overturned',result);
 expect(result).toMatchObject({flipped:true,selected:ids.far});
 await expect.poll(()=>page.evaluate(({ped,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const drive=g.scriptCars().missions.get(m.vehicles.entity(far));
  return {car:w.pedVehicle(ped),driver:w.vehicleDriver(far),x:drive?.goal.x,speed:drive?.cruise,style:drive?.style,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids),{timeout:17000}).toEqual({car:ids.far,driver:ids.ped,x:2440,speed:11,style:1,errors:[],faults:[]});
});

test('a search rejects damaged, burning, sideways or obstructed cars and accepts repairs',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(({ped,near,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped);
  const c=m.vehicles.entity(near),other=m.vehicles.entity(far),choose=()=>m.vehicles.handleOf(m.world.scriptPedDriverVehicle(p)?.entity);
  m.vehicles.markNoLongerNeeded(near);
  const clean=choose();
  c.health=600;
  const damaged=choose();
  c.health=601;
  const repaired=choose();
  const fire=w.startVehicleFire(near),burning=choose();
  m.runtime.game.fires.putOutHandle(fire);
  const extinguished=choose();
  w.setVehicleQuaternion(near,0,Math.SQRT1_2,0,Math.SQRT1_2);
  const side=choose();
  w.setVehicleQuaternion(near,0,0,0,1);
  const pos=other.car.body.translation(),at=c.worldPoint({x:0,y:4,z:0});
  other.car.body.setTranslation(at,true);
  const blocked=choose();
  other.car.body.setTranslation(pos,true);
  const clear=choose();
  return {clean,damaged,repaired,burning,extinguished,side,blocked,clear,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 console.log('roadworthiness',ids,result);
 expect(result).toMatchObject({clean:ids.near,damaged:ids.far,repaired:ids.near,burning:ids.far,extinguished:ids.near,side:ids.far,clear:ids.near,errors:[],faults:[]});
 expect(result.blocked).not.toBe(ids.near);
});

test('an unlocked police cruiser is excluded from the automatic search',async({page})=>{
 const ids=await street(page,596);
 const result=await page.evaluate(({ped,near,far})=>{
  const m=(window as any).__game.missionForProfiling(),police=m.vehicles.entity(near);
  m.vehicles.markNoLongerNeeded(near);
  return {near,far,model:police.modelId,locked:!!police.locked,selected:m.vehicles.handleOf(m.world.scriptPedDriverVehicle(m.peds.entity(ped))?.entity)};
 },ids);
 console.log('police',result);
 expect(result).toMatchObject({model:596,locked:false,selected:ids.far});
});

test('a driver can return to the mission car they just left',async({page})=>{
 const ids=await street(page);
 await page.evaluate(({ped,near})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(ped,near),ids);
 await page.waitForFunction(({ped,near})=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(ped)===near,ids);
 await page.evaluate(({ped,near})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(ped,{kind:'leaveCarImmediately',vehicle:near},0x0622);
 },ids);
 await page.waitForFunction(({ped,near})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(ped);
  return !m.runtime.world.pedVehicle(ped)&&p?.vehicleScanner?.entities?.includes(m.vehicles.entity(near));
 },ids,{timeout:8000});
 const result=await page.evaluate(({ped,near})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(ped),w=m.runtime.world;
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:-1,x:2450,y:-1732.25,z:13,speed:11,driveStyle:2,model:-1,drivingStyle:1},0x05d1);
  // 0622 can release the seat before the rollout finishes. The drive has
  // selected its vehicle already, but entry must wait for the actor to get up.
  const entry=p.order?.kind==='fallingDown'?p.sequence?.orders[p.sequence.at]:p.order;
  return {stillOwned:m.vehicles.scriptOwned(near),last:p.lastVehicle===m.vehicles.entity(near),selected:entry?.vehicle};
 },ids);
 console.log('last car',result);
 expect(result).toEqual({stillOwned:true,last:true,selected:ids.near});
 await page.waitForFunction(({ped,near})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(ped);
  return !p?.down&&p?.order?.kind==='enterCar'&&p.order.vehicle===near&&
   m.vehicles.scriptOwned(near)&&p.lastVehicle===m.vehicles.entity(near);
 },ids,{timeout:10000});
});

test('a group member approaching or using a passenger seat reserves the car for their group',async({page})=>{
 const ids=await street(page);
 const other=await page.evaluate(()=>{
  const g=(window as any).__game;
  return g.missionForProfiling().peds.create(4,7,{x:2485,y:-1726,z:g.sim.player.position.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),other);
 const result=await page.evaluate(({ped,near,other})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped);
  const group=w.createGroup(0);
  w.setGroupLeader(group,ped);w.setGroupMember(group,other);
  w.markVehicleNoLongerNeeded(near);
  const choose=()=>m.vehicles.handleOf(m.world.scriptPedDriverVehicle(p)?.entity);
  const free=choose();
  w.givePedScriptedTask(other,{kind:'enterCarAsPassenger',vehicle:near,time:8000,seat:0},0x05ca);
  const approaching=choose();
  w.warpPedIntoCarAsPassenger(other,near,0);
  const seated=choose();
  w.removeGroup(group);
  const released=choose();
  return {free,approaching,seated,released,passenger:w.pedVehicle(other)};
 },{...ids,other});
 console.log('group',result);
 expect(result).toEqual({free:ids.near,approaching:ids.far,seated:ids.far,released:ids.near,passenger:ids.near});
});

test('the walking check considers only the nearest vehicle, the initial search can scan farther',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(({ped,near})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(ped);
  const check=(walking:boolean)=>{
   const car=m.world.scriptPedDriverVehicle(p,walking);
   return car&&m.vehicles.handleOf(car.entity);
  };
  const initial=check(false),walking=check(true);
  m.runtime.world.markVehicleNoLongerNeeded(near);
  const after=check(true);
  return [initial,walking??null,after];
 },ids);
 console.log('walk scan',result);
 expect(result).toEqual([ids.far,null,ids.near]);
});

test('a named bike bypasses the car-only overturn check',async({page})=>{
 const ids=await street(page,481);
 const result=await page.evaluate(({ped,near})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.markVehicleNoLongerNeeded(near);
  w.freezeVehiclePosition(near,true);
  w.setVehicleQuaternion(near,0,1,0,0);
  const flipped=w.vehicleIsUpsideDownForCheck(near);
  const auto=m.vehicles.handleOf(m.world.scriptPedDriverVehicle(m.peds.entity(ped))?.entity);
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:near,x:2450,y:-1732.25,z:13,speed:11,driveStyle:2,model:-1,drivingStyle:1},0x05d1);
  return {flipped,auto,named:m.peds.entity(ped)?.order?.vehicle};
 },ids);
 console.log('bike exception',result);
 expect(result).toEqual({flipped:true,auto:ids.far,named:ids.near});
});

test('SCRASH2 uses an available taxi and leaves a closer mission car alone',async({page})=>{
 const ids=await street(page,400,420);
 const first=await page.evaluate(async({ped,near,far})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Original drive task, with a driver on foot and a nearby goal on a loaded street.
  const space=new Uint8Array([...bytes.slice(1436886,1436913),0x4e,0]);
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(79*4,ped,true);
  [2435,-1732.25,13].forEach((v,i)=>t.locals.setFloat32((135+i)*4,v,true));
  while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
  return {named:m.peds.entity(ped)?.order?.vehicle,model:w.vehicleModel(far),start:w.vehiclePosition(far),protected:m.vehicles.scriptOwned(near)};
 },ids);
 console.log('SCRASH2 approach',JSON.stringify(first));
 expect(first).toMatchObject({named:ids.far,model:420,protected:true});
 const read=()=>page.evaluate(({ped,near,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const drive=g.scriptCars().missions.get(m.vehicles.entity(far));
  return {driver:w.vehicleDriver(far),ride:w.pedVehicle(ped),other:w.vehicleDriver(near),at:w.vehiclePosition(far),
   goal:drive?.goal,cruise:drive?.cruise,style:drive?.style,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(async()=>{
  const s=await read();
  return {...s,moved:s.at.x<first.start.x-3};
 },{timeout:22000}).toMatchObject({driver:ids.ped,ride:ids.far,moved:true,goal:{x:2435,z:1732.25},cruise:25,style:2,errors:[],faults:[]});
 const final=await read();
 console.log('SCRASH2 moving',JSON.stringify(final));
 expect(final.other).not.toBe(ids.ped);
});

async function stoppedTraffic(page:Page){
 const ids=await street(page);
 await page.evaluate(({near})=>{
  // Keep the displaced civilian inside the normal population streaming radius.
  const g=(window as any).__game;
  g.placePlayer(2489,g.groundAt(2489,1723,20)+.025,1723);
  g.missionForProfiling().vehicles.markNoLongerNeeded(near);
 },ids);
 await page.waitForFunction(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(near),traffic=g.traffic();
  if(!traffic?.canTakeEscapeDriver(car)||!car.canStepOut())return false;
  const keep=g.pedestrians().keepEscapeDriver(m.peds.entity(ped));
  keep.id=-1;keep.pedType='CIVFEMALE';keep.health=83;keep.armour=17;
  if(!traffic.takeEscapeDriver(car,keep))return false;
  g.occupants().setDriverModel(car,'BFYST');
  // Keep the civilian stopped at the curb while the walker approaches.
  traffic.scriptDriverInSeat(car).occupantDriving=()=>true;
  return true;
 },ids,{timeout:8000});
 return ids;
}

test('automatic search checks the walker’s relationship with a stopped civilian driver',async({page})=>{
 const ids=await stoppedTraffic(page);
 const result=await page.evaluate(({near,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped);
  const keep=g.traffic().escapeDriverInSeat(m.vehicles.entity(near));
  const pick=(closest=false)=>m.vehicles.handleOf(m.world.scriptPedDriverVehicle(p,closest)?.entity)??null;
  keep.pedType='CIVMALE';const same=pick();
  keep.pedType='CIVFEMALE';
  w.setPedRelationship(ped,0,5);const respect=pick();
  w.setPedRelationship(ped,1,5);const like=pick(),walking=pick(true);
  w.setPedRelationship(ped,2,5);const neutral=pick(),retry=pick(true);
  w.setPedRelationship(ped,4,5);const hate=pick();
  return {same,respect,like,walking,neutral,retry,hate};
 },ids);
 console.log('civilian decisions',result);
 expect(result).toEqual({same:ids.far,respect:ids.far,like:ids.far,walking:null,neutral:ids.near,retry:ids.near,hate:ids.near});
});

for(const occupied of [false,true])test(`0603 tries the nearest locked door before walking on (${occupied?'civilian':'empty'})`,async({page})=>{
 const ids=await (occupied?stoppedTraffic(page):street(page));
 const result=await page.evaluate(async({ped,near,occupied})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped),car=m.vehicles.entity(near);
  if(!occupied)m.vehicles.markNoLongerNeeded(near);
  w.setPedRelationship(ped,2,5);
  w.setVehicleDoorLock(near,2);
  // The same candidate check reads CJ's own current opinion of the driver.
  const allowed=(relation:number)=>{
   w.setPedRelationship(1,relation,5);
   return g.pedestrians().canDisplaceDriver(car,'player');
  };
  const player=occupied?[allowed(0),allowed(2)]:[];
  const select=(first:boolean)=>m.vehicles.handleOf(m.world.scriptPedDriverVehicle(p,first)?.entity)??null;
  const any=select(false),first=select(true);
  w.givePedScriptedTask(ped,{kind:'goToCoordAnyMeans',x:2423,y:-1732.25,z:13,speed:4,vehicle:-1},0x0603);
  const start=g.gameTimeMs(),phases=new Set<string>();
  let clip,held=false,opened=false,boarded=false;
  do{
   await new Promise(requestAnimationFrame);
   const phase=p.escapeBoarding?.phase;
   if(phase)phases.add(phase);
   if(phase==='locked'){
    held||=g.pedestrians().escapeDriverDoorInUse(car);
    clip=p.view.snapshot().vehicleClip??clip;
   }
   opened||=!car.doors[2].closed;
   boarded||=!!m.peds.rideOf(ped);
   if(boarded||p.order?.kind==='followNodeRoute'&&(phases.size||first!==near))break;
  }while(g.gameTimeMs()-start<9000);
  return {any,first,player,phases:[...phases],clip,held,opened,boarded,order:p.order?.kind,status:w.scriptTaskStatus(ped,0x0603),
   busy:g.pedestrians().escapeDriverDoorInUse(car),traffic:g.traffic().hasDriver(car),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...ids,occupied});
 console.log('locked door',result);
 expect(result).toMatchObject({any:ids.near,first:ids.near,player:occupied?[false,true]:[],phases:['align','locked'],clip:'car_doorlocked_lhs',
  held:true,opened:false,boarded:false,order:'followNodeRoute',status:1,busy:false,traffic:occupied,errors:[],faults:[]});
});

test('MUSIC1 locks out the player but admits the scripted driver',async({page})=>{
 const ids=await street(page);
 await page.evaluate(async({ped,near})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // MUSIC1 +10586..10619: LOCK_CAR_DOORS 3, alive check, TASK_ENTER_CAR_AS_DRIVER.
  const t=r.start(0,[],{space:new Uint8Array([...bytes.slice(980317,980350),0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(77*4,ped,true);t.locals.setInt32(148*4,near,true);
 },ids);
 await expect.poll(()=>page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return {driver:w.vehicleDriver(near),ride:w.pedVehicle(ped),lock:w.vehicleDoorLockStatus(near),
   playerLocked:m.vehicles.entity(near).locked,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids),{timeout:10000}).toEqual({driver:ids.ped,ride:ids.near,lock:3,playerLocked:true,errors:[],faults:[]});
});

for(const model of [492,482])test(`05CA tries a locked handle and opens an unlocked passenger door on retry on model ${model}`,async({page})=>{
 const ids=await street(page,model);
 const result=await page.evaluate(async({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(near),p=m.peds.entity(ped);
  const attempt=async(lock:number)=>{
   w.setVehicleDoorLock(near,lock);
   w.givePedScriptedTask(ped,{kind:'enterCarAsPassenger',vehicle:near,time:-1,seat:0},0x05ca);
   const phases=new Set<string>(),start=g.gameTimeMs();
   let open=false;
   do{
    await new Promise(requestAnimationFrame);
    if(p.escapeBoarding?.phase)phases.add(p.escapeBoarding.phase);
    open||=car.doorFullyOpen(3);
   }while(!m.peds.rideOf(ped)&&w.scriptTaskStatus(ped,0x05ca)!==7&&g.gameTimeMs()-start<12000);
   return {phases:[...phases],open,busy:g.carEntry().isSeatDoorInUse(car,0),closed:car.doors[3].closed,seat:m.peds.rideOf(ped)?.seat??null};
  };
  return {locked:await attempt(2),retry:await attempt(1),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 console.log('passenger lock',result);
 expect(result).toEqual({locked:{phases:['align','locked'],open:false,busy:false,closed:true,seat:null},
  retry:{phases:['align','open','getIn','closeInside'],open:true,busy:false,closed:true,seat:0},errors:[],faults:[]});
});

test('05CA holds the open passenger door through get-in and closes it before boarding',async({page})=>{
 const ids=await street(page,492);
 const result=await page.evaluate(async({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(near),p=m.peds.entity(ped);
  const entry=g.carEntry(),busy=()=>entry.isSeatDoorInUse(car,0);
  const enter=()=>w.givePedScriptedTask(ped,{kind:'enterCarAsPassenger',vehicle:near,time:20000,seat:0},0x05ca);
  w.setVehicleDoorLock(near,3);
  w.openVehicleDoor(near,3);
  const start=g.gameTimeMs();
  enter();
  while(p.escapeBoarding?.phase!=='getIn'&&g.gameTimeMs()-start<8000)await new Promise(requestAnimationFrame);
  const interrupted=p.escapeBoarding?.phase==='getIn'&&busy()&&!entry.isSeatDoorInUse(car,'driver');
  w.clearPedTasks(ped);
  const released=!busy()&&!m.peds.rideOf(ped)&&!car.doors[3].closed;
  w.openVehicleDoor(near,3);
  enter();
  const phases=new Set<string>();
  let held=true,partial=false;
  while(!m.peds.rideOf(ped)&&g.gameTimeMs()-start<16000){
   const phase=p.escapeBoarding?.phase;
   if(phase){
    phases.add(phase);
    held&&=busy()&&!entry.isSeatDoorInUse(car,'driver')&&car.doors[2].closed;
    partial||=phase==='closeInside'&&car.doors[3].ratio>0&&car.doors[3].ratio<1;
   }
   await new Promise(requestAnimationFrame);
  }
  return {interrupted,released,phases:[...phases],held,partial,closed:car.doors[3].closed,busy:busy(),seat:m.peds.rideOf(ped)?.seat,
   vehicle:w.pedVehicle(ped),lock:w.vehicleDoorLockStatus(near),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 console.log('passenger entry',result);
 expect(result).toEqual({interrupted:true,released:true,phases:['align','getIn','closeInside'],held:true,partial:true,closed:true,
  busy:false,seat:0,vehicle:ids.near,lock:3,errors:[],faults:[]});
});

for(const model of [492,482])test(`05CA rear passengers use opposite doors while the occupied driver seat stays put on model ${model}`,async({page},info)=>{
 const ids=await street(page,model);
 const second=await page.evaluate(({near})=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.world.warpPedIntoCar(1,near);
  return m.peds.create(4,19,{x:2479,y:-1733,z:-100}) as number;
 },ids);
 await page.waitForFunction(({near,second})=>{
  const m=(window as any).__game.missionForProfiling(),car=m.vehicles.entity(near);
  return m.peds.entity(second)?.actor.player.grounded&&car.wheelsOnGround===4&&car.speed2D()<.05;
 },{...ids,second});
 const [result]=await Promise.all([page.evaluate(async({ped,second,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(near),entry=g.carEntry();
  await entry.clips.load(car.animGroup);
  const people=[second,ped],actors=people.map(h=>m.peds.entity(h));
  const placeAtDoor=(h:number,i:number)=>{
   const q=car.worldPoint(entry.seatDoorPoint(car,i+1));
   w.setPedCoordinates(h,q.x,-q.z,-100);
  };
  placeAtDoor(second,0);
  w.setVehicleDoorLock(near,2);
  const enter=(h:number,seat:number)=>w.givePedScriptedTask(h,{kind:'enterCarAsPassenger',vehicle:near,time:-1,seat},0x05ca);
  const phases=[new Set<string>(),new Set<string>()],start=g.gameTimeMs();
  let both=false,frontClear=true,held=true;
  const opened=[false,false],partial=[false,false],clips=['',''];
  const sample=async()=>{
   await new Promise(requestAnimationFrame);
   both||=entry.isSeatDoorInUse(car,1)&&entry.isSeatDoorInUse(car,2);
   frontClear&&=!entry.isSeatDoorInUse(car,0)&&!entry.isSeatDoorInUse(car,'driver')&&car.doors[2].closed&&car.doors[3].closed;
   actors.forEach((p,i)=>{
    const task=p.escapeBoarding;
    if(!task?.phase)return;
    phases[i].add(task.phase);
    held&&=task.door===4+i&&entry.isSeatDoorInUse(car,i+1)&&!m.peds.rideOf(people[i]);
    if(task.phase==='getIn')clips[i]=p.view.vehicleBonePose(3)?.clip??clips[i];
    opened[i]||=car.doorFullyOpen(4+i);
    partial[i]||=task.phase==='closeInside'&&car.doors[4+i].ratio>0&&car.doors[4+i].ratio<1;
   });
  };
  enter(second,1);
  do{await sample();}while(!m.peds.rideOf(second)&&w.scriptTaskStatus(second,0x05ca)!==7&&g.gameTimeMs()-start<9000);
  const refused={outside:!m.peds.rideOf(second),released:!entry.isSeatDoorInUse(car,1),closed:car.doors[4].closed,phases:[...phases[0]]};
  phases[0].clear();
  // The van's two door points are close enough for an idle pedestrian
  // to be pushed aside. Start the simultaneous approaches together.
  people.forEach(placeAtDoor);
  w.setVehicleDoorLock(near,1);
  enter(second,1);enter(ped,-1);
  while(people.some(h=>!m.peds.rideOf(h))&&g.gameTimeMs()-start<18000)await sample();
  return {clips,refused,both,frontClear,held,opened,partial,phases:phases.map(p=>[...p]),driver:w.vehicleDriver(near),
   seats:people.map(h=>m.peds.rideOf(h)?.seat),released:people.every((_,i)=>!entry.isSeatDoorInUse(car,i+1)&&car.doors[4+i].closed),
   errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...ids,second}),
 page.waitForFunction(({near})=>{
  const car=(window as any).__game.missionForProfiling().vehicles.entity(near);
  return car.doorFullyOpen(4)&&car.doorFullyOpen(5);
 },ids,{timeout:15000}).then(()=>page.screenshot({path:info.outputPath('rear-doors.png')}))]);
 const sequence=['align','open','getIn','closeInside'];
 const clips=model===482?[/van_getin_back_lhs/i,/van_getin_back_rhs/i]:[/car_getin_lhs/i,/car_getin_rhs/i];
 expect(result).toEqual({clips:clips.map(clip=>expect.stringMatching(clip)),refused:{outside:true,released:true,closed:true,phases:['align','locked']},both:true,frontClear:true,held:true,opened:[true,true],partial:[true,true],
  phases:[sequence,sequence],driver:1,seats:[1,2],released:true,errors:[],faults:[]});
});

test('05CA the first passenger keeps a contested rear door until the seat transfer',async({page})=>{
 const ids=await street(page,492);
 const second=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.create(4,19,{x:2479,y:-1733,z:-100}) as number;
 });
 await page.waitForFunction(({near,second})=>{
  const m=(window as any).__game.missionForProfiling(),car=m.vehicles.entity(near);
  return m.peds.entity(second)?.actor.player.grounded&&car.wheelsOnGround===4&&car.speed2D()<.05;
 },{...ids,second});
 const result=await page.evaluate(async({ped,second,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,car=m.vehicles.entity(near),entry=g.carEntry();
  await entry.clips.load(car.animGroup);
  const enter=(h:number)=>{
   const q=car.worldPoint(entry.seatDoorPoint(car,1));
   world.setPedCoordinates(h,q.x,-q.z,-100);
   world.givePedScriptedTask(h,{kind:'enterCarAsPassenger',vehicle:near,time:-1,seat:1},0x05ca);
  };
  world.setVehicleDoorLock(near,1);
  const start=g.gameTimeMs();
  enter(ped);
  while(m.peds.entity(ped).escapeBoarding?.phase!=='open'&&g.gameTimeMs()-start<5000)
   await new Promise(requestAnimationFrame);
  enter(second);
  let waited=false,stole=false;
  do{
   await new Promise(requestAnimationFrame);
   const other=m.peds.entity(second);
   waited||=other.order?.waitingSeat===1;
   stole||=!!other.escapeBoarding;
  }while((!m.peds.rideOf(ped)||world.scriptTaskStatus(second,0x05ca)!==7)&&g.gameTimeMs()-start<10000);
  return {waited,stole,first:m.peds.rideOf(ped)?.seat,second:m.peds.rideOf(second)?.seat??null,
   finished:world.scriptTaskStatus(second,0x05ca)===7,free:!entry.isSeatDoorInUse(car,1),closed:car.doors[4].closed,
   errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...ids,second});
 expect(result).toEqual({waited:true,stole:false,first:1,second:null,finished:true,free:true,closed:true,errors:[],faults:[]});
});

test('05CA keeps the door while the entry clips load during suspension rebound',async({page})=>{
 const ids=await street(page,482);
 await page.waitForFunction(({near,ped})=>{
  const m=(window as any).__game.missionForProfiling(),car=m.vehicles.entity(near);
  return m.peds.entity(ped)?.actor.player.grounded&&car.wheelsOnGround===4&&Math.abs(car.body.linvel().y)<.1;
 },ids);
 const result=await page.evaluate(async({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const car=m.vehicles.entity(near),entry=g.carEntry(),p=m.peds.entity(ped);
  await entry.clips.load(car.animGroup);
  const q=car.worldPoint(entry.seatDoorPoint(car,1));
  w.setPedCoordinates(ped,q.x,-q.z,-100);
  w.setVehicleDoorLock(near,2);
  w.givePedScriptedTask(ped,{kind:'enterCarAsPassenger',vehicle:near,time:-1,seat:1},0x05ca);
  // Two physics steps before the loader's promise can resolve. The Burrito
  // reached 2.69 m/s vertically on its springs in the street replay.
  const velocity=car.body.linvel();
  let loading=false,held=false;
  try{
   car.body.setLinvel({x:0,y:2.69,z:0},true);
   crowd.beforeStep(1/60,[]);
   loading=entry.isSeatDoorInUse(car,1)&&!p.escapeBoarding?.phase&&!car.canStepOut();
   crowd.beforeStep(1/60,[]);
   held=entry.isSeatDoorInUse(car,1)&&!!p.escapeBoarding;
  }finally{car.body.setLinvel(velocity,true);}
  const phases=new Set<string>(),start=g.gameTimeMs();
  do{
   await new Promise(requestAnimationFrame);
   if(p.escapeBoarding?.phase)phases.add(p.escapeBoarding.phase);
  }while(w.scriptTaskStatus(ped,0x05ca)!==7&&g.gameTimeMs()-start<6000);
  return {loading,held,phases:[...phases],released:!entry.isSeatDoorInUse(car,1),
   closed:car.doors[4].closed,outside:!m.peds.rideOf(ped),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 expect(result).toEqual({loading:true,held:true,phases:['align','locked'],released:true,closed:true,outside:true,errors:[],faults:[]});
});

test('05CB completes a locked door attempt even if unlocked, and skips the lock for an open door',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(async({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped),car=m.vehicles.entity(near);
  const enter=()=>{
   w.setVehicleDoorLock(near,2);
   w.givePedScriptedTask(ped,{kind:'enterCarAsDriver',vehicle:near,time:-1},0x05cb);
  };
  enter();
  const start=g.gameTimeMs();
  while(p.escapeBoarding?.phase!=='locked'&&g.gameTimeMs()-start<8000)await new Promise(requestAnimationFrame);
  const phase=p.escapeBoarding?.phase;
  w.setVehicleDoorLock(near,1);
  while(w.scriptTaskStatus(ped,0x05cb)!==7&&g.gameTimeMs()-start<11000)await new Promise(requestAnimationFrame);
  const refused=!m.peds.rideOf(ped)&&!g.pedestrians().escapeDriverDoorInUse(car)&&w.scriptTaskStatus(ped,0x05cb)===7;
  car.openDoor(2,1);
  enter();
  while(!m.peds.rideOf(ped)&&g.gameTimeMs()-start<14000)await new Promise(requestAnimationFrame);
  return {phase,refused,driver:w.vehicleDriver(near),lock:w.vehicleDoorLockStatus(near),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 expect(result).toEqual({phase:'locked',refused:true,driver:ids.ped,lock:2,errors:[],faults:[]});
});

test('0603 with a named car displaces its civilian once and keeps the destination',async({page})=>{
 const ids=await stoppedTraffic(page);
 const initial=await page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const driver=g.traffic().scriptDriverInSeat(m.vehicles.entity(near));
  w.setPedRelationship(ped,2,5);
  // Inside the fifty-metre walking cutoff, only a named order starts boarding.
  w.givePedScriptedTask(ped,{kind:'goToCoordAnyMeans',x:2438,y:-1732.25,z:13,speed:4,vehicle:near},0x0603);
  return {selected:m.peds.entity(ped)?.order?.vehicle,vitals:[driver.health,driver.armour],x:w.vehiclePosition(near).x};
 },ids);
 expect(initial).toMatchObject({selected:ids.near,vitals:[83,17]});
 const phases=new Set<string>(),displaced=new Set<number>();
 await expect.poll(async()=>{
  const state=await page.evaluate(({ped,near})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(near);
   const drive=g.scriptCars().missions.get(car),phase=m.peds.entity(ped)?.escapeBoarding?.phase;
   const civilians=g.pedestrians().people.filter((p:any)=>p.lastVehicle===car);
   return {phase,ids:civilians.map((p:any)=>p.id),vitals:civilians.map((p:any)=>[p.health,p.armour]),
    driver:m.peds.driverOf(near),ride:w.pedVehicle(ped),traffic:g.traffic().hasDriver(car),
    x:w.vehiclePosition(near).x,goal:drive?.goal,style:drive?.style,status:w.scriptTaskStatus(ped,0x0603),
    errors:m.gaveUp,faults:g.state().subsystemFaults};
  },ids);
  for(const id of state.ids)displaced.add(id);
  if(state.phase&&!phases.has(state.phase)){phases.add(state.phase);console.log('0603 named',state.phase,state.vitals);}
  return {...state,moved:state.x<initial.x-3};
 },{timeout:30000,intervals:[80,120]}).toMatchObject({vitals:[[83,17]],driver:ids.ped,ride:ids.near,traffic:false,
  moved:true,goal:{x:2438,z:1732.25},style:0,status:1,errors:[],faults:[]});
 expect(displaced.size).toBe(1);
 expect([...phases]).toEqual(expect.arrayContaining(['pullout','getIn']));
});

test('SCRASH2 displaces a civilian before boarding and keeps the original drive',async({page})=>{
 const ids=await stoppedTraffic(page);
 const result=await page.evaluate(async({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  w.setPedRelationship(ped,2,5);
  const t=r.start(0,[],{space:new Uint8Array([...bytes.slice(1436886,1436913),0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(79*4,ped,true);
  [2435,-1732.25,13].forEach((v,i)=>t.locals.setFloat32((135+i)*4,v,true));
  while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
  return {selected:m.peds.entity(ped)?.order?.vehicle,start:w.vehiclePosition(near)};
 },ids);
 console.log('stopped car',result);
 expect(result.selected).toBe(ids.near);
 const phases=new Set<string>();
 const read=()=>page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(near);
  const drive=g.scriptCars().missions.get(car);
  const victims=g.pedestrians().people.filter((p:any)=>p.lastVehicle===car).map((p:any)=>[p.health,p.armour]);
  return {phase:m.peds.entity(ped)?.escapeBoarding?.phase,victims,ride:w.pedVehicle(ped),driver:m.peds.driverOf(near),
   traffic:g.traffic().hasDriver(car),at:w.vehiclePosition(near),goal:drive?.goal,cruise:drive?.cruise,style:drive?.style,
   errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(async()=>{
  const s=await read();if(s.phase)phases.add(s.phase);
  return {...s,moved:s.at.x<result.start.x-3};
 },{timeout:35000,intervals:[80,120]}).toMatchObject({driver:ids.ped,ride:ids.near,victims:[[83,17]],traffic:false,
  moved:true,goal:{x:2435,z:1732.25},cruise:25,style:2,errors:[],faults:[]});
 console.log('civilian handoff',JSON.stringify({phases:[...phases],final:await read()}));
 expect([...phases]).toEqual(expect.arrayContaining(['pullout','getIn']));
});

for(const phase of ['open','pullout'])test('interruption at '+phase+' releases the driver door and preserves the civilian',async({page})=>{
 const ids=await stoppedTraffic(page);
 await page.evaluate(({near,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Ordinary traffic uses the driver's model for its type, without an escape record.
  g.traffic().takeEscapeDriverKeep(m.vehicles.entity(near));
  w.setPedRelationship(ped,4,5);
  w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:-1,x:2450,y:-1732.25,z:13,speed:11,driveStyle:2,model:-1,drivingStyle:1},0x05d1);
 },ids);
 const interrupted=await page.waitForFunction(({ped,near,phase})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(ped),w=m.runtime.world,car=m.vehicles.entity(near);
  if(p?.escapeBoarding?.phase!==phase||p.order?.vehicle!==near)return false;
  const selected=m.world.scriptPedDriverVehicle(p)?.entity===car;
  if(phase==='open')w.setPedRelationship(ped,1,5);
  else w.clearPedTasksImmediately(ped);
  return {selected};
 },{...ids,phase},{timeout:24000});
 expect(await interrupted.jsonValue()).toEqual({selected:false});
 const read=()=>page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(near),crowd=g.pedestrians();
  const driver=g.traffic().scriptDriverInSeat(car);
  return {reserved:crowd.escapeDriverDoorInUse(car),held:car.holdForEntry,boarded:!!m.peds.rideOf(ped),
   traffic:driver?[driver.health,driver.armour]:null,
   victims:crowd.people.filter((p:any)=>p.lastVehicle===car).map((p:any)=>[p.health,p.armour]),
   errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(read,{timeout:8000}).toMatchObject({reserved:false,held:false,boarded:false,
  traffic:phase==='open'?[83,17]:null,victims:phase==='open'?[]:[[83,17]],errors:[],faults:[]});
 console.log('interruption',phase,JSON.stringify(await read()));
});

test('two simultaneous driver orders share one pullout and only one claims the car',async({page})=>{
 const ids=await stoppedTraffic(page);
 const second=await page.evaluate(()=>{
  const g=(window as any).__game;
  return g.missionForProfiling().peds.create(4,7,{x:2484,y:-1729.5,z:g.sim.player.position.y});
 });
 await page.waitForFunction(({second,near})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(second)?.vehicleScanner?.entities[0]===m.vehicles.entity(near);
 },{...ids,second});
 const started=await page.evaluate(({ped,second})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  return [ped,second].map(h=>{
   w.setPedRelationship(h,2,5);
   w.givePedScriptedTask(h,{kind:'carDriveToCoord',vehicle:-1,x:2440,y:-1732.25,z:13,speed:11,driveStyle:2,model:-1,drivingStyle:1},0x05d1);
   return m.peds.entity(h)?.order?.vehicle;
  });
 },{...ids,second});
 expect(started).toEqual([ids.near,ids.near]);
 const read=()=>page.evaluate(({near,ped,second})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(near),crowd=g.pedestrians();
  const drivers=[ped,second].filter(h=>m.peds.rideOf(h)?.vehicle===near);
  return {drivers,owner:m.peds.driverOf(near),reserved:crowd.escapeDriverDoorInUse(car),
   victims:crowd.people.filter((p:any)=>p.lastVehicle===car).map((p:any)=>[p.health,p.armour]),
   x:m.runtime.world.vehiclePosition(near).x,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...ids,second});
 await expect.poll(async()=>{const s=await read();return {...s,moved:s.x<2478};},{timeout:40000})
  .toMatchObject({reserved:false,moved:true,victims:[[83,17]],errors:[],faults:[]});
 const final=await read();
 console.log('competing drivers',JSON.stringify(final));
 expect(final.drivers).toEqual([final.owner]);
 expect([ids.ped,second]).toContain(final.owner);
});

for(const mission of [true,false])test('a failed named '+(mission?'escort':'cruise')+' tries another car without replacing the named driver',async({page})=>{
 const ids=await street(page);
 const owner=await page.evaluate(({near})=>(window as any).__game.missionForProfiling().peds.createInCar(4,7,near,'driver'),ids);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),owner);
 const initial=await page.evaluate(({near,ped,mission})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const task=mission?{kind:'carMission',vehicle:near,targetVehicle:near,missionId:29,cruiseSpeed:11,drivingStyle:2}:
   {kind:'carDriveWander',vehicle:near,speed:11,drivingMode:2};
  w.givePedScriptedTask(ped,task,mission?0x06e1:0x05d2);
  return m.peds.entity(ped).order?.vehicle;
 },{...ids,mission});
 expect(initial).toBe(ids.near);
 const read=()=>page.evaluate(({ped,near,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(far),d=g.scriptCars().missions.get(car);
  return {owner:m.peds.driverOf(near),selected:m.peds.entity(ped)?.order?.vehicle??m.peds.rideOf(ped)?.vehicle,
   driver:m.peds.driverOf(far),kind:d?.kind,cruise:d?.cruise,style:d?.style,target:d?.target===m.vehicles.entity(near),
   side:d?.escort,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(read,{timeout:2200}).toMatchObject({owner,selected:ids.far});
 await expect.poll(read,{timeout:24000}).toMatchObject({owner,driver:ids.ped,cruise:11,style:2,
  ...(mission?{target:true,side:'left'}:{kind:'cruise'}),errors:[],faults:[]});
 console.log('replacement',mission,JSON.stringify(await read()));
});

test('a failed named cruise skips a rolled car and wanders on foot without a replacement',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(({near,ped,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped);
  w.freezeVehiclePosition(near,true);w.setVehicleQuaternion(near,0,1,0,0);
  const cruise=()=>w.givePedScriptedTask(ped,{kind:'carDriveWander',vehicle:near,speed:11,drivingMode:2},0x05d2);
  cruise();const alternative=p.order?.vehicle;
  w.clearPedTasksImmediately(ped);
  m.vehicles.entity(far).health=500;
  cruise();
  return {alternative,walking:!p.order&&!p.loiter,at:{...p.actor.player.position},errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 console.log('rollover and wander',result);
 expect(result).toMatchObject({alternative:ids.far,walking:true,errors:[],faults:[]});
 await expect.poll(()=>page.evaluate(({ped,at})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(ped),q=p.actor.player.position;
  return Math.hypot(q.x-at.x,q.z-at.z);
 },{ped:ids.ped,at:result.at}),{timeout:12000}).toBeGreaterThan(2);
 const status=await page.evaluate(ped=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  const active=w.scriptTaskStatus(ped,0x05d2);
  w.clearPedTasksImmediately(ped);
  return [active,w.scriptTaskStatus(ped,0x05d2)];
 },ids.ped);
 expect(status).toEqual([1,7]);
});

test('a failed named escort ends if no other car is usable',async({page})=>{
 const ids=await street(page);
 const result=await page.evaluate(({ped,near,far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.freezeVehiclePosition(near,true);w.setVehicleQuaternion(near,0,1,0,0);
  m.vehicles.entity(far).health=500;
  w.givePedScriptedTask(ped,{kind:'carMission',vehicle:near,targetVehicle:far,missionId:29,cruiseSpeed:11,drivingStyle:2},0x06e1);
  const p=m.peds.entity(ped);
  return {status:w.scriptTaskStatus(ped,0x06e1),walking:!!p.scriptWanders,boarding:p.order?.kind==='enterCar',errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 expect(result).toEqual({status:7,walking:false,boarding:false,errors:[],faults:[]});
});

test('VCR2 roaming commands keep the walker active and resume cruising when a car becomes available',async({page})=>{
 const ids=await street(page);
 const issue=(offset:number)=>page.evaluate(async({ped,near,far,offset})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Run only the three original TASK_CAR_DRIVE_WANDER instructions. Stage the
  // availability of the second car between the first two orders.
  const car=m.vehicles.entity(far);
  if(offset===2261369)car.health=500;
  if(offset===2261846)car.health=1000;
  const t=r.start(0,[],{space:new Uint8Array([...bytes.slice(offset,offset+14),0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32(113*4,ped,true);
  while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
  const p=m.peds.entity(ped),d=g.scriptCars().missions.get(car);
  return {offset,status:w.scriptTaskStatus(ped,0x05d2),walking:!!p?.scriptWanders,protected:m.vehicles.scriptOwned(near),
   selected:p?.order?.vehicle,driver:m.peds.driverOf(far),cruise:d?.cruise,style:d?.style,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },{...ids,offset});
 const first=await issue(2261369);
 expect(first).toMatchObject({walking:true,protected:true,status:1,errors:[],faults:[]});
 const second=await issue(2261846);
 expect(second).toMatchObject({walking:false,selected:ids.far,protected:true,status:1,errors:[],faults:[]});
 await expect.poll(()=>page.evaluate(({far})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),d=g.scriptCars().missions.get(m.vehicles.entity(far));
  return {cruise:d?.cruise,style:d?.style,driver:m.peds.driverOf(far)};
 },ids),{timeout:21000}).toEqual({cruise:50,style:2,driver:ids.ped});
 const third=await issue(2261891);
 console.log('VCR2 commands',JSON.stringify({first,second,third}));
 expect(third).toMatchObject({driver:ids.ped,cruise:28,style:2,status:1,errors:[],faults:[]});
});

for(const armed of [true,false])test((armed?'SYND4':'SYN2')+' takes an eligible car during flight and keeps the script driver',async({page})=>{
 const ids=await street(page,400);
 await page.evaluate(async({ped,near,armed})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // PC 1628064 / Android 1686905, and PC 1579684 / Android 1638521.
  const cmd=armed?bytes.slice(1628064,1628095):bytes.slice(1579684,1579713);
  const x=armed?2500:2540;
  g.placePlayer(x,g.groundAt(x,1732.25,20)+.025,1732.25);
  w.setVehicleDrivingStyle(near,1);
  m.vehicles.markNoLongerNeeded(near);
  // Only the replacement car is driving. Check actual traffic sampling
  // while it pulls away in addition to the autopilot's style byte.
  const cars=g.scriptCars(),traffic=cars.weaveTraffic;
  g.flightScans=0;
  cars.weaveTraffic=()=>{
   if(m.peds.driverOf(near)===ped)g.flightScans++;
   return traffic();
  };
  w.setCharHeading(ped,90);
  if(armed){w.givePedWeapon(ped,28,100);w.setPedCurrentWeapon(ped,28);}
  const crowd=g.pedestrians(),warn=crowd.onFleeVehicleThreat;
  g.flightWarnings=[];
  crowd.onFleeVehicleThreat=(car:any,source:any)=>{
   if(source===m.peds.entity(ped))g.flightWarnings.push(m.vehicles.handleOf(car));
   warn?.(car,source);
  };
  const t=r.start(0,[],{space:new Uint8Array([...cmd,0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;t.locals.setInt32((armed?39:71)*4,ped,true);
 },{...ids,armed});
 const read=()=>page.evaluate(({near,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(near),p=m.peds.entity(ped);
  return {ride:w.pedVehicle(ped),seat:m.peds.rideOf(ped)?.seat,order:p?.order?.kind,pos:w.pedPosition(ped),
   scans:g.flightScans,warnings:g.flightWarnings,mission:g.scriptCars().mission(v),...g.scriptCars().autopilotSettings(v),
   speed:w.vehicleSpeed(near),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(read,{timeout:8500}).toMatchObject({ride:ids.near,seat:'driver',warnings:armed?[ids.near]:[],
  mission:'cruise',cruiseSpeed:40,drivingStyle:2,errors:[],faults:[]});
 await expect.poll(async()=>(await read()).speed,{timeout:7000}).toBeGreaterThan(2);
 expect((await read()).scans).toBeGreaterThan(0);
 console.log('escape driver',JSON.stringify(await read()));
 // SetPedAsAutoDriver leaves a road cruise under the temporary flee task.
 await page.evaluate(({ped})=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasks(ped),ids);
 await expect.poll(read,{timeout:2500}).toMatchObject({ride:ids.near,seat:'driver',mission:'cruise',cruiseSpeed:10,drivingStyle:1,errors:[],faults:[]});
});

test('a protected car blocks a fleeing sequence until released, and losing it at the door resumes flight',async({page})=>{
 const ids=await street(page);
 await page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  g.placePlayer(2500,g.groundAt(2500,1732.25,20)+.025,1732.25);
  w.setCharHeading(ped,90);
  const crowd=g.pedestrians(),warn=crowd.onFleeVehicleThreat;
  g.flightWarnings=[];
  crowd.onFleeVehicleThreat=(car:any,source:any)=>{
   if(source===m.peds.entity(ped))g.flightWarnings.push(m.vehicles.handleOf(car));
   warn?.(car,source);
  };
  w.givePedSequence(ped,[{kind:'fleePedAnyMeans',threat:1,radius:200,time:9999999,shootWhileFleeing:true,
   shootTime:3000,shootRecoverTime:1000,stealCarDistance:10},{kind:'standStill',time:-1}],false,0x618);
 },ids);
 await page.waitForFunction(({ped})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.runtime.world.scriptTaskStatus(ped,0x618)===1&&m.peds.entity(ped)?.order?.kind==='smartFlee';
 },ids,{timeout:4000});
 await page.evaluate(({near})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.protectedWarnings=[...g.flightWarnings];
  m.vehicles.markNoLongerNeeded(near);
 },ids);
 const read=()=>page.evaluate(({ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(ped);
  return {protected:g.protectedWarnings,warnings:g.flightWarnings,order:p?.order?.kind,vehicle:p?.order?.vehicle,
   step:w.pedSequenceProgress(ped),status:w.scriptTaskStatus(ped,0x618),ride:w.pedVehicle(ped),
   phase:p?.fleePlayer?.shooting?.phase,errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(read,{timeout:4500,intervals:[25]}).toMatchObject({protected:[],warnings:[ids.near],
  step:0,status:1,order:'enterCar',vehicle:ids.near});
 await page.evaluate(({near,far})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.deleteVehicle(near);w.deleteVehicle(far);
 },ids);
 await expect.poll(read,{timeout:4000}).toMatchObject({order:'smartFlee',phase:'ready',step:0,status:1,ride:undefined,errors:[],faults:[]});
});

for(const leaves of [false,true])test('a fleeing actor '+(leaves?'waits for':'displaces')+' a stopped civilian without losing the sequence',async({page})=>{
 const ids=await stoppedTraffic(page);
 await page.evaluate(async({ped,near,leaves})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  if(leaves){
   const car=m.vehicles.entity(near);
   await g.carEntry().clips.load(car.animGroup);
   g.pedestrians().onFleeVehicleThreat=(vehicle:any)=>{
    if(vehicle===car){g.traffic().onLeaveCarAndFlee(car);g.sawExit=car.driverLeaving;}
   };
  }
  g.placePlayer(2500,g.groundAt(2500,1732.25,20)+.025,1732.25);
  w.setPedRelationship(ped,2,5);w.setCharHeading(ped,90);
  w.givePedSequence(ped,[{kind:'fleePedAnyMeans',threat:1,radius:200,time:9999999,shootWhileFleeing:true,
   shootTime:3000,shootRecoverTime:1000,stealCarDistance:10}],false,0x618);
 },{...ids,leaves});
 if(leaves)await page.waitForFunction(()=>(window as any).__game.sawExit,undefined,{timeout:3000});
 const read=()=>page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(near);
  const former=g.pedestrians().people.filter((p:any)=>p.lastVehicle===car).map((p:any)=>[p.health,p.armour]);
  return {former,ride:w.pedVehicle(ped),driver:m.peds.driverOf(near),step:w.pedSequenceProgress(ped),status:w.scriptTaskStatus(ped,0x618),
   traffic:g.traffic().hasDriver(car),mission:g.scriptCars().mission(car),...g.scriptCars().autopilotSettings(car),speed:w.vehicleSpeed(near),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 await expect.poll(read,{timeout:18000}).toMatchObject({driver:ids.ped,ride:ids.near,former:[[83,17]],traffic:false,
  mission:'cruise',cruiseSpeed:40,drivingStyle:2,step:0,status:1,errors:[],faults:[]});
 await expect.poll(async()=>(await read()).speed,{timeout:7000}).toBeGreaterThan(2);
 console.log('occupied escape',JSON.stringify(await read()));
});

test('the ten-second theft deadline aborts entry without warping the fleeing actor',async({page})=>{
 const ids=await street(page);
 await page.waitForFunction(({near})=>(window as any).__game.missionForProfiling().vehicles.entity(near).canStepOut(),ids);
 await page.evaluate(({ped,near})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  g.placePlayer(2500,g.groundAt(2500,1732.25,20)+.025,1732.25);
  m.vehicles.markNoLongerNeeded(near);w.setCharHeading(ped,90);
  w.givePedSequence(ped,[{kind:'fleePedAnyMeans',threat:1,radius:200,time:9999999,shootWhileFleeing:false,
   shootTime:0,shootRecoverTime:0,stealCarDistance:10}],false,0x618);
 },ids);
 await page.waitForFunction(({ped})=>(window as any).__game.missionForProfiling().peds.entity(ped)?.order?.kind==='enterCar',ids,{timeout:5000});
 const result=await page.evaluate(({ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Let the normal simulation initiate boarding, then advance only the script
  // clock so the pedestrian stays away from the door across the deadline.
  const order=()=>m.peds.entity(ped)?.order?.kind;
  const start=order(),remaining=m.runners.get(ped).step.remaining;
  m.processRunners(remaining-.01);const before=order();
  m.processRunners(.02);
  return {start,remaining,before,after:order(),ride:w.pedVehicle(ped),step:w.pedSequenceProgress(ped),status:w.scriptTaskStatus(ped,0x618),
   errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
 expect(result.remaining).toBeGreaterThan(9);expect(result.remaining).toBeLessThanOrEqual(10);
 expect(result).toMatchObject({start:'enterCar',before:'enterCar',after:'smartFlee',ride:undefined,step:0,status:1,errors:[],faults:[]});
});

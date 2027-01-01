import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function stage(page:Page,{lock=1,passenger=false,ambient=false,approach=false,npc=false,melee=false}={}){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 return page.evaluate(async({lock,passenger,ambient,approach,npc,melee,arrest,lockDoors})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame);
  const car=m.vehicles.create(596,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(car);
  const v=m.vehicles.entity(car);
  await entry.clips.load(v.animGroup);
  const driver=npc?m.peds.createInCar(4,'MALE01',car,'driver'):1;
  if(passenger)w.warpPedIntoCarAsPassenger(1,car,0);
  else if(!npc)w.warpPedIntoCar(1,car);
  const ready=g.gameTimeMs()+6000;
  while((!v.canStepOut()||!v.wheelGround.some(Boolean)||npc&&!m.peds.entity(driver))&&g.gameTimeMs()<ready)await frame();
  if(!v.canStepOut()||w.pedVehicle(driver)!==car)throw Error('Expected suspect seated in a stopped patrol car');
  const point=v.worldPoint(entry.doorPoint(v,'left')),centre=v.car.body.translation();
  const dx=point.x-centre.x,dz=point.z-centre.z,scale=approach?3.85/Math.hypot(dx,dz)-1:.75/Math.hypot(dx,dz);
  const x=point.x+dx*scale,z=point.z+dz*scale,y=g.groundAt(x,z,point.y+5);
  if(y==null)throw Error('No standing room near driver door');
  const space=Uint8Array.of(lockDoors&255,lockDoors>>8,1,0,0,0,0,4,lock,0x4e,0);
  new DataView(space.buffer).setInt32(3,car,true);
  m.runtime.start(0,[],{space}).thread.run(g.gameTimeMs(),100,1);
  if(w.vehicleDoorLockStatus(car)!==lock)throw Error('LOCK_CAR_DOORS did not set expected mode');
  if(ambient){
   g.setWantedLevel(2);
   if(!await g.placeCop(x,y+.05,z))throw Error('Expected police pursuit');
   return {actor:-1,car,driver};
  }
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:y});
  while(!m.peds.entity(actor)&&g.gameTimeMs()<ready)await frame();
  g.setWantedLevel(0);
  if(melee)w.givePedWeapon(actor,3,1);else w.givePedWeapon(actor,22,50);
  const officer=m.peds.entity(actor);
  const start=()=>w.givePedScriptedTask(actor,{kind:'arrestPed',target:driver},arrest);
  start();
  g.__doorAttempt={start,sample:()=>({
   now:g.gameTimeMs(),
   openRemaining:officer.order?.door?.phase==='open'?(officer.order.door.clip.clip.duration-officer.order.door.time)*1000:0,
   distance:Math.hypot(officer.actor.player.position.x-centre.x,officer.actor.player.position.z-centre.z),
   phase:officer.order?.door?.phase,dragging:!!officer.order?.door?.drag,clip:officer.view.reactionName,waiting:!!officer.order?.waitingForExit,
   status:w.scriptTaskStatus(actor,arrest),attacking:officer.retaliate>0||!!officer.fight,
   ammo:w.pedWeaponAmmo(actor,22),arrested:g.state().wanted.arrested,seated:w.pedVehicle(1)===car,
   occupied:v.occupied,exit:entry.phase,brake:!!v.arrestedDriver,left:Math.abs(v.doors[2].ratio),right:Math.abs(v.doors[3].ratio),
  })};
  return {actor,car,driver};
 },{lock,passenger,ambient,approach,npc,melee,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR'),lockDoors:scmOpcode('LOCK_CAR_DOORS')});
}

for(const phase of ['approach','open'])test(`an officer in the ${phase} phase sees CJ leave during an arrest`,async({page})=>{
 test.setTimeout(120000);
 const {car}=await stage(page,{approach:phase==='approach'});
 const result=await page.evaluate(async({car,leave,phase})=>{
  const g=(window as any).__game,{sample}=g.__doorAttempt,w=g.missionForProfiling().runtime.world;
  const frame=()=>new Promise(requestAnimationFrame),until=g.gameTimeMs()+6000;
  while(sample().phase!==phase&&g.gameTimeMs()<until)await frame();
  const opening=sample();
  w.givePedScriptedTask(1,{kind:'leaveCar',vehicle:car},leave);
  const rows=[];
  while(g.gameTimeMs()<until&&sample().seated){await frame();rows.push(sample());}
  const during=rows.filter(r=>r.seated&&r.exit==='getOut');
  const released=sample(),end=g.gameTimeMs()+1500;
  while(!sample().attacking&&g.gameTimeMs()<end)await frame();
  return {opening,frames:during.length,wait:during.find(r=>r.waiting),arrest:during.find(r=>r.arrested),
   firstCombat:during.find(r=>r.attacking||r.ammo!==opening.ammo),firstAfterOpen:rows.find(r=>r.phase!=='open'),
   stillOpening:during.some(r=>r.phase==='open'&&r.clip==='car_open_lhs'),released,after:sample()};
 },{car,phase,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('leave',JSON.stringify(result));
 expect(result.opening).toMatchObject({phase,seated:true,arrested:false});
 if(phase==='approach'){
  expect(result.opening.distance).toBeGreaterThan(3);
  expect(result.opening.distance).toBeLessThan(4);
  expect(result.firstCombat).toBeUndefined();
  expect(result.wait).toMatchObject({attacking:false,arrested:false,status:1});
 }else{
  // The open clip refuses urgent interruption. The cop may fight again
  // on completion, but CJ is leaving and cannot be arrested at the wheel.
  expect(result.opening.openRemaining).toBeGreaterThan(0);
  expect(result.stillOpening).toBe(true);
  expect(result.wait).toBeUndefined();
  const until=Math.min(result.opening.now+result.opening.openRemaining,result.released.now);
  expect(result.firstAfterOpen.now).toBeGreaterThanOrEqual(until-34);
  if(result.firstCombat)expect(result.firstCombat.now).toBeGreaterThanOrEqual(until-34);
 }
 expect(result.frames).toBeGreaterThan(3);
 expect(result.arrest).toBeUndefined();
 expect(result.released.seated).toBe(false);
 expect(result.after).toMatchObject({attacking:true,waiting:false,arrested:false,status:1});
});

test('068B makes the officer wait while CJ is still in the timed passenger seat task',async({page})=>{
 test.setTimeout(120000);
 const {car}=await stage(page,{approach:true,passenger:true});
 const result=await page.evaluate(async({car,leave})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,{sample}=g.__doorAttempt;
  const frame=()=>new Promise(requestAnimationFrame),end=g.gameTimeMs()+6000;
  while(sample().phase!=='approach'&&g.gameTimeMs()<end)await frame();
  // The front passenger has a 250–749 ms CarDriveTimed under LeaveCar.
  // Catch the wait before CarEntry starts playing any exit animation.
  w.givePedScriptedTask(-1,{kind:'everyoneLeaveCar',vehicle:car},leave);
  const pending=!w.pedIsSittingInCar(1,car)&&w.pedVehicle(1)===car;
  let early,getOut;
  while(sample().seated&&g.gameTimeMs()<end){
   const s=sample();
   if(s.waiting&&!s.exit)early??=s;
   if(s.exit==='getOut')getOut??=s;
   await frame();
  }
  return {pending,early,getOut,released:sample()};
 },{car,leave:scmOpcode('TASK_EVERYONE_LEAVE_CAR')});
 console.log('068B arrest',JSON.stringify(result));
 expect(result.pending).toBe(true);
 expect(result.early).toMatchObject({waiting:true,seated:true,arrested:false,ammo:50});
 expect(result.getOut).toMatchObject({waiting:true,seated:true,arrested:false,ammo:50});
 expect(result.released).toMatchObject({seated:false,arrested:false});
});

for(const melee of [false,true])test(melee?
 'unlocked reboarding after lock denial lets a nightstick officer pull CJ out without inventing an arrestable fall':
 'a locked-out arrest task remembers the same car after reboarding until a fresh order',async({page})=>{
 test.setTimeout(120000);
 const {actor,car}=await stage(page,{lock:2,melee});
 const result=await page.evaluate(async({actor,car,melee})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,{sample,start}=g.__doorAttempt;
  const frame=()=>new Promise(requestAnimationFrame);
  const until=g.gameTimeMs()+6000;
  while(sample().phase!=='locked'&&g.gameTimeMs()<until)await frame();
  const locked=sample(),weapon=w.pedActiveWeapon(actor).type;
  while(sample().phase==='locked'&&g.gameTimeMs()<until)await frame();
  const failed=sample();
  w.setVehicleDoorLock(car,1);
  w.warpPedFromCarToCoord(1,2510,-1680,13.5);
  const pause=g.gameTimeMs()+150;
  while(g.gameTimeMs()<pause)await frame();
  const out=sample();
  if(melee){
   g.missionForProfiling().runtime.game.playerInfo.canDoDriveBy=true;
   w.givePedWeapon(1,22,30);w.givePedWeapon(1,32,60);w.givePedWeapon(1,31,120);
   w.setPedCurrentWeapon(1,31);
  }
  w.warpPedIntoCar(1,car);
  // The refused car cannot get another OpenDriverDoor 722. KillPedOnFoot
  // can still choose 703 to pull out the driver if entry is now possible.
  const end=g.gameTimeMs()+(melee?8000:2200);
  const selected=()=>w.pedActiveWeapon(1).type;
  const seatedWeapon=selected(),during=new Set<number>();
  let pull,recovery,repeat=false,freeWeapon=false;
  while(g.gameTimeMs()<end){
   const s=sample();
   if((s.phase==='open'||s.phase==='locked')&&!s.dragging)repeat=true;
   if(w.pedHasWeapon(actor,25)||s.ammo>50||melee&&!s.arrested&&w.pedHasWeapon(actor,22))freeWeapon=true;
   if(s.exit==='draggedOut'){
    if(!pull&&/pullout/i.test(s.clip)){pull=s;w.setPedCurrentWeapon(1,22);}
    during.add(selected());
   }
   if(!s.seated&&g.sim.knockdown>0){
    recovery={...s,fall:g.sim.playerSimpleFall,lie:g.sim.knockdownLie};
    break;
   }
   if(s.arrested)break;
   await frame();
  }
  const same=sample();
  if(!melee&&!same.arrested){
   w.clearPedTasks(actor);start();
   const restart=g.gameTimeMs()+4500;
   while(!sample().arrested&&g.gameTimeMs()<restart)await frame();
  }
  return {locked,weapon,failed,out,pull,recovery,repeat,freeWeapon,same,seatedWeapon,during:[...during],afterWeapon:selected(),restarted:sample()};
 },{actor,car,melee});
 console.log('lock',JSON.stringify(result));
 expect(result.weapon).toBe(melee?3:22);
 expect(result.locked).toMatchObject({phase:'locked',clip:expect.stringMatching(/locked.*lhs/i)});
 expect(result.failed).toMatchObject({arrested:false,seated:true,left:0,right:0});
 expect(result.out.seated).toBe(false);
 expect(result.repeat).toBe(false);
 expect(result.freeWeapon).toBe(false);
 if(melee){
  expect(result.pull).toMatchObject({seated:true,arrested:false,clip:expect.stringMatching(/pullout.*lhs/i)});
  expect(result.seatedWeapon).toBe(32);
  expect(result.during).toEqual([32]);
  expect(result.afterWeapon).toBe(31);
  // 823 leads to 206 (GetUpAndStandStill), with no 207 SimpleFall.
  expect(result.recovery).toMatchObject({fall:false,lie:0,seated:false,occupied:false,arrested:false,status:1});
  expect(result.same).toMatchObject({arrested:false,seated:false,occupied:false,ammo:0});
  return;
 }
 expect(result.same).toMatchObject({arrested:false,seated:true,left:0,right:0,status:1});
 expect(result.restarted).toMatchObject({arrested:true,seated:true,left:1,right:0,clip:'arrestgun'});
});

test('an officer targeting CJ in the passenger seat opens the driver door without braking the car',async({page})=>{
 test.setTimeout(120000);
 await stage(page,{passenger:true});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,{sample}=g.__doorAttempt,end=g.gameTimeMs()+5000;
  while(!sample().arrested&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  return sample();
 });
 console.log('passenger',JSON.stringify(result));
 expect(result).toMatchObject({arrested:true,seated:true,occupied:false,left:1,right:0,brake:false,clip:'arrestgun'});
});

test('LOCK_CAR_DOORS 3 denies player entry but allows an officer to open the door',async({page})=>{
 test.setTimeout(120000);
 await stage(page,{lock:3});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,{sample}=g.__doorAttempt,end=g.gameTimeMs()+4500;
  while(!sample().arrested&&sample().phase!=='failed'&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  return sample();
 });
 console.log('player-only lock',JSON.stringify(result));
 expect(result).toMatchObject({arrested:true,seated:true,occupied:true,left:1,right:0,clip:'arrestgun'});
});

test('ambient pursuit opens the driver door to arrest CJ as a passenger',async({page})=>{
 test.setTimeout(120000);
 const {car}=await stage(page,{passenger:true,ambient:true});
 const result=await page.evaluate(async car=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(car);
  const end=g.gameTimeMs()+6500;
  let opening;
  while(!g.state().wanted.arrested&&g.gameTimeMs()<end){
   const door=g.pedestrians().carArrestState;
   if(door?.phase==='open')opening=door;
   await new Promise(requestAnimationFrame);
  }
  const state=g.state();
  return {opening,arrested:state.wanted.arrested,passenger:m.runtime.world.pedVehicle(1)===car&&!v.occupied,
   left:Math.abs(v.doors[2].ratio),right:Math.abs(v.doors[3].ratio),brake:!!v.arrestedDriver,
   arrestClip:state.pedestrians.people.some((p:any)=>p.officer&&p.reaction==='arrestgun')};
 },car);
 console.log('ambient',JSON.stringify(result));
 expect(result).toMatchObject({opening:{side:'left',clip:expect.stringMatching(/open.*lhs/i)},
  arrested:true,passenger:true,left:1,right:0,brake:false,arrestClip:true});
});

test('06E4 keeps the NPC driver target while the on-foot model loads after exit',async({page})=>{
 test.setTimeout(120000);
 const handles=await stage(page,{npc:true,approach:true});
 const result=await page.evaluate(async({actor,car,driver,leave,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame),cop=m.peds.entity(actor),rider=m.peds.entity(driver);
  const timeout=g.gameTimeMs()+7000;
  while(cop.order?.door?.phase!=='approach'&&g.gameTimeMs()<timeout)await frame();
  if(cop.order?.door?.phase!=='approach')throw Error('Expected an approach to the occupied driver seat');
  // Hold just this rider's model request. The mission keeps its handle but
  // neither a seat nor an on-foot body exists until the normal load resumes.
  let resume!:()=>void,held=false;
  const gate=new Promise<void>(resolve=>{resume=resolve;}),spawn=m.world.spawnScriptPed;
  m.world.spawnScriptPed=async(type:number,model:unknown,at:unknown,leaving:unknown)=>{
   if(leaving===rider){held=true;await gate;}
   return spawn(type,model,at,leaving);
  };
  const sample=()=>({exists:m.peds.exists(driver),ready:m.peds.settledFor(driver),body:!!m.peds.entity(driver),
   seated:!!m.peds.rideOf(driver),status:w.scriptTaskStatus(actor,arrest),target:cop.order?.target,
   pursuing:cop.retaliate>0&&cop.foe===m.peds.entity(driver),arrested:!!cop.order?.arrest});
  w.givePedScriptedTask(driver,{kind:'leaveCar',vehicle:car},leave);
  let gap,waited=false;
  try{
   while(!held&&g.gameTimeMs()<timeout){await frame();waited||=!!cop.order?.waitingForExit;}
   if(!held)throw Error('The rider never requested an on-foot model');
   const until=g.gameTimeMs()+300;
   while(g.gameTimeMs()<until)await frame();
   gap=sample();
  }finally{m.world.spawnScriptPed=spawn;resume();}
  const end=g.gameTimeMs()+3000;
  while((!m.peds.entity(driver)?.actor||!sample().pursuing)&&g.gameTimeMs()<end)await frame();
  const after=sample();
  w.deletePed(driver);
  const deleted=g.gameTimeMs()+1000;
  while(w.scriptTaskStatus(actor,arrest)!==7&&g.gameTimeMs()<deleted)await frame();
  return {waited,gap,after,deleted:{exists:m.peds.exists(driver),status:w.scriptTaskStatus(actor,arrest)}};
 },{...handles,leave:scmOpcode('TASK_LEAVE_CAR'),arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('NPC exit',JSON.stringify(result));
 expect(result.waited).toBe(true);
 expect(result.gap).toMatchObject({exists:true,ready:false,body:false,seated:false,status:1,target:handles.driver,arrested:false});
 expect(result.after).toMatchObject({ready:true,body:true,seated:false,status:1,target:handles.driver,pursuing:true,arrested:false});
 expect(result.deleted).toEqual({exists:false,status:7});
});

test('06E4 sends a locked-out officer into combat against the NPC driver’s vehicle',async({page})=>{
 test.setTimeout(120000);
 const handles=await stage(page,{npc:true,lock:2});
 const result=await page.evaluate(async({actor,driver,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),{sample}=g.__doorAttempt;
  const officer=m.peds.entity(actor),body=m.vehicles.entity(car).car.body;
  // Put CJ across the street, perpendicular to the door-to-car line.
  g.placePlayer(2499,g.groundAt(2499,1690,30)+.05,1690);
  w.setPedAccuracy(actor,100);
  w.setPedHealth(driver,1000);
  w.setPedSuffersCriticalHits(driver,false);
  const frame=()=>new Promise(requestAnimationFrame),until=g.gameTimeMs()+6000;
  while(sample().phase!=='locked'&&g.gameTimeMs()<until)await frame();
  const locked=sample(),vehicleHealth=w.vehicleHealth(car),playerHealth=w.pedHealth(1);
  const onShot=crowd.onShot,shots:{car:number;cj:number}[]=[];
  crowd.onShot=(from:any,to:any,type:number,hit:boolean,source:any,...extra:unknown[])=>{
   if(source?.id==='ped:'+officer.id&&type===22){
    const x=to.x-from.x,z=to.z-from.z;
    const alignment=(p:any)=>(x*(p.x-from.x)+z*(p.z-from.z))/(Math.hypot(x,z)*Math.hypot(p.x-from.x,p.z-from.z));
    shots.push({car:alignment(body.translation()),cj:alignment(g.sim.player.position)});
   }
   return onShot?.(from,to,type,hit,source,...extra);
  };
  try{
   while(sample().phase==='locked'&&g.gameTimeMs()<until)await frame();
   const end=g.gameTimeMs()+3000;
   while(shots.length<2&&!sample().arrested&&g.gameTimeMs()<end)await frame();
   return {locked,shots,after:sample(),vehicleDamage:vehicleHealth-w.vehicleHealth(car),playerDamage:playerHealth-w.pedHealth(1),
    driverArrested:w.hasCharBeenArrested(driver),seated:w.pedVehicle(driver)===car};
  }finally{crowd.onShot=onShot;}
 },handles);
 console.log('NPC locked',JSON.stringify(result));
 expect(result.locked).toMatchObject({phase:'locked',ammo:50});
 expect(result).toMatchObject({driverArrested:false,seated:true,playerDamage:0,after:{status:1,arrested:false,left:0,right:0}});
 expect(result.after.ammo).toBeLessThan(50);
 expect(result.shots.some(shot=>shot.car>.7)).toBe(true);
 for(const shot of result.shots)expect(shot.car).toBeGreaterThan(shot.cj);
});

test('scripted cancellation releases the driver door to a waiting pursuit officer',async({page})=>{
 test.setTimeout(120000);
 const {actor,car}=await stage(page);
 const result=await page.evaluate(async({actor,car,clear})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(car),entry=g.carEntry();
  const frame=()=>new Promise(requestAnimationFrame),{sample}=g.__doorAttempt,crowd=g.pedestrians();
  const end=g.gameTimeMs()+5000;
  while(sample().phase!=='open'&&g.gameTimeMs()<end)await frame();
  // Both officers can reach the same door. Spawn the second just along the sill.
  const point=v.worldPoint(entry.doorPoint(v,'left')),z=point.z+.4;
  g.setWantedLevel(2);
  if(!await g.placeCop(point.x,g.groundAt(point.x,z,point.y+5)+.05,z))throw Error('Expected police pursuit');
  while(crowd.carArrestState?.phase!=='waitForDoor'&&sample().phase==='open'&&g.gameTimeMs()<end)await frame();
  const owner=sample(),waiting=crowd.carArrestState,busy=entry.isSeatDoorInUse(v,'driver');
  const space=Uint8Array.of(clear&255,clear>>8,1,0,0,0,0,0x4e,0);
  new DataView(space.buffer).setInt32(3,actor,true);
  m.runtime.start(0,[],{space}).thread.run(g.gameTimeMs(),100,1);
  const released=!entry.isSeatDoorInUse(v,'driver'),status=sample().status;
  let opening;
  while(!g.state().wanted.arrested&&g.gameTimeMs()<end){
   const door=crowd.carArrestState;
   if(door?.phase==='open')opening=door;
   await frame();
  }
  return {owner,waiting,busy,released,status,opening,arrested:g.state().wanted.arrested};
 },{actor,car,clear:scmOpcode('CLEAR_CHAR_TASKS_IMMEDIATELY')});
 console.log('arrest handoff',JSON.stringify(result));
 expect(result).toMatchObject({owner:{phase:'open',arrested:false},waiting:{side:'left',phase:'waitForDoor'},
  busy:true,released:true,status:7,opening:{side:'left',officer:result.waiting?.officer},arrested:true});
});

test('06E4 outside the pursuit roster attacks the car when CJ boards during foot combat',async({page})=>{
 test.setTimeout(90000);
 const {actor,car}=await stage(page,{approach:true});
 const result=await page.evaluate(async({actor,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const officer=m.peds.entity(actor),vehicle=m.vehicles.entity(car);
  w.clearPedTasks(actor);
  w.warpPedFromCarToCoord(1,2510,-1680,13.5);
  const frame=()=>new Promise(requestAnimationFrame);
  const start=g.gameTimeMs();
  g.__doorAttempt.start();
  while(!officer.order?.footCombat&&g.gameTimeMs()-start<2500)await frame();
  if(!officer.order?.footCombat)throw Error('Expected an arrest on foot');
  const order=officer.order;
  w.warpPedIntoCar(1,car);
  const health=vehicle.health,boarded=g.gameTimeMs();
  while(vehicle.health===health&&!order.door&&g.gameTimeMs()-boarded<6000)await frame();
  return {same:officer.order===order,attacking:order.attack?.car===vehicle,door:!!order.door,
   weapon:officer.weaponType,damage:health-vehicle.health,driver:w.vehicleDriver(car),skipped:m.snapshot().skipped};
 },{actor,car});
 console.log('Boarding during arrest',result);
 expect(result).toMatchObject({same:true,attacking:true,door:false,weapon:22,driver:1,skipped:[]});
 expect(result.damage).toBeGreaterThan(0);
});

test('after CJ boards, only the two closest armed street officers approach the car door',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await g.carEntry().clips.load(car.animGroup);
  const frame=()=>new Promise(requestAnimationFrame);
  const ready=g.gameTimeMs()+6000;
  while(!car.wheelGround.some(Boolean)&&g.gameTimeMs()<ready)await frame();
  const centre=car.body.translation();
  g.placePlayer(centre.x-3,centre.y,centre.z);
  g.sim.playerCanBeDamaged=false;
  const cops:any[]=[];
  for(const [dx,dz] of [[-8,2],[-12,-2],[-17,8]]){
   const x=centre.x+dx,z=centre.z+dz;
   const officer=await crowd.spawnOfficer('lapd1',22,{x,y:g.groundAt(x,z,centre.y+5)+.05,z},0);
   const cop=crowd.people.find((p:any)=>p.id===officer);
   if(!cop)throw Error('Missing officer');
   cops.push(cop);
  }
  g.setWantedLevel(3);
  const start=g.gameTimeMs();
  while(!cops.every(p=>crowd.pursuers.has(p)&&crowd.pursuitDoors.has(p)&&p.copWeapon==='pistol')){
   if(g.gameTimeMs()-start>3500)throw Error('The three armed officers did not join the foot pursuit');
   await frame();
  }
  w.warpPedIntoCar(1,id);
  const boarded=g.gameTimeMs();
  while(g.gameTimeMs()-boarded<300)await frame();
  const sample=()=>cops.map(p=>{
   const task=crowd.pursuitDoors.get(p);
   return {chasing:crowd.pursuers.has(p),door:task?.door?.car===car,attack:task?.attackVehicle===car};
  });
  const first=sample(),x=centre.x+3,z=centre.z;
  // Move the third officer closer than both openers. An active
  // DestroyCar task should not rerun the foot-combat selection.
  crowd.placeScriptedPed(cops[2],{x,y:g.groundAt(x,z,centre.y+5),z});
  const moved=g.gameTimeMs();
  while(g.gameTimeMs()-moved<250)await frame();
  const close=sample()[2],eligible=crowd.canPullOccupant(cops[2]);
  w.warpPedFromCarToCoord(1,2510,-1680,13.5);
  const left=g.gameTimeMs();
  while(g.gameTimeMs()-left<250)await frame();
  return {first,eligible,close,released:sample()[2]};
 });
 console.log('On boarding',result);
 expect(result.first).toEqual([{chasing:true,door:true,attack:false},{chasing:true,door:true,attack:false},
  {chasing:true,door:false,attack:true}]);
 expect(result.eligible).toBe(true);
 expect(result.close).toEqual(result.first[2]);
 expect(result.released).toEqual({chasing:true,door:false,attack:false});
});

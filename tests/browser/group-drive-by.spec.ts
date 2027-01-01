import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
const state=(page:Page)=>page.evaluate(()=>(window as any).__game.state());
// CTaskAllocatorKillThreatsDriveby: a member of CJ's group riding in his car, not driving it, fires out of the window
// at a ped attacking CJ within 60 units (SWEET3: "Gang members in your car will open fire on threats if you're close
// enough"), and stops once the threat is gone.
for(const [model,rightSeat] of [[492,0],[445,2]] as const)
test(`a homie riding in CJ's car shoots at the ped attacking CJ (model ${model})`,async({page},info)=>{
 test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await expect.poll(async()=>(await state(page)).player.grounded,{timeout:60000}).toBe(true);
 // On Grove Street's road: CJ drives the Greenwood or Admiral, with a Grove member on the right.
 const setup=await page.evaluate(({model,rightSeat})=>{const g=(window as any).__game,m=g.missionForProfiling(),a=m.adapterRef;
  a.setPedCoordinates(1,2470,-1660,-100);
  const car=a.createCar(model,2470,-1664,-100),homie=m.peds.create(8,'FAM1',{x:2468,y:-1664,z:-100}),foe=m.peds.create(7,'BALLAS1',{x:2470,y:-1648,z:-100});
  return {car,homie,foe,rightSeat};},{model,rightSeat});
 await page.waitForFunction(s=>{const m=(window as any).__game.missionForProfiling();return !!m.vehicles.entity(s.car)?.car?.body&&!!m.peds.entity(s.homie)&&!!m.peds.entity(s.foe);},setup,{timeout:60000});
 await page.waitForTimeout(1500);
 await page.evaluate(s=>{const g=(window as any).__game,m=g.missionForProfiling(),a=m.adapterRef;
  // Isolate the response to an attack. A Families passenger can independently spot the Balla
  // and fire before the attack starts, covered by rider-threat-drive-by.spec.ts.
  m.runtime.world.givePedScriptedTask(s.homie,{kind:'togglePedThreatScanner',onFoot:false,inCar:false,duringScriptTask:false},0x688);
  a.givePedWeapon(s.homie,32,30000);a.warpPedIntoCar(1,s.car);a.setGroupMember(a.getPlayerGroup(0),s.homie);a.warpPedIntoCarAsPassenger(s.homie,s.car,s.rightSeat);},setup);
 await expect.poll(()=>page.evaluate(s=>{const m=(window as any).__game.missionForProfiling();return m.adapterRef.pedVehicle?.(s.homie)??0;},setup),{timeout:15000}).toBeGreaterThan(0);
 // Nobody threatens yet: the homie rides with his hands in.
 await page.waitForTimeout(1500);
 const rider=()=>page.evaluate(s=>{const e=(window as any).__game.missionForProfiling().peds.entity(s.homie);return {side:e?.driveBy?.side,group:e?.groupDriveBy??null,shots:e?.driveBy?.shots??0};},setup);
 expect(await rider()).toMatchObject({group:null,shots:0});
 // Keep the attacker in the same sector while both passengers engage.
 const moveAttacker=(x:number)=>page.evaluate(({s,x})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const p=m.vehicles.entity(s.car).worldPoint({x,y:0,z:.75});
  w.setPedCoordinates(s.foe,p.x,-p.z,-100);
  w.freezePedPosition(s.foe,true);
  w.setPedProofs(s.foe,{bullet:true,fire:true,explosion:true,collision:true,melee:true});
  w.givePedScriptedTask(s.foe,{kind:'killPedOnFoot',target:1,time:-1,flags:0,actionDelay:0,actionChance:0,mustBeOnFoot:true},0x05e2);
 },{s:setup,x});
 await moveAttacker(12);
 await expect.poll(async()=>(await rider()).group,{timeout:10000}).not.toBeNull();
 await expect.poll(async()=>(await rider()).shots,{timeout:20000}).toBeGreaterThan(0);
 // A Grove member recruited off the street rides in the back with his pistol: he takes part too.
 await page.evaluate(async()=>{
  const g=(window as any).__game,weapon=await g.pedestrians().catalog.armedWith(22,false,1);
  g.carEntry().passengers.push({modelRef:'FAM2',seat:2,follow:true,gang:1,keep:{weapon}});
 });
 const crew=()=>page.evaluate(()=>{const p=(window as any).__game.carEntry().passengers.find((p:any)=>p.seat===2);return {side:p?.driveBy?.side,group:p?.groupDriveBy??null,shots:p?.driveBy?.shots??0};});
 await expect.poll(async()=>(await crew()).group,{timeout:10000}).not.toBeNull();
 await expect.poll(async()=>(await crew()).shots,{timeout:20000}).toBeGreaterThan(0);
 // The same threat can change the aim direction, but each shooter leans out of his own window.
 expect(await rider()).toMatchObject({group:`ped:${setup.foe}`,side:'right'});
 expect(await crew()).toMatchObject({group:`ped:${setup.foe}`,side:'left'});
 const poses=()=>page.evaluate(s=>{
  const g=(window as any).__game,car=g.missionForProfiling().vehicles.entity(s.car).car;
  const seats=g.occupants(),body=car.body.handle;
  return [`script:${body}:${s.rightSeat}`,`passenger:${body}:2`].map(key=>{
   const actor=seats.views.get(key),spine=actor?.view.bonePosition(3);
   return {clip:actor?.gun&&seats.bonePoseOf(key,24)?.clip,x:spine&&car.root.worldToLocal(spine).x};
  });
 },setup);
 // Measure the torso in vehicle space. A reversed roof animation moves
 // a passenger through the centre of the car instead of out of his window.
 const checkWindows=async(direction:'left'|'right',clips:string[])=>{
  await expect.poll(async()=>{
   const pair=await poses();
   return {clips:pair.map(p=>p.clip),ownSides:pair[0].x>0&&pair[1].x<0};
  },{timeout:10000}).toEqual({clips,ownSides:true});
  console.log('passenger windows',model,direction,await poses());
  await page.screenshot({path:info.outputPath(direction+'.png')});
 };
 await checkWindows('right',['gang_drivebyrhs','gang_drivebytop_lhs']);
 await moveAttacker(-12);
 await checkWindows('left',['gang_drivebytop_rhs','gang_drivebylhs']);
 // The threat gone, the drive-by ends.
 await page.evaluate(s=>{(window as any).__game.missionForProfiling().adapterRef.deletePed(s.foe);},setup);
 await expect.poll(async()=>(await rider()).group,{timeout:10000}).toBeNull();
 await expect.poll(async()=>(await crew()).group,{timeout:10000}).toBeNull();
 // SWEET4's Ballas go for the car instead (TASK_DESTROY_CAR): that is a threat too.
 const wrecker=await page.evaluate(()=>(window as any).__game.missionForProfiling().peds.create(7,'BALLAS1',{x:2470,y:-1648,z:-100}));
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),wrecker,{timeout:60000});
 await page.waitForTimeout(1500);
 expect(await rider()).toMatchObject({group:null,shots:0});
 await page.evaluate(({wrecker,car})=>{(window as any).__game.missionForProfiling().runtime.world.givePedScriptedTask(wrecker,{kind:'destroyCar',vehicle:car},0x0672);},{wrecker,car:setup.car});
 await expect.poll(async()=>(await rider()).group,{timeout:10000}).toBe(`ped:${wrecker}`);
 expect(errors).toEqual([]);
});

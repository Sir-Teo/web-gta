import {casino,visitCaligulas} from './fourDragons';
import {campaign,checkpoint,loadCountryside} from './countryside';
import {test,recordScenario,finishScenario,scenarioTimeout} from './recordScenario';
import {expect,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test('CASINO5 reveals the hostage, runs its closing scene and registers the mission pass',async({page})=>{
 test.setTimeout(scenarioTimeout(210000));
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:scenarioTimeout(60000)});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const game=(window as any).__game;
  return game?.state().player.grounded&&!game.state().terrainHold;
 },undefined,{timeout:scenarioTimeout(45000)});
 await recordScenario(page,89,'city unlocked, player travel and simulated vehicle hits');
 const initial=await page.evaluate(({city,progress,respect})=>{
  const {runtime}=(window as any).__game.missionForProfiling();
  runtime.game.stats.set(city,3);
  const initial={progress:runtime.game.stats.get(progress),respect:runtime.game.stats.get(respect)};
  runtime.loadAndLaunchMission(89);
  return initial;
 },{city:STAT_CITY_UNLOCKED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION});

 await rescue(page,initial,false);
 expect(errors).toEqual([]);
});

test.describe('Caligula’s after Don Peyote',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('call 47 leads to Intensive Care and the saved ambulance reward',async({page},info)=>{
  const slot=process.env.SWEEP_INTENSIVE_FROM;
  test.skip(!slot,'Supply the ranch save after call 47');
  test.setTimeout(360000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const before=await loadCountryside(page,slot!);
  expect(before.pass).toBe('CASINO4');
  await visitCaligulas(page,89,'Don Peyote slot after call 47. Assisted travel, car entry, aiming and ambulance pursuit. Opening scene skip.');
  await rescue(page,before,true);
  await finishScenario(page);
  await checkpoint(page,info,'intensive',(await casino(page)).ranch);
  expect(await campaign(page)).toMatchObject({pass:'CASINO5',passes:before.passes+1,progress:before.progress+1,respect:before.respect+5,cash:before.cash+5000});
  expect(await casino(page)).toMatchObject({stage:5,marker:25,threads:[1,1]});
  expect(errors).toEqual([]);
 });
});

async function rescue(page:Page,initial:{progress:number;respect:number},connected:boolean){
 const opening=()=>page.evaluate(()=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),{runtime}=mission;
  if(!(window as any).__recordScenario&&runtime.game.cutscene.running)game.skipCutscene();
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
  return {ready:!!thread&&thread.ip-thread.base>=979&&mission.playerControl,animation:runtime.game.animBlocks.hasLoaded('GANGS'),
   references:runtime.game.animBlocks.references('GANGS'),gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 });
 await expect.poll(opening,{timeout:scenarioTimeout(40000)}).toEqual({ready:true,animation:true,references:1,gaveUp:[],skipped:[]});

 // Stage the drive to the native meeting marker. The mission runs its own arrival, dialogue and boarding.
 const vehicle=await page.evaluate(async()=>{
  const mission=(window as any).__game.missionForProfiling(),{world}=mission.runtime;
  const car=world.createCar(400,1604.158,1838.765,9.95);
  if(!await mission.vehicles.whenSettled(car))throw Error('The arrival car could not spawn');
  world.warpPedIntoCar(1,car);
  return car;
 });
 if(connected){
  // The mobile opening movie can be skipped. The hospital conversation cannot.
  // Observe the original dialogue loop before CJ gets back in the arrival car.
  await page.waitForFunction(()=>{
   const {runtime}=(window as any).__game.missionForProfiling();
   const t=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
   return t&&runtime.game.widescreenOn&&t.currentInstruction.offset-t.base===1636&&t.locals.getInt32(122*4,true)>=2;
  },undefined,{timeout:scenarioTimeout(25000)});
  await expect(page.getByRole('button',{name:'Skip',exact:true})).toBeHidden();
 }
 const convoy=()=>page.evaluate(()=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),{runtime}=mission,{world}=runtime;
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
  const local=(i:number)=>thread?.locals.getInt32(i*4,true);
  const crews=[0,1,2].map(i=>{
   const vehicle=local(57+i),driver=local(66+i),passenger=local(69+i);
   const car=vehicle!==undefined&&mission.vehicles.entity(vehicle);
   if(!car||!mission.peds.entity(driver)||!mission.peds.entity(passenger))return null;
   return {model:car.modelId,driver:world.vehicleDriver(vehicle)===driver,passenger:mission.peds.occupantOf(vehicle,0)===passenger,
    mission:game.scriptCars().mission(car)};
  });
  return {control:mission.playerControl,vehicle:world.pedVehicle(1),crews,gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 });
 const crew={model:416,driver:true,passenger:true,mission:'cruise'};
 await expect.poll(convoy,{timeout:scenarioTimeout(45000)}).toEqual({control:true,vehicle,crews:[crew,crew,crew],gaveUp:[],skipped:[]});

 // Record a player hit through the vehicle damage system once the mission starts watching the convoy.
 await page.waitForFunction(()=>{
  const {runtime}=(window as any).__game.missionForProfiling();
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
  return !!thread&&thread.ip-thread.base>=3077&&thread.locals.getInt32(74*4,true)===-1;
 });
 const fire=async(slot:number)=>page.evaluate(slot=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const i=(n:number)=>r.missionLocals.getInt32(4*n,true);
  const id=i(slot),car=m.vehicles.entity(id);
  if(!car||!m.playerControl||g.state().terrainHold)return;
  const q=w.vehiclePosition(id),p=w.pedPosition(1);
  const dist=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z),heading=w.vehicleHeading(id)*Math.PI/180;
  if(w.pedVehicle(1)||dist>18||dist<4){
   const x=q.x+Math.sin(heading)*7,y=q.y-Math.cos(heading)*7,z=g.groundAt(x,-y,q.z+3)??q.z;
   if(w.pedVehicle(1))w.warpPedFromCarToCoord(1,x,y,z);
   else w.setPedCoordinates(1,x,y,z);
   return;
  }
  if(!g.sim.player.grounded)return;
  if(w.pedActiveWeapon(1)?.type!==28){w.setPedCurrentWeapon(1,28);return;}
  const fired=g.fireAt(q.x,q.z+.2,-q.y);
  return {fired,selected:i(74),chase:i(80),damage:i(92),ammo:w.pedWeaponAmmo(1,28),dist,health:car.health,speed:Math.hypot(car.body.linvel().x,car.body.linvel().z)};
 },slot);
 if(connected){
  await expect.poll(async()=>{
   const shot=await fire(57);
   if(shot?.fired)console.log('Decoy',JSON.stringify(shot));
   return shot?.selected??-1;
  },{timeout:28000,intervals:[140]}).toBeGreaterThan(0);
 }else await page.evaluate(()=>{
  const mission=(window as any).__game.missionForProfiling();
  const {thread}=mission.runtime.active.find(({thread}:any)=>thread.name==='CASINO5');
  const decoy=mission.vehicles.entity(thread.locals.getInt32(57*4,true));
  decoy.damage(20,undefined,false,undefined,{kind:'bullet',byPlayer:true,weapon:22});
 });
 const hostage=()=>page.evaluate(()=>{
  const mission=(window as any).__game.missionForProfiling(),{runtime,peds}=mission;
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
  if(!thread)return null;
  const local=(i:number)=>thread.locals.getInt32(i*4,true);
  const selected=local(74),hostage=local(72);
  if(selected<1||selected>2||!peds.entity(hostage))return null;
  const ambulance=local(57+selected);
  return {model:peds.modelOf(hostage),seated:peds.occupantOf(ambulance,1)===hostage,
   vehicle:runtime.world.pedVehicle(hostage)===ambulance,gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 });
 await expect.poll(hostage,{timeout:25000}).toEqual({model:290,seated:true,vehicle:true,gaveUp:[],skipped:[]});

 const rescuedAmbulance=await page.evaluate(()=>{
  const {runtime}=(window as any).__game.missionForProfiling();
  const {thread}=runtime.active.find(({thread}:any)=>thread.name==='CASINO5');
  return thread.locals.getInt32((57+thread.locals.getInt32(74*4,true))*4,true);
 });
 const damage=async(amount:number)=>page.evaluate(({vehicle,amount})=>{
  const mission=(window as any).__game.missionForProfiling();
  mission.vehicles.entity(vehicle).damage(amount,undefined,false,undefined,{kind:'bullet',byPlayer:true,weapon:22});
 },{vehicle:rescuedAmbulance,amount});
 const chase=()=>page.evaluate(()=>{
  const {runtime}=(window as any).__game.missionForProfiling();
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
  return {started:thread?.locals.getInt32(80*4,true)===1,damage:thread?.locals.getInt32(92*4,true)??0};
 });
 if(connected){
  const slot=await page.evaluate(()=>57+(window as any).__game.missionForProfiling().runtime.missionLocals.getInt32(74*4,true));
  let last=-1;
  await expect.poll(async()=>{
   const state=await chase();
   if(state.damage>=200)return true;
   const shot=await fire(slot);
   if(shot?.fired&&(state.damage>=last+10||last===-1)){console.log('Ambulance',JSON.stringify(shot));last=state.damage;}
   return false;
  },{timeout:85000,intervals:[96]}).toBe(true);
  expect((await chase()).started).toBe(true);
 }else{
  await damage(20);
  await expect.poll(chase,{timeout:20000}).toMatchObject({started:true});
  // The player keeps up with the ambulance, as he has to in order to hit it: a car left far behind stands still, with its
  // crew never getting out.
  await page.evaluate(({vehicle,rescuedAmbulance})=>{
   const {world}=(window as any).__game.missionForProfiling().runtime,at=world.vehiclePosition(rescuedAmbulance),heading=world.vehicleHeading(rescuedAmbulance);
   const angle=heading*Math.PI/180;
   world.setVehicleCoordinates(vehicle,at.x+Math.sin(angle)*25,at.y-Math.cos(angle)*25,at.z);
   world.setVehicleHeading(vehicle,heading);
  },{vehicle,rescuedAmbulance});
  // Each of the four scripted vehicle hits contributes 50 to the mission's recovery threshold.
  for(let threshold=50;threshold<=200;threshold+=50){
   await damage(1000);
   await expect.poll(async()=>(await chase()).damage).toBeGreaterThanOrEqual(threshold);
  }
 }
 // The recovery loop starts while the driver is still getting out.
 // Wait for the seat before boarding or the closing scene can create
 // a second driver while the first is still attached to the ambulance.
 await page.waitForFunction(vehicle=>{
  const {runtime,peds}=(window as any).__game.missionForProfiling();
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO5')?.thread;
  const offset=thread&&thread.ip-thread.base;
  return offset>=8780&&offset<9817&&!peds.seatTaken(vehicle,'driver');
 },rescuedAmbulance);
 // Stage boarding and the delivery drive at the native drop-off. The closing scene runs at its own pace.
 await page.evaluate(vehicle=>{
  const {world}=(window as any).__game.missionForProfiling().runtime;
  world.warpPedIntoCar(1,vehicle);
  world.setVehicleCoordinates(vehicle,981.424,2132.469,9.82);
 },rescuedAmbulance);
 await expect.poll(()=>page.evaluate(({progress,respect})=>{
  const mission=(window as any).__game.missionForProfiling(),{runtime}=mission;
  return {passed:runtime.game.missionPassedKey,active:runtime.active.some(({thread}:any)=>thread.name==='CASINO5'),
   control:mission.playerControl,progress:runtime.game.stats.get(progress),respect:runtime.game.stats.get(respect),
   gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 },{progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION}),{timeout:scenarioTimeout(75000)}).toEqual({
  passed:'CASINO5',active:false,control:true,progress:initial.progress+1,respect:initial.respect+5,gaveUp:[],skipped:[],
 });
}

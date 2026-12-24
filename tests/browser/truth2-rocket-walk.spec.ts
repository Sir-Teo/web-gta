import {test,expect} from '@playwright/test';
import {endStoryMission,resumeDrawing,stopDrawing} from './freeRoam';
import {missionBotTick} from './missionBot';
import {clearTruthField} from './truthField';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';
import {finishScenario} from './recordScenario';

const resume=process.env.SWEEP_TRUTH_FROM;
if(resume)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

test('TRUTH2 completes its rocket, camper and Doherty handoffs',async({page},info)=>{
 test.setTimeout(resume?740000:150000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 if(resume){
  const start=await loadCountryside(page,resume);
  console.log('before',JSON.stringify(start));
  expect(start).toMatchObject({pass:'BCES4_2',passes:37,progress:35,truth:1,nextTruth:1,choices:[1,1,1,1],saves:15});
  await visit(page,'TRUTH2',start.truthMarker!.position,47);
 }else{
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(47));
 }
 await page.waitForFunction(()=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),runtime=mission.runtime;
  if(runtime.game.cutscene.running){game.skipCutscene();return false;}
  const thread=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2')?.thread;
  return mission.playerControl&&thread?.locals.getInt32(43*4,true)>0;
 });
 if(resume)await clearTruthField(page,info);
 else await page.evaluate(()=>{
  const game=(window as any).__game,{runtime}=game.missionForProfiling();
  const {thread}=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2');
  // Stage the post-field checkpoint. The SCM still controls the camper, the walk and the weapon grant.
  new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset).setInt32(7011*4,0,true);
  for(let crop=43;crop<=86;crop++)runtime.game.radar.clearBlip(thread.locals.getInt32(crop*4,true));
 });
 await page.evaluate(()=>{
  const game=(window as any).__game;
  const floor=game.groundAt(-1075.5,1648,79);
  game.placePlayer(-1075.5,floor??75.1,1648);
 });
 const handoff=()=>page.evaluate(()=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),runtime=mission.runtime;
  const thread=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2')?.thread;
  return {stage:thread?.locals.getInt32(88*4,true),control:mission.playerControl,
   delay:runtime.game.pads.drunkInputDelay[0],intensity:runtime.game.playerInfo.drunkenness,ammo:runtime.world.pedWeaponAmmo(1,35),position:game.state().player.position};
 });
 // The helicopter is already on its way when the launcher is handed over: no drawing, and no screenshot, until it is down.
 await stopDrawing(page);
 await expect.poll(handoff,{timeout:35000}).toMatchObject({stage:5,control:true,ammo:10});
 await page.evaluate(`window.__missionBotTick=${missionBotTick.toString()}`);
 const handles=await page.evaluate(()=>{
  const {runtime}=(window as any).__game.missionForProfiling();
  const {thread}=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2');
  runtime.world.setPedCurrentWeapon(1,35);
  return {camper:thread.locals.getInt32(34*4,true),helicopter:thread.locals.getInt32(35*4,true),truth:thread.globals.getInt32(146*4,true)};
 });
 const launcher=await handoff();
 console.log('launcher',JSON.stringify(launcher));
 if(resume){
  expect(launcher.delay).toBe(4);
  expect(launcher.intensity).toBeGreaterThan(0);
 }
 const aimButton=page.getByRole('button',{name:'Aim',exact:true});
 if(resume)await aimButton.tap({timeout:6000});
 else{
  await page.locator('canvas').first().hover({timeout:8000});
  await page.mouse.down({button:'right'});
 }
 try{
  await page.waitForFunction(()=>{
   const weapons=(window as any).__game.weapons();
   return weapons.firstPerson==='rocket'&&weapons.ready;
  },undefined,{timeout:6000});
  console.log('aiming');
  // Only the short fixture resets the helicopter. The connected replay
  // lets it follow Truth from the start of the field objective.
  await page.evaluate(({helicopter,reset})=>{
   const {runtime}=(window as any).__game.missionForProfiling();
   if(reset)runtime.world.setVehicleCoordinates(helicopter,-918.5,-1751.1,97.3);
   const aim=setInterval(()=>{
    const thread=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2')?.thread;
    if(!thread||thread.locals.getInt32(87*4,true)>1||runtime.world.vehicleHealth(helicopter)<=0)clearInterval(aim);
    else if(thread.locals.getInt32(87*4,true)===1)(window as any).__missionBotTick(.05);
   },50);
  },{helicopter:handles.helicopter,reset:!resume});
  await expect.poll(()=>page.evaluate(({camper,helicopter,truth})=>{
   const {runtime}=(window as any).__game.missionForProfiling();
   const thread=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2')?.thread;
   if(!thread)return null;
   const stage=thread.locals.getInt32(87*4,true),helicopterHealth=runtime.world.vehicleHealth(helicopter);
   return {stage,truthVehicle:runtime.world.pedVehicle(truth),
    playerAlive:runtime.world.pedHealth(1)>0,truthHealth:runtime.world.pedHealth(truth),
    camperDriveable:runtime.world.vehicleHealth(camper)>0,helicopterHealth};
  },handles),{timeout:21000,intervals:[150]}).toEqual({stage:2,truthVehicle:handles.camper,
   playerAlive:true,truthHealth:100,camperDriveable:true,helicopterHealth:0});
 }finally{
  if(!resume)await page.mouse.up({button:'right'});
  else if(await aimButton.evaluateAll(rows=>rows.some(b=>b.classList.contains('on'))))await aimButton.tap({timeout:4000});
 }
 console.log('Truth boarded',handles);
 await resumeDrawing(page);await page.waitForTimeout(300);
 await info.attach('Camper handoff after the helicopter crash',{body:await page.screenshot(),contentType:'image/png'});

 await page.evaluate(camper=>{
  const {world}=(window as any).__game.missionForProfiling().runtime;
  world.warpPedIntoCar(1,camper);
 },handles.camper);
 await page.waitForFunction(()=>{
  const {runtime}=(window as any).__game.missionForProfiling();
  const thread=runtime.active.find(({thread}:any)=>thread.name==='TRUTH2')?.thread;
  return thread?.locals.getInt32(87*4,true)===3;
 },undefined,{timeout:18000});
 // TRUTH2 1344737 uses seat -1. Query the actual passenger slot after the
 // automatic warp, before the assisted drive to Doherty.
 expect(await page.evaluate(({camper})=>{
  const {world}=(window as any).__game.missionForProfiling().runtime;
  return {passenger:world.pedInPassengerSeat(camper,0),count:world.vehiclePassengerCount(camper),driver:world.vehicleDriver(camper)};
 },handles)).toEqual({passenger:handles.truth,count:1,driver:1});
 await page.evaluate(camper=>{
  const {world}=(window as any).__game.missionForProfiling().runtime;
  // Stage the end of the long drive with both occupants aboard. SCM owns the arrival and final sequence.
  world.setVehicleCoordinates(camper,-2031.3,178.5,27.9);
 },handles.camper);
 await expect.poll(()=>page.evaluate(()=>{
  const mission=(window as any).__game.missionForProfiling();
  return {passed:mission.runtime.game.missionPassedKey,control:mission.playerControl};
 }),{timeout:50000}).toEqual({passed:'TRUTH_2',control:true});
 await info.attach('TRUTH2 completed at Doherty',{body:await page.screenshot(),contentType:'image/png'});
 if(resume){
  await finishScenario(page);
  const after=await campaign(page);
  console.log('Doherty',JSON.stringify(after));
  expect(after).toMatchObject({passes:38,progress:36,respect:179,truth:2,saves:16,garageContact:1,garageMarker:{sprite:15},garageSave:{sprite:35},garageEnabled:true,
   farmStat:1,garageStage:0,phoneSF:1,steeringDelay:0,intensity:0});
  await checkpoint(page,info,'doherty',after.doherty!);
  await visit(page,'GARAG1',after.garageMarker!.position,49);
  expect(await campaign(page)).toMatchObject({passes:38,errors:[],faults:[],skips:[]});
 }
 expect(errors).toEqual([]);
});

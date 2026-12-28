import {casino,visitCaligulas} from './fourDragons';
import {campaign,checkpoint,loadCountryside} from './countryside';
import {expect,type Page,type TestInfo} from '@playwright/test';
import {test,finishScenario,recordScenario,scenarioTimeout} from './recordScenario';
import {STAT_CITY_UNLOCKED,STAT_FLYING_SKILL,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';
import {endStoryMission,stopDrawing} from './freeRoam';

const statIds={city:STAT_CITY_UNLOCKED,flying:STAT_FLYING_SKILL,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
for(const skipBoarding of [false,true]){
const title=skipBoarding?'CASINO9 restores cabin controls after skipping the boarding scenes'
 :'CASINO9 runs the offshore boarding, cabin and return flight through mission pass';
test(title,async({page},testInfo)=>{
 test.setTimeout(scenarioTimeout(180000));
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(skipBoarding?'/?touch=1':'/?touch=0');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 if(skipBoarding)await stopDrawing(page);
 if(!skipBoarding)await recordScenario(page,91,'Staged flight positions and cabin kills via killPed with original boarding and return triggers');
 const initial=await page.evaluate(({city,flying,progress,respect})=>{
  const game=(window as any).__game,{runtime}=game.missionForProfiling();
  runtime.game.stats.set(city,3);
  runtime.game.stats.set(flying,600);
  const rewards={progress:runtime.game.stats.get(progress),respect:runtime.game.stats.get(respect),money:game.state().money};
  runtime.loadAndLaunchMission(91);
  return rewards;
 },statIds);

 await freefall(page,testInfo,initial,skipBoarding,false);
 expect(errors).toEqual([]);
});
}

test.describe('Caligula’s after call 48',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('the signed partnership leads to Freefall and the saved jet reward',async({page},info)=>{
  const slot=process.env.SWEEP_FREEFALL_FROM;
  test.skip(!slot,'Supply the ranch save after Fish in a Barrel and call 48');
  test.setTimeout(350000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const before=await loadCountryside(page,slot!);
  expect(before.pass).toBe('CASINO7');
  await visitCaligulas(page,91,'Call 48 save. Assisted travel, plane boarding, interception, aim and landing.');
  await freefall(page,info,{...before,money:before.cash},false,true);
  await finishScenario(page);
  await checkpoint(page,info,'freefall',(await casino(page)).ranch);
  expect(await campaign(page)).toMatchObject({pass:'CASINO9',passes:before.passes+1,progress:before.progress+1,respect:before.respect+30,cash:before.cash+15000});
  expect(await casino(page)).toMatchObject({stage:8,marker:0,threads:[1,1]});
  expect(errors).toEqual([]);
 });
});

async function freefall(page:Page,testInfo:TestInfo,initial:{progress:number;respect:number;money:number},skipBoarding:boolean,connected:boolean){
 const inspect=()=>page.evaluate(()=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),{runtime}=mission;
  if(!(window as any).__recordScenario&&runtime.game.cutscene.running)game.skipCutscene();
  const thread=runtime.active.find(({thread}:any)=>thread.name==='CASINO9')?.thread;
  const local=(i:number)=>thread?.locals.getInt32(i*4,true)??0;
  const point=(i:number)=>thread?.locals.getFloat32(i*4,true)??0;
  const state=game.state(),jet=mission.vehicles.entity(local(38));
  return {offset:thread?thread.ip-thread.base:0,control:mission.playerControl,area:runtime.game.currentArea,
   plane:local(34),vehicle:runtime.world.pedVehicle(1),bike:local(37),approach:local(39),jet:jet?.modelId,
   attached:runtime.world.isCharAttachedToAnyCar(1),sceneArea:game.sceneForProfiling().area,
   ring:local(48),ringX:point(59),ringY:point(60),ringZ:point(61),
   checkpoint:runtime.game.checkpoints.all.find((cp:any)=>cp.type===3),
   boarding:local(72)===1,boardingPhase:local(71),brief:runtime.game.messages.briefs?.[0]?.key,
   cabinActors:[108,109,110,111].map(local).filter(handle=>mission.peds.entity(handle)),cabinActive:local(175)>0,pilot:local(40),
   command:thread?.currentInstruction?.name,clock:game.gameTimeMs(),
   audio:runtime.game.missionAudio.slots[2].audioEvent,paused:state.paused,
   following:state.following&&{enabled:state.following.enabled,failures:state.following.failures,y:state.following.region.y},
   gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 });
 await expect.poll(async()=>{const state=await inspect();return state.control&&state.offset>=710&&state.bike>0;},{timeout:scenarioTimeout(45000)}).toBe(true);
 // Stage the drive to the airfield and the long flight. The script runs the intercept and boarding.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1707.828,1606.639,9.055));
 await expect.poll(async()=>(await inspect()).plane).toBeGreaterThan(0);
 // Let the airfield terrain and its gate scripts settle before staging the long flight.
 await page.waitForFunction(()=>{
  const game=(window as any).__game,state=game.state();
  return state.player.grounded&&!state.terrainHold&&state.following?.pending===null
   &&game.groundAt(1717.202,-1617.376,16)!==null;
 },undefined,{timeout:30000});
 const {plane}=await inspect();
 await page.evaluate(async handle=>{
  const mission=(window as any).__game.missionForProfiling();
  if(!await mission.vehicles.whenSettled(handle))throw Error('The airfield plane did not spawn');
  const {world}=mission.runtime;
  world.warpPedIntoCar(1,handle);
  world.setVehicleCoordinates(handle,1465,4700,212);
  world.setVehicleHeading(handle,180);
 },plane);
 await expect.poll(inspect,{timeout:30000}).toMatchObject({vehicle:plane,approach:2,jet:519,paused:false,gaveUp:[]});
 const instruments=page.locator('.flight-instruments');
 if(!skipBoarding){
  await expect(instruments).toBeVisible();
  const initial=page.viewportSize();
  await page.setViewportSize({width:980,height:570});
  const panel=await instruments.boundingBox(),cash=await page.locator('.status .cash').boundingBox();
  expect(panel&&cash&&panel.x+panel.width<=cash.x).toBe(true);
  if(initial)await page.setViewportSize(initial);
 }
 await expect.poll(async()=>{
  const {following}=await inspect();
  return following&&{enabled:following.enabled,failures:following.failures,offshore:following.y>4000};
 },{timeout:5000}).toEqual({enabled:true,failures:0,offshore:true});
 await page.evaluate(handle=>(window as any).__game.missionForProfiling().runtime.world.setVehicleCoordinates(handle,1465,4950,212),plane);
 await expect.poll(async()=>(await inspect()).ring).toBeGreaterThan(0);
 const touch=connected||skipBoarding;
 const moving=await inspect();
 expect(moving.checkpoint).toMatchObject({position:{x:moving.ringX,y:moving.ringY,z:moving.ringZ},radius:touch?10:3});
 // The mobile script accepts any heading within a 20-unit box. The PC
 // script checks four units and requires a southbound approach.
 const lineUp=(dx:number,dy:number,heading:number,speed:number)=>page.evaluate(({plane,dx,dy,heading,speed})=>{
  const g=(window as any).__game,{runtime:r}=g.missionForProfiling(),w=r.world;
  const locals=r.active.find(({thread}:any)=>thread.name==='CASINO9').thread.locals,at=(i:number)=>locals.getFloat32(i*4,true);
  w.setVehicleCoordinates(plane,at(59)+dx,at(60)+dy,at(61)-3);
  w.setVehicleHeading(plane,heading);
  w.setVehicleForwardSpeed(plane,speed);
  return {ringY:at(60),position:w.vehiclePosition(plane),heading:w.vehicleHeading(plane)};
 },{plane,dx,dy,heading,speed});
 for(const [dx,heading] of touch?[[24,180]]:[[0,0],[12,180]]){
  const attempt=await lineUp(dx,0,heading,0);
  await expect.poll(async()=>{const s=await inspect();return s.boarding||s.ringY<attempt.ringY;},{intervals:[40]}).toBe(true);
  expect(await inspect()).toMatchObject({boarding:false,control:true,vehicle:plane});
 }
 if(connected){
  // Start well ahead of the marker and let the faster jet close the gap.
  const approach=await lineUp(12,-33,180,22);
  expect(approach.ringY-approach.position.y).toBeGreaterThan(30);
 }else if(touch)await lineUp(12,0,0,0);
 else await lineUp(0,0,180,0);
 await expect.poll(inspect,{timeout:15000}).toMatchObject({boarding:true,control:false,audio:16200,paused:false,gaveUp:[]});
 const boarding=await inspect();
 if(!skipBoarding)await expect(page.locator('.widescreen .flight-instruments')).toHaveCSS('visibility','hidden',{timeout:2000});
 if(skipBoarding){
  expect(boarding.boardingPhase).toBe(0);
  await page.keyboard.press('Enter',{delay:250});
 }
 await expect.poll(inspect,{timeout:20000}).toMatchObject({boardingPhase:5,attached:true,paused:false});
 const attached=await inspect();
 if(skipBoarding){
  expect(attached.clock-boarding.clock).toBeLessThan(3000);
  await expect.poll(async()=>(await inspect()).clock).toBeGreaterThan(attached.clock);
  await page.keyboard.press('Enter',{delay:250});
 }
 await expect.poll(async()=>{
  const state=await inspect();
  return {ready:state.area===1&&state.control&&state.cabinActive,cabinActors:state.cabinActors.length,
   onFoot:!state.vehicle&&!state.attached,sceneArea:state.sceneArea,paused:state.paused,gaveUp:state.gaveUp,skipped:state.skipped};
 },{timeout:50000}).toEqual({ready:true,cabinActors:4,onFoot:true,sceneArea:1,paused:false,gaveUp:[],skipped:[]});
 if(skipBoarding){
  expect((await inspect()).clock-attached.clock).toBeLessThan(6000);
  await checkCabinCover(page);
  return;
 }

 // Direct starts isolate the transfer. The campaign uses the pistol provided by the script.
 const {cabinActors}=await inspect();
 const defeat=async(handles:number[])=>{
  if(connected){
   await page.screenshot({path:testInfo.outputPath(handles.length>1?'cabin.png':'pilot.png')});
   let last=0,taps=0;
   await expect.poll(async()=>{
    const shot=await page.evaluate(handles=>{
     const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
     const alive=handles.filter(h=>m.peds.exists(h)&&!m.peds.isDead(h));
     if(!alive.length)return;
     const gun=g.weapons(),view=g.render(),eye=view.camera.position;
     const targets=alive.map(h=>m.peds.entity(h));
     const state={time:g.gameTimeMs(),hp:g.sim.player.health,weapon:w.pedActiveWeapon(1)?.type,mode:gun.firstPerson,
      ammo:w.pedWeaponAmmo(1,22),enemies:targets.map(t=>t.health),aim:false};
     if(state.mode!=='heliCannon'||state.weapon!==22)return state;
     // Aim only at visible body parts. Cover can block the pistol until a guard stands up.
     for(const t of targets){
      for(const {center} of t.view.hitSpheres()){
       const dx=center.x-eye.x,dy=center.y-eye.y,dz=center.z-eye.z,l=Math.hypot(dx,dy,dz);
       const hit=gun.ray(eye,{x:dx/l,y:dy/l,z:dz/l},l+.1);
       if(hit?.collider.handle!==t.collider.handle)continue;
       view.yaw=Math.atan2(-dx,-dz);
       view.pitch=Math.atan2(-dy,Math.hypot(dx,dz));
       return {...state,aim:true};
      }
     }
     return state;
    },handles);
    if(shot&&shot.time>last+1200){last=shot.time;console.log('Cabin',JSON.stringify(shot));}
    if(shot?.aim){await page.getByRole('button',{name:'Fire',exact:true}).tap({timeout:2500});taps++;}
    return shot;
   },{timeout:55000,intervals:[100]}).toBeUndefined();
   expect(taps).toBeGreaterThan(0);
   return;
  }
  await page.evaluate(handles=>{
   const mission=(window as any).__game.missionForProfiling();
   for(const handle of handles)if(mission.peds.exists(handle)&&!mission.peds.isDead(handle))mission.runtime.world.killPed(handle);
  },handles);
 };
 await defeat(cabinActors);
 await expect.poll(async()=>{
  const state=await inspect();
  if(state.offset>=11260&&state.pilot>0&&state.control&&state.area===1&&state.gaveUp.length===0)return 'pilot encounter';
  return state;
 },{timeout:35000}).toBe('pilot encounter');
 await defeat([(await inspect()).pilot]);

 await expect.poll(async()=>{
  const {vehicle:current,area,sceneArea,control,jet,brief,paused,gaveUp}=await inspect();
  return {aboard:current>0&&current!==plane,area,sceneArea,control,jet,brief,paused,gaveUp};
 },{timeout:35000}).toEqual({aboard:true,area:0,sceneArea:0,control:true,jet:519,brief:'CAS9_41',paused:false,gaveUp:[]});
 await page.screenshot({path:testInfo.outputPath('casino9-offshore-return.png')});
 await expect(instruments).toBeVisible();
 const {vehicle}=await inspect();
 // Stage the last approach with the jet stopped inside the script's landing box.
 await page.evaluate(handle=>{
  const {world}=(window as any).__game.missionForProfiling().runtime;
  world.setVehicleCoordinates(handle,1476.219,1463.623,9.820);
  world.setVehicleForwardSpeed(handle,0);
 },vehicle);
 await expect.poll(()=>page.evaluate(({progress,respect})=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),{runtime}=mission;
  return {passed:runtime.game.missionPassedKey,active:runtime.active.some(({thread}:any)=>thread.name==='CASINO9'),
   control:mission.playerControl,progress:runtime.game.stats.get(progress),respect:runtime.game.stats.get(respect),money:game.state().money,
   gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 },statIds),{timeout:35000}).toEqual({
  passed:'CASINO9',active:false,control:true,progress:initial.progress+1,respect:initial.respect+30,money:initial.money+15000,gaveUp:[],skipped:[],
 });
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.groundAt(1476.219,-1463.623,25)??0),{timeout:15000}).toBeGreaterThan(7);
}

async function checkCabinCover(page:Page){
 const cover=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const locals=r.active.find(({thread}:any)=>thread.name==='CASINO9').thread.locals;
  return {x:r.game.objects.at(locals.getInt32(164*4,true)).position.x,manual:locals.getInt32(180*4,true),
   turning:!r.world.isAttachedPlayerHeadingAchieved(0)};
 });
 const stick=page.locator('.touch-stick-zone');
 const box=(await stick.boundingBox())!;
 const finger=(type:string,dx=0)=>stick.dispatchEvent(type,{pointerType:'touch',pointerId:7,
  clientX:box.x+box.width/2+dx,clientY:box.y+box.height/2});
 const travel=Number(await stick.getAttribute('data-travel'))+10;
 // A held thumb with zero X still has cover. Changing sides must not turn the gun.
 await finger('pointerdown');
 try{
  await expect.poll(cover).toEqual({x:.5,manual:1,turning:false});
  await finger('pointermove',-travel);
  await expect.poll(cover).toEqual({x:Math.fround(2.9),manual:1,turning:false});
 }finally{await finger('pointerup');}
 await expect.poll(cover).toEqual({x:Math.fround(1.7),manual:0,turning:false});
}

import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// EnterCarAsDriverTimed can abort the walk (800) and warp into a
// vacant saddle. An occupant keeps 800 running (0x637b54–ba0).
// Once GetIn (807) starts it must finish the jump-on.
for(const scenario of ['vacant on approach','occupied on approach','driver leaves after deadline','during jump-on'] as const)
test(`05CB driver deadline ${scenario}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async scenario=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),cj=g.render().nativeCharacter;
  const x=scenario==='during jump-on'?2502.2:2507;
  g.placePlayer(x,g.groundAt(x,1680,25)+.025,1680);
  const ready=g.gameTimeMs()+8000;
  while(!bike.body.isEnabled()||!g.sim.player.grounded||!mount.ready(bike)){
   if(g.gameTimeMs()>ready)throw Error('Bike and player did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  const start=g.gameTimeMs(),time=350;
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:id,time},0x05cb);
  let approach=false,driver:number|undefined,original:unknown,sameDriver=true;
  let clip:string|undefined,finish:number|undefined,seated:number|undefined,activePastDeadline=false;
  let waiting=false,vacated:number|undefined,elbow:string|undefined,fall:string|undefined;
  while(g.gameTimeMs()-start<(scenario==='occupied on approach'?6500:1800)){
   await frame();
   const elapsed=g.gameTimeMs()-start,active=w.scriptTaskStatus(1,0x05cb)!==7;
   if(g.bikeApproach()&&elapsed<time&&active){
    approach=true;
    // Claim the saddle after CJ starts walking, before the timeout.
    if((scenario==='occupied on approach'||scenario==='driver leaves after deadline')&&driver===undefined){
     driver=m.peds.createInCar(4,'MALE01',id,'driver');
    }
   }
   if(driver!==undefined&&vacated===undefined&&!elbow){
    // The handle owns the seat immediately. Its actor streams separately.
    original??=m.peds.entity(driver);
    sameDriver&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original;
    if(elapsed>=550&&active&&g.bikeApproach()&&original&&sameDriver&&!bike.occupied&&g.sim.playerCollider.isEnabled()){
     waiting=true;
     if(scenario==='driver leaves after deadline'){
      w.deletePed(driver);
      vacated=elapsed;
     }
    }
   }
   if(mount.phase==='pullout')elbow??=cj.snapshot().vehicleClip;
   if(driver!==undefined&&m.peds.entity(driver)?.down>0)fall??=m.peds.entity(driver).view.reactionName;
   if(bike.occupied||w.vehicleDriver(id)===1||w.pedVehicle(1)===id)seated??=elapsed;
   if(mount.phase==='mount'&&mount.bike===bike){
    finish??=elapsed+1000*(mount.clipFor().clip.duration-mount.time);
    clip=cj.snapshot().vehicleClip??clip;
    activePastDeadline||=elapsed>time&&active&&seated===undefined&&!g.sim.playerCollider.isEnabled();
   }
  }
  return {approach,incumbent:!!original&&sameDriver,waiting,vacated,elbow,fall,clip,seated,activePastDeadline,
   delta:finish!==undefined&&seated!==undefined?seated-finish:undefined,
   driving:bike.occupied&&w.vehicleDriver(id)===1&&w.pedVehicle(1)===id,
   free:!mount.active&&!g.bikeApproach(),collider:g.sim.playerCollider.isEnabled(),
   status:w.scriptTaskStatus(1,0x05cb),faults:g.state().subsystemFaults};
 },scenario);
 console.log(scenario,JSON.stringify(result));
 expect(errors).toEqual([]);
 const occupied=scenario==='occupied on approach'||scenario==='driver leaves after deadline';
 expect(result).toMatchObject({incumbent:occupied,waiting:occupied,driving:true,free:true,collider:false,status:7,faults:[]});
 if(scenario==='during jump-on'||scenario==='occupied on approach'){
  if(occupied)expect(result).toMatchObject({approach:true,elbow:'bike_elbowr',fall:'bike_fall_off'});
  expect(result).toMatchObject({clip:'bikes_jumponl',activePastDeadline:true});
  expect(result.delta).toBeGreaterThanOrEqual(-1);
  expect(result.delta).toBeLessThan(200);
 }else{
  expect(result.approach).toBe(true);
  expect(result.clip).toBeUndefined();
  expect(result.elbow).toBeUndefined();
  if(occupied){
   expect(result.vacated).toBeGreaterThan(350);
   expect(result.seated!-result.vacated!).toBeGreaterThan(0);
   expect(result.seated!-result.vacated!).toBeLessThan(200);
  }
  else{
   expect(result.seated).toBeGreaterThanOrEqual(349);
   expect(result.seated).toBeLessThan(550);
  }
 }
});

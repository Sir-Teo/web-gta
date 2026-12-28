import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const temper of [65,66])test('05CB running directly at a PCJ-600 with temper '+temper+(temper===66?' kicks from the front':' uses the side elbow'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async temper=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),mount=g.bikeMount();
  g.placePlayer(2486,g.groundAt(2486,1732.25,20)+.025,1732.25);
  const id=m.vehicles.create(461,{x:2480,y:-1732.25,z:-100},90);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
  await mount.clips.load(bike.assets.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',id,'driver'),ready=g.gameTimeMs()+8000;
  const riding=()=>g.occupants().views.get('script:'+bike.body.handle+':driver')?.view.inVehiclePose;
  while(!bike.body.isEnabled()||!bike.canStepOut()||!riding()){
   if(g.gameTimeMs()>ready)throw Error('PCJ-600 and rider did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const origin=bike.body.translation(),ahead=bike.worldPoint({x:0,y:12,z:0});
  const smoke=m.peds.create(24,'SMOKE',{x:ahead.x,y:-ahead.z,z:-100});
  while(!m.peds.entity(smoke)?.actor.player.grounded){
   if(g.gameTimeMs()>ready)throw Error('Entrant did not settle');
   await frame();
  }
  // Run into the approach using a preceding task so door choice observes
  // actual movement, even on the very first control tick of 05CB.
  const walker=m.peds.entity(smoke),pos=()=>walker.actor.player.position;
  walker.temper=temper;
  w.givePedScriptedTask(smoke,{kind:'goStraightToCoord',x:origin.x,y:-origin.z,z:-100,speed:6,time:-1},0x05d3);
  const distance=()=>Math.hypot(pos().x-origin.x,pos().z-origin.z);
  while(distance()>10){
   if(g.gameTimeMs()>ready)throw Error('Runner did not reach motorcycle approach');
   await frame();
  }
  const forward=bike.worldPoint({x:0,y:1,z:0}).sub(origin);
  const dx=pos().x-origin.x,dz=pos().z-origin.z;
  const start={move:crowd.moveState(walker),distance:distance(),speed:walker.actor.player.speed,
   angle:Math.atan2(forward.x*dz-forward.z*dx,forward.x*dx+forward.z*dz),clear:!!mount.frontDoor(bike,pos())};
  const clips=new Set<string>(),phases=new Set<string>();
  const timeout=g.gameTimeMs()+12000;
  let fall='';
  w.givePedScriptedTask(smoke,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  while(g.gameTimeMs()<timeout){
   await frame();
   const entry=walker.order?.bikeEntry,clip=walker.view.snapshot().vehicleClip;
   if(entry)phases.add(entry.phase);
   if(clip)clips.add(clip);
   const victim=m.peds.entity(driver);
   if(!fall&&victim?.view?.reactionName)fall=victim.view.reactionName;
   if(w.scriptTaskStatus(smoke,0x05cb)===7&&w.vehicleDriver(id)===smoke&&riding()&&victim?.down===0)break;
  }
  const victim=m.peds.entity(driver);
  return {start,clips:[...clips],phases:[...phases],fall,status:w.scriptTaskStatus(smoke,0x05cb),
   seated:w.vehicleDriver(id)===smoke&&w.pedVehicle(smoke)===id&&!!riding(),
   recovered:crowd.hasPed(victim)&&victim.down===0&&victim.collider.isEnabled()&&w.pedVehicle(driver)==null&&m.peds.handleOf(victim)===driver,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },temper);
 console.log('PCJ-600 approach',temper,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.start).toMatchObject({move:6,clear:true});
 expect(result.start.distance).toBeGreaterThan(9);
 expect(Math.abs(result.start.angle)).toBeLessThan(5*Math.PI/180);
 expect(result).toMatchObject({status:7,seated:true,recovered:true,faults:[]});
 if(temper===66)expect(result).toMatchObject({clips:['bikes_kick'],phases:['mount'],fall:'bike_fallr'});
 else expect(result).toMatchObject({clips:[expect.stringMatching(/^bike_elbow[lr]$/),expect.stringMatching(/^bikes_jumpon[lr]$/)],phases:['pullout','mount'],fall:'bike_fall_off'});
});

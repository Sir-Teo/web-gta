import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,driver,pillion,side] of [
 [522,'NPC','NPC','left'],[471,'NPC','CJ','right'],[522,'CJ','NPC','right'],[481,'NPC','empty','left'],
] as const)test(`06E4 approaches ${model} from the ${side} with ${driver} driving and ${pillion} behind`,async({page})=>{
 test.setTimeout(90000);
 const faults:string[]=[];
 page.on('pageerror',e=>faults.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))faults.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,driver,pillion,side,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),body=bike.body;
  await mount.clips.load(bike.assets.animGroup);
  const target=driver==='CJ'?1:m.peds.createInCar(4,'MALE01',id,'driver');
  const rear=pillion==='empty'?null:pillion==='CJ'?1:m.peds.createInCar(4,'WMYBU',id,0);
  if(target===1)w.warpPedIntoCar(1,id);
  if(rear===1)w.warpPedIntoCarAsPassenger(1,id,0);
  const p=body.translation(),x=p.x+(side==='left'?-2:2),z=p.z;
  const actor=m.peds.create(6,'LAPD1',{x,y:-z,z:g.groundAt(x,z,p.y+5)});
  const key=(ped:number)=>'script:'+body.handle+':'+(ped===target?'driver':'pillion');
  const rider=(ped:number)=>ped===1?g.render().nativeCharacter:g.occupants().views.get(key(ped))?.view;
  const inSeat=(ped:number)=>w.pedVehicle(ped)===id&&(ped===target?w.vehicleDriver(id):w.pedInPassengerSeat(id,0))===ped;
  const seats=rear===null?[target]:[target,rear];
  const ready=g.gameTimeMs()+6500;
  while(!m.peds.entity(actor)||!bike.canStepOut()||!seats.every(s=>inSeat(s)&&rider(s))){
   if(g.gameTimeMs()>ready)throw Error('Missing rider or officer '+JSON.stringify(seats.map(s=>[s,inSeat(s),!!rider(s)])));
   await frame();
  }
  g.setWantedLevel(0);
  const cop=m.peds.entity(actor);
  for(const s of seats){
   w.setPedCanBeKnockedOffBike(s,1);
   if(s!==1){w.setPedHealth(s,83);w.addArmourToPed(s,19);}
  }
  if(rear===1)w.setPlayerControl(0,false);
  w.setVehicleDoorLock(id,2);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  const start=g.gameTimeMs(),phases=new Set<string>(),openers=new Set<string>();
  const state=seats.map(ped=>({ped,hit:'',released:false,held:true,fall:'',active:false,seconds:0,retreat:0}));
  const release=new Map<number,{x:number;z:number;heading:number}>();
  // The hit only lasts two fixed ticks. Observe each rider after
  // BikeMount.step, before any extra simulation steps on a slow frame.
  const step=mount.step;
  mount.step=function(dt:number,...args:any[]){
   const motion=step.call(this,dt,...args);
   for(const s of state){
    if(!inSeat(s.ped)){
     const actor=s.ped===1?g.sim.player:m.peds.entity(s.ped)?.actor?.player;
     if(actor){
      const {x,z}=actor.position,from=release.get(s.ped);
      if(!from)release.set(s.ped,{x,z,heading:actor.heading});
      else s.retreat=(from.x-x)*Math.sin(from.heading)+(from.z-z)*Math.cos(from.heading);
     }
    }
    const task=s.ped===1?mount:m.peds.entity(s.ped)?.bikeExit;
    const pose=task?.phase==='jacked'?task.pose():undefined;
    if(!pose)continue;
    s.hit=pose.clip;s.held&&=inSeat(s.ped);
    if(!s.seconds)s.seconds=cop.order?.bike?.time??-1;
   }
   return motion;
  };
  let early=false,arrested=false;
  while(g.gameTimeMs()-start<8500){
   const order=cop.order,t=order?.bike;
   if(t)phases.add(t.phase+':'+t.side);
   if(cop.view.reactionName)openers.add(cop.view.reactionName);
   for(const s of state){
    const seated=inSeat(s.ped),r=s.ped===1?undefined:m.peds.entity(s.ped);
    if(!seated){
     s.released=true;
     const fall=s.ped===1?g.render().nativeCharacter?.reactionName:r?.fallClip;
     if(fall?.startsWith('bike_fall'))s.fall=fall;
     s.active||=s.ped===1?g.sim.playerSimpleFall:!!r?.actor&&r.down>0;
    }
   }
   arrested=target===1?g.state().wanted.arrested:w.hasCharBeenArrested(target);
   early||=arrested&&inSeat(target);
   if(arrested&&state.every(s=>s.active))break;
   await frame();
  }
  mount.step=step;
  let recovery;
  if(rear===1){
   const deadline=g.gameTimeMs()+4500;
   // The passenger is not the arrest target. Holding the pad disabled
   // keeps the long down time until control returns after landing.
   while(g.gameTimeMs()<deadline&&(!g.sim.player.grounded||g.sim.knockdown-g.sim.knockdownGetUp>100.1))await frame();
   const held=g.sim.knockdown-g.sim.knockdownGetUp;
   w.setPlayerControl(0,true);
   const restored=g.gameTimeMs();
   while(g.gameTimeMs()-restored<1300&&g.sim.playerSimpleFall)await frame();
   recovery={held,elapsed:g.gameTimeMs()-restored,fall:g.sim.playerSimpleFall};
  }
  return {state,recovery,phases:[...phases],openers:[...openers],arrested,early,playerArrested:g.state().wanted.arrested,
   vitals:seats.filter(s=>s!==1).map(s=>[m.peds.healthOf(s),m.peds.armourOf(s)]),wanted:g.state().wanted.level};
 },{model,driver,pillion,side,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('Bike rider',model,driver,pillion,JSON.stringify(result));
 expect(faults).toEqual([]);
 expect(result.phases).toContain('pullout:'+side);
 expect(result.openers).toContain(side==='left'?'bike_elbowl':'bike_elbowr');
 expect(result).toMatchObject({arrested:true,early:false,wanted:0,playerArrested:driver==='CJ'});
 for(const [i,r] of result.state.entries()){
  expect(r.hit).toBe(model===481?'bmx_still':model===471?'quad_ride':'bikes_hit');
  expect(r.seconds).toBeGreaterThan(.29);
  expect(r.retreat).toBeGreaterThan(.2);
  expect(r).toMatchObject({released:true,held:true,active:true,fall:i===0?'bike_fall_off':'bike_fallr'});
 }
 if(pillion==='CJ'){
  expect(result.recovery?.held).toBeGreaterThan(98);
  expect(result.recovery?.fall).toBe(false);
  expect(result.recovery?.elapsed).toBeGreaterThanOrEqual(400);
  expect(result.recovery?.elapsed).toBeLessThan(750);
 }
 for(const hp of result.vitals)expect(hp).toEqual([83,19]);
});

test('06E4 keeps the protected NPC driver as its target while CJ stands nearby',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async arrest=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id);
  await g.bikeMount().clips.load(bike.assets.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const actor=m.peds.create(6,'LAPD1',{x:2499,y:-1680,z:g.groundAt(2499,1680,30)});
  g.placePlayer(2494,g.groundAt(2494,1680,30)+.05,1680);
  const timeout=g.gameTimeMs()+8000;
  while(!m.peds.entity(actor)||!m.peds.entity(driver)||!bike.canStepOut()||!g.sim.player.grounded){
   if(g.gameTimeMs()>timeout)throw Error('Missing pursuit actors');
   await frame();
  }
  g.setWantedLevel(0);
  const cop=m.peds.entity(actor),before=g.sim.player.health;
  w.setPedCantBeDraggedOut(driver,true);
  w.givePedWeapon(actor,22,90);w.setPedAccuracy(actor,100);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target:driver},arrest);
  let attackedPlayer=false,active=false;
  const end=g.gameTimeMs()+2500;
  while(g.gameTimeMs()<end){
   if(cop.order?.kind==='arrestPed'&&cop.order.target===driver){
    active=true;
    attackedPlayer||=cop.retaliate>0&&!cop.foe;
   }
   await frame();
  }
  const denied={active,attackedPlayer,held:w.vehicleDriver(id)===driver,damage:before-g.sim.player.health};
  w.setPedCantBeDraggedOut(driver,false);
  const finish=g.gameTimeMs()+6500;
  while(!w.hasCharBeenArrested(driver)&&g.gameTimeMs()<finish)await frame();
  return {denied,arrested:w.hasCharBeenArrested(driver),playerArrested:g.state().wanted.arrested};
 },scmOpcode('TASK_CHAR_ARREST_CHAR'));
 console.log('Bike protected NPC',JSON.stringify(result));
 expect(result).toEqual({denied:{active:true,attackedPlayer:false,held:true,damage:0},arrested:true,playerArrested:false});
});

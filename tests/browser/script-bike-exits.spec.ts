import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,seat,action,clip] of [
 [522,0,'step','bikes_getoffrhs'],
 [522,0,'jump','bikes_getoffback'],
 [522,'driver','jump and flee','bikes_getoffback'],
 [471,'driver','step','quad_getoff_lhs'],
 [471,'driver','jump','quad_getoff_b'],
 [522,'driver','step','bikes_getoffrhs'],
 [471,0,'step','quad_getoff_lhs'],
 [522,0,'left blocked, ordinary clear','bikes_getofflhs'],
 [471,0,'immediate clear','quad_getoff_lhs'],
 [522,0,'both blocked',''],
 [522,0,'jump then clear','bikes_getoffback'],
 [471,0,'jump then warp','quad_getoff_b'],
] as const)test(`SCM bike ${model} ${seat==='driver'?'driver':'pillion'} ${action}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,seat,action,clip,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,views=g.occupants();
  const frame=()=>new Promise(requestAnimationFrame),jump=action.startsWith('jump');
  const force=action==='both blocked',right=action.startsWith('left blocked'),abort=action==='immediate clear';
  const damage=action==='step'&&model===522&&seat===0;
  const vehicle=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  const bike=m.vehicles.entity(vehicle),body=bike.body,mount=g.bikeMount();
  if(!jump)w.freezeVehiclePosition(vehicle,true);
  await mount.clips.load(bike.assets.animGroup);
  const slot=jump?33:seat==='driver'?22:right?25:24;
  const source=mount.clips.slot(bike.assets.animGroup,slot);
  if(!force&&source?.key!==clip)throw Error('Missing exit in animation slot '+slot);
  const driver=m.peds.createInCar(4,'MALE01',vehicle,'driver'),rear=m.peds.createInCar(4,'MALE01',vehicle,0);
  const who=seat==='driver'?driver:rear,other=who===driver?rear:driver;
  const key=(id:number)=>'script:'+body.handle+':'+(id===driver?'driver':'pillion');
  const view=(id:number)=>views.views.get(key(id))?.view;
  const occupant=(id:number)=>id===driver?w.vehicleDriver(vehicle):w.pedInPassengerSeat(vehicle,0);
  const ready=g.gameTimeMs()+6000;
  while((!views.hitSpheresOf(key(who))?.length||!views.hitSpheresOf(key(other))?.length||!bike.canStepOut()||
    jump&&!bike.audio.contactWheels)&&g.gameTimeMs()<ready)await frame();
  const rider=m.peds.entity(who),ref=m.world.scriptPedCarried(rider)?.driveScan,partner=m.peds.entity(other);
  const original=view(who),otherView=view(other),inSeat=original?.snapshot().vehicleClip;
  if(!ref||!original||!otherView||occupant(who)!==who||occupant(other)!==other||!w.pedIsSittingInCar(who,vehicle))
   throw Error('Expected both mission riders on the same bike');
  w.setPedHealth(who,83);w.addArmourToPed(who,19);
  if(damage)w.setPedSuffersCriticalHits(who,false);
  const point=(side:string)=>mount.exitPoint(bike,side,seat===0);
  const exit=point(right?'right':'left'),walls:any[]=[];
  if(right||force){
   for(const side of force?['left','right']:['left']){
    const p=point(side);
    const wall=g.sim.world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
    g.sim.world.createCollider(g.RAPIER.ColliderDesc.cuboid(.19,3,.65),wall);
    walls.push(wall);
   }
   const before=g.gameFrame();
   while(g.gameFrame()===before)await frame();
  }
  if(jump){
   bike.engineRunning=true;
   const yaw=bike.heading();
   body.setLinvel({x:5*Math.sin(yaw),y:0,z:5*Math.cos(yaw)},true);
  }
  // Observe the fixed step of SetPedOut, including the seat and actor that
  // must still be present before the jump's strict 350 ms marker.
  const detach=m.peds.detachFromCar;
  const release:{time?:number;at?:{x:number;z:number};engine?:boolean;heldAtMarker?:boolean}={};
  let detached=0,retained=false;
  m.peds.detachFromCar=function(id:number,at:any,...rest:any[]){
   if(id===who){
    detached++;release.time=rider.bikeExit?.time;release.at={x:at.x,z:-at.y};
    release.engine=bike.engineRunning;
    retained=m.peds.rideOf(who)?.seat===seat&&occupant(who)===who&&m.peds.entity(who)===rider;
   }
   return detach.call(this,id,at,...rest);
  };
  const start=g.gameTimeMs(),until=start+6000;
  const flee=action==='jump and flee',threat={x:2501,y:-1687,z:g.groundAt(2501,1687,30)};
  w.givePedScriptedTask(who,flee?{kind:'leaveCarAndFlee',vehicle,...threat}:{kind:jump?'leaveCarImmediately':'leaveCar',vehicle},leave);
  if(jump){
   const exit=rider.bikeExit,step=exit.step;
   exit.step=function(...args:any[]){
    const result=step.apply(this,args);
    if(Math.fround(exit.time)===Math.fround(.35)){
     release.heldAtMarker=occupant(who)===who&&m.peds.rideOf(who)?.seat===seat&&view(who)===original&&rider.exitingSeat;
     exit.step=step;
    }
    return result;
   };
  }
  const pairedNow=()=>occupant(other)===other&&m.peds.entity(other)===partner&&view(other)===otherView&&!!otherView.root.visible;
  const phase=m.runners.get(who)?.step?.kind;
  let held=!!m.peds.rideOf(who),paired=true,frames=0,roll,elapsed;
  let cleared=false,removed=false,hitArmour,clearPoint,lastHeld=0,visible=false,rollTime;
  while(g.gameTimeMs()<until){
   await frame();
   if(!removed)paired&&=pairedNow();
   if(m.peds.rideOf(who)){
    if(force&&!removed){
     held&&=view(who)===original&&original.snapshot().vehicleClip===inSeat&&rider.bikeExit?.phase==='forceOut';
     if(walls.length===2&&g.gameTimeMs()-start>=400)g.sim.world.removeRigidBody(walls.shift());
     else if(g.gameTimeMs()-start>=900){removed=true;w.deletePed(driver);}
     continue;
    }
    if(view(who)?.snapshot().vehicleClip===clip){
     frames++;
     held&&=occupant(who)===who&&m.peds.entity(who)===rider&&rider.exitingSeat&&view(who)===original&&
      original.root.visible&&!w.pedIsSittingInCar(who,vehicle)&&!w.pedIsSittingInAnyCar(who)&&w.scriptTaskStatus(who,leave)!==7;
     lastHeld=rider.bikeExit.time;
     if((right||abort)&&!cleared&&lastHeld>.25){
      const {x,z}=original.root.position;
      clearPoint={x,z};
      if(abort)w.clearPedTasksImmediately(who);else w.clearPedTasks(who);
      cleared=abort?!m.peds.rideOf(who):occupant(who)===who&&rider.exitingSeat;
     }
     if(damage&&hitArmour===undefined&&lastHeld>.25){
      // Strike the rider's skinned torso while the exit clip owns the seat.
      const torso=views.hitSpheresOf(key(who)).find((s:any)=>s.piece===3).center;
      const ray=g.pedestrians().seatedShot({x:torso.x-3,y:torso.y,z:torso.z},{x:1,y:0,z:0},4,g.sim.playerBody,undefined,{distance:4,tyre:false});
      if(!ray?.direct||ray.victim!==rider)throw Error('No exposed pillion during GetOut');
      ray.hit(5,22);
      hitArmour=w.pedArmour(who);
     }
    }
    continue;
   }
   elapsed??=g.gameTimeMs()-start;
   const walker=m.peds.entity(who);
   if(!walker?.actor)continue;
   roll=walker.view.reactionName??walker.view.snapshot().vehicleClip;
   if(jump&&roll)rollTime=walker.view.reactionProgress*walker.view.reactionDuration(clip);
   visible=walker.view.root.visible&&!view(who);
   if(visible&&(!jump||roll)||g.gameTimeMs()-start>3500)break;
  }
  const foot=m.peds.entity(who);
  const same=!!foot?.actor&&ref.body===foot&&m.world.scriptPedCarried(foot)?.driveScan===ref;
  const released=!m.peds.rideOf(who)&&occupant(who)===-1&&w.vehiclePassengerCount(vehicle)===(who===driver?1:0);
  // SetPedOut releases the physical seat, while LeaveCar retains the
  // selected row until the final animation callback. Warps can interrupt it.
  const flags=()=>m.world.scriptVehicleExitDoor(bike,seat)?.busy;
  const reserved=flags(),otherReserved=m.world.scriptVehicleExitDoor(bike,seat==='driver'?0:'driver')?.busy;
  let advanced=false,stopped=false;
  let finished,away;
  if(action==='jump'||flee){
   const continuing=!!foot.bikeRoll;
   while(g.gameTimeMs()<until&&(foot.bikeRoll||(flee?foot.order?.kind!=='smartFlee':w.scriptTaskStatus(who,leave)!==7))){
    await frame();
    paired&&=pairedNow();
   }
   finished=continuing&&!foot.bikeRoll&&!foot.down&&foot.view.reactionName!==clip&&!m.peds.rideOf(who)&&ref.body===foot&&
    (flee?foot.order?.kind==='smartFlee'&&foot.flee>0:w.scriptTaskStatus(who,leave)===7);
   if(flee){
    const distance=()=>{const p=w.pedPosition(who);return Math.hypot(p.x-threat.x,p.y-threat.y);};
    const then=distance(),end=g.gameTimeMs()+1800;
    while(g.gameTimeMs()<end&&distance()<then+2)await frame();
    away=distance()-then;
   }
  }
  if(action==='jump then clear'){
   const progress=foot.view.reactionProgress;
   w.clearPedTasks(who);
   const start=g.gameTimeMs();
   while(g.gameTimeMs()-start<150)await frame();
   advanced=foot.view.reactionName===clip&&foot.view.reactionProgress>progress;
   w.clearPedTasksImmediately(who);
   stopped=foot.view.reactionName!==clip&&w.scriptTaskStatus(who,leave)===7;
   await frame();
   cleared=stopped&&!m.peds.rideOf(who)&&occupant(who)===-1&&foot.view.reactionName!==clip&&ref.body===foot;
  }
  if(action==='jump then warp'){
   w.warpPedIntoCarAsPassenger(who,vehicle,0);
   const after=g.gameTimeMs()+source.clip.duration*1000+200;
   while(g.gameTimeMs()<after)await frame();
   const next=m.peds.entity(who);
   cleared=occupant(who)===who&&occupant(other)===other&&m.peds.rideOf(who)?.seat===0&&w.pedIsSittingInCar(who,vehicle)&&
    next===ref.body&&!next.exitingSeat&&!next.bikeExit&&view(who)?.snapshot().vehicleClip===inSeat&&w.scriptTaskStatus(who,leave)===7;
  }
  m.peds.detachFromCar=detach;
  const expected=abort?clearPoint:exit;
  return {phase,held,paired,frames,elapsed,roll,rollTime,visible,cleared,removed,retained,detached,lastHeld,releaseTime:release.time,
   duration:source?.clip.duration,finished,away,engine:release.engine,heldAtMarker:release.heldAtMarker,
   distance:expected&&release.at&&Math.hypot(expected.x-release.at.x,expected.z-release.at.z),
   health:w.pedHealth(who),armour:w.pedArmour(who),hitArmour,weapon:w.pedLastWeaponDamage(who),
   same,released,advanced,stopped,reserved,otherReserved,stillReserved:flags()};
 },{model,seat,action,clip,leave:scmOpcode(action==='jump and flee'?'TASK_LEAVE_CAR_AND_FLEE':action.startsWith('jump')?'TASK_LEAVE_CAR_IMMEDIATELY':'TASK_LEAVE_CAR')});
 console.log('SCM rider',model,seat,action,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({held:true,paired:true,same:true,released:true,visible:true,retained:true,detached:1,health:83});
 expect(result).toMatchObject({reserved:action.startsWith('jump'),otherReserved:false,stillReserved:false});
 if(action==='step'&&model===522&&seat===0){
  expect(result.hitArmour).toBeLessThan(19);
  expect(result).toMatchObject({armour:result.hitArmour,weapon:22});
 }else expect(result.armour).toBe(19);
 if(action==='both blocked')expect(result).toMatchObject({removed:true,frames:0});
 else expect(result.frames).toBeGreaterThan(1);
 if(action.endsWith('clear')||action.endsWith('warp'))expect(result.cleared).toBe(true);
 if(action==='jump then clear')expect(result).toMatchObject({advanced:true,stopped:true});
 if(action.startsWith('jump')){
  expect(result).toMatchObject({engine:seat!=='driver',heldAtMarker:true});
  if(action==='jump'||action==='jump and flee')expect(result.finished).toBe(true);
  if(action==='jump and flee')expect(result.away).toBeGreaterThan(1.5);
  expect(result.roll).toBe(clip);
  expect(result.rollTime).toBeGreaterThan(.35);
  expect(result.lastHeld).toBeLessThanOrEqual(.350001);
  expect(result.releaseTime).toBeCloseTo(22/60,6);
 }else{
  if(action==='step'||action.startsWith('left blocked'))expect(result.lastHeld).toBeGreaterThan(result.duration-.15);
  expect(result.distance).toBeLessThan(.05);
 }
});

test('a crash interrupts a mission pillion stepping off the saddle',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async leave=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,world=g.sim.world,R=g.RAPIER;
  const frame=()=>new Promise(requestAnimationFrame),x=2500,z=1682,y=30;
  // A short elevated run into a fixed wall keeps parked cars and pedestrians clear of the collision.
  world.createCollider(R.ColliderDesc.cuboid(22,.3,8).setTranslation(x+3,y-.3,z));
  world.createCollider(R.ColliderDesc.cuboid(.2,1.3,2).setTranslation(x+6,y+1.3,z));
  const vehicle=m.vehicles.create(468,{x,y:-z,z:y+.55},270);
  await m.vehicles.whenSettled(vehicle);
  const bike=m.vehicles.entity(vehicle),body=bike.body;
  w.freezeVehiclePosition(vehicle,true);
  await g.bikeMount().clips.load(bike.assets.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',vehicle,'driver'),rear=m.peds.createInCar(4,'MALE01',vehicle,0);
  const key='script:'+body.handle+':pillion',view=()=>g.occupants().views.get(key)?.view;
  const ready=g.gameTimeMs()+6000;
  while((!view()||!bike.canStepOut()||!m.peds.entity(driver))&&g.gameTimeMs()<ready)await frame();
  w.setPedCanBeKnockedOffBike(driver,2);
  w.setPedCanBeKnockedOffBike(rear,2);
  const rider=m.peds.entity(rear),ref=m.world.scriptPedCarried(rider).driveScan;
  w.givePedScriptedTask(rear,{kind:'leaveCar',vehicle},leave);
  const exit=rider.bikeExit,started=g.gameTimeMs();
  while(exit?.time<.2&&g.gameTimeMs()-started<1500)await frame();
  const seated=view()?.snapshot().vehicleClip,held=w.pedInPassengerSeat(vehicle,0)===rear&&rider.exitingSeat;
  w.freezeVehiclePosition(vehicle,false);
  body.setTranslation({x,y:y+.55,z},true);
  body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  body.setAngvel({x:0,y:0,z:0},true);
  body.setLinvel({x:27,y:0,z:0},true);
  while(!m.peds.entity(rear)?.view?.reactionName&&g.gameTimeMs()-started<1900)await frame();
  const foot=m.peds.entity(rear),reaction=foot?.view?.reactionName,down=foot?.down,impact=body.translation().x-x;
  // Keep watching through the original finish time so a stale GetOff can't publish a second actor.
  while(g.gameTimeMs()-started<2000)await frame();
  return {held,seated,impact,down,reaction,same:!!foot?.actor&&ref.body===foot&&m.peds.entity(rear)===foot,
   released:!view()&&!m.peds.rideOf(rear)&&w.pedInPassengerSeat(vehicle,0)===-1,
   done:!exit?.active&&w.scriptTaskStatus(rear,leave)===7};
 },scmOpcode('TASK_LEAVE_CAR'));
 console.log('SCM rider crash',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({held:true,seated:'biked_getoffrhs',same:true,released:true,done:true});
 expect(result.impact).toBeGreaterThan(3);
 expect(result.down).toBeGreaterThan(0);
 expect(result.reaction).toMatch(/^(ko_skid_back|ko_skid_front|kd_left|kd_right)$/);
});

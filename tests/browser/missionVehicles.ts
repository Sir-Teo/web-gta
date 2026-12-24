type Marker={type:number;handle:number;position:{x:number;y:number;z:number}};

// Runs in the browser, only during assisted travel. Keep the mission's
// actors, timers, checkpoint predicates and completion logic in control.
export function assistMissionVehicles(w:any,blips:Marker[],vehicle:number){
 const g=w.__game,m=g.missionForProfiling(),r=m.runtime,world=r.world,mem=w.__missionBot;
 const t=r.active.find(({thread}:any)=>thread.base>0&&thread.thisMustBeTheOnlyMissionRunning)?.thread;
 if(!t||!mem.travel||mem.getawayOnly||r.game.currentArea!==0||!m.playerControl)return;
 const local=(i:number)=>t.locals.getInt32(i*4,true);
 const marker=(x:number,y:number)=>blips.find(b=>b.type===4&&Math.hypot(b.position.x-x,b.position.y-y)<1);
 const now=g.gameTimeMs();
 const log=(x:number,y:number,z:number,reason:string,ride=vehicle)=>{
  mem.travel.push({ms:now,vehicle:ride,x,y,z,remaining:0,reason});
 };
 if(vehicle&&world.vehicleDriver(vehicle)!==1)return;
 // TORENO2 marks a live truck in red. Its driver needs to survive until
 // the passenger can jump across. Keep the bike in the script's angled
 // area and let the original hold timer, transfer and struggle run.
 if(t.name==='TORENO2'&&local(41)>=1){
  const stage=local(41),step=local(42),cab=local(34),bike=local(36),trailer=local(37);
  const passenger=r.globals.getInt32(133*4,true),bot=mem.highjack??={next:0};
  const wait={action:'wait for the transfer'};
  if(g.state().terrainHold||now<bot.next)return wait;
  if(stage===1&&!vehicle&&m.vehicles.entity(bike)){
   world.warpPedIntoCar(1,bike);bot.next=now+500;
   return {action:'ride'};
  }
  if(!m.vehicles.entity(cab)||!m.vehicles.entity(trailer)||!m.peds.exists(passenger))return wait;
  const p=world.vehiclePosition(cab),seat=world.pedVehicle(passenger);
  if(stage===2&&vehicle===bike&&seat===bike){
   if(!bot.bridge){
    // The approach coordinates from the mission's own bridge shortcut.
    world.setVehicleCoordinates(bike,-1641,586.5,38.5);world.setVehicleHeading(bike,136.9);
    log(-1641,586.5,38.5,'bridge approach');bot.bridge=true;bot.next=now+750;
    return {action:'bridge'};
   }
   const speed=world.vehicleSpeed(cab);
   if(step<1||p.y>=485||speed<=1||m.vehicles.entity(cab).waitingForCollision)return wait;
   const fx=world.vehicleForwardX(cab),fy=world.vehicleForwardY(cab);
   const x=p.x+fx*2.4-fy*2.56,y=p.y+fy*2.4+fx*2.56,z=p.z-1.08;
   const cj=world.pedPosition(1);
   if(Math.hypot(x-cj.x,y-cj.y)>.24||Math.abs(world.vehicleSpeed(bike)-speed)>.9){
    world.setCarCoordinatesNoOffset(bike,x,y,z);world.setVehicleHeading(bike,world.vehicleHeading(cab));
    world.setVehicleForwardSpeed(bike,speed);bot.next=now+70;
    log(x,y,z,'match cab speed');return {action:'alongside'};
   }
  }
  if(stage===4&&seat===cab&&vehicle!==cab&&world.vehicleDriver(cab)===-1){
   if(vehicle)world.warpPedFromCarToCoord(1,p.x-3,p.y,p.z);
   world.warpPedIntoCar(1,cab);bot.next=now+750;
   return {action:'take'};
  }
  if(stage===4&&vehicle===cab&&!bot.home&&world.trailerIsAttachedToCab(trailer,cab)){
   // Move the linked rig as a pair. Do not reattach a lost trailer.
   const x=-2016.5,y=157.7,z=26.7;
   world.setVehicleCoordinates(cab,x,y,z);world.setVehicleHeading(cab,180);
   world.setVehicleCoordinates(trailer,x,y+10.36,z);world.setVehicleHeading(trailer,180);
   log(x,y,z,'deliver the tanker');bot.home=true;
   return {action:'home'};
  }
  return wait;
 }
 // STEAL1's phone blip is a previous road position. The usual straight
 // approach can land on the roof a block away. Follow the actual road
 // and let the cars collide at the rear quarter. Only CJ's car is staged.
 if(t.name==='STEAL1'&&local(34)>=2){
  const stage=local(34),signal=local(40),delivery=local(50),target=local(435),driver=local(443);
  const drive=mem.stealDrive??={after:0,hits:0};
  if(!m.vehicles.entity(target)||g.state().terrainHold||now<drive.after)return {action:'wait for pursuit'};
  const at=world.vehiclePosition(target),p=world.pedPosition(1);
  const distance=(q:Marker['position'])=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
  if(stage===2&&vehicle&&vehicle===local(449)&&world.pedVehicle(driver)===target){
   if(signal===3)return {action:'wait for the driver to stop'};
   const range=distance(at),speed=world.vehicleSpeed(target);
   const hit=signal===2&&range<45&&speed>12;
   if(!hit&&range<=23)return {action:'follow the signal'};
   const fx=world.vehicleForwardX(target),fy=world.vehicleForwardY(target);
   const back=hit?3.4:12,across=hit?-3.5:0;
   const x=at.x-back*fx+across*fy,y=at.y-back*fy-across*fx,z=at.z+.12;
   const heading=Math.atan2(-fx,fy)*180/Math.PI-(hit?42:0);
   world.setCarCoordinatesNoOffset(vehicle,x,y,z);
   world.setVehicleHeading(vehicle,heading);world.setVehicleForwardSpeed(vehicle,hit?30:speed);
   r.game.camera.setCamPositionForFixedMode({x:at.x-10*fx-6*fy,y:at.y-10*fy+6*fx,z:at.z+9},{x:0,y:0,z:0});
   world.pointCameraAtVehicle(target,15,2);
   drive.after=now+(hit?1800:450);
   if(hit)drive.hits++;
   log(x,y,z,hit?'rear quarter approach':'follow the marked car');
   return {action:hit?'hit':'trail',target};
  }
  if(stage===3&&delivery===1&&vehicle!==target&&m.peds.exists(driver)&&!world.pedIsDeadForScript(driver)){
   const d=world.pedPosition(driver);
   if(world.pedVehicle(driver)||Math.hypot(d.x-at.x,d.y-at.y)<=4)return {action:'let the driver flee'};
   r.game.camera.restoreWithJumpCut(world.playerCameraState());
   if(vehicle)world.warpPedFromCarToCoord(1,at.x-2,at.y,at.z);
   world.warpPedIntoCar(1,target);drive.after=now+500;
   log(at.x,at.y,at.z,'enter the empty car',target);
   return {action:'take',target};
  }
  if(stage===3&&delivery===2&&vehicle===target){
   const f=(i:number)=>t.locals.getFloat32(i*4,true);
   const x=f(352),y=f(353),z=f(354);
   if(distance({x,y,z})<=5)return {action:'wait for the garage'};
   world.setVehicleCoordinates(target,x,y,z);world.setVehicleHeading(target,90);world.setVehicleForwardSpeed(target,0);
   drive.after=now+800;
   log(x,y,z,'stop outside the garage');
   return {action:'garage',target};
  }
 }
 if(t.name==='SYN7'&&vehicle&&vehicle===local(38)&&marker(-2184.06,-263.42)&&!mem.warehouse){
  // Inside the compound the marker moves 54 metres down the ramp.
  // Wait until the script starts checking the actual parking box.
  const parking=Array.from(w.__scriptPolls?.values()??[]).some((p:any)=>
   p.name==='LOCATE_CHAR_ANY_MEANS_3D'&&performance.now()-p.at<500&&
   Math.hypot(p.floats[0]+2184.06,p.floats[1]+263.42)<1);
  if(parking){
   const x=-2184.06,y=-263.42,z=35.52;
   world.clearPedTasks(1);mem.drive=undefined;
   world.setVehicleCoordinates(vehicle,x,y,z);world.setVehicleForwardSpeed(vehicle,0);
   log(x,y,z,'warehouse parking');mem.warehouse=true;
   return {action:'park in the warehouse'};
  }
 }
 // On the return trip the street below the alley is 16 m lower.
 // Both CJ and his passenger must arrive at the upper entrance.
 if(t.name==='WUZI1'&&vehicle&&marker(-2151.59,639.6)&&!mem.woozieHome&&
    local(35)>1&&m.peds.exists(local(35))&&world.pedVehicle(local(35))===vehicle){
  const gate=Array.from(w.__scriptPolls?.values()??[]).some((p:any)=>
   p.name==='LOCATE_CHAR_ANY_MEANS_3D'&&p.highlighted&&performance.now()-p.at<500&&
   Math.hypot(p.floats[0]+2150.17,p.floats[1]-642.34,p.floats[2]-51.22)<1);
  if(gate){
   const x=-2150.17,y=642.34,z=51.22;
   world.clearPedTasks(1);mem.drive=undefined;
   world.setVehicleCoordinates(vehicle,x,y,z);world.setVehicleForwardSpeed(vehicle,0);
   mem.woozieHome=true;log(x,y,z,'upper alley drop-off');
   return {action:'stop at the upper alley'};
  }
 }
 // CASIN10 starts the return flight far outside the ordinary map.
 // The airport marker is inside both runway checks in the script.
 if(t.name==='CASIN10'&&vehicle&&vehicle===local(112)&&marker(1477.22,1640.36)&&!mem.returnFlight){
  const x=1477.22,y=1640.36,z=10.1;
  world.clearPedTasks(1);mem.drive=undefined;
  world.setVehicleCoordinates(vehicle,x,y,z);world.setVehicleForwardSpeed(vehicle,0);
  mem.returnFlight=true;log(x,y,z,'airport return');
  return {action:'stop on the runway'};
 }
 if(t.name==='DES3'&&vehicle&&marker(-804.59,2377.84)){
  // The last approach is a steep climb. Projecting a point 18 m back
  // from the crest can drop the vehicle 30 m below the meeting.
  if(!mem.summit){
   const x=-804.59,y=2377.84,z=151.76;
   world.clearPedTasks(1);mem.drive=undefined;
   world.setVehicleCoordinates(vehicle,x,y,z);
   world.setVehicleForwardSpeed(vehicle,0);mem.summit=now;
   log(x,y,z,'mountain rendezvous');
  }
  if(now-mem.summit>2500&&world.vehicleSpeed(vehicle)<.5)
   return {action:'press enter car',target:vehicle};
  return {action:'stop at the summit'};
 }
 if(t.name==='HEIST2'&&vehicle===local(168)&&vehicle>0&&marker(-592.42,1555.88)&&!mem.jumpFlight){
  const x=-592.42,y=1555.88,z=750;
  world.clearPedTasks(1);mem.drive=undefined;
  world.setCarCoordinatesNoOffset(vehicle,x,y,z);
  world.setVehicleForwardSpeed(vehicle,48);
  mem.jumpFlight=true;log(x,y,z,'aircraft jump point');
  return {action:'fly through the jump point'};
 }
 // The jump is enabled only inside the small checkpoint. HEIST2
 // unlocks the door and issues the parachute before the player exits.
 if(t.name==='HEIST2'&&mem.jumpFlight&&vehicle&&vehicle===local(168)&&local(137)===0){
  const p=world.vehiclePosition(vehicle);
  if(Math.abs(p.x+592.42)<50&&Math.abs(p.y-1555.88)<50&&Math.abs(p.z-750)<25)
   return {action:'press enter car',target:vehicle};
 }
 if(t.name!=='HEIST4')return;
 // HEIST4 marks the four police motorcycles in red. Each must reach
 // the moving carrier intact. Only SCM can accept and attach a bike.
 const truck=local(244);
 if(!truck||!m.vehicles.entity(truck))return;
 const bikes=Array.from({length:4},(_,i)=>({handle:local(279+i),phase:local(266+i)}))
  .filter(b=>b.phase<2&&b.handle>0&&m.vehicles.entity(b.handle)?.modelId===523);
 const ridden=bikes.find(b=>b.handle===vehicle);
 if(ridden){
  if(ridden.phase===1&&now-(mem.deliveryAt??-Infinity)>1400){
   const {position,forward}=world.vehicleMatrix(truck);
   const along=local(273)<2?-1:-6;
   const x=position.x+along*forward.x,y=position.y+along*forward.y,z=position.z+1.6;
   world.clearPedTasks(1);mem.drive=undefined;
   world.setCarCoordinatesNoOffset(vehicle,x,y,z);
   world.setVehicleHeading(vehicle,world.vehicleHeading(truck));
   world.setVehicleForwardSpeed(vehicle,world.vehicleSpeed(truck)+3);
   log(x,y,z,'carrier approach');mem.deliveryAt=now;
  }
  return {action:'match the carrier speed',bike:vehicle,loaded:local(273)};
 }
 const target=bikes.find(b=>blips.some(mark=>mark.type===1&&mark.handle===b.handle));
 if(!target)return;
 if(vehicle)return {action:'press enter car',target:vehicle};
 const at=world.vehiclePosition(target.handle),me=world.pedPosition(1);
 // A uniformed rider may escape on one of the marked bikes. Avoid
 // pressing enter alongside a moving motorcycle or aiming at its tank.
 const rider=world.vehicleDriver(target.handle);
 if(rider>1&&m.peds.modelOf(rider)===284&&world.pedHealth(rider)>0&&world.vehicleSpeed(target.handle)>2){
  if(Math.hypot(at.x-me.x,at.y-me.y)>18&&now-(mem.bikeAt??-Infinity)>1000){
   const {right,forward}=world.vehicleMatrix(target.handle);
   const x=at.x+right.x*6+forward.x*6,y=at.y+right.y*6+forward.y*6,z=at.z+1;
   world.setPedCoordinatesNoOffset(1,x,y,z);mem.bikeAt=now;
   log(x,y,z,'moving motorcycle');
  }
  let fired=false;
  if(now-(mem.riderShot??-Infinity)>150){
   if(!mem.riderShot){world.givePedWeapon(1,31,500);world.setPedCurrentWeapon(1,31);}
   const head=m.pedByHandle(rider)?.view?.headPosition();
   fired=head?g.fireAt(head.x,head.y,head.z):g.fireAt(at.x,at.z+1,-at.y);
   mem.riderShot=now;
  }
  return {action:'intercept the motorcycle rider',target:rider,fired};
 }
 if(Math.hypot(at.x-me.x,at.y-me.y)>4){
  if(now-(mem.bikeAt??-Infinity)>2000){
   world.setPedCoordinates(1,at.x+1.5,at.y,at.z);mem.bikeAt=now;
   log(at.x+1.5,at.y,at.z,'marked motorcycle');
  }
  return {action:'approach police motorcycle',bike:target.handle};
 }
 if(now-(mem.takeBikeAt??-Infinity)>3200){
  mem.takeBikeAt=now;
  return {action:'press enter car',target:target.handle};
 }
 return {action:'wait for motorcycle entry',bike:target.handle};
}

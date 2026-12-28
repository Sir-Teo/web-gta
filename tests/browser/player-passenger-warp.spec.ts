import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const scenario of ['exiting passenger','driver','earlier free seat'] as const)
test('WARP_CHAR_INTO_CAR_AS_PASSENGER transfers CJ from '+scenario,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async scenario=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),render=g.render();
  const frame=()=>new Promise(requestAnimationFrame);
  const same=scenario==='earlier free seat',driving=scenario==='driver';
  const create=async(x:number)=>{
   const h=m.vehicles.create(492,{x,y:-1680,z:g.groundAt(x,1680,30)},0);
   await m.vehicles.whenSettled(h);
   w.freezeVehiclePosition(h,true);
   return h;
  };
  const source=await create(2501),target=same?source:await create(2516);
  const a=m.vehicles.entity(source),b=m.vehicles.entity(target);
  await entry.clips.load(a.animGroup);
  const driver=driving?-1:m.peds.createInCar(4,'MALE01',source,'driver');
  const other=same?driver:m.peds.createInCar(4,'MALE01',target,'driver');
  const deadline=g.gameTimeMs()+6000;
  while((!m.peds.settledFor(other)||!driving&&!m.peds.settledFor(driver))&&g.gameTimeMs()<deadline)await frame();
  const original=m.peds.entity(other);
  if(!original||!driving&&!m.peds.entity(driver))throw Error('Missing script driver');
  if(driving)w.warpPedIntoCar(1,source);
  else w.warpPedIntoCarAsPassenger(1,source,2);
  const first=g.gameFrame();
  while(g.gameFrame()-first<3)await frame();
  if(w.pedVehicle(1)!==source||!a.playersVehicle||g.sim.playerCollider.isEnabled()||render.vehiclePose?.frame.vehicle!==a.car.root||
    (driving?!entry.seated||w.vehicleDriver(source)!==1:w.pedInPassengerSeat(source,2)!==1))
   throw Error('CJ did not take his original seat');
  const seat=same?0:1;
  g.warpCheck=(async()=>{
   let exit;
   if(scenario==='exiting passenger'){
    const until=g.gameTimeMs()+3000;
    while(g.gameTimeMs()<until){
     await frame();
     const state=entry.snapshot();
     if(state.phase!=='getOut'||state.time<.3)continue;
     exit={clip:render.nativeCharacter.snapshot().vehicleClip,busy:entry.isSeatDoorInUse(a,2),
      occupant:w.pedInPassengerSeat(source,2),disabled:!g.sim.playerCollider.isEnabled()};
     break;
    }
    if(!exit)throw Error('Did not observe the passenger leaving the first car');
   }
   w.warpPedIntoCarAsPassenger(1,target,same?-1:seat);
   const inspect=()=>({
    doorFree:!entry.active&&!entry.isSeatDoorInUse(a,2)&&!entry.isSeatDoorInUse(a,'driver')&&!entry.isSeatDoorInUse(b,seat),
    previous:!a.occupied&&w.vehicleDriver(source)===driver&&w.vehiclePassengerSeatIsFree(source,2)&&
     w.pedInPassengerSeat(source,2)===-1&&(same||!a.playersVehicle&&w.vehiclePassengerCount(source)===0),
    passenger:b.playersVehicle&&!b.occupied&&b.playerPassengerSeat===seat+1&&w.pedVehicle(1)===target&&
     w.vehiclePassengerCount(target)===1&&!w.vehiclePassengerSeatIsFree(target,seat)&&w.pedInPassengerSeat(target,seat)===1,
    driver:w.vehicleDriver(target)===other&&m.peds.entity(other)===original&&!b.driverOut,
    collider:!g.sim.playerCollider.isEnabled(),camera:g.sim.cameraExcludedBody===b.car.body,
   });
   const immediate=inspect(),p=g.sim.player.position,q=b.car.body.translation();
   const distance=Math.hypot(p.x-q.x,p.z-q.z);
   // The original get-out and outside close would both have ended by now.
   const end=g.gameTimeMs()+2200;
   let stable=true;
   while(g.gameTimeMs()<end){
    await frame();
    stable&&=Object.values(inspect()).every(Boolean);
   }
   const pose=render.vehiclePose,local=pose?.frame.local,expected=b.seatPosition(seat);
   return {exit,immediate,distance,stable,final:inspect(),pose:pose?.frame.vehicle===b.car.root&&
    render.nativeCharacter.inVehiclePose&&render.nativeCharacter.root.visible&&
    Math.hypot(local.x-expected.x,local.y-expected.y,local.z-expected.z)<.001};
  })();
 },scenario);
 if(scenario==='exiting passenger')await page.keyboard.press('KeyF');
 const result=await page.evaluate(()=>(window as any).__game.warpCheck);
 console.log('Passenger transfer',scenario,JSON.stringify(result));
 if(scenario==='exiting passenger')expect(result.exit).toEqual({clip:'car_getout_rhs',busy:true,occupant:1,disabled:true});
 const occupied={doorFree:true,previous:true,passenger:true,driver:true,collider:true,camera:true};
 expect(result.immediate).toEqual(occupied);
 expect(result.distance).toBeLessThan(.01);
 expect(result).toMatchObject({stable:true,final:occupied,pose:true});
});

// AddPassenger can fail on a full bus while SetPedInAsPassenger still
// attaches the ped. No occupant may be replaced or counted twice.
test('a full Bus carries CJ without a numbered seat through a warp and an F exit',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const state=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,views=g.occupants(),render=g.render();
  const frame=()=>new Promise(requestAnimationFrame);
  const create=async(model:number,x:number)=>{
   const h=m.vehicles.create(model,{x,y:-1680,z:g.groundAt(x,1680,30)},0);
   await m.vehicles.whenSettled(h);
   w.freezeVehiclePosition(h,true);
   return h;
  };
  const bus=await create(431,2501),target=await create(492,2516);
  const a=m.vehicles.entity(bus),b=m.vehicles.entity(target),prefix='script:'+a.car.body.handle+':';
  const driver=m.peds.createInCar(4,'MALE01',bus,'driver');
  const seats=Array.from({length:8},()=>w.createCharInsideCar(bus,4,7,-1));
  const ready=()=>views.boneOf(prefix+'driver',3)&&seats.every((_,i)=>views.boneOf(prefix+i,3));
  const until=g.gameTimeMs()+8000;
  while(!ready()&&g.gameTimeMs()<until)await frame();
  if(!ready())throw Error('The bus did not fill all its seats');
  const actors=seats.map(h=>m.peds.entity(h));
  const full=()=>w.vehiclePassengerCount(bus)===8&&w.vehicleDriver(bus)===driver&&!a.driverOut&&
   seats.every((h,i)=>h>1&&w.pedInPassengerSeat(bus,i)===h&&!w.vehiclePassengerSeatIsFree(bus,i)&&
    actors[i]&&m.peds.entity(h)===actors[i]&&views.hitSpheresOf(prefix+i)?.length===12);
  if(!full())throw Error('Incorrect initial occupants');
  const attached=(h:number,car:any)=>w.pedVehicle(1)===h&&w.pedIsSittingInCar(1,h)&&
   w.pedIsSittingInAnyCar(1)&&!g.sim.playerCollider.isEnabled()&&g.sim.cameraExcludedBody===car.car.body;
  w.warpPedIntoCarAsPassenger(1,bus,-1);
  const boarded=attached(bus,a),kept=full();
  const start=g.gameTimeMs();
  let riding=true;
  while(g.gameTimeMs()-start<500){
   await frame();
   riding&&=attached(bus,a)&&full();
  }
  const onBus=render.vehiclePose?.frame.vehicle===a.car.root&&render.nativeCharacter.inVehiclePose&&!render.nativeCharacter.root.visible;
  w.warpPedIntoCarAsPassenger(1,target,1);
  const transferred=()=>full()&&!a.playersVehicle&&!w.pedIsSittingInCar(1,bus)&&attached(target,b)&&
   w.pedInPassengerSeat(target,1)===1&&w.vehiclePassengerCount(target)===1;
  const immediate=transferred(),next=g.gameTimeMs();
  let stable=true;
  while(g.gameTimeMs()-next<500){
   await frame();
   stable&&=transferred();
  }
  const inCar=render.vehiclePose?.frame.vehicle===b.car.root&&render.nativeCharacter.inVehiclePose&&render.nativeCharacter.root.visible;
  // Reboard the full Bus from a numbered seat. The script matrix still
  // uses the front passenger dummy even though no door belongs to CJ.
  w.warpPedIntoCarAsPassenger(1,bus,-1);
  const boardedAt=g.gameTimeMs();
  while(g.gameTimeMs()-boardedAt<250)await frame();
  const player=m.world.playerPed(),p=player.matrix?.position,marker=a.car.nativeFramePosition('ped_frontseat');
  const front=a.worldPoint(marker),local=render.vehiclePose?.frame.local;
  if(!full()||!attached(bus,a)||player.vehicle?.passengerSeat!==-1||b.playersVehicle||w.vehiclePassengerCount(target)!==0)
   throw Error('CJ did not reboard the full bus without a seat');
  if(!p||!local||Math.hypot(p.x-front.x,p.y+front.z,p.z-front.y)>.001||
     Math.hypot(local.x-marker.x,local.y-marker.y,local.z-marker.z)>.001)throw Error('Wrong unnumbered passenger matrix');
  const entry=g.carEntry();
  const untouched=()=>!entry.active&&!entry.isSeatDoorInUse(a,'driver')&&!entry.isSeatDoorInUse(a,0)&&
   a.doors[2].closed&&a.doors[3].closed;
  if(!untouched())throw Error('Bus doors already in use');
  addEventListener('keydown',event=>{
   if(event.code!=='KeyF')return;
   const step=entry.step,start=g.gameTimeMs();
   let doors=true,ticks=0;
   entry.step=function(dt:number,input:unknown){
    doors&&=untouched();
    const motion=step.call(this,dt,input);
    doors&&=untouched();
    ticks++;
    return motion;
   };
   g.seatlessExit=(async()=>{
    try{
     let occupants=true,elapsed:number|undefined;
     while(g.gameTimeMs()-start<1000){
      await frame();
      doors&&=untouched();
      occupants&&=full();
      if(w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled())elapsed??=g.gameTimeMs()-start;
     }
     return {doors,ticks,occupants,elapsed,onFoot:w.pedVehicle(1)==null&&!a.playersVehicle&&!w.pedIsSittingInCar(1,bus)&&
      !w.pedIsSittingInAnyCar(1)&&g.sim.playerCollider.isEnabled()&&!g.sim.cameraExcludedBody&&
      !render.vehiclePose&&!render.nativeCharacter.inVehiclePose&&render.nativeCharacter.root.visible};
    }finally{entry.step=step;}
   })();
  },{once:true,capture:true});
  return {boarded,kept,riding,onBus,immediate,stable,inCar};
 });
 console.log('Full bus passenger warp',JSON.stringify(state));
 expect(state).toEqual({boarded:true,kept:true,riding:true,onBus:true,immediate:true,stable:true,inCar:true});
 await page.keyboard.press('KeyF');
 const out=await page.evaluate(()=>(window as any).__game.seatlessExit);
 console.log('Unnumbered passenger exit',JSON.stringify(out));
 expect(errors).toEqual([]);
 expect(out).toMatchObject({doors:true,occupants:true,onFoot:true});
 expect(out.ticks).toBeGreaterThan(0);
 expect(out.elapsed).toBeLessThan(250);
});

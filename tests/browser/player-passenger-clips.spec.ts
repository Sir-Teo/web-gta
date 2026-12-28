import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const cases=[
 {name:'Greenwood seat 0',model:492,seat:0,clip:'car_getout_rhs'},
 {name:'Greenwood seat 1',model:492,seat:1,clip:'car_getout_lhs'},
 {name:'Greenwood seat 2',model:492,seat:2,clip:'car_getout_rhs'},
 {name:'Bus shared front door',model:431,seat:1,clip:'bus_getout_rhs'},
 {name:'Coach shared front door',model:437,seat:2,clip:'coach_outr'},
 {name:'Bus high seat 3 from explicit seat 0',model:431,seat:3,request:0,clip:'bus_getout_rhs'},
 {name:'Coach high seat 4 after explicit NPC warp',model:437,seat:4,request:-1,npcRequest:0,clip:'coach_outr'},
 {name:'Bus high seat 5 from explicit seat 7',model:431,seat:5,request:7,npcRequest:-1,clip:'bus_getout_rhs'},
 {name:'Coach high seat 6 from explicit seat 1',model:437,seat:6,request:1,clip:'coach_outr'},
 {name:'Coach high seat 7 from automatic warp',model:437,seat:7,request:-1,clip:'coach_outr'},
 {name:'blocked Greenwood rear right crosses to rear left',model:492,seat:2,clip:'car_getout_lhs',blocked:true},
 {name:'scripted Greenwood passenger exit',model:492,seat:0,clip:'car_getout_rhs',script:true},
 {name:'ordinary CLEAR_CHAR_TASKS keeps the exit playing',model:492,seat:1,clip:'car_getout_lhs',script:true,clear:true},
 {name:'held aim with disabled controls still closes the door',model:492,seat:0,clip:'car_getout_rhs',script:true,aimControl:false},
 {name:'held aim with enabled controls skips closing the door',model:492,seat:0,clip:'car_getout_rhs',script:true,aimControl:true},
 {name:'clear tasks during scripted passenger exit',model:492,seat:1,clip:'car_getout_lhs',script:true,abort:'clear'},
 {name:'warp out during passenger exit',model:492,seat:2,clip:'car_getout_rhs',abort:'warp'},
 {name:'warp back to same seat during passenger exit',model:492,seat:2,clip:'car_getout_rhs',abort:'reseat'},
];

for(const {name,model,seat,request=seat,npcRequest,clip,blocked=false,script=false,abort,clear,aimControl} of cases)test('CJ passenger exit • '+name,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 // The warp returns CJ to this floor. Let the first terrain swap and any landing finish before seating him.
 if(abort==='warp')await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.following?.requests>=1&&s.following.pending===null&&!s.terrainHold&&s.player.grounded&&!g.render().nativeCharacter?.jumping;
 },undefined,{timeout:45000});
 await page.evaluate(async({model,seat,request,npcRequest,blocked,task,abort,clear,aimControl})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),views=g.occupants(),world=g.sim.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const car=m.vehicles.entity(vehicle),key='script:'+car.car.body.handle+':driver';
  await entry.clips.load(car.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',vehicle,'driver');
  // Bus warps use the first free slot, even with an explicit seat request.
  const count=model===492?0:seat;
  const riders=Array.from({length:npcRequest===undefined?count:count-1},()=>w.createCharInsideCar(vehicle,4,7,-1));
  const riderKey=(i:number)=>'script:'+car.car.body.handle+':'+i;
  const deadline=g.gameTimeMs()+6000;
  if(npcRequest!==undefined){
   const ped=m.peds.create(4,'MALE01',{x:2509,y:-1680,z:g.groundAt(2509,1680,30)+1});
   while(!m.peds.settledFor(ped)&&g.gameTimeMs()<deadline)await frame();
   w.warpPedIntoCarAsPassenger(ped,vehicle,npcRequest);
   riders.push(ped);
  }
  while((!views.boneOf(key,3)||!riders.every((_,i)=>views.boneOf(riderKey(i),3)))&&g.gameTimeMs()<deadline)await frame();
  const actors=riders.map(h=>m.peds.entity(h));
  const ridersOK=()=>riders.every((h,i)=>actors[i]&&m.peds.entity(h)===actors[i]&&w.pedInPassengerSeat(vehicle,i)===h&&
   !w.vehiclePassengerSeatIsFree(vehicle,i)&&views.hitSpheresOf(riderKey(i))?.length===12&&!views.views.get(riderKey(i)).view.root.visible);
  if(!ridersOK())throw Error('Lower bus seats did not fill');
  const actor=m.peds.entity(driver),driverView=views.views.get(key)?.view;
  if(!actor||!driverView)throw Error('Driver failed to load');
  const door=(s:number)=>car.worldPoint(entry.seatDoorPoint(car,s));
  const chosen=blocked?1:model===492?seat:0,landing=door(chosen),index=3+chosen;
  if(blocked){
   const p=door(seat),fixed=world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
   world.createCollider(g.RAPIER.ColliderDesc.cuboid(.35,2,.55),fixed);
  }
  const original={...g.sim.player.position};
  w.warpPedIntoCarAsPassenger(1,vehicle,request);
  const render=g.render(),cj=render.nativeCharacter;
  const start=g.gameFrame();
  while(g.gameFrame()-start<3)await frame();
  const retained=()=>w.pedVehicle(1)===vehicle&&w.pedInPassengerSeat(vehicle,seat)===1&&w.vehiclePassengerCount(vehicle)===riders.length+1&&
   !w.vehiclePassengerSeatIsFree(vehicle,seat)&&!g.sim.playerCollider.isEnabled();
  const sitting=(expected:boolean)=>w.pedIsSittingInCar(1,vehicle)===expected&&w.pedIsSittingInAnyCar(1)===expected;
  if(!retained()||!sitting(true)||!cj.inVehiclePose||cj.root.visible!==(model===492))
   throw Error('Expected passenger index '+seat+', got '+(car.playerPassengerSeat-1)+' and count '+w.vehiclePassengerCount(vehicle));
  if(seat>=3){
   const p=render.vehiclePose.frame.local,front=car.car.nativeFramePosition('ped_frontseat');
   if(Math.hypot(p.x-front.x,p.y-front.y,p.z-front.z)>.001)throw Error('High seat did not use front dummy');
  }
  const driverOK=()=>w.vehicleDriver(vehicle)===driver&&m.peds.entity(driver)===actor&&!car.driverOut&&!car.driverLeaving&&
   views.views.get(key)?.view===driverView&&driverView.root.visible===(model!==437)&&views.hitSpheresOf(key)?.length===12;
  g.exitCheck=(async()=>{
   const until=g.gameTimeMs()+6000;
   let driverKept=true,ridersKept=ridersOK(),occupied=true,maxRatio=0,close=false,otherDoor=false,travel=0;
   let clearedAt:number|undefined;
   const seatedHead=cj.headPosition();
   const samples:{clip:string,visible:boolean,side:string,time:number}[]=[];
   while(g.gameTimeMs()<until){
    await frame();
    driverKept&&=driverOK();
    ridersKept&&=ridersOK();
    const s=entry.snapshot();
    if(s.phase==='getOut'||s.phase==='closeOutside'){
     // 0448 and 0449 track the driving task, independently of seat ownership.
     if(!sitting(false))throw Error('CJ still reported sitting during '+s.phase);
     if(aimControl!==undefined&&m.playerControl!==aimControl)throw Error('Unexpected change to player controls');
     occupied&&=retained()&&entry.isSeatDoorInUse(car,chosen)&&(blocked||entry.isSeatDoorInUse(car,seat))&&cj.snapshot().vehicleClip===s.clip&&cj.root.visible&&
      (s.phase==='closeOutside'||render.vehiclePose?.frame.vehicle===car.car.root);
     close||=s.phase==='closeOutside';
     maxRatio=Math.max(maxRatio,car.doors[index].ratio);
     otherDoor||=entry.isSeatDoorInUse(car,'driver')||blocked&&entry.isSeatDoorInUse(car,seat);
     if(s.phase==='getOut'){
      samples.push({clip:cj.snapshot().vehicleClip,visible:cj.root.visible,side:s.side,time:s.time});
      travel=Math.max(travel,cj.headPosition().distanceTo(seatedHead));
      if(clear&&clearedAt===undefined&&s.time>.3){
       clearedAt=s.time;
       w.clearPedTasks(1);
       if(!retained()||entry.phase!=='getOut'||entry.snapshot().time!==s.time||!entry.isSeatDoorInUse(car,chosen))
        throw Error('Ordinary task clear interrupted the exit');
      }
      if(abort&&s.time>.3&&samples.length>1&&car.doors[index].ratio>.25){
       const openRatio=car.doors[index].ratio;
       if(abort==='clear')w.clearPedTasksImmediately(1);
       else if(abort==='warp')w.warpPedFromCarToCoord(1,original.x,-original.z,original.y+.05);
       else w.warpPedIntoCarAsPassenger(1,vehicle,seat);
       const stopped=()=>!entry.active&&!entry.isSeatDoorInUse(car,chosen)&&car.doors[index].closed&&
        sitting(abort==='reseat')&&(abort==='reseat'?retained():
        w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled()&&w.vehiclePassengerCount(vehicle)===0&&w.vehiclePassengerSeatIsFree(vehicle,seat));
       const warpDistance=()=>Math.hypot(g.sim.player.position.x-original.x,g.sim.player.position.z-original.z);
       const immediate=stopped(),initialWarpDistance=warpDistance(),wait=g.gameTimeMs()+2200;
       let stable=true;
       while(g.gameTimeMs()<wait){
        await frame();
        stable&&=stopped()&&driverOK();
       }
       return {samples,driverKept,occupied,otherDoor,immediate,stable,openRatio,closed:car.doors[index].closed,visible:cj.root.visible,
        seated:cj.inVehiclePose,initialWarpDistance,warpDistance:warpDistance()};
      }
     }
    }
    if(!entry.active&&w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled()&&!cj.inVehiclePose)break;
   }
   const p=g.sim.player.position;
   return {samples,driverKept,ridersKept,occupied,maxRatio,close,otherDoor,closed:car.doors[index].closed,travel,clearedAt,
    distance:Math.hypot(p.x-landing.x,p.z-landing.z),released:sitting(false)&&w.pedVehicle(1)==null&&w.vehiclePassengerCount(vehicle)===riders.length&&
    w.vehiclePassengerSeatIsFree(vehicle,seat)&&!entry.active&&!entry.isSeatDoorInUse(car,chosen)&&
    g.sim.playerCollider.isEnabled()&&cj.root.visible&&!cj.inVehiclePose&&!render.vehiclePose};
  })();
  const leave=()=>w.givePedScriptedTask(1,{kind:'leaveCar',vehicle},task);
  if(aimControl!==undefined){
   w.setPlayerControl(0,aimControl);
   g.leaveWithAim=leave;
  }else if(task)leave();
 },{model,seat,request,npcRequest,blocked,abort,clear,aimControl,task:script?scmOpcode('TASK_LEAVE_CAR'):0});
 if(!script)await page.keyboard.press('KeyF');
 if(aimControl!==undefined){
  await page.mouse.move(400,300);
  await page.mouse.down({button:'right'});
 }
 const result=await page.evaluate(aim=>{
  const g=(window as any).__game;
  if(aim)g.leaveWithAim();
  return g.exitCheck;
 },aimControl!==undefined).finally(async()=>{
  if(aimControl!==undefined)await page.mouse.up({button:'right'});
 });
 const {samples,...rest}=result;
 console.log(name,JSON.stringify({...rest,first:samples[0],last:samples.at(-1),count:samples.length}));
 expect(samples.length).toBeGreaterThan(1);
 for(const sample of samples)expect(sample).toMatchObject({clip,visible:true,side:blocked||model===492&&seat===1?'left':'right'});
 expect(samples.at(-1).time).toBeGreaterThan(samples[0].time);
 expect(result).toMatchObject({driverKept:true,occupied:true,otherDoor:false});
 if(abort){
  expect(result.openRatio).toBeGreaterThan(.25);
  expect(result).toMatchObject({immediate:true,stable:true,closed:true,visible:true,seated:abort==='reseat'});
  if(abort==='warp'){
   expect(result.initialWarpDistance).toBeLessThan(.01);
   expect(result.warpDistance).toBeLessThan(.1);
  }
  return;
 }
 expect(result.released).toBe(true);
 expect(result.ridersKept).toBe(true);
 expect(result.travel).toBeGreaterThan(.25);
 expect(result.distance).toBeLessThan(.1);
 expect(result.maxRatio).toBeGreaterThan(.95);
 if(clear){
  expect(result.clearedAt).toBeGreaterThan(.3);
  expect(samples.at(-1).time-result.clearedAt).toBeGreaterThan(.5);
 }
 expect(result).toMatchObject({close:!aimControl,closed:!aimControl});
});

// 0x64784c–924 sets the passenger out strictly after .07 s. One render
// frame can span the entire interval, so sample each real fixed step.
test('a moving rear passenger keeps the correct door until the rollout passes 70 ms',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),cj=g.render().nativeCharacter;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(492,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),body=car.car.body,driver=m.peds.createInCar(4,'MALE01',vehicle,'driver');
  await entry.clips.load(car.animGroup);
  w.givePedWeapon(1,32,60);
  w.givePedWeapon(1,31,120);
  w.setPedCurrentWeapon(1,31);
  if(w.pedActiveWeapon(1).type!==31)throw Error('Expected the M4 before boarding');
  w.warpPedIntoCarAsPassenger(1,vehicle,2);
  const until=g.gameTimeMs()+5000;
  while((!m.peds.settledFor(driver)||!car.wheelGround.some(Boolean)||!cj.inVehiclePose)&&g.gameTimeMs()<until)await frame();
  if(!m.peds.entity(driver)||!car.wheelGround.some(Boolean)||w.pedInPassengerSeat(vehicle,2)!==1)throw Error('Car not ready');
  if(!w.pedIsSittingInCar(1,vehicle)||!w.pedIsSittingInAnyCar(1))throw Error('CJ not seated before rollout');
  if(w.pedActiveWeapon(1).type!==32)throw Error('Expected a loaded Tec-9 before rollout');
  addEventListener('keydown',()=>{
   const heading=car.heading(),start=body.translation();
   body.setLinvel({x:22*Math.sin(heading),y:0,z:22*Math.cos(heading)},true);
   const samples:{clip:string,side:string,time:number,held:boolean,weapon:number}[]=[];
   const step=entry.step;
   let release:{at:number,clip:string,time:number,released:boolean,travel:number,weapon:number}|undefined;
   entry.step=function(dt:number,input:unknown){
    const before=entry.snapshot(),motion=step.call(this,dt,input);
    if(before.phase!=='jumpOut')return motion;
    const state=entry.snapshot();
    if(state.phase==='jumpOut'){
     samples.push({clip:state.clip,side:state.side,time:state.time,weapon:w.pedActiveWeapon(1).type,held:entry.isSeatDoorInUse(car,2)&&
      !entry.isSeatDoorInUse(car,0)&&w.pedVehicle(1)===vehicle&&w.pedInPassengerSeat(vehicle,2)===1&&
      w.pedIsSittingInCar(1,vehicle)===false&&w.pedIsSittingInAnyCar(1)===false&&
      !g.sim.playerCollider.isEnabled()&&w.vehicleDriver(vehicle)===driver});
    }else{
     const p=body.translation();
     release={at:before.time+dt,clip:cj.reactionName,time:cj.reaction?.time,weapon:w.pedActiveWeapon(1).type,travel:Math.hypot(p.x-start.x,p.z-start.z),
      released:!entry.active&&!entry.isSeatDoorInUse(car,2)&&w.pedVehicle(1)==null&&w.vehiclePassengerSeatIsFree(vehicle,2)&&
       g.sim.playerCollider.isEnabled()&&w.vehicleDriver(vehicle)===driver&&!car.driverOut};
    }
    return motion;
   };
   g.rollCheck=(async()=>{
    try{
     const deadline=g.gameTimeMs()+2000;
     while(!release&&g.gameTimeMs()<deadline)await frame();
     return {samples,release,rendered:cj.snapshot().reaction,vehiclePose:cj.inVehiclePose};
    }finally{entry.step=step;}
   })();
  },{once:true,capture:true});
 });
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(()=>(window as any).__game.rollCheck);
 console.log('Passenger rollout',JSON.stringify(result));
 expect(result.samples.length).toBeGreaterThan(0);
 for(const sample of result.samples){
  expect(sample).toMatchObject({clip:'car_rollout_rhs',side:'right',held:true,weapon:32});
  expect(sample.time).toBeGreaterThan(0);
  expect(sample.time).toBeLessThanOrEqual(.07);
 }
 expect(result).toMatchObject({release:{released:true,clip:'car_rollout_rhs',weapon:31},rendered:'car_rollout_rhs',vehiclePose:false});
 expect(result.release.at).toBeGreaterThan(.07);
 expect(result.release.at).toBeCloseTo(result.samples.at(-1).time+1/60,6);
 expect(result.release.time).toBeCloseTo(result.release.at,6);
 expect(result.release.travel).toBeGreaterThan(1);
});

import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const {model,action,clip} of [
 {model:522,action:'step off',clip:'bikes_getoffrhs'},
 {model:468,action:'scripted step off',clip:'biked_getoffrhs'},
 {model:471,action:'step off',clip:'quad_getoff_lhs'},
 {model:522,action:'jump off',clip:'bikes_getoffback'},
 {model:522,action:'clear after jump release',clip:'bikes_getoffback'},
 {model:522,action:'same-seat warp',clip:'bikes_getoffrhs'},
 {model:522,action:'immediate clear',clip:'bikes_getoffrhs'},
 {model:522,action:'immediate clear with left blocked',clip:'bikes_getofflhs'},
 {model:522,action:'delayed clips',clip:'bikes_getoffrhs'},
 {model:522,action:'left blocked',clip:'bikes_getofflhs'},
 {model:522,action:'both blocked waits for driver removal even after wall clears',clip:''},
 {model:471,action:'both blocked waits for driver removal even after wall clears',clip:''},
 {model:522,action:'slow tap rejected until fresh press after stop',clip:'bikes_getoffrhs'},
 {model:522,action:'TASK_LEAVE_CAR_IMMEDIATELY jumps at 5 m/s',clip:'bikes_getoffback'},
])test('CJ pillion • '+model+' '+action,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const immediateTask=action.startsWith('TASK_LEAVE_CAR_IMMEDIATELY');
 const clearRoll=action==='clear after jump release',jump=action==='jump off'||clearRoll||immediateTask;
 const script=action==='scripted step off'||immediateTask,reseat=action==='same-seat warp',abort=reseat||action.startsWith('immediate clear');
 const delay=action==='delayed clips',both=action.startsWith('both blocked'),block=both||action.endsWith('left blocked'),slow=action.startsWith('slow tap');
 await page.evaluate(async({model,jump,clearRoll,abort,reseat,task,immediateTask,delay,both,block,slow})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const render=g.render(),cj=render.nativeCharacter,views=g.occupants();
  const frame=()=>new Promise(requestAnimationFrame);
  const h=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(h);
  if(!jump&&!slow)w.freezeVehiclePosition(h,true);
  const bike=m.vehicles.entity(h),body=bike.body,key='script:'+body.handle+':driver';
  const driver=m.peds.createInCar(4,'MALE01',h,'driver');
  await mount.clips.load(bike.assets.animGroup);
  const ready=g.gameTimeMs()+5000;
  while((!views.boneOf(key,3)||!bike.canStepOut()||(jump||slow)&&!bike.audio.contactWheels)&&g.gameTimeMs()<ready)await frame();
  const actor=m.peds.entity(driver),driverView=views.views.get(key)?.view;
  const driverOK=()=>w.vehicleDriver(h)===driver&&m.peds.entity(driver)===actor&&!bike.occupied&&
   views.views.get(key)?.view===driverView&&driverView?.root.visible&&!!views.boneOf(key,3);
  if(!actor||!driverOK()||!bike.canStepOut())throw Error('Mission rider not ready');
  const walls:any[]=[];
  let door=mount.passengerDoorPoint(bike,block&&!both?'right':'left');
  if(block){
   for(const side of both?['left','right']:['left']){
    const p=mount.passengerDoorPoint(bike,side);
    const wall=g.sim.world.createRigidBody(g.RAPIER.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
    walls.push(g.sim.world.createCollider(g.RAPIER.ColliderDesc.cuboid(.19,3,.65),wall));
   }
  }
  const warm=mount.clips;
  let pending=false,unblock=()=>{};
  if(delay){
   // Gate only the mount library's real IFP read. Keep CJ and the driver
   // in their already loaded riding poses while the exit is pending.
   const cold=new warm.constructor(warm.base),read=cold.readBlock;
   const waiting=new Promise<void>(resolve=>{unblock=resolve;});
   cold.readBlock=async function(source:unknown,key:string){
    pending=true;
    await waiting;
    return read.call(this,source,key);
   };
   mount.clips=cold;
  }
  w.warpPedIntoCarAsPassenger(1,h,0);
  const begin=g.gameFrame();
  while(g.gameFrame()-begin<3)await frame();
  const held=()=>w.pedVehicle(1)===h&&w.pedInPassengerSeat(h,0)===1&&!w.vehiclePassengerSeatIsFree(h,0)&&
   w.vehiclePassengerCount(h)===1&&bike.playerPassengerSeat===1&&!g.sim.playerCollider.isEnabled();
  const sitting=(expected:boolean)=>w.pedIsSittingInCar(1,h)===expected&&w.pedIsSittingInAnyCar(1)===expected;
  const released=()=>w.pedVehicle(1)==null&&w.pedInPassengerSeat(h,0)===-1&&w.vehiclePassengerSeatIsFree(h,0)&&
   w.vehiclePassengerCount(h)===0&&!bike.playerPassengerSeat&&g.sim.playerCollider.isEnabled()&&sitting(false);
  const seatClip=cj.snapshot().vehicleClip;
  if(!held()||!sitting(true)||!seatClip||!driverOK())throw Error('CJ did not board the back of the bike');
  const samples:{time:number,clip:string,side:string,x:number,y:number}[]=[];
  let reserved=true,driverKept=true,rolling=false,releaseTime:number|undefined,start:any,requested=0,waited=0,lastHeld=0;
  let removedAt=0,unblockedWait=0;
  // Set-out can occur between rendered frames. Inspect the actual fixed
  // steps either side of the strict 350 ms threshold at 0x64784c–924.
  const step=mount.step;
  mount.step=function(dt:number,arrested:boolean){
   const before=mount.phase,at=mount.time;
   const motion=step.call(this,dt,arrested);
   if(before==='jumpOff'||before==='getOff'){
    if(mount.passengerExiting){
     lastHeld=mount.time;
     reserved&&=held()&&sitting(false)&&mount.pinned;
    }
    else if(releaseTime===undefined){
     releaseTime=at+dt;
     reserved&&=released();
     rolling=mount.rolling;
    }
   }
   return motion;
  };
  const startMoving=(speed:number)=>{
   start=body.translation();
   const yaw=bike.heading();
   body.setLinvel({x:speed*Math.sin(yaw),y:0,z:speed*Math.cos(yaw)},true);
   // CanPedJumpOutCar applies damping on a rejected bike exit. Sample
   // before the real input handler performs its own speed check.
   const v=body.linvel();
   if(Math.abs(Math.hypot(v.x,v.y,v.z)-speed)>.001)throw Error('Bike did not reach the requested test speed');
  };
  if(!immediateTask&&(jump||delay||both||slow))addEventListener('keydown',()=>{
   requested=g.gameTimeMs();
   if(jump||slow)startMoving(slow?5:20);
  },{once:true,capture:true});
  if(slow)g.waitForStop=async()=>{
   if(!requested||bike.canStepOut())throw Error('F did not arrive in the slow speed band');
   while(g.gameTimeMs()-requested<200)await frame();
   if(!held()||!driverOK()||mount.passengerExiting)throw Error('Premature exit while moving slowly');
   body.setLinvel({x:0,y:0,z:0},true);
   body.setAngvel({x:0,y:0,z:0},true);
   w.freezeVehiclePosition(h,true);
   const stopped=g.gameTimeMs();
   while(g.gameTimeMs()-stopped<700){
    await frame();
    if(!held()||!driverOK()||mount.passengerExiting||cj.snapshot().vehicleClip!==seatClip)
     throw Error('The rejected tap triggered a later exit');
   }
   if(!bike.canStepOut()||!sitting(true))throw Error('Not seated on a stopped bike');
   waited=g.gameTimeMs()-stopped;
   door=mount.passengerDoorPoint(bike,'left');
  };
  g.pillionCheck=(async()=>{
   const deadline=g.gameTimeMs()+5000;
   let immediate=false,stable=true,rollClip:string|undefined,clearShift:number|undefined;
   try{
    while(g.gameTimeMs()<deadline){
     await frame();
     if(!removedAt)driverKept&&=driverOK();
     // ForcePedOut (0x647e24) waits for the driver. Removing a wall
     // cannot turn this into an ordinary get-off once that task began.
     if(both&&requested&&!removedAt){
      if(!held()||cj.snapshot().vehicleClip!==seatClip)
       throw Error('Pillion exited while the driver was still riding');
      if(!waited&&g.gameTimeMs()-requested>=600){
       waited=g.gameTimeMs()-requested;
       g.sim.world.removeRigidBody(walls.shift().parent());
      }else if(waited){
       if(!mount.passengerExiting||mount.phase!=='forceOut')throw Error('Lost ForcePedOut after the left wall cleared');
       unblockedWait=g.gameTimeMs()-requested-waited;
       if(unblockedWait>=600){
        w.deletePed(driver);
        removedAt=g.gameTimeMs();
       }
      }
      continue;
     }
     if(both&&mount.phase==='forceOut')continue;
     if(delay&&requested&&!waited){
      if(!pending||!held()||mount.passengerExiting||mount.ready(bike,false))throw Error('Unexpected dismount before IFP read completed');
      if(g.gameTimeMs()-requested>=300){waited=g.gameTimeMs()-requested;unblock();}
     }
     if(mount.passengerExiting){
      reserved&&=held()&&sitting(false)&&cj.root.visible&&render.vehiclePose?.frame.vehicle===bike.root;
      const local=render.vehiclePose?.frame.local;
      samples.push({time:mount.time,clip:cj.snapshot().vehicleClip,side:mount.side,x:local?.x,y:local?.y});
      if(abort&&mount.time>.2){
       if(reseat)w.warpPedIntoCarAsPassenger(1,h,0);
       else{
        // 0x6397b0–63980c SetPedOut keeps the current line-up when clear.
        const {x,z}=cj.root.position;
        w.clearPedTasksImmediately(1);
        clearShift=Math.hypot(g.sim.player.position.x-x,g.sim.player.position.z-z);
       }
       const stopped=()=>!mount.active&&(reseat?held()&&sitting(true):released());
       immediate=stopped();
       const end=g.gameTimeMs()+1800;
       while(g.gameTimeMs()<end){await frame();stable&&=stopped()&&driverOK();}
       break;
      }
     }
     if(mount.rolling)rollClip=cj.snapshot().vehicleClip;
     if(clearRoll&&mount.rolling){
      const at=mount.time;
      w.clearPedTasks(1);
      while(mount.time===at&&g.gameTimeMs()<deadline)await frame();
      if(!mount.rolling||mount.time<=at||!released()||cj.snapshot().vehicleClip!==rollClip)
       throw Error('Ordinary task clear interrupted JumpOut after seat release');
      // 0x6397a4–ac aborts the child even when SetPedOut has already run.
      const {x,z}=g.sim.player.position;
      w.clearPedTasksImmediately(1);
      immediate=!mount.active&&released()&&driverOK();
      clearShift=Math.hypot(g.sim.player.position.x-x,g.sim.player.position.z-z);
      const settled=g.gameTimeMs()+150;
      while(g.gameTimeMs()<settled){
       await frame();
       stable&&=!mount.active&&released()&&driverOK();
      }
      break;
     }
     if(!mount.active&&released()&&!cj.inVehiclePose)break;
    }
    const p=body.translation();
    const p2=g.sim.player.position;
    return {seatClip,samples,reserved,driverKept,releaseTime,lastHeld,rolling,rollClip,waited,back:bike.backSeat().y,
     unblockedWait,forcedMs:removedAt?g.gameTimeMs()-removedAt:undefined,driverGone:!!removedAt&&w.vehicleDriver(h)===-1,
     doorDistance:Math.hypot(p2.x-door.x,p2.z-door.z),
     clear:walls.every(wall=>!wall.containsPoint({x:p2.x,y:p2.y+1,z:p2.z})),
     distance:start&&Math.hypot(p.x-start.x,p.z-start.z),immediate,stable,clearShift,
     done:!mount.active&&(reseat?held()&&sitting(true)&&cj.snapshot().vehicleClip===seatClip:released()&&!cj.inVehiclePose&&cj.root.visible)};
   }finally{unblock();mount.clips=warm;mount.step=step;}
  })();
  if(immediateTask){
   startMoving(5);
   if(bike.canStepOut())throw Error('Expected a moving bike');
   w.givePedScriptedTask(1,{kind:'leaveCarImmediately',vehicle:h},task);
  }else if(task)w.givePedScriptedTask(1,{kind:'leaveCar',vehicle:h},task);
 },{model,jump,clearRoll,abort,reseat,delay,both,block,slow,immediateTask,
  task:immediateTask?scmOpcode('TASK_LEAVE_CAR_IMMEDIATELY'):script?scmOpcode('TASK_LEAVE_CAR'):0});
 if(!script)await page.keyboard.press('KeyF');
 if(slow){
  await page.evaluate(()=>(window as any).__game.waitForStop());
  await page.keyboard.press('KeyF');
 }
 const result=await page.evaluate(()=>(window as any).__game.pillionCheck);
 const {samples,...rest}=result;
 console.log('Pillion',model,action,JSON.stringify({...rest,count:samples.length,first:samples[0],last:samples.at(-1)}));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({reserved:true,driverKept:true,done:true,clear:true});
 if(delay)expect(result.waited).toBeGreaterThanOrEqual(300);
 if(both){
  expect(result.waited).toBeGreaterThanOrEqual(600);
  expect(result.unblockedWait).toBeGreaterThanOrEqual(600);
  expect(result.driverGone).toBe(true);
  expect(result.forcedMs).toBeLessThan(250);
  expect(result.doorDistance).toBeLessThan(.1);
  expect(samples).toHaveLength(0);
  expect(result.releaseTime).toBeUndefined();
  return;
 }
 if(slow){
  expect(result.waited).toBeGreaterThanOrEqual(700);
  expect(result.distance).toBeGreaterThan(.3);
 }
 expect(samples.length).toBeGreaterThan(1);
 for(const s of samples)expect(s).toMatchObject({clip,side:block&&!both?'right':'left'});
 expect(samples.at(-1).time).toBeGreaterThan(samples[0].time);
 if(abort){
  expect(result).toMatchObject({immediate:true,stable:true});
  if(!reseat){
   expect(samples.at(-1).x*(block?1:-1)).toBeGreaterThan(.5);
   expect(result.clearShift).toBeLessThan(.05);
  }
 }
 else if(jump){
  expect(result).toMatchObject({rolling:true,rollClip:clip});
  if(clearRoll)expect(result).toMatchObject({immediate:true,stable:true,clearShift:0});
  expect(result.lastHeld).toBeCloseTo(.35,6);
  expect(samples[0].y).toBeCloseTo(result.back,2);
  expect(result.releaseTime).toBeGreaterThan(.35);
  expect(result.releaseTime).toBeLessThanOrEqual(.35+1/60+1e-6);
  expect(result.distance).toBeGreaterThan(3);
 }else{
  expect(result.releaseTime).toBeGreaterThan(.3);
  expect(result.doorDistance).toBeLessThan(.1);
 }
});

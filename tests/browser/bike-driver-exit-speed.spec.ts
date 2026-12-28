import {expect,test,type Page} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function stageDriver(page:Page,pillion:boolean){
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async pillion=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const h=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(h);
  const bike=m.vehicles.entity(h),body=bike.body,rider=pillion?m.peds.createInCar(4,'MALE01',h,0):-1;
  await mount.clips.load(bike.assets.animGroup);
  w.warpPedIntoCar(1,h);
  const frame=()=>new Promise(requestAnimationFrame);
  const deadline=g.gameTimeMs()+5000;
  const seated=()=>bike.occupied&&w.vehicleDriver(h)===1&&w.pedInPassengerSeat(h,0)===rider;
  while(!seated()||!bike.canStepOut()||!bike.audio.contactWheels||pillion&&!m.peds.entity(rider)){
   if(g.gameTimeMs()>deadline)throw Error('Bike and occupants did not settle');
   await frame();
  }
  const move=(v:number)=>{
   const yaw=bike.heading();
   body.setLinvel({x:v*Math.sin(yaw),y:0,z:v*Math.cos(yaw)},true);
   body.setAngvel({x:0,y:0,z:0},true);
  };
  g.driverExit={h,bike,body,rider,mount,w,move,seated,frame};
 },pillion);
}

for(const pillion of [true,false])test('NRG-500 driver • '+(pillion?'pillion prevents a jump, scripted leave waits':'a 5 m/s tap damps once without queuing an exit'),async({page})=>{
 await stageDriver(page,pillion);
 const speed=pillion?20:5;
 await page.evaluate(({pillion,speed})=>{
  const g=(window as any).__game,{h,bike,body,rider,mount,w,move,seated,frame}=g.driverExit;
  // Observe the real eligibility check before tyre forces change the velocity.
  const jump=bike.canJumpOut,checks:{before:number,after:number,accepted:boolean}[]=[];
  const horizontal=()=>Math.hypot(body.linvel().x,body.linvel().z);
  bike.canJumpOut=function(dt:number){
   const before=horizontal(),accepted=jump.call(this,dt);
   checks.push({before,after:horizontal(),accepted});
   return accepted;
  };
  addEventListener('keydown',()=>move(speed),{capture:true,once:true});
  g.checkDriverExit=async(task:number)=>{
   const end=g.gameTimeMs()+1000;
   while(!checks.length&&g.gameTimeMs()<end)await frame();
   const stopped=g.gameTimeMs();
   move(0);
   while(g.gameTimeMs()-stopped<600){
    if(mount.active||!seated())throw Error('Rejected tap started an exit: '+mount.phase);
    await frame();
   }
   bike.canJumpOut=jump;
   if(pillion){
    move(speed);
    w.givePedScriptedTask(1,{kind:'leaveCar',vehicle:h},task);
    while(!mount.active&&g.gameTimeMs()-stopped<1500)await frame();
    if(mount.phase!=='waitSlow'||!seated())throw Error('Expected scripted wait, got '+mount.phase);
    move(0);
    w.freezeVehiclePosition(h,true);
    while(mount.active&&g.gameTimeMs()-stopped<5000)await frame();
    if(mount.active||bike.occupied||w.pedVehicle(1)===h||w.pedInPassengerSeat(h,0)!==rider)
     throw Error('Scripted leave did not release just the driver');
   }
   return checks;
  };
 },{pillion,speed});
 await page.keyboard.press('KeyF');
 const checks=await page.evaluate(task=>(window as any).__game.checkDriverExit(task),scmOpcode('TASK_LEAVE_CAR'));
 expect(checks).toHaveLength(1);
 expect(checks[0].accepted).toBe(false);
 expect(checks[0].before).toBeCloseTo(speed,4);
 expect(checks[0].after).toBeCloseTo(pillion?20:4.5,4);
});

test('NRG-500 driver • immediate scripted leave jumps at 5 m/s even with a pillion',async({page})=>{
 await stageDriver(page,true);
 const out=await page.evaluate(async opcode=>{
  const g=(window as any).__game,{h,bike,rider,mount,w,move,seated,frame}=g.driverExit;
  let lastHeld=0,released=0,clip='';
  const step=mount.step;
  mount.step=function(dt:number,arrested:boolean){
   const jumping=this.phase==='jumpOff'&&seated(),at=this.time;
   if(jumping)clip=this.clipFor()?.key;
   const motion=step.call(this,dt,arrested);
   if(jumping){
    if(seated())lastHeld=this.time;
    else if(this.rolling)released=at+dt;
   }
   return motion;
  };
  move(5);
  w.givePedScriptedTask(1,{kind:'leaveCarImmediately',vehicle:h},opcode);
  const end=g.gameTimeMs()+4000;
  while((bike.occupied||mount.active)&&g.gameTimeMs()<end)await frame();
  mount.step=step;
  return {lastHeld,released,clip,done:!mount.active&&w.pedVehicle(1)==null&&w.pedInPassengerSeat(h,0)===rider};
 },scmOpcode('TASK_LEAVE_CAR_IMMEDIATELY'));
 expect(out).toMatchObject({clip:'bikes_getoffback',done:true});
 expect(out.lastHeld).toBeCloseTo(.35,6);
 expect(out.released).toBeGreaterThan(.35);
 expect(out.released).toBeLessThanOrEqual(.35+1/60+1e-6);
});

test('NRG-500 driver • both sides blocked forces placement without waiting for the pillion',async({page})=>{
 await stageDriver(page,true);
 await page.evaluate(async()=>{
  const g=(window as any).__game,{h,bike,rider,mount,w,move,frame}=g.driverExit,R=g.RAPIER;
  move(0);
  w.freezeVehiclePosition(h,true);
  const walls=['left','right'].map(side=>{
   const p=mount.worldPoint(bike,mount.sidePoint(bike,side));
   const wall=g.sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.x,p.y,p.z));
   return g.sim.world.createCollider(R.ColliderDesc.cuboid(.19,3,.65),wall);
  });
  const start=g.gameFrame();
  while(g.gameFrame()-start<3)await frame();
  g.checkForced=async()=>{
   const end=g.gameTimeMs()+500;
   while(bike.occupied&&g.gameTimeMs()<end)await frame();
   const p=g.sim.player.position;
   return {done:!bike.occupied&&!mount.active&&w.pedVehicle(1)==null&&g.sim.playerCollider.isEnabled(),
    pillion:w.pedInPassengerSeat(h,0)===rider,
    clear:walls.every(wall=>!wall.intersectsShape(new R.Capsule(.6,.3),{x:p.x,y:p.y+.9,z:p.z},{x:0,y:0,z:0,w:1}))};
  };
 });
 await page.keyboard.press('KeyF');
 expect(await page.evaluate(()=>(window as any).__game.checkForced())).toEqual({done:true,pillion:true,clear:true});
});

test('NRG-500 driver • pending clips reject a 1 m/s tap and retain a fresh 20 m/s jump',async({page})=>{
 await stageDriver(page,false);
 await page.evaluate(()=>{
  const g=(window as any).__game,{mount,move}=g.driverExit;
  // Gate the IFP read only. The bike and rider keep their real physics and controls.
  const warm=mount.clips,cold=new warm.constructor(warm.base),read=cold.readBlock;
  const waiting=new Promise<void>(resolve=>{g.driverExit.unblock=resolve;});
  cold.readBlock=async function(source:unknown,key:string){
   g.driverExit.pending=true;
   await waiting;
   return read.call(this,source,key);
  };
  mount.clips=cold;
  addEventListener('keydown',()=>move(1),{once:true,capture:true});
 });
 await page.keyboard.press('KeyF');
 const denied=await page.evaluate(async()=>{
  const g=(window as any).__game,{mount,bike,move,frame,seated}=g.driverExit,start=g.gameFrame();
  while(g.gameFrame()-start<4)await frame();
  addEventListener('keydown',()=>move(20),{once:true,capture:true});
  return seated()&&!mount.active&&!mount.ready(bike,false);
 });
 expect(denied).toBe(true);
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,d=g.driverExit,{mount,bike,frame,seated}=d;
  const end=g.gameTimeMs()+5000;
  while((!d.pending||!mount.active)&&g.gameTimeMs()<end)await frame();
  const waiting=seated()&&mount.phase==='waitClips'&&!mount.ready(bike,false)&&!!d.pending;
  d.unblock();
  let clip='';
  while(mount.active&&g.gameTimeMs()<end){
   if(mount.phase==='jumpOff'&&seated())clip=g.render().nativeCharacter.snapshot().vehicleClip;
   await frame();
  }
  return {waiting,clip,done:!bike.occupied&&!mount.active&&g.sim.playerCollider.isEnabled()};
 });
 expect(result).toEqual({waiting:true,clip:'bikes_getoffback',done:true});
});

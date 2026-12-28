import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [key,enabled] of [['ControlLeft',true],['ControlLeft',false],['KeyS',true],['KeyW',true]] as const)
test(`${key} during the pillion elbow with controls ${enabled?'enabled':'disabled'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async({enabled,key})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver'),rear=m.peds.createInCar(4,'WMYBU',id,0);
  await mount.clips.load(bike.assets.animGroup);
  const deadline=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)||!m.peds.entity(rear)){
   if(g.gameTimeMs()>deadline)throw Error('Expected two script riders');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  const door=mount.exitPoint(bike,'left',true,1,true);
  g.placePlayer(door.x,g.groundAt(door.x,door.z,door.y+4)+.025,door.z);
  // Place the camera behind CJ facing the saddle. KeyS turns away
  // from the bike, KeyW continues towards the seat.
  g.sim.player.heading=Math.atan2(bike.body.translation().x-door.x,bike.body.translation().z-door.z);
  w.setCameraBehindPlayer();
  await new Promise(requestAnimationFrame);
  w.setPlayerControl(0,enabled);
  const driverBody=m.peds.entity(driver),step=mount.step;
  const cj=g.render().nativeCharacter;
  let pressedAt:number|undefined,end:number|undefined,elapsed=0,hit=false,mounted=false,jumped=false,sameDriver=true;
  let elbow:string|undefined,fall:string|undefined;
  let toward:number|undefined;
  window.addEventListener('keydown',e=>{
   if(e.code!==key||mount.phase!=='pullout'||w.pedInPassengerSeat(id,0)!==rear)return;
   pressedAt=mount.time;
   const at=bike.body.translation(),p=g.sim.player.position,yaw=g.render().yaw;
   if(key!=='ControlLeft')toward=(key==='KeyS'?1:-1)*Math.cos(yaw-Math.atan2(at.x-p.x,at.z-p.z));
  },{capture:true,once:true});
  // Record the last elbow step and any jump-on before rendering can
  // skip a short transition. A cancelled takeover must still unseat the rider.
  mount.step=function(dt:number,...args:any[]){
   const pulling=mount.phase==='pullout',until=mount.time+dt;
   const out=step.call(this,dt,...args);
   elapsed+=dt;
   if(pulling&&mount.phase!=='pullout')end=until;
   if(mount.phase==='pullout')elbow=mount.pose()?.clip;
   const ped=m.peds.entity(rear);
   hit||=ped?.bikeExit?.pose()?.clip==='bikes_hit';
   if(ped?.down>0)fall=ped.fallClip;
   sameDriver&&=!bike.occupied&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===driverBody;
   mounted||=mount.phase==='mount'||w.pedVehicle(1)===id;
   jumped||=g.sim.jumpLaunched;
   return out;
  };
  g.takeoverResult=async()=>{
   try{
    while(elapsed<3)await new Promise(requestAnimationFrame);
    return {pressedAt,toward,end,elbow,hit,mounted,jumped,sameDriver,fall,
     released:!mount.active&&!mount.reservesEntry(bike,0),status:w.scriptTaskStatus(1,0x05ca),
     victim:m.peds.exists(rear)&&w.pedVehicle(rear)!==id,passenger:w.pedInPassengerSeat(id,0),
     count:w.vehiclePassengerCount(id),seated:w.pedVehicle(1)===id,collider:g.sim.playerCollider.isEnabled(),
     clip:cj.snapshot().vehicleClip,faults:g.state().subsystemFaults};
   }finally{mount.step=step;delete g.takeoverResult;}
  };
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,seat:0,time:-1},0x05ca);
 },{enabled,key});
 await page.waitForFunction(()=>(window as any).__game.bikeMount().phase==='pullout',undefined,{timeout:7000});
 await page.keyboard.down(key);
 await page.waitForFunction(()=>(window as any).__game.bikeMount().time>=.2,undefined,{timeout:3000});
 await page.keyboard.up(key);
 const result=await page.evaluate(()=>(window as any).__game.takeoverResult());
 console.log('Pillion control',key,enabled,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.pressedAt).toBeLessThan(.3);
 if(key==='KeyS')expect(result.toward).toBeLessThan(-.71);
 if(key==='KeyW')expect(result.toward).toBeGreaterThan(.71);
 expect(result.end).toBeCloseTo(58/60,2);
 const quit=enabled&&key!=='KeyW';
 expect(result).toMatchObject({elbow:'bike_elbowl',hit:true,fall:'bike_fall_off',victim:true,sameDriver:true,jumped:false,
  mounted:!quit,seated:!quit,passenger:quit?-1:1,count:quit?0:1,clip:quit?null:'bikes_passenger',
  collider:quit,released:true,status:7,faults:[]});
});

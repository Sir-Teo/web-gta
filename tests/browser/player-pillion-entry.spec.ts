import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function stage(page:Page,model:number,from:'left'|'right'){
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const actors=await page.evaluate(async({model,from})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(model,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const driverView=()=>g.occupants().views.get(`script:${bike.body.handle}:driver`)?.view;
  const x=from==='left'?2497:2505,z=1680.5;
  g.placePlayer(x,g.groundAt(x,z,25)+.025,z);
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!driverView()?.root.visible||!g.sim.player.grounded){
   if(g.gameTimeMs()>ready)throw Error('Bike and driver did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  return {id,driver};
 },{model,from});
 return {actors,errors};
}

// Seats 0 and 1 map to door 11, seat 2 to door 9. Both lead to the
// one pillion seat. Only -1 picks the nearer side (0x64e334, 0x642bdc).
for(const [model,from,requested,side] of [
 [461,'left',-1,'left'],[461,'right',-1,'right'],[461,'right',0,'left'],
 [461,'right',1,'left'],[461,'left',2,'right'],
 [471,'left',-1,'left'],[471,'right',-1,'right'],[471,'left',0,'left'],[471,'right',0,'left'],
] as const)test(`05CA from ${from} with seat ${requested} mounts the ${model===471?'quad':'PCJ-600'} pillion on the ${side}`,async({page})=>{
 const {actors,errors}=await stage(page,model,from);
 const riding=model===471?'quad_passenger':'bikes_passenger';
 const result=await page.evaluate(async({id,driver,requested,riding})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const bike=m.vehicles.entity(id),original=m.peds.entity(driver),cj=g.render().nativeCharacter,start={...g.sim.player.position};
  const driverView=()=>g.occupants().views.get(`script:${bike.body.handle}:driver`)?.view;
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,time:-1,seat:requested},0x05ca);
  let walked=false,sameDriver=true,earlySeat=false,visible=false;
  let approach:string|undefined,clip:string|undefined,finishAt:number|undefined,seatedAt:number|undefined,gap:number|undefined;
  const deadline=g.gameTimeMs()+10000;
  while(g.gameTimeMs()<deadline){
   await new Promise(requestAnimationFrame);
   const p=g.sim.player.position,now=g.gameTimeMs(),seated=w.pedVehicle(1)===id;
   sameDriver&&=!bike.occupied&&w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original;
   if(seated)seatedAt??=now;
   if(mount.phase==='mount'&&mount.bike===bike){
    approach=mount.side;
    earlySeat||=seated||bike.playerPassengerSeat!==0||w.vehiclePassengerCount(id)!==0;
    const duration=mount.clipFor().clip.duration;
    finishAt??=now+(duration-mount.time)*1000;
    clip=cj.snapshot().vehicleClip??clip;
    visible||=cj.root.visible&&cj.inVehiclePose&&driverView()?.root.visible;
    // The driver and pillion share jump-on names. Check the actual rear
    // anchor once the initial approach offset has blended away.
    if(mount.time>=.6){
     const at=mount.exitPoint(bike,mount.side,true,1-mount.time/duration);
     gap=Math.hypot(cj.root.position.x-at.x,cj.root.position.z-at.z);
    }
   }else if(!seated&&!approach&&g.sim.playerCollider.isEnabled()){
    walked||=Math.hypot(p.x-start.x,p.z-start.z)>1&&Math.abs(p.x-2501)<3;
   }
   if(seated&&w.scriptTaskStatus(1,0x05ca)===7&&cj.snapshot().vehicleClip===riding)break;
  }
  const seat=bike.backSeat(),local=bike.root.worldToLocal(cj.root.position.clone());
  return {walked,sameDriver,earlySeat,visible,approach,clip,gap,
   delta:seatedAt!==undefined&&finishAt!==undefined?Math.round(seatedAt-finishAt):undefined,
   complete:w.scriptTaskStatus(1,0x05ca)===7&&!mount.active,
   passenger:bike.playerPassengerSeat===1&&w.pedInPassengerSeat(id,0)===1&&w.vehiclePassengerCount(id)===1,
   riding:cj.snapshot().vehicleClip,bothVisible:cj.root.visible&&driverView()?.root.visible,
   off:Math.hypot(local.x-seat.x,local.y-seat.z,local.z+seat.y),
   collider:g.sim.playerCollider.isEnabled(),faults:g.state().subsystemFaults};
 },{...actors,requested,riding});
 expect(errors).toEqual([]);
 const clip=model===471?(side==='left'?'quad_geton_lhs':'quad_geton_rhs'):(side==='left'?'bikes_jumponr':'bikes_jumponl');
 expect(result).toMatchObject({walked:true,sameDriver:true,earlySeat:false,visible:true,approach:side,
  clip,complete:true,passenger:true,riding,bothVisible:true,collider:false,faults:[]});
 expect(result.gap).toBeLessThan(.05);
 expect(result.off).toBeLessThan(.01);
 // Clip endpoints are quantized to the next physics tick.
 expect(result.delta).toBeGreaterThanOrEqual(-1);
 expect(result.delta).toBeLessThan(200);
});

test('05CA rejects a BMX without starting an approach or displacing the driver',async({page})=>{
 const {actors,errors}=await stage(page,481,'right');
 const result=await page.evaluate(async({id,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,bike=m.vehicles.entity(id);
  const original=m.peds.entity(driver),p={...g.sim.player.position};
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,time:-1,seat:-1},0x05ca);
  const end=g.gameTimeMs()+1500;
  let moved=0,mounted=false;
  while(g.gameTimeMs()<end){
   await new Promise(requestAnimationFrame);
   const q=g.sim.player.position;
   moved=Math.max(moved,Math.hypot(p.x-q.x,p.z-q.z));
   mounted||=!!g.bikeApproach()||g.bikeMount().active||!!bike.playersVehicle||w.pedVehicle(1)!=null;
  }
  return {moved,mounted,capacity:bike.maximumPassengers,driver:w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original,
   count:w.vehiclePassengerCount(id),status:w.scriptTaskStatus(1,0x05ca),collider:g.sim.playerCollider.isEnabled(),
   clip:g.render().nativeCharacter.snapshot().vehicleClip,faults:g.state().subsystemFaults};
 },actors);
 expect(errors).toEqual([]);
 expect(result).toMatchObject({mounted:false,capacity:0,driver:true,count:0,status:7,collider:true,clip:null,faults:[]});
 expect(result.moved).toBeLessThan(.05);
});

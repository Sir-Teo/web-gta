import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,phase,interrupt] of [
 [481,'pickUp','immediate clear'],
 [522,'mount','immediate clear'],
 [522,'mount','delete'],
] as const)test(`${interrupt} during NPC ${phase} on ${model} releases the saddle and walking pose`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,phase,interrupt})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const wait=async(done:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+8000;
   while(!done()){
    if(g.gameTimeMs()>end)throw Error('Timed out waiting for '+label);
    await new Promise(requestAnimationFrame);
   }
  };
  const at=(x:number)=>({x,y:-1680,z:-100});
  const id=m.vehicles.create(model,at(2501),0);
  const first=m.peds.create(24,'SMOKE',at(2498)),second=m.peds.create(4,'MALE01',at(2505));
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id);
  await wait(()=>bike.body.isEnabled()&&[first,second].every(h=>m.peds.entity(h)?.actor.player.grounded),'actors');
  if(phase==='pickUp'){
   const p=bike.body.translation();
   bike.place({x:p.x,y:g.groundAt(p.x,p.z,p.y+4)+.35,z:p.z},{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2});
  }
  // A direct entry ends when the bike disappears. A drive-to-point task
  // could legitimately continue on foot or choose a different vehicle.
  const enter=(ped:number,vehicle:number)=>w.givePedScriptedTask(ped,{kind:'enterCarAsDriver',vehicle,time:-1},0x05cb);
  const walker=m.peds.entity(first);
  enter(first,id);
  await wait(()=>{
   const entry=walker.order?.bikeEntry;
   return entry?.phase===phase&&entry.time>.1&&walker.view.inVehiclePose;
  },phase);
  const before={reserved:crowd.bikeEntryInUse(bike,'driver'),status:w.scriptTaskStatus(first,0x05cb),
   seated:!!m.peds.rideOf(first),clip:walker.view.snapshot().vehicleClip};
  if(interrupt==='immediate clear')w.clearPedTasksImmediately(first);
  else w.deleteVehicle(id);
  await wait(()=>!walker.view.inVehiclePose&&!crowd.bikeEntryInUse(bike,'driver')&&w.scriptTaskStatus(first,0x05cb)===7,'release');
  const released={disposed:bike.disposed,driver:m.peds.driverOf(id)??null,order:walker.order?.kind,clip:walker.view.snapshot().vehicleClip};
  // Exercise the same bike on clear, or a replacement if DELETE_CAR removed it.
  const target=interrupt==='immediate clear'?id:m.vehicles.create(model,at(2503),0);
  await m.vehicles.whenSettled(target);
  const next=m.vehicles.entity(target),replacement=m.peds.entity(second);
  enter(second,target);
  let remounted=false,stayedOnFoot=true;
  await wait(()=>{
   stayedOnFoot&&=m.peds.entity(first)===walker&&!m.peds.rideOf(first)&&!walker.view.inVehiclePose;
   remounted||=replacement.order?.bikeEntry?.phase==='mount'&&replacement.view.inVehiclePose;
   return w.pedVehicle(second)===target&&w.vehicleDriver(target)===second&&!!m.peds.entity(second);
  },'replacement driver');
  return {before,released,remounted,stayedOnFoot,reserved:crowd.bikeEntryInUse(next,'driver'),faults:g.state().subsystemFaults};
 },{model,phase,interrupt});
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({reserved:true,status:1,seated:false,clip:expect.any(String)});
 expect(result.released).toMatchObject({disposed:interrupt==='delete',driver:null,clip:null});
 expect(result.released.order).not.toBe('enterCar');
 expect(result).toMatchObject({remounted:true,stayedOnFoot:true,reserved:false,faults:[]});
});

// Unlike FlushImmediately, CLEAR_CHAR_TASKS cannot interrupt an active
// PickUpBike (804), CarGetIn (807), or BikePullOut (820).
for(const [model,phase] of [[481,'pickUp'],[522,'mount'],[522,'pullout']] as const)
test(`ordinary clear during NPC ${phase} on ${model} lets the full entry finish`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,phase,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const frame=()=>new Promise(requestAnimationFrame);
  const at=(x:number)=>({x,y:-1680,z:-100});
  const id=m.vehicles.create(model,at(2501),0),ped=m.peds.create(24,'SMOKE',at(2498));
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),rear=phase==='pullout',seat=rear?0:'driver',opcode=rear?0x05ca:0x05cb;
  const driver=rear?m.peds.createInCar(4,'MALE01',id,'driver'):undefined;
  const victim=rear?m.peds.createInCar(4,'WMYBU',id,0):undefined;
  const deadline=g.gameTimeMs()+9000;
  while(!bike.body.isEnabled()||!m.peds.entity(ped)?.actor.player.grounded||rear&&(!m.peds.entity(driver)||!m.peds.entity(victim))){
   if(g.gameTimeMs()>deadline)throw Error('Missing bike or actors');
   await frame();
  }
  if(phase==='pickUp'){
   const p=bike.body.translation();
   bike.place({x:p.x,y:g.groundAt(p.x,p.z,p.y+4)+.35,z:p.z},{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2});
  }
  if(rear)w.freezeVehiclePosition(id,true);
  const walker=m.peds.entity(ped),reserved=()=>crowd.bikeEntryInUse(bike,seat);
  const target=rear?{kind:'enterCarAsPassenger',seat:0}:{kind:'enterCarAsDriver'};
  w.givePedScriptedTask(ped,{...target,vehicle:id,time:-1},opcode);
  while(walker.order?.bikeEntry?.phase!==phase||walker.order.bikeEntry.time<.1||!walker.view.inVehiclePose){
   if(g.gameTimeMs()>deadline)throw Error('Missing '+phase);
   await frame();
  }
  const entry=walker.order.bikeEntry,start=g.gameTimeMs();
  const remaining=entry.clip.clip.duration-entry.time+(phase==='mount'?0:entry.mount.clip.duration);
  const before={reserved:reserved(),seated:!!m.peds.rideOf(ped),clip:walker.view.snapshot().vehicleClip};
  w.clearPedTasks(ped);
  const kept=walker.order?.bikeEntry===entry&&reserved();
  let mounted=false,early=false,fall:string|undefined;
  while(g.gameTimeMs()-start<5000){
   if(rear&&m.peds.entity(victim)?.down>0)fall=m.peds.entity(victim).fallClip;
   if(entry.phase==='mount'&&walker.view.inVehiclePose)mounted=true;
   if(w.pedVehicle(ped)===id){
    early=Math.fround(entry.time)<Math.fround(entry.mount.clip.duration);
    if(m.peds.entity(ped)&&w.scriptTaskStatus(ped,opcode)===7)break;
   }else if(!reserved()&&m.peds.entity(ped)===walker)break;
   await frame();
  }
  const after={seated:m.peds.occupantOf(id,seat)===ped,reserved:reserved(),status:w.scriptTaskStatus(ped,opcode),
   driver:w.vehicleDriver(id)===(rear?driver:ped),elapsed:g.gameTimeMs()-start,expected:remaining*1000};
  // A later task must reach the newly seated actor with no stale entry.
  let left=false;
  if(after.seated){
   w.givePedScriptedTask(ped,{kind:'leaveCar',vehicle:id},leave);
   const end=g.gameTimeMs()+5000;
   while(g.gameTimeMs()<end){
    const foot=m.peds.entity(ped);
    if(foot?.actor&&!m.peds.rideOf(ped)&&!foot.view.inVehiclePose&&w.scriptTaskStatus(ped,leave)===7){
     left=!reserved()&&(!rear||w.vehicleDriver(id)===driver);
     break;
    }
    await frame();
   }
  }
  return {before,kept,mounted,early,fall,after,left,faults:g.state().subsystemFaults};
 },{model,phase,leave:scmOpcode('TASK_LEAVE_CAR')});
 console.log('Ordinary clear',phase,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({reserved:true,seated:false,clip:expect.any(String)});
 expect(result).toMatchObject({kept:true,mounted:true,early:false,left:true,faults:[],
  after:{seated:true,reserved:false,status:7,driver:true}});
 expect(result.after.elapsed).toBeGreaterThanOrEqual(result.after.expected-1);
 if(phase==='pullout')expect(result.fall).toBe('bike_fall_off');
});

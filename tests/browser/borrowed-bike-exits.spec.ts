import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {stagePillion,stageTraffic} from './ambientDriver';

for(const driver of [true,false])for(const jump of [false,true])
test(`a borrowed traffic ${driver?'motorcyclist':'pillion'} ${jump?'jumps':'steps'} off without changing scanner identity`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 if(driver)await stageTraffic(page,461);else await stagePillion(page);
 const result=await page.evaluate(async({driver,jump,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),view=crowd.playerPedScanner;
  const bike=driver?g.scanVehicle:g.testBike,ref=driver?g.scanDriver:g.pillionRef,rider=ref.body;
  const frame=()=>new Promise(requestAnimationFrame),vehicle=m.vehicles.handleFor(bike,bike.modelId);
  const occupant=()=>driver?w.vehicleDriver(vehicle):w.pedInPassengerSeat(vehicle,0);
  const id=occupant();
  if(!(id>1)||m.peds.entity(id)!==rider||!w.pedIsSittingInCar(id,vehicle))throw Error('Failed to borrow the scanned rider');
  const keys=driver?['motorcyclist:'+bike.body.handle,'script:'+bike.body.handle+':driver']:['script:'+bike.body.handle+':pillion'];
  const poses=()=>keys.map(k=>g.occupants().views.get(k)?.view).filter(v=>v?.root.visible);
  const clips=g.bikeMount().clips;
  await clips.load(bike.assets.animGroup);
  const use=clips.slot(bike.assets.animGroup,jump?33:driver?22:24);
  const ready=g.gameTimeMs()+5000;
  while((poses().length!==1||!bike.canStepOut())&&g.gameTimeMs()<ready)await frame();
  if(!use||poses().length!==1||!bike.canStepOut())throw Error('Missing bike pose or animation group');
  if(jump){
   w.freezeVehiclePosition(vehicle,false);
   bike.body.setLinvel({x:0,y:0,z:-5},true);
   if(bike.canStepOut())throw Error('Expected a moving 461');
  }
  const start=g.gameTimeMs();
  w.givePedScriptedTask(id,{kind:jump?'leaveCarImmediately':'leaveCar',vehicle},leave);
  let held=true,frames=0,roll,elapsed;
  while(g.gameTimeMs()-start<4200){
   await frame();
   if(!m.peds.rideOf(id)){
    elapsed??=g.gameTimeMs()-start;
    const foot=m.peds.entity(id);
    if(foot?.actor){
     roll??=foot.view.reactionName;
     if(w.scriptTaskStatus(id,leave)===7)break;
    }
   }else{
    const active=poses();
    if(active.some(v=>v.snapshot().vehicleClip===use.key)){
     frames++;
     held&&=active.length===1&&occupant()===id&&rider===ref.body&&m.peds.entity(id)===rider&&!w.pedIsSittingInCar(id,vehicle);
    }
   }
  }
  // Check the walking projection again after a full scanner refresh.
  const tick=g.gameFrame();
  while(g.gameFrame()-tick<19)await frame();
  const foot=m.peds.entity(id),i=view.references.indexOf(ref);
  return {frames,held,elapsed,roll,expected:use.key,phase:rider.bikeExit?.phase,time:rider.bikeExit?.time,
   out:!!foot?.actor&&foot!==rider&&crowd.hasPed(foot)&&!m.peds.rideOf(id)&&occupant()===-1&&poses().length===0,
   same:foot===ref.body&&m.world.scriptPedCarried(foot)?.driveScan===ref&&m.peds.handleOf(foot)===id,
   visible:i>=0&&view.entities[i]===foot&&view.references.filter((r:any)=>r?.body===rider||r?.body===foot).length===1,
   done:w.scriptTaskStatus(id,leave)===7&&!foot?.bikeRoll,driverRetained:bike.ambientRider===!driver};
 },{driver,jump,leave:scmOpcode(jump?'TASK_LEAVE_CAR_IMMEDIATELY':'TASK_LEAVE_CAR')});
 console.log('Borrowed rider',JSON.stringify({driver,jump,...result}));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({held:true,out:true,same:true,visible:true,done:true,driverRetained:true});
 expect(result.frames).toBeGreaterThan(1);
 if(jump){
  expect(result.elapsed).toBeGreaterThan(350);
  expect(result.roll).toBe(result.expected);
 }
});

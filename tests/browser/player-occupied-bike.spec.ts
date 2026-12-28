import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

for(const protectedRider of [false,true])test('0603 at a stopped traffic PCJ-600 '+(protectedRider?
 'respects 039E on a borrowed rider at the saddle':'displaces its rider once and drives away as CJ'),async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,461);
 const result=await page.evaluate(async protectedRider=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const bike=g.scanVehicle,ref=g.scanDriver,seat=ref.body,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  // Turn the stationary traffic bike west. CJ approaches from the left rear.
  bike.body.setRotation({x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  g.placePlayer(2506,g.groundAt(2506,1681.75,25)+.025,1681.75);
  const begin=g.gameFrame();
  while(!g.sim.player.grounded||!mount.ready(bike)||g.gameFrame()-begin<19){
   if(g.gameFrame()-begin>300)throw Error('Bike clips or player ground unavailable');
   await frame();
  }
  const unqueried=m.peds.handleOf(seat)===undefined;
  const rider=protectedRider?w.vehicleDriver(m.vehicles.handleFor(bike,bike.modelId)):undefined;
  if(protectedRider){
   if(!(rider>1)||m.peds.entity(rider)!==seat)throw Error('Expected the scanned traffic driver');
   w.setPedCantBeDraggedOut(rider,true);
  }
  const ready={model:bike.modelId,mission:bike.missionCar,occupied:bike.occupied,rider:bike.ambientRider,
   still:bike.canStepOut(),speed:bike.speed(),unqueried,type:seat.pedType,driver:seat.model,protected:!!seat.cantBeDraggedOut,
   stealable:g.fleet().canTakeVehicle(bike),selected:m.world.scriptPedDriverVehicle('player',true)?.entity===bike};
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(1,{kind:'goToCoordAnyMeans',vehicle:-1,x:2443,y:-1680,z:13,speed:4},0x0603);
  const start=g.gameTimeMs(),trace:unknown[]=[];
  let released=false,mounted=false,approach=false,pulled=false,double=false,walkers=0,driving=false;
  let refused=false,retained=true;
  let elbow:string|undefined,fall:string|undefined;
  let previous='';
  while(g.gameTimeMs()-start<(protectedRider?3500:14000)){
   await frame();
   const t=g.gameTimeMs()-start,pos=bike.body.translation(),cj=g.sim.player.position;
   const a=g.scriptCars().missions.get(bike),status=w.scriptTaskStatus(1,0x0603);
   const phase=mount.bike===bike?mount.phase:g.bikeApproach()?'approach':undefined;
   const foot=ref.body!==seat&&crowd.hasPed(ref.body);
   if(phase==='approach')approach=true;
   if(approach&&!phase&&status===1&&g.sim.player.moveBlend===1)refused=true;
   if(protectedRider)retained&&=!bike.occupied&&bike.ambientRider&&ref.body===seat&&m.peds.entity(rider)===seat&&!seat.bikeExit;
   if(phase==='pullout'){
    if(seat.bikeExit?.phase==='jacked'&&bike.ambientRider)pulled=true;
    elbow??=mount.pose()?.clip;
   }
   if(foot&&ref.body.down>0)fall??=ref.body.fallClip;
   if(phase==='mount')mounted=true;
   if((bike.occupied||mounted)&&bike.ambientRider)double=true;
   if(foot&&ref.body.lastVehicle===bike)released=true;
   if(foot)walkers=Math.max(walkers,crowd.people.filter((p:any)=>p.lastVehicle===bike).length);
   // Only release the fixture's freeze after the normal jump-on commits CJ's seat.
   if(bike.occupied&&bike.frozen)m.world.setScriptVehicleFrozen(bike,false);
   if(bike.occupied&&bike.scriptDriven&&a?.goal.x===2443&&status===1&&pos.x<2497)driving=true;
   const state={phase,foot,occupied:bike.occupied,rider:bike.ambientRider,scripted:!!bike.scriptDriven,status,target:a?.goal.x};
   const key=JSON.stringify(state);
   if(key!==previous||driving){trace.push({...state,t,x:pos.x,cj:cj.x});previous=key;}
   if(driving)break;
  }
  const handle=m.vehicles.handleOf(bike);
  return {ready,trace,approach,pulled,mounted,released,double,walkers,driving,elbow,fall,refused,
   retained:retained&&rider!==undefined&&w.vehicleDriver(handle)===rider&&w.pedVehicle(rider)===handle,
   same:m.world.scriptPedCarried(ref.body)?.driveScan===ref,
   driver:handle!==undefined&&w.pedVehicle(1)===handle&&w.vehicleDriver(handle)===1&&m.peds.driverOf(handle)===undefined,
   errors:[...m.snapshot().skipped,...m.gaveUp,...g.state().subsystemFaults]};
 },protectedRider);
 console.log('0603 PCJ-600',JSON.stringify(result));
 expect(result.ready).toMatchObject({model:461,mission:false,occupied:false,rider:true,still:true,unqueried:true,
  stealable:true,selected:true,protected:protectedRider});
 if(protectedRider)expect(result).toMatchObject({approach:true,refused:true,retained:true,pulled:false,
  mounted:false,driver:false,driving:false,released:false,walkers:0,same:true,errors:[]});
 else expect(result).toMatchObject({approach:true,pulled:true,elbow:'bike_elbowl',fall:'bike_fall_off',mounted:true,released:true,double:false,walkers:1,
  driving:true,same:true,driver:true,errors:[]});
});

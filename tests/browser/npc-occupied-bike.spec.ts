import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('0603 respects a friendly motorcyclist then takes the stopped 461 and continues the trip',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.traffic()?.paths&&!g.traffic().busy&&g.fleet()?.catalog&&g.pedestrians()?.catalog&&g.sim.player.grounded;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game,fleet=g.fleet();
  // Use the traffic generator, but fix its model draws to one civilian on a PCJ-600.
  fleet.trafficPick=()=>({modelId:461});
  fleet.patrolCarDue=()=>false;
  g.traffic().passengerRandom=()=>.75;
  g.pedestrians().rosterDriver=()=>'male01';
  for(const bike of fleet.bikes)if(bike.ambientRider&&!bike.occupied)fleet.removeVehicle(bike);
  for(const car of fleet.cars)if(car.trafficOrigin&&!car.occupied)fleet.removeTrafficCar(car);
  g.placePlayer(2495,g.groundAt(2495,1680,30)+.025,1680);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,bike=[...g.fleet().bikes].find(b=>b.modelId===461&&b.ambientRider&&b.autopilot&&!b.occupied);
  if(!bike){g.traffic().nextCheck=0;return false;}
  const y=g.groundAt(2503,1680,30);
  if(y==null)return false;
  bike.body.setTranslation({x:2503,y:y+.7,z:1680},true);
  bike.body.setRotation({x:0,y:0,z:0,w:1},true);
  bike.body.setLinvel({x:0,y:0,z:0},true);
  bike.body.setAngvel({x:0,y:0,z:0},true);
  g.missionForProfiling().world.setScriptVehicleFrozen(bike,true);
  g.scanVehicle=bike;
  return true;
 },undefined,{timeout:35000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  g.scanDriver=g.pedestrians().playerPedScanner.references.find((r:any)=>r?.body?.car===g.scanVehicle&&r.body.seat==='driver');
  return !!g.scanDriver;
 });
 const result=await page.evaluate(async()=>{
  const path='/src/ped/nativeAcquaintance.ts',{nativePedType,pedTypeName}=await import(path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const bike=g.scanVehicle,ref=g.scanDriver,original=ref.body,vehicle=m.vehicles.handleFor(bike,461);
  const type=nativePedType(pedTypeName(original));
  if(type===undefined)throw Error('Missing ambient driver type');
  const frame=()=>new Promise(requestAnimationFrame);
  const start=w.vehiclePosition(vehicle),goal={x:start.x,y:start.y+80,z:start.z};
  const ped=m.peds.create(24,'SMOKE',{x:start.x-3,y:start.y,z:-100});
  const ready=g.gameTimeMs()+9000;
  while(!m.peds.entity(ped)?.actor?.player.grounded||m.peds.entity(ped).vehicleScanner?.entities[0]!==bike||!bike.canStepOut()){
   if(g.gameTimeMs()>ready)throw Error('Stopped 461 unavailable in scanner slot zero');
   await frame();
  }
  const walker=m.peds.entity(ped),pick=()=>m.world.scriptPedDriverVehicle(walker,true)?.entity===bike;
  const passive=m.peds.handleOf(original)===undefined;
  const borrowed=w.vehicleDriver(vehicle);
  if(!(borrowed>1)||m.peds.entity(borrowed)!==original)throw Error('GET_DRIVER_OF_CAR failed');
  // A borrowed traffic rider stays a civilian even after a script queries the driver.
  w.setPedRelationship(ped,0,type);
  const respected=pick();
  w.givePedScriptedTask(ped,{kind:'goToCoordAnyMeans',...goal,speed:4,vehicle:-1},0x0603);
  const issued=g.gameFrame();
  while(g.gameFrame()-issued<6)await frame();
  const walking=walker.order?.kind==='followNodeRoute'&&m.peds.driverOf(vehicle)===borrowed;
  // The same continuous trip should reconsider the stopped bike on the next walking tick.
  w.setPedRelationship(ped,2,type);
  const neutral=pick();
  const before={type,model:original.model,respected,walking,neutral,passive,mission:m.peds.isMissionRider(borrowed),
   stopped:bike.canStepOut(),roadworthy:g.fleet().canTakeVehicle(bike),ambient:bike.ambientRider,health:original.health};
  const began=g.gameTimeMs(),phases:string[]=[],clips:string[]=[];
  let released=false,progress=0,driver=false,destination=false,jacked=false,fall;
  while(g.gameTimeMs()-began<14000){
   await frame();
   driver=m.peds.driverOf(vehicle)===ped&&w.pedVehicle(ped)===vehicle;
   const phase=driver?'seated':walker.order?.bikeEntry?.phase??walker.order?.kind;
   if(phase&&phase!==phases.at(-1))phases.push(phase);
   const clip=!driver&&walker.view.snapshot().vehicleClip;
   if(clip&&!clips.includes(clip))clips.push(clip);
   jacked||=original.bikeExit?.phase==='jacked';
   fall??=m.peds.entity(borrowed)?.fallClip;
   if(!neutral&&g.gameTimeMs()-began>1600)break;
   if(!driver)continue;
   // Only release the curbside hold once the replacement is actually at the controls.
   if(!released){w.freezeVehiclePosition(vehicle,false);released=true;}
   const drive=g.scriptCars().missions.get(bike),at=w.vehiclePosition(vehicle);
   destination=drive?.goal?.x===goal.x&&drive?.goal?.z===-goal.y;
   progress=80-Math.hypot(at.x-goal.x,at.y-goal.y);
   if(destination&&progress>4&&ref.body!==original)break;
  }
  const foot=ref.body;
  return {before,phases,clips,driver,destination,progress,jacked,fall,ambient:bike.ambientRider,
   displaced:foot!==original&&crowd.hasPed(foot)&&foot.lastVehicle===bike&&foot.collider.isEnabled(),
   same:m.world.scriptPedCarried(foot)?.driveScan===ref&&m.peds.entity(borrowed)===foot&&!w.pedVehicle(borrowed),health:foot.health,
   status:w.scriptTaskStatus(ped,0x0603),errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('0603 ride',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({type:4,respected:false,walking:true,neutral:true,passive:true,mission:false,stopped:true,roadworthy:true,ambient:true});
 expect(result).toMatchObject({driver:true,destination:true,jacked:true,fall:'bike_fall_off',ambient:false,displaced:true,same:true,health:result.before.health,status:1,errors:[]});
 expect(result.progress).toBeGreaterThan(4);
 expect(result.phases.filter(p=>p==='pullout'||p==='mount'||p==='seated')).toEqual(['pullout','mount','seated']);
 expect(result.clips.some(c=>/^bike_elbow/.test(c))).toBe(true);
 expect(result.clips.some(c=>/jumpon/.test(c))).toBe(true);
});

import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

test('an attached gunner tracks an unqueried traffic driver only within the turret arc',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 const crew=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const p=g.scanVehicle.car.body.translation();
  const heli=m.vehicles.create(497,{x:p.x+5,y:-p.z,z:p.y+3},0);
  await m.vehicles.whenSettled(heli);
  w.freezeVehiclePosition(heli,true);
  const id=m.peds.create(27,285,{x:p.x+3,y:3-p.z,z:p.y});
  return {heli,id};
 });
 await page.waitForFunction(id=>!!(window as any).__game.missionForProfiling().peds.entity(id),crew.id);
 await page.evaluate(({heli,id})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  // DRUGS4's left SWAT mount with a restricted traverse. The driver
  // will stay inside the scanner's radius on either side of the aircraft.
  w.attachPedToCar(id,heli,{x:-1.4,y:1.3,z:-.1},1,Math.PI/3,29);
 },crew);
 await page.waitForFunction(id=>!!(window as any).__game.missionForProfiling().peds.entity(id)?.offset,crew.id);
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.setPedSenseRange(id,7),crew.id);
 await page.waitForFunction(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(id);
  return m.world.scriptPedCarried(p).driveScan?.scan?.pedEntries.includes(g.scanDriver)
   &&!!g.occupants().boneOf('driver:'+g.scanVehicle.car.body.handle,3);
 },crew.id,{timeout:20000});
 const result=await page.evaluate(async id=>{
  const path='/src/ped/nativeAcquaintance.ts',{nativePedType,pedTypeName}=await import(path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(id);
  const ref=g.scanDriver,driver=ref.body,vehicle=g.scanVehicle,body=vehicle.car.body;
  const start=body.translation(),scan=m.world.scriptPedCarried(p).driveScan.scan;
  const unqueried=()=>m.peds.handleOf(driver)===undefined;
  const before=unqueried(),type=nativePedType(pedTypeName(driver));
  if(type===undefined)throw Error('Missing traffic driver type');
  // Attached actors answer EVENT_ACQUAINTANCE_PED_HATE with the on-foot
  // response TASK_COMPLEX_KILL_PED_ON_FOOT, unlike a seated passenger.
  const dm=m.runtime.game.decisionMakers.load(2,false,false);
  w.clearPedDecisionMakerEventResponse(dm,36);
  w.addPedDecisionMakerEventResponse(dm,36,1000,{respect:0,hate:100,like:0,dislike:0},false,true);
  w.setPedDecisionMaker(id,dm);
  w.setPedRelationship(id,4,type);
  const wait=async(check:()=>boolean)=>{
   const until=g.gameTimeMs()+800;
   while(!check()&&g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   return check();
  };
  const active=()=>!!p.driveBy&&p.driveBy===p.threat?.driveBy&&p.driveBy.attachedSeconds===Infinity;
  const clear=()=>!p.threat&&!p.driveBy;
  const tracksDriver=()=>{
   const target=p.driveBy?.target,live=target?.resolve?.(),origin=m.world.scriptPedMatrix(driver).position;
   const bone=g.occupants().boneOf('driver:'+body.handle,3),spine=target?.spine?.();
   return target?.kind==='scannedPed'&&live?.rayRangeMultiplier===3&&live.health===driver.health
    &&live.position.x===origin.x&&live.position.y===origin.z&&live.position.z===-origin.y
    &&!!bone&&!!spine&&spine.x===bone.x&&spine.y===bone.y&&spine.z===bone.z;
  };
  p.nextThreatScanMs=g.gameTimeMs();
  const acquired=await wait(active),tracked=tracksDriver(),first=p.driveBy;
  body.setTranslation({...start,x:start.x+8},true);
  const outside=await wait(clear),old=scan.pedEntries;
  const refreshed=await wait(()=>scan.pedEntries!==old);
  const retained=refreshed&&scan.pedEntries.includes(ref)&&clear()&&unqueried();
  body.setTranslation(start,true);
  p.nextThreatScanMs=g.gameTimeMs();
  const reacquired=await wait(active)&&p.driveBy!==first&&tracksDriver()&&unqueried();
  const target=p.driveBy?.target;
  g.traffic().removeScriptDriver(vehicle);
  const removed=await wait(()=>clear()&&!scan.pedEntries.includes(ref));
  return {type,before,acquired,tracked,outside,retained,reacquired,removed,
   released:target?.pending?.()===false&&!target.resolve()&&!target.spine(),unqueried:unqueried()};
 },crew.id);
 console.log(JSON.stringify(result));
 expect(result).toMatchObject({before:true,acquired:true,tracked:true,outside:true,retained:true,
  reacquired:true,removed:true,released:true,unqueried:true});
});

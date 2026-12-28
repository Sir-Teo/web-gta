import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

for(const model of [400,461] as const)
test(model===400?'a hostile passenger targets a scanned traffic driver without allocating a script handle'
 :'a hostile passenger tracks an unqueried motorcyclist through a dismount',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,model);
 const passenger=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),x=2498,y=-1680,z=g.groundAt(x,-y,30);
  if(z===null)throw Error('Missing Grove Street ground');
  const car=m.vehicles.create(400,{x,y,z},0);
  await m.vehicles.whenSettled(car);
  m.runtime.world.freezeVehiclePosition(car,true);
  const id=m.peds.createInCar(4,'MALE01',car,0);
  while(!m.peds.entity(id)?.rider)await new Promise(requestAnimationFrame);
  // Restrict the test to the next lane. Other pedestrians on the sidewalks
  // can share the randomly assigned driver's type.
  m.runtime.world.setPedSenseRange(id,5);
  return id;
 });
 const key=model===400?'driver':'motorcyclist';
 await page.waitForFunction(({id,key})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(id);
  return p?.rider&&m.world.scriptPedCarried(p).driveScan?.scan?.pedEntries.includes(g.scanDriver)
   &&!!g.occupants().boneOf(`${key}:${g.scanVehicle.car.body.handle}`,3);
 },{id:passenger,key},{timeout:20000});
 const result=await page.evaluate(async({id,key})=>{
  const path='/src/ped/nativeAcquaintance.ts',{nativePedType,pedTypeName}=await import(path);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(id);
  const ref=g.scanDriver,driver=ref.body,type=nativePedType(pedTypeName(driver));
  if(type===undefined)throw Error('Missing traffic driver ped type');
  const scan=m.world.scriptPedCarried(p).driveScan.scan,old=scan.pedEntries;
  while(scan.pedEntries===old)await new Promise(requestAnimationFrame);
  const slot=scan.pedEntries.indexOf(ref);
  const matching=scan.pedEntries.filter((e:any)=>e?.body&&nativePedType(pedTypeName(e.body))===type).length;
  const eye=(ped:any)=>{const q=m.world.scriptPedMatrix(ped).position;return {...q,z:q.z+.75};};
  const clear=w.lineOfSightIsClear(eye(p),eye(driver),{buildings:true,vehicles:false,peds:false,objects:true,seeThrough:true});
  const before=m.peds.handleOf(driver);
  const dm=m.runtime.game.decisionMakers.load(2,false,false);
  w.clearPedDecisionMakerEventResponse(dm,36);
  w.addPedDecisionMakerEventResponse(dm,36,1022,{respect:0,hate:100,like:0,dislike:0},true,true);
  w.givePedWeapon(id,32,300);
  w.setPedDecisionMaker(id,dm);
  w.setPedRelationship(id,4,type);
  p.nextThreatScanMs=g.gameTimeMs();
  const until=g.gameTimeMs()+500;
  while(!p.threat&&g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
  const target=p.threat?.driveBy.target,live=target?.resolve?.(),spine=target?.spine?.();
  const origin=m.world.scriptPedMatrix(driver).position;
  const bone=g.occupants().boneOf(`${key}:${g.scanVehicle.car.body.handle}`,3);
  const distance=(a:any,b:any)=>a&&b?Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z):null;
  const seated={type,slot,matching,clear,unqueried:before===undefined&&m.peds.handleOf(driver)===undefined,
   kind:target?.kind,active:!!p.driveBy&&p.driveBy===p.threat?.driveBy,
   health:live?.health,range:live?.rayRangeMultiplier,
   originError:distance(live?.position,{x:origin.x,y:origin.z,z:-origin.y}),spineError:distance(spine,bone)};
  if(key==='driver')return {...seated,onFoot:null};
  const bike=g.scanVehicle;
  if(!bike.exitFoot())throw Error('No clear ground for dismount');
  bike.releaseAmbientRider();
  const deadline=g.gameTimeMs()+4000;
  while(ref.body===driver&&g.gameTimeMs()<deadline)await new Promise(requestAnimationFrame);
  const walker=ref.body;
  if(!walker.actor)throw Error('No walker after dismount');
  // Let the new walker install its pose and the active task recheck its target.
  const frame=g.gameFrame();
  while(frame===g.gameFrame())await new Promise(requestAnimationFrame);
  const foot=walker.actor.player.position,state=target?.resolve?.();
  return {...seated,onFoot:{same:!!target&&target===p.driveBy?.target&&target===p.threat?.driveBy.target,
   unqueried:m.peds.handleOf(walker)===undefined,range:state?.rayRangeMultiplier,
   originError:distance(state?.position,{...foot,y:foot.y+1}),spineError:distance(target?.spine?.(),walker.view.bonePosition(3))}};
 },{id:passenger,key});
 console.log(JSON.stringify(result));
 expect(result.slot).toBeGreaterThanOrEqual(0);
 expect(result.matching).toBe(1);
 expect(result.clear).toBe(true);
 expect(result.unqueried).toBe(true);
 expect(result.kind).toBe('scannedPed');
 expect(result).toMatchObject({active:true,range:model===400?3:1,health:100,originError:0,spineError:0});
 if(model===461)expect(result.onFoot).toEqual({same:true,unqueried:true,range:1,originError:0,spineError:0});
});

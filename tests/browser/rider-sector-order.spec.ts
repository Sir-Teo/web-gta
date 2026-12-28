import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a passenger spots the equal-distance rival in the lower X sector first and retains the other across boarding',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),x=2498,y=-1680,z=g.groundAt(x,-y,30);
  if(z===null)throw new Error('Missing Grove Street ground');
  const car=m.vehicles.create(400,{x,y,z},0);
  await m.vehicles.whenSettled(car);
  m.runtime.world.freezeVehiclePosition(car,true);
  const rider=m.peds.createInCar(4,'MALE01',car,0);
  const east=m.peds.create(24,'MALE01',{x:x+7,y,z});
  return {rider,east,car,x,y,z};
 });
 await page.waitForFunction(({rider,east})=>{
  const peds=(window as any).__game.missionForProfiling().peds;
  return peds.entity(rider)?.rider&&peds.entity(east)&&!peds.entity(east).collisionWait;
 },ids);
 // Create the western rival last so the old population order would favor the east.
 const west=await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().peds.create(24,'MALE01',{x:x-7,y,z}) as number,ids);
 await page.waitForFunction(west=>{
  const ped=(window as any).__game.missionForProfiling().peds.entity(west);
  return ped&&!ped.collisionWait;
 },west);
 const result=await page.evaluate(async({rider,east,west,car,z})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(rider);
  const frame=()=>new Promise(requestAnimationFrame);
  const origin=m.world.scriptPedMatrix(p).position;
  for(const [id,dx] of [[east,7],[west,-7]]){
   w.freezePedPosition(id,true);
   w.setPedCoordinates(id,Math.fround(origin.x)+dx,origin.y,z);
  }
  const dm=m.runtime.game.decisionMakers.load(2,false,false);
  w.clearPedDecisionMakerEventResponse(dm,36);
  w.addPedDecisionMakerEventResponse(dm,36,1022,{respect:0,hate:100,like:0,dislike:0},true,true);
  w.givePedWeapon(rider,32,300);
  while(!m.world.scriptPedCarried(p).driveScan?.scan)await frame();
  const scan=m.world.scriptPedCarried(p).driveScan.scan;
  const old=scan.pedEntries;
  while(scan.pedEntries===old)await frame();
  const slots=scan.pedEntries;
  const handles=slots.map((ref:any)=>ref?.body&&m.peds.handleOf(ref.body));
  const order=handles.filter((id:number)=>id===west||id===east);
  const from=m.world.scriptPedMatrix(p).position;
  const eye=(at:typeof from)=>({...at,z:at.z+.75});
  const rivals=[west,east].map(id=>{
   const at=w.pedPosition(id);
   const delta=(a:number,b:number)=>Math.fround(a)-Math.fround(b);
   return {id,at,distance:Math.hypot(delta(from.x,at.x),delta(from.y,at.y),delta(from.z,at.z)),
    clear:w.lineOfSightIsClear(eye(from),eye(at),{buildings:true,vehicles:false,peds:false,objects:true,seeThrough:true})};
  });
  w.setPedDecisionMaker(rider,dm);
  w.setPedRelationship(rider,4,24);
  p.nextThreatScanMs=g.gameTimeMs();
  const until=g.gameTimeMs()+350;
  while(!p.threat&&g.gameTimeMs()<until)await frame();
  const target=p.threat?.driveBy.target.handle;
  const index=handles.indexOf(east),ref=slots[index];
  w.warpPedIntoCarAsPassenger(east,car,1);
  while(!m.peds.entity(east)?.rider&&g.gameTimeMs()<until+1000)await frame();
  const retained=scan.pedEntries===slots&&slots[index]===ref&&ref?.body===m.peds.entity(east)&&w.pedVehicle(east)===car;
  w.deletePed(east);
  const cleared=slots[index]===undefined&&slots[handles.indexOf(west)]?.body===m.peds.entity(west);
  return {from,rivals,order,target,retained,cleared};
 },{...ids,west});
 await info.attach('rider-sector-order',{body:JSON.stringify(result),contentType:'application/json'});
 const [left,right]=result.rivals;
 expect(left.at.x).toBeLessThan(2499);
 expect(right.at.x).toBeGreaterThan(2501);
 expect(left.distance).toBe(right.distance);
 expect(result.rivals.every(r=>r.clear)).toBe(true);
 expect(result.order).toEqual([west,ids.east]);
 expect(result.target).toBe(west);
 expect(result.retained).toBe(true);
 expect(result.cleared).toBe(true);
});

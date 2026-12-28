import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a passenger uses the last ped scan after two visible enemies swap distances',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ids=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),x=2490,y=-1680,z=g.groundAt(x,-y,30);
  if(z===null)throw new Error('Missing Grove Street ground');
  const car=m.vehicles.create(400,{x,y,z},0);
  await m.vehicles.whenSettled(car);
  m.runtime.world.freezeVehiclePosition(car,true);
  const rider=m.peds.createInCar(4,'MALE01',car,0);
  const first=m.peds.create(24,'MALE01',{x:x+9,y,z});
  const second=m.peds.create(24,'MALE01',{x:x+15,y,z});
  return {rider,first,second,x,y,z};
 });
 await page.waitForFunction(({rider,first,second})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(rider)?.rider&&[first,second].every(h=>m.peds.entity(h)&&!m.peds.entity(h).collisionWait);
 },ids);
 const result=await page.evaluate(async({rider,first,second,x,y,z})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(rider);
  const frame=()=>new Promise(requestAnimationFrame);
  w.freezePedPosition(first,true);
  w.freezePedPosition(second,true);
  const dm=m.runtime.game.decisionMakers.load(2,false,false);
  w.clearPedDecisionMakerEventResponse(dm,36);
  w.addPedDecisionMakerEventResponse(dm,36,1022,{respect:0,hate:100,like:0,dislike:0},true,true);
  w.givePedWeapon(rider,32,300);
  while(!m.world.scriptPedCarried(p).driveScan?.scan)await frame();
  const scan=m.world.scriptPedCarried(p).driveScan.scan;
  const order=()=>scan.pedEntries.map((v:any)=>v?.body&&m.peds.handleOf(v.body)).filter((h:number)=>h===first||h===second);
  const refresh=async()=>{
   const slots=scan.pedEntries,until=g.gameTimeMs()+1500;
   while(scan.pedEntries===slots&&g.gameTimeMs()<until)await frame();
   return order();
  };
  const initial=await refresh();
  // Move the second enemy closer just after the 17-tick refresh. Only
  // the acquaintance check is due on the next tick.
  w.setPedCoordinates(second,x+4,y,z);
  const eye=(at:{x:number;y:number;z:number})=>({...at,z:at.z+.75});
  const from=eye(m.world.scriptPedMatrix(p).position),a=eye(w.pedPosition(first)),b=eye(w.pedPosition(second));
  const distance=(pt:typeof from)=>Math.hypot(pt.x-from.x,pt.y-from.y,pt.z-from.z);
  const closer=distance(b)<distance(a);
  const visible=[a,b].every(at=>w.lineOfSightIsClear(from,at,{buildings:true,vehicles:false,peds:false,objects:true,seeThrough:true}));
  w.setPedDecisionMaker(rider,dm);
  w.setPedRelationship(rider,4,24);
  p.nextThreatScanMs=g.gameTimeMs();
  const until=g.gameTimeMs()+350;
  while(!p.threat&&g.gameTimeMs()<until)await frame();
  const cached=order(),target=p.threat?.driveBy.target.handle;
  return {initial,cached,target,closer,visible,refreshed:await refresh()};
 },ids);
 const {first,second}=ids;
 expect(result).toEqual({initial:[first,second],cached:[first,second],target:first,closer:true,visible:true,refreshed:[second,first]});
});

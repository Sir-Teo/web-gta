import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const reverse of [false,true])test('073B checks the Los Santos one-way road '+(reverse?'from 261 to 272':'from 272 to 261'),async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(reverse=>{
  const g=(window as any).__game;
  g.placePlayer(2837,11,1688);
  // Start one metre beyond the origin, away from the direct goal. In
  // the restricted 261→272 direction only the detour trims its origin.
  const p=reverse?{x:2839.875,y:-1721.5,z:10}:{x:2848,y:-1687.75,z:10};
  return g.missionForProfiling().vehicles.create(492,p,0) as number;
 },reverse);
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  return g.scriptCars().pathAreas()?.has(15)&&g.missionForProfiling().vehicles.entity(h)?.car.body.isEnabled();
 },handle);
 const routes=await page.evaluate(({h,reverse})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(h),w=m.runtime.world;
  m.peds.createInCar(4,'MALE01',h,'driver');
  const goal=reverse?[h,2847.75,-1688.75,9.875]:[h,2839.875,-1720.5,9.875];
  const route=()=>{
   const mission=g.scriptCars().missions.get(car);
   return [mission.link?.to.address.node,...mission.route.map((link:any)=>link.to.address.node)];
  };
  w.vehicleGotoCoordinates(...goal);
  const initial=route();
  w.setVehicleCanGoAgainstTraffic(h,false);
  const retained=route();
  w.vehicleGotoCoordinatesAccurate(...goal);
  const restricted=route();
  w.vehicleGotoCoordinatesRacing(...goal);
  const racing=route();
  w.setVehicleCanGoAgainstTraffic(h,true);
  w.vehicleGotoCoordinates(...goal);
  return {initial,retained,restricted,racing,restored:route(),faults:g.state().subsystemFaults};
 },{h:handle,reverse});
 expect(routes.initial).toEqual(reverse?[261,272]:[272,261]);
 expect(routes.retained).toEqual(routes.initial);
 expect(routes.restricted).toEqual(reverse?[270,269,268,267,266,265,264]:[272,261]);
 expect(routes.racing).toEqual(routes.restricted);
 expect(routes.restored).toEqual(routes.initial);
 expect(routes.faults).toEqual([]);
});

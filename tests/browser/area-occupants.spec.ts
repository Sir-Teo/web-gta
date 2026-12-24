import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const kind of ['mission','follower','population','player'] as const){
 test(`area clearance checks the ${kind} passenger of a released car`,async({page})=>{
  test.setTimeout(100000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  const car=await page.evaluate(()=>{
   const g=(window as any).__game,p=g.sim.player.position;
   return g.missionForProfiling().vehicles.create(400,{x:p.x+6,y:-p.z,z:p.y+.7},0);
  });
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
  const ped=await page.evaluate(({car,kind})=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
   if(kind!=='player')return m.peds.createInCar(4,'MALE01',car,0);
   w.warpPedIntoCarAsPassenger(1,car,0);
   return 1;
  },{car,kind});
  await page.waitForFunction(({car,ped})=>{
   const m=(window as any).__game.missionForProfiling();
   return (ped===1||!!m.peds.entity(ped))&&m.runtime.world.pedVehicle(ped)===car;
  },{car,ped});
  const state=await page.evaluate(({car,ped,kind})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const v=m.vehicles.entity(car),at=v.car.body.translation();
   if(kind==='follower')m.playerGroup.addFollower(ped);
   if(kind==='population'||kind==='follower')w.markPedNoLongerNeeded(ped);
   w.markVehicleNoLongerNeeded(car);
   const follower=m.playerGroup.isFollower(ped);
   g.fleet().clearCarsInArea(at,3);
   const radius=!v.disposed;
   g.fleet().clearCarsInBox({x:at.x-3,y:at.y-3,z:at.z-3},{x:at.x+3,y:at.y+3,z:at.z+3});
   return {missionCar:v.missionCar,follower,radius,box:!v.disposed};
  },{car,ped,kind});
  expect(state).toMatchObject({missionCar:false,follower:kind==='follower',
   radius:kind!=='population',box:kind==='mission'||kind==='player'});
  expect(errors).toEqual([]);
 });
}

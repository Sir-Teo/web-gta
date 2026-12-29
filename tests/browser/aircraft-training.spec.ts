import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const passenger of [false,true])test(`a moving ${passenger?'Maverick passenger':'Shamal pilot'} earns flying skill`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const id=await page.evaluate(async passenger=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(passenger?487:519,{x:2490,y:-1666,z:170},0);
  await m.vehicles.whenSettled(h);
  if(passenger)w.warpPedIntoCarAsPassenger(1,h,0);
  else w.warpPedIntoCar(1,h);
  return h as number;
 },passenger);
 await page.waitForFunction(id=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.runtime.world.pedVehicle(1)===id&&!m.vehicles.entity(id)?.grounded&&!g.state().terrainHold;
 },id,{timeout:15000});
 const result=await page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),vehicle=m.vehicles.entity(id);
  const path='/src/simulation/nativeVehicleTraining.ts',{NativeFlyingTraining}=await import(path);
  const original=NativeFlyingTraining.prototype.step,stats=m.runtime.game.stats;
  let credit=0;
  // Exercise the actual dispatch and award without flying for five minutes.
  NativeFlyingTraining.prototype.step=function(this:any,ts:number,input:any,show:boolean){
   if(credit)return original.call(this,ts,input,show);
   this.counter=300000;
   const result=original.call(this,ts,input,show);
   credit=this.counter-300000;
   return result;
  };
  try{
   stats.set(223,150);
   vehicle.body.setLinvel({x:0,y:0,z:-40},true);
   const before=g.gameTimeMs();
   while(stats.get(223)===150&&g.gameTimeMs()-before<1500)await new Promise(requestAnimationFrame);
   return {credit,flying:stats.get(223),passenger:!!vehicle.playerPassengerSeat,errors:g.state().subsystemFaults,
    distance:stats.get(vehicle.helicopter?8:9),flightTime:stats.get(169)};
  }finally{NativeFlyingTraining.prototype.step=original;}
 },id);
 expect(result).toMatchObject({credit:16,flying:200,passenger,errors:[]});
 expect(result.distance).toBeGreaterThan(0);
 expect(result.flightTime).toBeGreaterThanOrEqual(52);
 expect(result.flightTime%26).toBe(0);
});

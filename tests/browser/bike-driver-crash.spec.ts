import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('mission drivers use the scripted knock-off mode on the same wall impact',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const rows=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),R=g.RAPIER;
  const x=2483,y=1677,height=30;
  g.sim.world.createCollider(R.ColliderDesc.cuboid(18,.3,20).setTranslation(x+3,height-.3,y+8));
  g.sim.world.createCollider(R.ColliderDesc.cuboid(.2,1.3,20).setTranslation(x+6,height+1.3,y+8));
  return [0,1,2,3].map(mode=>{
   const z=y+mode*5;
   const bike=m.vehicles.create(461,{x,y:-z,z:height+.55},270);
   return {x,z,height,mode,bike,driver:m.peds.createInCar(4,'MALE01',bike,'driver')};
  });
 });
 await page.waitForFunction(rows=>{
  const m=(window as any).__game.missionForProfiling();
  return rows.every((r:any)=>m.vehicles.entity(r.bike)?.body.isEnabled()&&m.peds.entity(r.driver));
 },rows,{timeout:20000});
 await page.evaluate(rows=>{
  const m=(window as any).__game.missionForProfiling();
  for(const {x,z,height,bike,mode,driver} of rows){
   m.runtime.world.setPedCanBeKnockedOffBike(driver,mode);
   // Pair normal and strong bikes for both the seated and ejected outcomes.
   m.runtime.world.setVehicleStrong(bike,mode%2===1);
   const body=m.vehicles.entity(bike).body;
   // Keep the bikes upright to isolate impact force from spin.
   body.setEnabledRotations(false,false,false,true);
   body.setTranslation({x,y:height+.55,z},true);
   body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
   body.setAngvel({x:0,y:0,z:0},true);
   body.setLinvel({x:12,y:0,z:0},true);
  }
 },rows);
 const read=()=>page.evaluate(rows=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  if(g.state().subsystemFaults.length)throw Error(JSON.stringify(g.state().subsystemFaults));
  return rows.map(({x,bike,driver}:any)=>{
   const ride=m.vehicles.entity(bike),ped=m.peds.entity(driver);
   return {bikeHealth:ride.health,distance:ride.body.translation().x-x,speed:ride.body.linvel().x,mode:m.peds.bikeKnockOffMode(driver),
    seated:m.runtime.world.pedVehicle(driver)===bike,down:!!ped?.down,health:m.peds.healthOf(driver)};
  });
 },rows);
 await expect.poll(async()=>(await read()).every((r:any)=>r.distance>3&&r.speed<2)).toBe(true);
 console.log('Driver impacts',await read());
 await expect.poll(read).toMatchObject([{mode:0,seated:true},{mode:1,seated:true},
  {mode:2,seated:false,down:true,health:100},{mode:3,seated:false,down:true,health:100}]);
 // The bike itself takes damage even when the impact throws its driver.
 const losses=(await read()).map(r=>1000-r.bikeHealth);
 for(const loss of losses)expect(loss).toBeGreaterThan(0);
 expect(losses[1]*3).toBeCloseTo(losses[0],3);
 expect(losses[3]*3).toBeCloseTo(losses[2],3);
 expect(errors).toEqual([]);
});

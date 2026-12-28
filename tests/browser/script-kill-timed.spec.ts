import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('SYN6 07A5 ages in game time even while the attacker is in another area',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const actors=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const heli=m.vehicles.create(487,{x:p.x+9,y:p.y,z:p.z+7},0);
  await m.vehicles.whenSettled(heli);
  w.freezeVehiclePosition(heli,true);
  return {heli,gunner:m.peds.createOnCar(4,24,heli,{x:-1.5,y:0,z:0}),foot:m.peds.create(4,'MALE01',{x:p.x+12,y:p.y,z:p.z})};
 });
 await page.waitForFunction(({foot,gunner})=>{
  const m=(window as any).__game.missionForProfiling();
  return !!m.peds.entity(foot)&&!!m.peds.entity(gunner);
 },actors);
 const trace=await page.evaluate(async({heli,gunner,foot})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // SYN6 +8724. Use the same 4000 ms attack on an attached gunner and a foot guard.
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const space=new Uint8Array(13);
  space.set(bytes.subarray(1641291,1641302));
  space[11]=0x4e;
  w.givePedWeapon(gunner,30,60);
  w.setPedStayInSamePlace(foot,true);
  const start=g.gameTimeMs();
  for(const h of [gunner,foot]){
   const t=r.start(0,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.locals.setInt32(152*4,h,true);
   t.writeInt({type:2,value:12},1);
   t.run(start,20,1);
  }
  const sample=()=>({elapsed:g.gameTimeMs()-start,foot:m.peds.entity(foot).order?.kind,
   attached:!!m.peds.entity(gunner).driveBy,status:[foot,gunner].map(h=>w.scriptTaskStatus(h,0x07a5))});
  const until=async(ms:number)=>{
   while(g.gameTimeMs()-start<ms)await new Promise(requestAnimationFrame);
   return sample();
  };
  const active=await until(200);
  w.setPedAreaVisible(foot,1);w.setVehicleAreaVisible(heli,1);
  await until(2000);
  const away=!!m.peds.entity(foot).outsideArea;
  w.setPedAreaVisible(foot,0);w.setVehicleAreaVisible(heli,0);
  const before=await until(3700),after=await until(4250);
  return {active,away,before,after};
 },actors);
 console.log(trace);
 expect(trace.away).toBe(true);
 for(const point of [trace.active,trace.before]){
  expect(point.elapsed).toBeLessThanOrEqual(4000);
  expect(point).toMatchObject({foot:'killPed',attached:true,status:[1,1]});
 }
 expect(trace.after).toMatchObject({foot:'standStill',attached:false,status:[7,7]});
 expect(errors).toEqual([]);
});

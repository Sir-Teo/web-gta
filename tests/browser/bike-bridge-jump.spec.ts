import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// CAT2 uses carrec157 for Catalina. Ride a police bike west through the
// dip and over the incline near 2140,92 with ordinary throttle input.
test('a police motorcycle clears the broken bridge and lands on the Small Town Bank route',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 const start={x:2240,y:82.28,z:26,heading:83};
 await page.evaluate(({x,y,z})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(181,1);r.world.setPedCoordinates(1,x,y,z);
 },start);
 await page.waitForFunction(({x,y})=>{
  const g=(window as any).__game,s=g.state(),p=s.player.position;
  return s.player.grounded&&!s.terrainHold&&!s.following.pending&&Math.hypot(p.x-x,p.z+y)<3;
 },start);
 const h=await page.evaluate(async({x,y,z,heading})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const h=m.vehicles.create(523,{x,y,z:g.groundAt(x,-y,z+2)+.5},heading);
  if(!await m.vehicles.whenSettled(h))throw Error('Missing police bike');
  m.runtime.world.warpPedIntoCar(1,h);
  return h;
 },start);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,b=g.fleet().occupiedBike;
  return b&&b===g.missionForProfiling().vehicles.entity(h)&&b.body.isEnabled()&&!b.airborne;
 },h);
 const read=()=>page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),b=m.vehicles.entity(h),p=b.body.translation(),s=g.state(),f=s.following;
  return {x:p.x,y:-p.z,z:p.y,ground:g.groundAt(p.x,p.z,p.y+1),v:b.body.linvel().x,air:b.airborne,
   seated:b===g.fleet().occupiedBike,hp:s.player.health,req:f.requests,fail:f.failures,pending:!!f.pending,over:f.supportOverrides,hold:s.terrainHold};
 },h);
 const before=await read();
 let jump:typeof before|undefined;
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>{
   const s=await read();
   if(!s.seated||s.hp<=0)throw Error('Lost rider '+JSON.stringify(s));
   // The creek bed is well below the ramp. Exclude brief losses of
   // wheel contact in the run-up and look for a landing on the far side.
   if(s.x<2130&&s.x>2100&&s.air&&s.ground!=null&&s.z-s.ground>10)jump=s;
   return s.x;
  },{timeout:45000,intervals:[120]}).toBeLessThan(2065);
 }finally{await page.keyboard.up('KeyW');}
 const after=await read();
 console.log('Bridge',JSON.stringify({before,jump,after}));
 expect(jump).toBeDefined();
 expect(after).toMatchObject({seated:true,air:false,hp:before.hp});
 expect(after.ground).not.toBeNull();
 expect(Math.abs(after.z-after.ground)).toBeLessThan(1);
 expect(after.req).toBeGreaterThan(before.req);
 expect(after.over).toBe(before.over);
 expect(after.fail).toBe(before.fail);
});

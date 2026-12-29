import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const id of [522,481])test(`an empty ${id===522?'NRG-500':'BMX'} hits CJ on foot once at 12 m/s`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  g.placePlayer(2491,12.6,1668);
  const h=m.vehicles.create(id,{x:2491,y:-1680,z:14},0);
  await m.vehicles.whenSettled(h);
  return h;
 },id);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.sim.player,v=g.missionForProfiling().vehicles.entity(h);
  return p.grounded&&Math.abs(p.position.z-1668)<1&&!v.occupied&&v.body.isEnabled()&&v.body.isDynamic();
 },handle);
 const hit=await page.evaluate(async h=>{
  const g=(window as any).__game,sim=g.sim,bike=g.missionForProfiling().vehicles.entity(h),a=bike.body;
  const p={...sim.player.position},zero={x:0,y:0,z:0},before=g.state().playerCarHits,initialHealth=sim.player.health;
  sim.player.armour=0;
  // Start with 5 cm of contact on the foremost original COL sphere.
  const sphere=bike.assets.collision.spheres.reduce((s:any,t:any)=>s.center[1]+s.radius>t.center[1]+t.radius?s:t);
  a.setTranslation({x:p.x,y:p.y+.7,z:p.z+sphere.center[1]+sphere.radius+.25},true);
  a.setRotation({...zero,w:1},true);
  a.setAngvel(zero,true);
  a.setLinvel({...zero,z:-12},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  let depth=0;
  for(let i=0;i<a.numColliders();i++){
   const c=a.collider(i);
   if(!bike.isTyreCollider(c.handle))depth=Math.max(depth,-(c.contactCollider(sim.playerCollider,0)?.distance??0));
  }
  const start=g.gameTimeMs();
  while(g.gameTimeMs()===start)await new Promise(requestAnimationFrame);
  const first=g.state(),s=first.playerCarHits,source=sim.lastDamageSource?.car===bike;
  while(g.gameTimeMs()<start+250)await new Promise(requestAnimationFrame);
  return {depth,contacts:s.contacts-before.contacts,hurt:s.hurt-before.hurt,source,event:s.hurtBy,
   push:s.push.z,initialHealth,health:first.player.health,down:first.knockdown,later:g.state().playerCarHits.hurt-before.hurt,
   moved:sim.player.position.z-p.z};
 },handle);
 console.log(id,'bike vs CJ',hit);
 expect(errors).toEqual([]);
 expect(hit.depth).toBeGreaterThan(.04);
 expect(hit.contacts).toBeGreaterThan(0);
 expect(hit).toMatchObject({hurt:1,later:1,source:true,event:'hit'});
 expect(hit.health).toBeCloseTo(hit.initialHealth-30*.33,3);
 expect(hit.down).toBeGreaterThan(0);
 expect(hit.push).toBeLessThan(-3);
 expect(hit.moved).toBeLessThan(-.5);
});

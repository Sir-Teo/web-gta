import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const former of [false,true])test(`a Rustler nose strikes CJ on foot, former ride = ${former}`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(async former=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(476,{x:2491,y:-1685,z:20},0);
  await m.vehicles.whenSettled(h);
  w.planeStartsInAir(h);
  if(former){
   w.warpPedIntoCar(1,h);
   w.warpPedFromCarToCoord(1,2491,-1668,13.6);
  }else g.placePlayer(2491,12.6,1668);
  return h;
 },former);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,p=g.sim.player,v=g.missionForProfiling().vehicles.entity(h);
  return p.grounded&&Math.abs(p.position.z-1668)<1&&!v.occupied&&v.body.isEnabled()&&v.body.isDynamic();
 },handle);
 const hit=await page.evaluate(async h=>{
  const g=(window as any).__game,sim=g.sim,plane=g.missionForProfiling().vehicles.entity(h),a=plane.body;
  const p={...sim.player.position},zero={x:0,y:0,z:0},before=g.state().playerCarHits;
  sim.player.armour=0;
  // The Rustler's nose sphere reaches 4.225 m ahead. The leading
  // hemisphere meets CJ while the retracted gear clears the street.
  plane.setGear(true);
  a.setTranslation({x:p.x,y:p.y+1.6,z:p.z+4.45},true);
  a.setRotation({...zero,w:1},true);
  a.setAngvel(zero,true);
  a.setLinvel({...zero,z:-12},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  const start=g.gameTimeMs(),last=sim.lastVehicleBody===a,initial=g.state().player.health;
  while(g.gameTimeMs()===start)await new Promise(requestAnimationFrame);
  const first=g.state(),s=first.playerCarHits,source=sim.lastDamageSource?.car===plane;
  while(g.gameTimeMs()<start+250)await new Promise(requestAnimationFrame);
  return {last,initial,contacts:s.contacts-before.contacts,hurt:s.hurt-before.hurt,source,event:s.hurtBy,
   push:s.push.z,health:first.player.health,down:first.knockdown,later:g.state().playerCarHits.hurt-before.hurt,
   moved:sim.player.position.z-p.z};
 },handle);
 console.log('Rustler vs CJ',hit);
 expect(errors).toEqual([]);
 expect(hit.last).toBe(former);
 expect(hit.contacts).toBeGreaterThan(0);
 expect(hit.hurt).toBe(former?0:1);
 expect(hit.later).toBe(hit.hurt);
 expect(hit.source).toBe(!former);
 if(!former)expect(hit.event).toBe('hit');
 expect(hit.push).toBeLessThan(-3);
 expect(hit.initial).toBeCloseTo(125.18,3);
 expect(hit.initial-hit.health).toBeCloseTo(former?0:30*.33,3);
 expect(hit.down>0).toBe(!former);
 expect(hit.moved).toBeLessThan(-.5);
});

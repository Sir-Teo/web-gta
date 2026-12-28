import {readFileSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

test('SYN5 waits for one-metre spacing and adjusts only the partner that arrived later',async({page})=>{
 test.setTimeout(90000);
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const site=decodeScmInstruction(script,1671665);
 expect(site.name).toBe('TASK_GREET_PARTNER');
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const pair=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const x=p.x+5,y=-p.z+12,z=g.groundAt(x,-y,p.y+20)??p.y;
  return {a:m.peds.create(25,'MALE01',{x,y,z}),b:m.peds.create(25,'MALE01',{x:x+4,y,z})};
 });
 await page.waitForFunction(({a,b})=>{
  const p=(window as any).__game.missionForProfiling().peds;
  return [a,b].every(h=>p.entity(h)?.actor.player.grounded&&!p.entity(h).collisionWait);
 },pair);
 const start=await page.evaluate(({a,b,bytes})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  // Hold the second walker back to make the arrival order unambiguous.
  r.world.freezePedPosition(b,true);
  r.globals.setInt32(528,a,true);
  const {thread}=r.start(0,[],{space:Uint8Array.from([...bytes,78,0]),mission:true});
  thread.usesMissionCleanup=false;thread.locals.setInt32(35*4,b,true);thread.run(g.gameTimeMs(),10,1);
  return m.peds.positionOf(a).x;
 },{...pair,bytes:Array.from(script.subarray(site.offset,site.end))});
 await page.waitForFunction(({a,b,start})=>{
  const p=(window as any).__game.missionForProfiling().peds;
  return p.positionOf(a).x>start+1.3&&p.entity(a).order?.kind!=='goToPoint'&&p.entity(b).order?.kind==='goToPoint';
 },{...pair,start});
 // Move the first walker away from the original midpoint after arrival.
 const anchor=await page.evaluate(({a,b})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,at=m.peds.positionOf(a);
  w.setPedCoordinatesNoOffset(a,at.x-.28,at.y,at.z);
  w.freezePedPosition(b,false);
  return m.peds.positionOf(a);
 },pair);
 // Block movement after the second walker stops. The old slide controller
 // would release both partners into a handshake after two seconds.
 const blocked=await page.waitForFunction(({b})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(b);
  if(p.order?.kind!=='standStill'||p.order.isDefault)return;
  m.runtime.world.freezePedPosition(b,true);
  return g.gameTimeMs();
 },pair);
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()>at+2200,await blocked.jsonValue());
 const held=await page.evaluate(({a,b})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=m.peds.positionOf(a),q=m.peds.positionOf(b);
  w.freezePedPosition(b,false);
  return {distance:Math.hypot(p.x-q.x,p.y-q.y),waiting:[a,b].every(h=>
   w.scriptTaskStatus(h,0x823)!==7&&m.peds.entity(h).view.reactionName!=='hndshkfa')};
 },pair);
 expect(held.waiting).toBe(true);
 expect(held.distance).toBeGreaterThan(1.1);
 await page.waitForFunction(({a,b})=>{
  const p=(window as any).__game.missionForProfiling().peds;
  return [a,b].every(h=>p.entity(h).view.reactionName==='hndshkfa');
 },pair,{timeout:12000});
 const handshake=await page.evaluate(({a,b,anchor})=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.positionOf(a),q=m.peds.positionOf(b);
  return {drift:Math.hypot(p.x-anchor.x,p.y-anchor.y),distance:Math.hypot(p.x-q.x,p.y-q.y),
   statuses:[a,b].map(h=>m.runtime.world.scriptTaskStatus(h,0x823))};
 },{...pair,anchor});
 console.log('SYN5 handshake',handshake);
 expect(handshake.statuses.every(s=>s!==7)).toBe(true);
 expect(handshake.drift).toBeLessThan(.01);
 expect(handshake.distance).toBeGreaterThan(.99);
 expect(handshake.distance).toBeLessThan(1.01);
});

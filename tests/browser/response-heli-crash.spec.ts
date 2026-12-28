import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a pilot hit starts mission 58, then the wreck frees the POLMAV slot for the next dispatch',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.police()?.snapshot().ready);
 await page.evaluate(()=>{
  const g=(window as any).__game,police=g.police();
  g.sim.playerCanBeDamaged=false;
  // Cap the response at one helicopter even when the player gets credit for its destruction.
  g.missionForProfiling().runtime.game.setMaximumWantedLevel(3);
  police.nextCheck=Infinity;police.random=()=>.25;police.law.setLevel(3);
 });
 await page.waitForFunction(()=>(window as any).__game.police().helis.some((h:any)=>h.modelId===497&&h.heliPilot?.mission===40));
 const flight=await page.evaluateHandle(()=>{
  const g=(window as any).__game,police=g.police(),game=g.missionForProfiling().runtime.game,weapons=g.weapons();
  const heli=police.helis.find((h:any)=>h.modelId===497),p=g.sim.player.position;
  const at={x:p.x+18,y:p.y+30,z:p.z},zero={x:0,y:0,z:0};
  heli.body.setTranslation(at,true);heli.body.setRotation({...zero,w:1},true);
  heli.body.setLinvel(zero,true);heli.body.setAngvel(zero,true);
  heli.random=()=>.5;
  const before=game.stats.get(124),models=game.modelsKilledByPlayer(497),due=police.nextHeliAt;
  const counts=()=>[game.stats.get(124)-before,game.modelsKilledByPlayer(497)-models];
  // CHeli::TestSniperCollision checks a near-level segment through the pilot's seat.
  const seat={y:at.y+1.5,z:at.z-1.49};
  weapons.testSniperCollision({...seat,x:at.x-15},{...seat,x:at.x+15});
  const immediate={health:heli.health,mission:heli.heliPilot?.mission,wrecked:heli.wrecked,
   assigned:police.helis.includes(heli),remaining:police.rappel.remaining(heli),counts:counts()};
  return {g,police,heli,at,due,immediate,counts};
 });
 expect(await flight.evaluate(q=>q.immediate)).toEqual({health:0,mission:58,wrecked:false,assigned:true,remaining:0,counts:[0,0]});
 await page.waitForFunction(q=>q.heli.body.translation().y<q.at.y-.5,flight);
 expect(await flight.evaluate(({police,heli,counts})=>({
  mission:heli.heliPilot?.mission,wrecked:heli.wrecked,assigned:police.helis.includes(heli),
  lit:!!police.searchlights.get(heli)?.illuminated,counts:counts(),
 }))).toEqual({mission:58,wrecked:false,assigned:true,lit:false,counts:[0,0]});
 await page.waitForFunction(q=>q.heli.wrecked&&!q.police.helis.includes(q.heli),flight);
 expect(await flight.evaluate(({g,heli,counts})=>({
  retained:g.fleet().planes.has(heli),policeHeli:heli.policeHeli,counts:counts(),
 }))).toEqual({retained:true,policeHeli:false,counts:[1,1]});
 await page.waitForFunction(q=>q.police.helis.some((h:any)=>h!==q.heli&&h.modelId===497&&h.heliPilot?.mission===40),flight,{timeout:60000});
 const next=await flight.evaluate(q=>({now:q.g.gameTimeMs(),due:q.due,counts:q.counts(),remaining:q.police.rappel.remaining(q.police.helis[0])}));
 expect(next.now).toBeGreaterThan(next.due);
 expect(next.counts).toEqual([1,1]);
 expect(next.remaining).toBe(4);
 expect(errors).toEqual([]);
});

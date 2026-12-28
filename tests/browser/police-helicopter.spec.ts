import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('the nighttime Police Maverick pursues CJ, lights the ground, opens fire and flies away',async({page},info)=>{
 test.setTimeout(160000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.police()?.snapshot().ready);
 const seen=await page.evaluateHandle(()=>{
  const g=(window as any).__game,p=g.police(),weapons=g.weapons();
  g.setTime(23*60);
  // Keep the ground patrols out of this test. The helicopter loads and flies on its own.
  p.nextCheck=Infinity;p.random=()=>.25;
  g.sim.playerCanBeDamaged=false;
  const readings={rounds:0,reports:0,damage:[] as number[],trace:[] as unknown[]};
  const fire=weapons.fireInstantHitRound.bind(weapons),sound=weapons.onSound;
  weapons.fireInstantHitRound=(from:any,to:any,amount:number)=>{
   readings.rounds++;readings.damage.push(amount);return fire(from,to,amount);
  };
  weapons.onSound=(event:string,weapon:number,at:any,source:string,owner:any)=>{
   if(event==='fire'&&weapon===31&&source==='vehicle'&&owner?.position())readings.reports++;
   return sound(event,weapon,at,source,owner);
  };
  p.law.setLevel(3);
  return readings;
 });
 const sample=()=>seen.evaluate(r=>{
  const g=(window as any).__game,p=g.police(),h=p.snapshot().helis[0],s=g.state(),pos=g.sim.player.position;
  const distance=h&&Math.hypot(h.position.x-pos.x,h.position.z-pos.z);
  const report={t:g.gameTimeMs(),level:p.law.level,model:h?.modelId,mission:h?.mission,range:distance&&Math.round(distance),y:h&&Math.round(h.position.y),
   speed:h&&Math.round(h.speed),health:p.helis[0]?.health,locked:h?.searchlight?.locked,lit:h?.searchlight?.illuminated,
   beams:s.searchlightBeams,pools:s.searchlightPools,rounds:r.rounds,reports:r.reports,error:p.error};
  r.trace.push(report);
  return report;
 });
 try{
  await expect.poll(sample,{timeout:20000}).toMatchObject({model:497,mission:40});
  await expect.poll(sample,{timeout:58000}).toMatchObject({mission:40,locked:true,lit:true,beams:240});
  await expect.poll(async()=>(await sample()).pools).toBeGreaterThan(0);
  await page.screenshot({path:info.outputPath('police-searchlight.png')});
  await expect.poll(async()=>(await sample()).rounds,{timeout:30000}).toBeGreaterThan(0);
  expect(await seen.evaluate(r=>r.damage.every(v=>v===20)&&r.reports===r.rounds)).toBe(true);
  await page.evaluate(()=>(window as any).__game.setTime(12*60));
  await expect.poll(sample).toMatchObject({mission:40,lit:false,beams:0,pools:0});
  await page.evaluate(()=>(window as any).__game.police().law.setLevel(0));
  await expect.poll(sample).toMatchObject({mission:42,lit:false});
  await expect.poll(()=>page.evaluate(()=>(window as any).__game.police().helis.length),{timeout:40000}).toBe(0);
  expect(errors).toEqual([]);
 }finally{
  await info.attach('flight.json',{body:JSON.stringify({trace:await seen.evaluate(r=>r.trace),errors}),contentType:'application/json'});
 }
});

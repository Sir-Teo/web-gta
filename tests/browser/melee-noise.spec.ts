import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CJ’s punch sounds at contact, 40 dB on a miss and 55 dB on a pedestrian hit',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const s=(window as any).__game.state();
  return s.weapons?.ready&&s.pedestrians?.ready;
 });
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=g.weapons(),crowd=g.pedestrians();
  r.world.givePedMeleeAttack(1,4,6);
  const swing=w.onMeleeSwing,resolve=w.resolveStrike.bind(w),hear=crowd.hearSoundQuiet.bind(crowd);
  const log=g.punches={started:[] as number[],heard:[] as unknown[],strikes:[] as unknown[]};
  w.onMeleeSwing=(...args:any[])=>{log.started.push(w.nowMs);return swing?.(...args);};
  crowd.hearSoundQuiet=(event:any,...args:any[])=>{
   if(event.source==='player')log.heard.push({level:event.level,position:event.position});
   return hear(event,...args);
  };
  w.resolveStrike=(strike:any)=>{
   const {x,y,z}=g.sim.player.position,origin={x,y:-z,z:y+1};
   const pending=()=>crowd.soundEvents.events.filter((e:any)=>e.kind==='quiet'&&e.source==='player').map((e:any)=>e.level);
   const before=pending(),value=resolve(strike),after=pending();
   // Let SCM read the global event before the world delivers it, then again after WAIT 0.
   const sample=(out:number)=>[0x55,8,4,1,3,0,0,3,1,0,3,2,0,3,out,0];
   const space=Uint8Array.from([...sample(3),1,0,4,0,...sample(4),0x4e,0]);
   const {thread}=r.start(0,[],{space});
   [x,-z,y+1].forEach((v,i)=>thread.locals.setFloat32(4*i,v,true));
   log.strikes.push({origin,before,after,thread,elapsed:w.nowMs-log.started.at(-1)!});
   return value;
  };
 });
 await page.mouse.click(700,450);
 // Give the first move time to end so the second uses the same strike.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.punches.strikes[0]?.thread.terminated&&g.weapons().nowMs-g.punches.started[0]>1500;
 });
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,{position:p,heading:h}=g.sim.player;
  return g.missionForProfiling().runtime.world.createChar(4,7,p.x+Math.sin(h)*1.1,-p.z-Math.cos(h)*1.1,-100);
 });
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.alpha>240&&p.actor.player.grounded&&!p.collisionWait&&p.view.hasHitSpheres;
 },handle,{timeout:20000});
 const health=await page.evaluate(h=>(window as any).__game.missionForProfiling().peds.entity(h).health,handle);
 await page.mouse.click(700,450);
 await page.waitForFunction(()=>(window as any).__game.punches.strikes[1]?.thread.terminated);
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,{started,heard,strikes}=g.punches;
  return {health:g.missionForProfiling().peds.entity(h).health,swings:started.length,heard,
   strikes:strikes.map(({thread,...s}:any)=>({...s,at:thread.locals.getFloat32(12,true),next:thread.locals.getFloat32(16,true)}))};
 },handle);
 console.log('melee sounds',JSON.stringify(result));
 expect(result.swings).toBe(2);
 expect(result.health).toBeLessThan(health);
 const levels=[40,55];
 for(const [i,level] of levels.entries()){
  const strike=result.strikes[i];
  expect(strike.elapsed).toBeCloseTo(5*1000/30,2); // UNARMED A1 hits at frame 5/30.
  expect(strike).toMatchObject({before:[],after:[level],at:Math.fround(level-.01),next:0});
 }
 expect(result.heard).toEqual(levels.map((level,i)=>({level,position:result.strikes[i].origin})));
});

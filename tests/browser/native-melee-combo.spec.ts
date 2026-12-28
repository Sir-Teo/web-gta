import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.afterEach(async({page},testInfo)=>{
 if(page.isClosed())return;
 const trace=await page.evaluate(()=>(window as any).__game?.__playerComboTrace??[]);
 writeFileSync(testInfo.outputPath('player-melee-combo-trace.json'),JSON.stringify(trace,null,2));
});

for(const {style,moves,name,combo,ratio,falls,stages,muscle,damage,angle=0} of [
 {style:4,moves:6,name:'standard punches',combo:'UNARMED',ratio:9/6,falls:false,stages:[0,1,2],muscle:1000,damage:[12,18,30]},
 {style:5,moves:6,name:'boxing',combo:'UNARMED_2',ratio:7/10,falls:true,stages:[0,1,2],muscle:50,damage:[10,7,16]},
 {style:5,moves:6,name:'boxing from the side',combo:'UNARMED_2',ratio:7/10,falls:false,stages:[0,1,2],muscle:50,damage:[10,7,16],angle:Math.PI/2},
 {style:5,moves:2,name:'boxing with a two-punch limit',combo:'UNARMED_2',ratio:7/10,falls:false,stages:[0,1,0],muscle:50,damage:[10,7,10]},
])test(`left clicks chain ${name}`,async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 // INTRO takes CJ into the police car a few seconds in and holds his controls; this plays on in free roam.
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(({style,moves})=>(window as any).__game.missionForProfiling().runtime.world.givePedMeleeAttack(1,style,moves),{style,moves});
 await expect.poll(async()=>(await state()).weapons.ready).toBe(true);
 // FALL_3 requires a frontal hit. An ambient group member can turn away between punches.
 const id=await page.evaluate(()=>{
  const g=(window as any).__game,{position,heading}=g.sim.player;
  return g.missionForProfiling().peds.create(4,'MALE01',{x:position.x+Math.sin(heading)*1.1,y:-position.z-Math.cos(heading)*1.1,z:position.y});
 });
 await page.waitForFunction(id=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(id);
  return p?.alpha>240&&p.view.hasHitSpheres&&!p.collisionWait&&g.pedestrians().playerPedScanner.entities.includes(p);
 },id);
 // The empty decision maker (m_empty.ped) keeps the target from hitting back or running.
 const initialHealth=150;
 await page.evaluate(({id,initialHealth,muscle,angle})=>{
  const g=(window as any).__game,crowd=g.pedestrians(),mission=g.missionForProfiling(),p=mission.peds.entity(id);
  const w=g.weapons(),oldSwing=w.onMeleeSwing,oldDamage=crowd.damageCollider,trace:any[]=[];
  // Set the starting distance once. The hit animations carry the target back with CJ's punches.
  const {position,heading}=g.sim.player;
  crowd.placeScriptedPed(p,{x:position.x+Math.sin(heading)*1.1,y:position.y,z:position.z+Math.cos(heading)*1.1,groundPending:false});
  p.decisionMaker=6;p.health=initialHealth;p.armour=0;p.defendMult=1;g.__playerComboTrace=trace;
  const target=p.actor.player;
  const towardCJ=()=>Math.atan2(g.sim.player.position.x-target.position.x,g.sim.player.position.z-target.position.z);
  target.heading=towardCJ()+angle;
  // Start weak, then switch to 2× (standard) or 1× (boxing) halfway through
  // the first swing, even if several physics ticks run between browser frames.
  const stats=g.missionForProfiling().runtime.game.stats,tick=w.tick;
  stats.set(21,0);stats.set(23,0);
  w.tick=function(...args:any[]){
   const pending=w.strike;
   if(pending&&pending.remaining>0&&pending.remaining<=pending.stage.hit/2){
    trace.push({kind:'build',health:p.health,remaining:pending.remaining});
    stats.set(21,200);stats.set(23,muscle);
    w.tick=tick;
   }
   return tick.apply(this,args);
  };
  const sample=()=>({game:w.nowMs,wall:performance.now(),cooldown:w.inventory.cooldown,stage:w.meleeStage,health:p.health,distance:Math.hypot(p.actor.player.position.x-g.sim.player.position.x,p.actor.player.position.z-g.sim.player.position.z),down:p.down,flee:p.flee,knockdown:g.sim.knockdown});
  document.addEventListener('mousedown',e=>trace.push({kind:'press',...sample(),target:(e.target as HTMLElement).tagName}),true);
  document.addEventListener('mouseup',e=>trace.push({kind:'release',...sample(),target:(e.target as HTMLElement).tagName}),true);
  w.onMeleeSwing=(...args:any[])=>{trace.push({kind:'swing',...sample(),move:args[1]});oldSwing?.(...args);};
  const oldFire=w.fire;w.fire=function(...args:any[]){const before=sample(),result=oldFire.apply(this,args);trace.push({kind:'fire',before,after:sample(),result,queued:w.meleeQueued});return result;};
  crowd.damageCollider=function(...args:any[]){
   if(args[0]!==p.collider.handle)return oldDamage.apply(this,args);
   const before=p.health,delta=target.heading-towardCJ(),fight=args[4]?.fight;
   const result=oldDamage.apply(this,args);
   trace.push({kind:'hit',...sample(),before,angle:Math.atan2(Math.sin(delta),Math.cos(delta)),raw:args[1],
    fight:fight&&{combo:fight.combo,move:fight.move,group:fight.group}});
   return result;
  };
 },{id,initialHealth,muscle,angle});
 const ped=async()=>page.evaluate(id=>{const p=(window as any).__game.missionForProfiling().peds.entity(id);return {health:p.health,down:p.down};},id);
 await page.mouse.move(700,450);
 const click=async()=>{await page.mouse.click(700,450);};
 // A short, still left click attacks without aiming, as SA's left button does.
 const health:number[]=[],down:number[]=[];
 // Press again at each melee.dat hit frame to queue the next move at its chain frame.
 let last=initialHealth;
 for(let i=0;i<3;i++){let p={health:last,down:0};await click();await expect.poll(async()=>{p=await ped();return p.health;},{intervals:[30]}).toBeLessThan(last);last=p.health;health.push(p.health);down.push(p.down);}
 expect(initialHealth-health[0]).toBeGreaterThan(0);
 expect(health[0]-health[1]).toBeCloseTo((initialHealth-health[0])*ratio,0);
 expect(await page.evaluate(()=>(window as any).__game.__playerComboTrace.filter((e:any)=>e.kind==='build').map((e:any)=>e.health))).toEqual([initialHealth]);
 expect.soft(health.map((value,i)=>(health[i-1]??initialHealth)-value)).toEqual(damage);
 const hits=await page.evaluate(()=>(window as any).__game.__playerComboTrace.filter((event:any)=>event.kind==='hit'));
 expect(hits.map((event:any)=>[event.fight?.combo,event.fight?.move])).toEqual(stages.map(stage=>[combo,stage]));
 for(const hit of hits)expect(Math.abs(hit.angle-angle),JSON.stringify(hit)).toBeLessThan(Math.PI/4);
 expect(down.map(seconds=>seconds>0)).toEqual([false,false,falls]);
 expect(errors).toEqual([]);
 if(!falls)return;
 // The victim needs to be lying down with a low head before CJ can choose AGROUND.
 await page.waitForFunction(id=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(id);
  return p.down>0&&p.view.reactionProgress>=.99&&g.weapons().inventory.cooldown<=0;
 },id,{timeout:5000});
 // Adrenaline overrides the same build's 25-point ground kick with 50.
 await page.evaluate(()=>{(window as any).__game.sim.player.adrenaline=20;});
 const before=(await ped()).health;expect(before).toBeGreaterThan(0);await click();
 await expect.poll(async()=>(await ped()).health,{timeout:10000}).toBeLessThan(before);
 expect((await ped()).health).toBe(before-50);
 expect(await page.evaluate(()=>(window as any).__game.__playerComboTrace.filter((e:any)=>e.kind==='hit').at(-1).fight.move)).toBe(3);
 expect(errors).toEqual([]);
});

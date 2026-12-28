import {readFileSync} from 'node:fs';
import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function placeBarrels(page:Page){
 test.setTimeout(90000);
 const main=readFileSync('public/play/world/files/scripts/main.scm');
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,-2109.4,162,35.5);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&Math.abs(s.player.position.x+2109.4)<2;
 },undefined,{timeout:35000});
 // The actual DECON 029B placements at the construction site. l76 and l77
 // are 0.90 m apart. l78 lies outside both 10 m object blasts.
 const handles=await page.evaluate(code=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const t=r.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
  if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('DECON setup failed');
  r.world.givePedWeapon(1,22,8);r.world.setPedCurrentWeapon(1,22);g.turnPlayer(0);
  return [76,77,78].map(i=>t.locals.getInt32(i*4,true) as number);
 },[...main.subarray(1384719,1384788)]);
 await page.waitForFunction(ids=>{
  const g=(window as any).__game,w=g.weapons();
  return g.sim.player.grounded&&w.ready&&w.inventory.selected===22&&ids.every(h=>g.scriptObjectViews().bodyOf(h)?.numColliders()===4);
 },handles,{timeout:30000});
 return handles;
}

test('an explosion-proof DECON barrel still registers its own blast and jumps',async({page})=>{
 const [,,isolated]=await placeBarrels(page);
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects,slots=g.weapons().explosionSlots;
  const o=objects.at(h),p={...o.position,z:o.position.z+.5},before=slots.count;
  objects.setProofs(h,{...o.proofs,explosion:true});
  r.world.addExplosion(p.x-2,p.y,p.z,0);
  // TryToExplode precedes the proof gate. Sample before ProcessControl can hide the barrel.
  return {created:slots.count-before,secondary:slots.inArea(9,p,p),health:o.health,visible:o.visible,
   collision:o.usesCollision,velocity:objects.getVelocity(h)};
 },isolated);
 expect(result).toMatchObject({created:2,secondary:true,health:1000,visible:true,collision:true});
 expect(result.velocity.z).toBeCloseTo(25,5);
 for(const v of [result.velocity.x,result.velocity.y])expect(Math.abs(v)).toBeLessThanOrEqual(1.28);
});

for(const trigger of ['pistol','grenade'])test('DECON barrels produce a pair of object explosions from a '+trigger,async({page})=>{
 const handles=await placeBarrels(page);
 const result=await page.evaluate(async({handles,trigger})=>{
  const g=(window as any).__game,w=g.weapons(),r=g.missionForProfiling().runtime,views=g.scriptObjectViews();
  const read=()=>handles.map(h=>{
   const o=r.game.objects.at(h),b=views.bodyOf(h);
   return {model:o.model,p:{...o.position},health:o.health,visible:o.visible,collision:o.usesCollision,weapon:o.lastWeaponDamage,
    active:!!(b?.isEnabled()&&b.collider(0).isEnabled())};
  });
  // Wait for the newly installed collision shapes to enter the query pipeline.
  const now=g.gameTimeMs();
  while(g.gameTimeMs()-now<400)await new Promise(requestAnimationFrame);
  const before=read(),first=before[0].p,target=views.bodyOf(handles[0]).collider(0).translation();
  const slots=w.explosionSlots,add=slots.add,blast=w.onExplosion;
  const clock=()=>Math.floor(w.nowMs+1e-6);
  const index=(p:any)=>before.findIndex(o=>Math.hypot(p.x-o.p.x,p.y-o.p.y,p.z-o.p.z-.5)<.002);
  const registered:{index:number;at:number;delay:number}[]=[],applied:{index:number;at:number;byPlayer:boolean}[]=[];
  slots.add=function(...args:any[]){
   const ok=add.apply(this,args);
   if(ok&&args[0]===9)registered.push({index:index(args[1]),at:clock(),delay:args[3]});
   return ok;
  };
  w.onExplosion=function(point:any,params:any,byPlayer:boolean){
   const i=index({x:point.x,y:-point.z,z:point.y});
   if(i>=0)applied.push({index:i,at:clock(),byPlayer});
   return blast.call(this,point,params,byPlayer);
  };
  try{
   const start=clock();
   const triggered=trigger==='pistol'?g.fireAt(target.x,target.y,target.z):r.world.addExplosion(first.x-2,first.y,first.z+.5,0);
   const hit=read(),initial=registered.map(e=>e.index),early=applied.length;
   while(clock()-start<500)await new Promise(requestAnimationFrame);
   return {triggered,before,hit,initial,early,registered,applied,after:read()};
  }finally{slots.add=add;w.onExplosion=blast;}
 },{handles,trigger});
 console.log(trigger,JSON.stringify({initial:result.initial,registered:result.registered,applied:result.applied}));
 if(trigger==='pistol')expect(result.triggered).toBe(true);
 for(const o of result.before)expect(o).toMatchObject({model:'BARREL4',health:1000,active:true});
 expect(result.hit[0]).toMatchObject({health:0,visible:false,collision:false,weapon:trigger==='pistol'?22:51});
 if(trigger==='pistol')expect(result.hit[1]).toMatchObject({health:1000,visible:true,active:true});
 expect(result.after[2]).toMatchObject({health:1000,visible:true,collision:true,active:true});
 // A pistol starts one timer and a chain reaction. An external blast
 // starts both timers synchronously. Neither may apply force immediately.
 expect(result.initial.sort()).toEqual(trigger==='pistol'?[0]:[0,1]);
 expect(result.early).toBe(0);
 expect(result.registered.map(e=>e.index).sort()).toEqual([0,1]);
 expect(result.applied.map(e=>e.index).sort()).toEqual([0,1]);
 if(trigger==='pistol')expect(result.registered[1].at).toBe(result.applied[0].at);
 for(const entry of result.registered){
  const physical=result.applied.find(e=>e.index===entry.index)!;
  expect(entry.delay).toBe(100);
  expect(physical.at-entry.at).toBeGreaterThan(100);
  expect(physical.byPlayer).toBe(true);
  expect(result.after[entry.index]).toMatchObject({health:0,visible:false,collision:false,active:false});
 }
});

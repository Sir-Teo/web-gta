import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// Hold the car above the road at an angle so even shots fired from below
// reach its real COL triangles without first intersecting terrain.
async function prepare(page:Page,model:number,weapon:number){
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const id=await page.evaluate(({model,weapon})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  m.runtime.world.givePedWeapon(1,weapon,60);
  m.runtime.world.setPedCurrentWeapon(1,weapon);
  return m.vehicles.create(model,{x:p.x+8,y:-p.z,z:p.y+4},35);
 },{model,weapon});
 await page.waitForFunction(({id,weapon})=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(id);
  return !!c?.onWindscreenShatter&&g.weapons().ready&&g.weapons().inventory.selected===weapon;
 },{id,weapon});
 await page.evaluate(id=>(window as any).__game.missionForProfiling().runtime.world.freezeVehiclePosition(id,true),id);
 return id;
}

test('pistol shots through the front crack and then shatter the glass of an empty Greenwood',async({page})=>{
 const id=await prepare(page,492,22);
 const result=await page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(id),w=g.weapons();
  const carAudio='/src/audio/native/NativeVehicleAudio.ts',collisionAudio='/src/audio/native/NativeCollisionAudio.ts';
  const vehicle=(await import(/* @vite-ignore */ carAudio)).NativeVehicleAudio.prototype,add=vehicle.addAudioEvent;
  const collision=(await import(/* @vite-ignore */ collisionAudio)).NativeCollisionAudio.prototype,report=collision.reportGlassCollisionEvent;
  const sounds:any[]=[],hits:any[]=[],spread=w.aimSpread,muzzle=w.muzzle;
  const fire=(y:number,h:number)=>{
   const target=c.worldPoint({x:0,y:.73,z:.56}),source=c.worldPoint({x:0,y:.73+y,z:.56+h});
   const dir=target.clone().sub(source).normalize(),contact=w.ray(source,dir,25,g.sim.playerBody);
   g.placePlayer(source.x,source.y-1.3,source.z);w.inventory.cooldown=0;
   const fired=g.fireAt(target.x,target.y,target.z);
   hits.push({fired,car:contact?.collider.parent()?.handle===c.car.body.handle,panel:c.damageState.panels[4],hp:c.health,panes:g.glass().panes});
  };
  try{
   vehicle.addAudioEvent=function(event:number){if(event===91)sounds.push(event);return add.call(this,event);};
   collision.reportGlassCollisionEvent=function(kind:string,at:any){if(kind==='breakFast')sounds.push([kind,at]);return report.call(this,kind,at);};
   w.aimSpread=(d:any)=>d;w.muzzle=undefined;
   fire(-5,0);fire(5,-1);fire(5,1);
   // Pin only the second hit's panel progression. The extra shot must not replay the shatter.
   const shot=c.shootWindscreen;
   c.shootWindscreen=(...args:any[])=>shot.call(c,...args,()=>.125);
   try{fire(5,1);fire(5,1);}finally{c.shootWindscreen=shot;}
   const p=c.car.body.translation();
   return {hits,sounds,origin:{x:p.x,y:-p.z,z:p.y},model:c.modelId};
  }finally{
   w.aimSpread=spread;w.muzzle=muzzle;vehicle.addAudioEvent=add;collision.reportGlassCollisionEvent=report;
  }
 },id);
 expect(result.hits.every(hit=>hit.fired)).toBe(true);
 expect(result.hits.map(hit=>hit.car)).toEqual([true,true,true,true,true]);
 expect(result.hits.map(hit=>hit.panel)).toEqual([0,0,1,3,3]);
 expect(result.sounds).toEqual([91,['breakFast',result.origin]]);
 expect(result.hits[3].panes).toBe(30);
 expect(result.hits[4].panes).toBe(result.hits[3].panes);
 expect(result.hits.map(hit=>hit.hp)).toEqual([975,950,925,900,875]);
});

test('one shotgun shell advances a windscreen once before its individual pellet impacts',async({page})=>{
 const id=await prepare(page,492,25);
 const result=await page.evaluate(id=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(id),w=g.weapons();
  const from=c.worldPoint({x:0,y:5.73,z:1.56}),dir=c.worldPoint({x:0,y:.73,z:.56}).sub(from).normalize();
  const spread=w.aimSpread;
  try{
   w.aimSpread=(d:any)=>d;
   w.fireInstantHit(w.inventory.weapon,w.inventory.info(),from,dir,g.sim.playerBody,25,'onFoot');
  }finally{w.aimSpread=spread;}
  return {panel:c.damageState.panels[4],hp:c.health,panes:g.glass().panes};
 },id);
 expect(result.panel).toBe(1);
 expect(result.hp).toBeLessThan(1000);
 expect(result.panes).toBe(0);
});

test('only passenger free aim checks the windscreen when firing from a car',async({page})=>{
 const id=await prepare(page,492,28);
 const results=await page.evaluate(id=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(id),w=g.weapons();
  const from=c.worldPoint({x:0,y:5.73,z:1.56}),dir=c.worldPoint({x:0,y:.73,z:.56}).sub(from).normalize();
  return ['driveBy','passenger'].map(path=>{
   w.fireInstantHit(w.inventory.weapon,w.inventory.info(),from,dir,g.sim.playerBody,30,path);
   return {hp:c.health,panel:c.damageState.panels[4]};
  });
 },id);
 expect(results[0].hp).toBeLessThan(1000);
 expect(results[1].hp).toBeLessThan(results[0].hp);
 expect(results.map(r=>r.panel)).toEqual([0,1]);
});

test('a sniper round can hit the windscreen and its driver on the same line',async({page})=>{
 const id=await prepare(page,492,34);
 const ped=await page.evaluate(id=>(window as any).__game.missionForProfiling().peds.createInCar(4,'MALE01',id,'driver'),id);
 await page.waitForFunction(ped=>{
  const g=(window as any).__game,p=g.missionForProfiling().peds.entity(ped),w=g.weapons();
  return !!p&&w.inventory.selected===34&&w.ready&&!!w.seatedPeds().find((t:any)=>t.rider===p)?.head;
 },ped);
 const result=await page.evaluate(({id,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(id),w=g.weapons(),driver=m.peds.entity(ped);
  m.runtime.world.setPedHealth(ped,500);m.runtime.world.setPedSuffersCriticalHits(ped,false);
  const seat=w.seatedPeds().find((t:any)=>t.rider===driver),head=seat.head;
  const at=car.worldPoint({x:-.35,y:.47,z:.76});
  const dir=at.clone().set(head.x,head.y,head.z).sub(at).normalize();
  const from=at.clone().addScaledVector(dir,-3.5);
  const contact=w.ray(from,dir,6.67,g.sim.playerBody),target=w.seatedHit(from,dir,6.67,contact?.collider.parent(),g.sim.playerBody);
  const first=car.damageState.panels[4];
  w.fireSniper(w.inventory.weapon,w.inventory.info(),{origin:from,direction:dir});
  w.updateBullets(1/60);
  return {hit:target?.target.rider===driver,first,panel:car.damageState.panels[4],driver:driver.health,car:car.health,panes:g.glass().panes};
 },{id,ped});
 expect(result.panes).toBe(0);
 expect(result.hit).toBe(true);
 expect(result.first).toBe(0);
 expect(result.panel).toBe(1);
 expect(result.driver).toBe(362.5);
 expect(result.car).toBe(1000);
});

for(const {model,y,z,up,breaks} of [
 {model:573,y:3.14,z:.78,up:true,breaks:true}, // Dune has IS_BIG and the automobile base class.
 {model:479,y:.64,z:.65,up:false,breaks:false}, // Regina lacks a damaged windscreen atomic.
])test(`first-person shots respect the windscreen flags and model hierarchy of ${model}`,async({page})=>{
 const id=await prepare(page,model,31);
 const result=await page.evaluate(({id,y,z,up})=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(id),w=g.weapons();
  const from=c.worldPoint({x:0,y:y+5,z:z+(up?-1:1)}),dir=c.worldPoint({x:0,y,z}).sub(from).normalize();
  const shot=c.shootWindscreen;
  c.shootWindscreen=(...args:any[])=>shot.call(c,...args,()=>.25);
  const panels:number[]=[],visible:boolean[]=[];
  try{
   for(let i=0;i<2;i++){
    w.fireInstantHit(w.inventory.weapon,w.inventory.info(),from,dir,g.sim.playerBody,100,'mounted');
    panels.push(c.damageState.panels[4]);
    if(i===0){
     visible.push(c.visiblyDamaged);
     c.restoreDamage(structuredClone(c.damageState),c.visiblyDamaged);
     visible.push(c.visiblyDamaged);
    }
   }
  }finally{c.shootWindscreen=shot;}
  return {panels,visible,panes:g.glass().panes,damageable:c.car.hasFrame('windscreen_dam')};
 },{id,y,z,up});
 expect(result.panels).toEqual([1,3]);
 expect(result.damageable).toBe(breaks);
 expect(result.visible).toEqual([breaks,breaks]);
 expect(result.panes>0).toBe(breaks);
});

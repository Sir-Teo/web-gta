import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.beforeEach(async({page})=>{
 test.setTimeout(180000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  // A parked car in the showroom can legitimately prevent conversion back to a dummy.
  g.fleet().setGenerators([]);
  r.game.carDensityMultiplier=r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,-1650,1215,8);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&g.glassNear(40).some((w:any)=>w.model==='ottosmash1'&&w.position[2]<10);
 },undefined,{timeout:90000});
});

test('Otto’s cracked window survives a short trip and resets on the regular distant population pass',async({page})=>{
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,pane=g.glassNear(40).find((w:any)=>w.model==='ottosmash1'&&w.position[2]<10);
  const collider=g.sim.world.getCollider(pane.handle);
  g.weapons().onObjectShot({collider},collider.translation(),false,false,22);
  // Ground-level stops 62 and 98 metres from the window. Wait a full 32-frame
  // population cycle each time, without asking the script to force conversion.
  const stop=async(x:number,y:number,z:number)=>{
   g.placePlayer(x,y,z);
   const start=g.gameTimeMs();
   while(g.gameTimeMs()-start<1300)await new Promise(requestAnimationFrame);
   const same=g.glassNear(130).find((w:any)=>w.handle===pane.handle);
   return same?.state.hasBrokenGlass;
  };
  const back=()=>stop(-1648.55,6.25,-1219.46);
  return [pane.state.hasBrokenGlass,await stop(-1618.1,6.25,-1169.3),await back(),
   await stop(-1614.69,6.25,-1129.93),await back()];
 });
 expect(result).toEqual([true,true,true,false,false]);
});

test('0A13 preserves occupied and mission-hidden windows and recreates clear glass strictly inside 80 m',async({page})=>{
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),scene=g.terrainForProfiling();
  const car=await g.fleet().spawnScriptCar(492,{x:-1630,y:7.5,z:-1219},0);
  const pane=g.glassNear(40).find((w:any)=>w.model==='ottosmash1'&&w.position[2]<10);
  const [x,y,z]=pane.position,{key}=scene.placementInfo(pane.handle),collider=g.sim.world.getCollider(pane.handle);
  const inspect=()=>({cracked:pane.state.hasBrokenGlass,broken:pane.state.brokenAltogether,
   collision:collider.parent().isEnabled(),hidden:scene.populationPlacement(key).hidden});
  const shoot=()=>g.weapons().onObjectShot({collider},collider.translation(),false,false,22);
  // The ped origin is one metre above the feet. No simulation ticks between checks.
  const manage=(distance:number)=>{
   g.placePlayer(x,z+distance-1,-y);
   m.runtime.startStreamed(Uint8Array.of(0x13,0x0a,0x4e,0)).thread.run(g.gameTimeMs(),20,0);
   return inspect();
  };
  const moveCar=(dx:number)=>car.car.body.setTranslation({x:x+dx,y:z,z:-y},true);
  shoot();
  m.world.setWorldObjectFlag(key,'visibilityAndCollision',false);
  const hidden=manage(90);
  m.world.setWorldObjectFlag(key,'visibilityAndCollision',true);
  m.world.setWorldObjectFlag(key,'collision',false);
  const disabled=manage(90);
  m.world.setWorldObjectFlag(key,'collision',true);
  scene.setModelPlacementTaken(key,true);
  const taken=manage(90);
  scene.setModelPlacementTaken(key,false);
  manage(5);
  // Force the one-in-four second bullet shatter.
  const draw=Math.random;
  try{Math.random=()=>.6;shoot();}finally{Math.random=draw;}
  const smashed=inspect();
  moveCar(0);
  const blocked=manage(90);
  moveCar(30);
  const boundary=manage(80),clear=manage(81);
  manage(80);shoot();const dummy=inspect();
  moveCar(0);manage(79);shoot();const occupied=inspect();
  moveCar(30);manage(79);shoot();const active=inspect();
  return {hidden,disabled,taken,smashed,blocked,boundary,clear,dummy,occupied,active};
 });
 expect(result.hidden).toMatchObject({hidden:true,cracked:true,broken:false});
 expect(result.disabled).toMatchObject({hidden:false,cracked:true,broken:false});
 expect(result.taken).toEqual({hidden:true,collision:false,cracked:true,broken:false});
 expect(result.smashed).toEqual({cracked:true,broken:true,collision:false,hidden:true});
 expect(result.blocked).toEqual(result.smashed);
 expect(result.boundary).toEqual(result.smashed);
 expect(result.clear).toEqual({cracked:false,broken:false,collision:true,hidden:false});
 expect(result.dummy).toEqual(result.clear);
 expect(result.occupied).toEqual(result.clear);
 expect(result.active).toEqual({...result.clear,cracked:true});
});

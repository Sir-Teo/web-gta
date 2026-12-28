import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const kind of ['car','bike','soft'])test(kind+' impact on a showroom window with no collision audio callback',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.carDensityMultiplier=0;r.game.pedDensityMultiplier=0;
  r.world.setPedCoordinates(1,-1650,1215,8);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&s.player.grounded&&s.objectKinds.includes('dummy')&&g.glassNear(40).some((q:any)=>q.model==='ottosmash1');
 });
 const setup=await page.evaluate(async(kind)=>{
  const g=(window as any).__game,fleet=g.fleet(),world=g.sim.world;
  const pane=g.glassNear(40).find((q:any)=>q.model==='ottosmash1');
  const [x,y,z]=pane.position,u=Math.SQRT1_2,heading=3*Math.PI/4;
  const soft=kind==='soft',distance=soft?3.15:5,speed=soft?3:kind==='car'?26:50;
  const start={x:x+u*distance,y:z,z:-y-u*distance};
  const vehicle=kind!=='bike'?await fleet.spawnTrafficCar(492,start,heading):await fleet.spawnBike(468,start.x,start.z,heading,z);
  if(!vehicle)throw Error('Unable to spawn '+kind);
  const body=vehicle.body,collider=world.getCollider(pane.handle),win=collider.parent();
  vehicle.onCollision=()=>{};
  if(soft)vehicle.autopilot={steering:0,brake:0,throttle:0,handbrake:false};
  body.setLinvel({x:-u*speed,y:0,z:u*speed},true);
  const at=g.gameTimeMs(),sample=()=>{
   const p=body.translation(),v=body.linvel();
   return {dt:g.gameTimeMs()-at,gap:((p.x-x)-(p.z+y))*u,height:p.y,speed:(v.z-v.x)*u,collides:win.isEnabled(),dynamic:win.isDynamic(),...pane.state,...g.glass()};
  };
  g.sampleCarGlass=sample;
  return {start,initial:sample()};
 },kind);
 await page.waitForFunction(()=>(window as any).__game.sampleCarGlass().dt>480);
 const result=await page.evaluate(()=>(window as any).__game.sampleCarGlass());
 console.log('impact',JSON.stringify({kind,setup,result}));
 expect(setup.initial).toMatchObject({hasBrokenGlass:false,brokenAltogether:false,collides:true});
 if(kind==='soft'){
  expect(result).toMatchObject({hasBrokenGlass:true,brokenAltogether:false,collides:true,dynamic:false,panes:0});
  expect(result.gap).toBeGreaterThan(0);
 }else{
  expect(result).toMatchObject({brokenAltogether:true,collides:false,dynamic:false});
  expect(result.gap).toBeLessThan(0);
 }
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});

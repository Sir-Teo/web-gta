import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// DECON first freezes a portable toilet, then replaces it with a movable one.
// A cabin, by contrast, can take damage without ever becoming a dynamic body.
for(const kind of ['movable','frozen','cabin','forklift'] as const)test(kind==='forklift'?'forklift contact reduces cabin health without a smash':`dozer impact on a ${kind} script object`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1600,-2593,13.6));
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold&&g.sim.player.position.x<1650;});
 const made=await page.evaluate(kind=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const x=p.x+6,y=p.y+22,z=w.groundZFor3DCoord(x,y,30)+1.35;
  const car=m.vehicles.create(kind==='forklift'?530:486,{x,y:y-19,z:-100},0);
  const o=m.runtime.game.objects.create(kind==='cabin'||kind==='forklift'?'PORTAKABIN':'PORTALOO',{x,y,z},{external:false,missionCleanup:false});
  if(kind==='forklift')m.runtime.game.objects.setHealth(o.handle,1);
  if(kind==='frozen')m.runtime.game.objects.freezePosition(o.handle,true);
  return {car,id:o.handle,x,y,z};
 },kind);
 await page.waitForFunction(({car,id})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),v=m.vehicles.entity(car);
  return g.scriptObjectViews()?.bodyOf(id)&&v&&!v.waitingForCollision&&v.wheelsOnGround>=3;
 },made,{timeout:40000});
 await page.evaluate(({car})=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,car),made);
 const read=()=>page.evaluate(({car,id})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,v=m.vehicles.entity(car),o=m.runtime.game.objects.at(id);
  return {t:g.gameTimeMs(),ride:w.pedVehicle(1),p:w.vehiclePosition(car),speed:w.vehicleSpeed(car),touch:w.vehicleIsTouchingObject(car,id),
   uprooted:v.propsUprooted,object:o.position,mass:o.mass,health:o.health,weapon:o.lastWeaponDamage,broken:o.broken,still:o.isStatic,body:g.scriptObjectViews().bodyOf(id)?.isDynamic()};
 },made);
 const start=await read();
 expect(start).toMatchObject({ride:made.car,still:true,mass:kind==='cabin'||kind==='forklift'?99999:50,health:kind==='forklift'?1:1000,broken:false});
 let touched=false,top=0;
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>{
   const s=await read();top=Math.max(top,s.speed);touched||=s.touch;
   return s.object.y>made.y+2||s.t>start.t+4600;
  },{timeout:16000,intervals:[80]}).toBe(true);
 }finally{await page.keyboard.up('KeyW');}
 const end=await read();
 expect(top).toBeGreaterThan(6);
 expect(end.broken).toBe(false);
 if(kind==='movable'){
  expect(end.object.y).toBeGreaterThan(made.y+2);
  expect(end.uprooted).toBe(start.uprooted+1);
  expect(end.body).toBe(true);
 }else{
  expect(touched).toBe(true);
  expect(end.object).toEqual(start.object);
  expect(end).toMatchObject({uprooted:start.uprooted,still:true,body:false});
  if(kind==='forklift'){
   expect(end).toMatchObject({health:0,broken:false,weapon:-1});
  }else if(kind==='cabin'){
   expect(end.health).toBeLessThan(start.health);
   expect(end.health).toBeGreaterThan(0);
   expect(end.weapon).toBe(50);
  }else expect(end.health).toBe(start.health);
 }
 expect(errors).toEqual([]);
});

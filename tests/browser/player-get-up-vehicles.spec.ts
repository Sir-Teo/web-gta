import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const [model,name,blocks,interrupt] of [
 [400,'Landstalker',true],[476,'Rustler',true],[487,'Maverick',true],[452,'Speeder',true],[537,'Freight',true],
 [471,'Quad',false],[522,'NRG-500',false],[481,'BMX',false],
 [476,'Rustler',true,'impact abort'],[476,'Rustler',true,'impact replacement'],[476,'Rustler',true,'impact fall'],
 [400,'Landstalker',true,'dive abort'],[400,'Landstalker',true,'script death'],[400,'Landstalker',true,'replacement'],
] as const)test(`CJ getting up under a stationary ${name} ${interrupt??(blocks?'is held down by its hull':'ignores its hull')}`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const handle=await page.evaluate(async ({model,interrupt})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.makePlayerSafe(0,false,10000);
  w.setPlayerControl(0,true);
  g.placePlayer(2491,12.6,1668);
  const handle=model===537?w.createMissionTrain(10,1880.06,-1953.67,12.44,true):m.vehicles.create(model,{x:2491,y:-1685,z:19},0);
  await m.vehicles.whenSettled(handle);
  if(interrupt?.startsWith('impact'))w.planeStartsInAir(handle);
  else w.freezeVehiclePosition(handle,true);
  return handle as number;
 },{model,interrupt});
 await page.waitForFunction(({h,interrupt})=>{
  const g=(window as any).__game,p=g.sim.player,v=g.missionForProfiling().vehicles.entity(h);
  return p.grounded&&Math.abs(p.position.z-1668)<1&&v?.car.body.isEnabled()&&
   (interrupt?.startsWith('impact')?v.car.body.isDynamic():v.frozen);
 },{h:handle,interrupt});
 const result=await page.evaluate(async ({h,interrupt})=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
  const col='/src/simulation/nativeVehicleBody.ts',{isVehicleCollisionPart}=await import(/* @vite-ignore */ col);
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,sim=g.sim,p=sim.player;
  const vehicle=m.vehicles.entity(h),body=vehicle.car.body,parked=body.translation();
  const tick=()=>new Promise(requestAnimationFrame);
  const proof=(collision:boolean)=>w.setPedProofs(1,{bullet:false,fire:false,explosion:false,collision,melee:false});
  const dive=interrupt==='dive abort',impact=interrupt?.startsWith('impact');
  const heading=interrupt==='replacement'||interrupt==='impact replacement',nextFall=interrupt==='impact fall';
  const deadline=g.gameTimeMs()+10000;
  if(impact){
   // Strike CJ on foot with the Rustler's nose. There is no scripted
   // fall token in this path, so only the physical GetUp can be aborted.
   const hits=g.state().playerCarHits.hurt,zero={x:0,y:0,z:0};
   p.health=100;p.armour=0;proof(false);
   vehicle.setGear(true);
   body.setTranslation({x:p.position.x,y:p.position.y+1.6,z:p.position.z+4.45},true);
   body.setRotation({...zero,w:1},true);body.setAngvel(zero,true);
   body.setLinvel({...zero,z:-12},true);
   sim.world.propagateModifiedBodyPositionsToColliders();
   while(!sim.knockdown&&g.gameTimeMs()<deadline)await tick();
   if(!sim.knockdown||p.health>=100||sim.lastDamageSource?.car!==vehicle||g.state().playerCarHits.hurt!==hits+1)
    throw new Error('Rustler did not knock CJ down');
   w.freezeVehiclePosition(h,true);
   sim.collisionPush={x:0,z:0};
  }else if(dive)w.givePedScriptedTask(1,{kind:'diveAndGetUp',x:0,y:1,time:500},0x0645);
  else w.givePedScriptedTask(1,{kind:'fallAndGetUp',direction:2,time:350},0x05bb);
  p.health=100;p.armour=50;proof(true);
  while(!sim.knockdown&&g.gameTimeMs()<deadline)await tick();
  if(!sim.knockdown)throw new Error('Player did not fall');
  while(sim.knockdown>sim.knockdownGetUp+.35&&g.gameTimeMs()<deadline)await tick();
  // FREEZE_CHAR_POSITION prevents the freight engine's lateral separation from
  // displacing CJ. The real script task and animation continue through get-up.
  const headingBefore=p.heading;
  w.freezePedPosition(1,true);
  // Place the frozen COL at the player's origin, where the engine probes a .25 m sphere.
  const origin=()=>({x:p.position.x,y:p.position.y+1,z:p.position.z});
  const hull=Array.from({length:body.numColliders()},(_,i)=>body.collider(i)).filter(c=>isVehicleCollisionPart(c)&&!c.isSensor()&&c.isEnabled());
  // Reach the underside from below. A deep intersection could also put
  // a vehicle under his feet and exercise the separate support exemption.
  const center=body.translation(),below={x:center.x,y:center.y-25,z:center.z};
  const spot=hull.map(c=>c.projectPoint(below,true).point).sort((a,b)=>a.y-b.y)[0],q=origin();
  const move=(point:typeof q)=>{
   body.setTranslation(point,true);body.setNextKinematicTranslation(point);
   sim.world.propagateModifiedBodyPositionsToColliders();
  };
  move({x:center.x+q.x-spot.x,y:center.y+q.y-spot.y,z:center.z+q.z-spot.z});
  const overlap=()=>hull.some(c=>c.intersectsShape(new RAPIER.Ball(.25),origin(),{x:0,y:0,z:0,w:1}));
  const initial=overlap();
  while(sim.knockdown>sim.knockdownGetUp&&g.gameTimeMs()<deadline)await tick();
  const sample=()=>({stuck:w.isCharStuckUnderCar(1),health:p.health,armour:p.armour,overlap:overlap(),grounded:p.grounded,supported:sim.standingOnBody()?.body===body,down:sim.knockdown});
  const waitFrames=async(frames:number)=>{
   const start=g.gameFrame();
   while(g.gameFrame()-start<frames)await tick();
   return g.gameFrame()-start;
  };
  await waitFrames(6);
  const protectedHit=sample();
  // A normal script command cannot displace the blocked GetUp task.
  if(impact||dive||interrupt==='replacement')w.clearPedTasks(1);
  proof(false);
  const armourFrames=await waitFrames(12);
  const hit={...sample(),weapon:w.pedLastWeaponDamage(1),credited:w.pedLastDamagedBy(1)?.vehicle,source:sim.lastDamageSource?.car===vehicle};
  // Let the controller turn freely. A replacement should still wait for GetUp.
  if(interrupt==='impact replacement')w.freezePedPosition(1,false);
  if(nextFall)w.givePedScriptedTask(1,{kind:'fallAndGetUp',direction:0,time:600},0x05bb);
  if(heading)w.givePedScriptedTask(1,{kind:'achieveHeading',heading:headingBefore*180/Math.PI-90},0x05d4);
  p.armour=0;
  const healthFrames=await waitFrames(6),unarmoured=sample();
  const turn=Math.atan2(Math.sin(p.heading-headingBefore),Math.cos(p.heading-headingBefore));
  if(interrupt==='impact abort'||dive||interrupt==='script death'){
   if(impact||dive)w.clearPedTasksImmediately(1);
   else {
    // 0223 SET_CHAR_HEALTH(1,0) takes the killPed branch instead of writing health.
    const code=new Uint8Array([0x23,0x02,4,1,4,0,0x4e,0]);
    m.runtime.start(0,[],{space:code}).thread.run(g.gameTimeMs(),100,1);
   }
   await waitFrames(4);
   return {initial,protectedHit,hit,armourFrames,healthFrames,unarmoured,freed:sample(),model:vehicle.modelId,turn};
  }
  move(parked);
  w.freezePedPosition(1,false);
  if(heading||nextFall)await waitFrames(6);
  const rising=Math.atan2(Math.sin(p.heading-headingBefore),Math.cos(p.heading-headingBefore));
  const pending=()=>heading?w.scriptTaskStatus(1,0x05d4):nextFall?w.scriptTaskStatus(1,0x05bb):7;
  let secondFall=false;
  while((sim.knockdown||pending()!==7)&&g.gameTimeMs()<deadline+5000){
   if(nextFall&&g.render().nativeCharacter?.reactionName==='ko_skid_front')secondFall=true;
   await tick();
  }
  const headingChange=Math.atan2(Math.sin(p.heading-headingBefore),Math.cos(p.heading-headingBefore));
  return {initial,protectedHit,hit,armourFrames,healthFrames,unarmoured,freed:sample(),model:vehicle.modelId,turn,rising,headingChange,secondFall,status:pending()};
 },{h:handle,interrupt});
 console.log(name,JSON.stringify(result));
 expect(result.model).toBe(model);
 expect(result.initial).toBe(true);
 expect(result.protectedHit).toMatchObject({overlap:true,grounded:true,supported:false,stuck:blocks,health:100,armour:50});
 expect(result.hit).toMatchObject({overlap:true,stuck:blocks,health:100});
 expect(result.unarmoured).toMatchObject({overlap:true,stuck:blocks});
 // One native time step per game frame, scaled by CJ's damage multiplier.
 const perFrame=blocks?50/30*.33:0;
 expect(50-result.hit.armour).toBeCloseTo(result.armourFrames*perFrame,3);
 expect(100-result.unarmoured.health).toBeCloseTo(result.healthFrames*perFrame,3);
 if(blocks)expect(result.hit).toMatchObject({weapon:50,credited:handle,source:true});
 else expect(result.hit.source).toBe(false);
 if(interrupt==='impact abort'||interrupt==='dive abort'){
  if(interrupt==='dive abort')expect(result.turn).toBeCloseTo(-Math.PI/2,4);
  expect(result.freed).toMatchObject({overlap:true,stuck:false,down:0,health:result.unarmoured.health});
 }else if(interrupt==='script death')expect(result.freed).toMatchObject({overlap:true,stuck:false,health:0});
 else expect(result.freed).toMatchObject({overlap:false,stuck:false,down:0,health:result.unarmoured.health});
 if(interrupt==='impact fall'){
  expect(result.secondFall).toBe(true);
  expect(result.status).toBe(7);
 }
 if(interrupt==='replacement'||interrupt==='impact replacement'){
  expect(result.rising).toBeCloseTo(0,4);
  expect(result.turn).toBeCloseTo(0,4);
  expect(result.status).toBe(7);
  expect(Math.abs(result.headingChange!-Math.PI/2)).toBeLessThan(.25);
 }
 expect(errors).toEqual([]);
});

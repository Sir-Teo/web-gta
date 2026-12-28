import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const speed of [1,38,20])test(`Streak passenger at ${speed} m/s ${speed===20?'rolls out and gets up':'stays in the coach'} after F`,async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const handles=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  m.runtime.game.disableRandomTrains=true;
  const engine=w.createMissionTrain(11,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(engine);
  w.setTrainSpeed(engine,0);w.setTrainCruiseSpeed(engine,0);
  // Use the first coach. A centerline release can pin CJ between this car
  // and its moving neighbor even if he ignores the car he just left.
  const coach=w.trainCarriage(engine,1);
  w.warpPedIntoCar(1,coach);
  return {engine,coach};
 });
 await page.waitForFunction(({coach})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),s=g.state();
  return m.playerControl&&g.fleet().occupiedTrain===m.vehicles.entity(coach)&&
   !s.terrainHold&&!s.fadeAlpha&&!s.following.pending&&Math.abs(s.following.region.x-1725.55)<60;
 },handles,{timeout:30000});
 await page.evaluate(({engine,speed})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Move past the initial station dwell. Keep the rail straight near Unity
  // and sample the brief seated portion of the rollout even on slow redraws.
  m.vehicles.entity(engine).carriage.timeWhenStoppedAtStation=(g.gameTimeMs()-40000)>>>0;
  w.setTimeScale(.25);w.setTrainCruiseSpeed(engine,speed);w.setTrainSpeed(engine,speed);
 },{...handles,speed});
 await page.waitForFunction(({coach,speed})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return Math.abs(w.vehicleSpeed(coach)-speed)<.5&&m.runtime.trainSkipOffered;
 },{...handles,speed},{timeout:15000});
 await page.evaluate(({engine,coach})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),f=g.fleet(),sim=g.sim,p=sim.player;
  const head=m.vehicles.entity(engine),car=m.vehicles.entity(coach),body=car.body,w=m.runtime.world;
  const local=car.seatPose('driver').local,rows:any[]=g.trainExit=[];
  window.addEventListener('keydown',function key(e){
   if(e.code!=='KeyF')return;
   window.removeEventListener('keydown',key);
   const start=g.gameTimeMs();
   function sample(){
    const ms=g.gameTimeMs()-start,render=g.render(),frame=render.vehiclePose?.frame;
    if(rows.at(-1)?.ms!==ms)rows.push({ms,engine:head.modelId,coach:car.modelId,
     speed:w.vehicleSpeed(coach),gas:head.carriage.padAccelerate,riding:f.occupiedTrain===car,occupied:car.occupied,
     seated:w.pedVehicle(1)===coach,sitting:w.pedIsSittingInAnyCar(1),collider:sim.playerCollider.isEnabled(),down:sim.knockdown>0,ground:p.grounded,
     hp:p.health,pair:sim.ignoresPair(sim.playerBody,body),momentum:Math.hypot(p.jumpMomentum.x,p.jumpMomentum.z),
     seatFrame:frame?.vehicle===car.root&&frame.local.x===local.x&&frame.local.y===local.y&&frame.local.z===local.z,
     clip:render.vehiclePose?.pose.clip??render.nativeCharacter?.reactionName});
    if(ms<600)requestAnimationFrame(sample);
   }
   sample();
  },true);
 },handles);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(()=>(window as any).__game.trainExit.at(-1)?.ms>=600,undefined,{timeout:12000});
 const trace=await page.evaluate(()=>{
  const g=(window as any).__game,rows=g.trainExit;
  g.missionForProfiling().runtime.world.setTimeScale(1);
  return {start:rows[0],last:rows.at(-1),release:rows.find((s:any)=>!s.riding),
   retained:rows.find((s:any)=>s.ms>=34&&s.ms<=70),
   rollout:rows.find((s:any)=>!s.riding&&s.clip==='car_rollout_lhs'),gas:rows.some((s:any)=>s.gas!==0)};
 });
 console.log(speed,JSON.stringify(trace));
 expect(trace.start).toMatchObject({engine:538,coach:570,riding:true,occupied:true,seated:true,sitting:true,collider:false,down:false,seatFrame:true,clip:'car_sit'});
 expect(Math.abs(trace.start.speed-speed)).toBeLessThan(.5);
 expect(trace.gas).toBe(false);
 if(speed!==20){
  expect(trace.release).toBeUndefined();
  expect(trace.last).toMatchObject({riding:true,occupied:true,seated:true,sitting:true,collider:false,down:false,seatFrame:true,clip:'car_sit'});
 }else{
  // 0449 turns false when the jump task starts, before physical unseating.
  expect(trace.retained).toMatchObject({riding:true,occupied:true,seated:true,sitting:false,collider:false,seatFrame:true,clip:'car_rollout_lhs'});
  expect(trace.release).toMatchObject({occupied:false,seated:false,sitting:false,collider:true,down:true,pair:true});
  expect(trace.release.ms).toBeGreaterThan(70);
  expect(trace.release.momentum).toBeGreaterThan(15);
  expect(trace.rollout).toBeDefined();
  const recovery=await page.waitForFunction(({coach})=>{
   const g=(window as any).__game,s=g.sim,t=g.missionForProfiling().vehicles.entity(coach);
   if(s.player.health<=0)return {alive:false,weapon:s.lastWeaponDamage};
   if(s.knockdown===0&&s.player.grounded&&s.playerCollider.isEnabled()&&!g.fleet().occupiedTrain&&!s.ignoresPair(s.playerBody,t.body))
    return {alive:true,hp:s.player.health};
  },handles,{timeout:20000});
  expect(await recovery.jsonValue()).toMatchObject({alive:true});
 }
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return {alive:g.sim.player.health>0,control:m.playerControl,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 expect(result).toEqual({alive:true,control:true,faults:[]});
 expect(errors).toEqual([]);
});

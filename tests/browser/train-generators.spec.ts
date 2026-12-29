import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const coach of [false,true])test('riding a train '+(coach?'coach':'engine')+' preserves the parked vehicle window',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const handle=await page.evaluate(async coach=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  m.runtime.game.disableRandomTrains=true;
  const engine=w.createMissionTrain(11,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(engine);
  w.setTrainSpeed(engine,0);w.setTrainCruiseSpeed(engine,0);
  const handle=coach?w.trainCarriage(engine,1):engine;
  w.warpPedIntoCar(1,handle);
  return handle;
 },coach);
 await page.waitForFunction(handle=>{
  const g=(window as any).__game,m=g.missionForProfiling(),s=g.state();
  return m.playerControl&&g.fleet().occupiedTrain===m.vehicles.entity(handle)&&
   !s.terrainHold&&!s.fadeAlpha&&!s.following.pending&&Math.abs(s.following.region.x-1725.55)<60;
 },handle,{timeout:30000});
 const result=await page.evaluate(async handle=>{
  const g=(window as any).__game,f=g.fleet(),w=g.missionForProfiling().runtime.world;
  // Begin loading a parked motorcycle just before CJ boards.
  const spot={id:'rail',position:[1711,-1946,12.5],angle:0,modelId:521,primaryColor:-1,secondaryColor:-1};
  const spawn=()=>f.generateVehicle(spot,()=>({timeOfImpact:1}),g.gameTimeMs());
  const parked=()=>[...f.generated.values()].includes(spot.id);
  w.warpPedFromCarToCoord(1,1733,-1945,12.5);
  const request=spawn();
  w.warpPedIntoCar(1,handle);
  const pending=f.pendingGenerators.has(spot.id);
  await request;
  const checks:number[]=[],process=f.processGenerators;
  f.processGenerators=function(ms:number){checks.push(g.gameFrame());return process.call(this,ms);};
  const wait=async(frames:number)=>{
   const until=g.gameFrame()+frames;
   while(g.gameFrame()<until)await new Promise(requestAnimationFrame);
  };
  const snapshot=()=>({aboard:!!f.occupiedTrain,near:f.closeCounter,checks:checks.slice(),parked:parked()});
  try{
   f.generateEvenIfClose();
   await wait(25);
   const train=snapshot();
   w.warpPedFromCarToCoord(1,1733,-1945,12.5);
   await wait(26);
   if(!parked())await spawn();
   return {pending,train,foot:snapshot(),faults:g.state().subsystemFaults};
  }finally{f.processGenerators=process;}
 },handle);
 expect(result.pending).toBe(true);
 expect(result.train).toEqual({aboard:true,near:20,checks:[],parked:false});
 expect(result.foot).toMatchObject({aboard:false,near:0,parked:true});
 const frames=result.foot.checks;
 expect(frames.length).toBeGreaterThanOrEqual(6);
 expect(frames.slice(1).map((f,i)=>f-frames[i])).toEqual(Array(frames.length-1).fill(4));
 expect(result.faults).toEqual([]);
});

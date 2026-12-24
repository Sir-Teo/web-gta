import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('FINALEA accepts the stolen SWAT after the drive with Sweet',async({page})=>{
 test.skip(!process.env.SWEEP_PALACE_ENTRY,'Direct launch with assisted travel and SWAT entry');
 test.setTimeout(340000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:65000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(110));
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread:t}:any)=>t.name==='FINALEA'));
 const run={entered:0,together:false,arrive:0,lot:0,swat:0,approach:0,ram:0,broken:false,opened:false,door:0,inside:false};
 const step=()=>page.evaluate(run=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,s=g.state(),now=g.gameTimeMs();
  const t=r.active.find(({thread}:any)=>thread.name==='FINALEA')?.thread;
  const v=(at:number)=>r.globals.getInt32(at,true),i=(n:number)=>r.missionLocals.getInt32(n*4,true);
  const ride=w.pedVehicle(1),car=v(544),sweet=v(524),tank=i(57),wall=v(10884),phase=i(147),stage=i(146);
  const ready=t&&m.playerControl&&!s.terrainHold&&!r.game.cutscene.running&&s.fadeAlpha===0;
  const exists=(id:number)=>id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id)?.body.isEnabled();
  const active=!!t;
  if(r.game.cutscene.running)g.skipCutscene();
  const aboard=sweet>1&&m.peds.exists(sweet)&&w.pedVehicle(sweet)===car;
  if(ready&&stage===0&&exists(car)&&!run.entered){
   w.warpPedIntoCar(1,car);run.entered=now;
  }
  if(ready&&stage===1&&ride===car&&aboard&&!run.arrive){
   run.together=true;run.arrive=now;
   w.setVehicleForwardSpeed(car,0);w.setVehicleCoordinates(car,2507.82,-1309.226,33.85);
  }
  if(ready&&stage===7&&!run.lot){
   w.setPedCoordinates(1,2373,-1324,23.4);run.lot=now;
  }
  if(ready&&stage===7&&run.lot&&now-run.lot>300&&exists(tank)&&!run.swat){
   w.warpPedIntoCar(1,tank);run.swat=now;
  }
  if(ready&&ride===tank&&run.swat&&now-run.swat>600&&!run.approach){
   w.setVehicleForwardSpeed(tank,0);w.setVehicleHeading(tank,270);
   w.setVehicleCoordinates(tank,2510,-1272.93,34);
   run.approach=now;
  }
  if(ready&&run.approach&&ride===tank&&!run.ram&&now-run.approach>900&&m.vehicles.entity(tank).wheelsOnGround>=2){
   w.setVehicleHeading(tank,270);run.ram=now;
  }
  const o=r.game.objects.exists(wall)?r.game.objects.at(wall):null;
  if(run.ram&&o?.broken)run.broken=true;
  if(phase===1&&run.broken)run.opened=true;
  if(run.opened&&ready&&!run.door&&now-run.ram>1400){
   w.warpPedFromCarToCoord(1,2540.08,-1304,33.9877);run.door=now;
  }
  if(run.door&&r.game.currentArea===2&&phase===2&&ready)run.inside=true;
  return {run,active,now,stage,phase,area:r.game.currentArea,tankLoaded:!!exists(tank),control:m.playerControl,hold:s.terrainHold,ip:t?.ip,hp:g.sim.player.health,ride,car,aboard,tank,p:w.pedPosition(1),wall:o?.health,cue:r.game.messages.briefs[0]?.key,
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },run);
 let last='',next=0,throttle=false;
 try{
  await expect.poll(async()=>{
   const state=await step();Object.assign(run,state.run);
   const accelerate=run.ram>0&&!run.broken;
   if(accelerate!==throttle){
    throttle=accelerate;
    if(accelerate)await page.keyboard.down('KeyW');else await page.keyboard.up('KeyW');
   }
   const key=[state.stage,state.phase,state.ride,state.aboard,state.cue,run.ram].join('-');
   if(key!==last||state.now>next||!state.active){last=key;next=state.now+5000;console.log('PALACE',JSON.stringify(state));}
   return !state.active||state.faults.length>0||run.inside||run.ram>0&&!run.opened&&state.now-run.ram>6000||run.lot>0&&!run.ram&&state.now-run.lot>13000||run.door>0&&state.now-run.door>23000;
  },{timeout:245000,intervals:[120]}).toBe(true);
 }finally{if(throttle)await page.keyboard.up('KeyW');}
 expect(run).toMatchObject({together:true,broken:true,opened:true,inside:true});
 expect(await step()).toMatchObject({active:true,faults:[]});
 expect(errors).toEqual([]);
});

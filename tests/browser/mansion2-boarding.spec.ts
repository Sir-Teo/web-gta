import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

test('MANSIO2 keeps both boarding tasks during dialogue and releases CJ at the docks',async({page},info)=>{
 test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const misses:string[]=[];
 page.on('console',msg=>{if(msg.type()==='warning'&&msg.text().includes('Terrain window installed without support confirmation'))misses.push(msg.text());});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.loadAndLaunchMission(103);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='MANSIO2'));
 const fullScene=process.env.SWEEP_VERIFY_MANSIO2==='scene';
 const checks={scene:false,boarded:false,drive:false,arrival:false,exit:false};
 let start=0,last='';
 await expect.poll(async()=>{
  const s=await page.evaluate(fullScene=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,game=r.game;
   const scene=game.cutscene.running&&game.cutscene.name?.toUpperCase()==='BHILL2';
   if(scene&&!fullScene)g.skipCutscene();
   const active=r.active.some(({thread}:any)=>thread.name==='MANSIO2');
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const id=i(139),toreno=i(130),live=id>1&&m.vehicles.exists(id),ped=toreno>1&&m.peds.exists(toreno);
   return {now:g.gameTimeMs(),active,scene,stage:i(34),step:i(35),control:m.playerControl,player:w.pedPosition(1),
    ride:w.pedVehicle(1),id,toreno,seat:live&&w.pedInPassengerSeat(id,0),driver:live&&ped&&w.vehicleDriver(id),
    car:live?w.vehiclePosition(id):undefined,faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  },fullScene);
  checks.scene||=s.scene;
  if(s.stage===1&&s.step===2&&!start)start=s.now;
  // PC 2474102 and 2474110 require both occupants before recording 208.
  // Check before the later scene's fallback warps could hide a failed entry.
  if(s.car&&s.ride===s.id&&s.seat===1&&s.driver===s.toreno){
   if(!checks.boarded&&s.stage===1){
    checks.boarded=true;
    if(fullScene)await page.screenshot({path:info.outputPath('boarded.png')});
   }
   if(s.stage===1&&s.car.y< -820&&s.car.x>1200)checks.drive=true;
   if(s.stage===2&&s.car.x<0)checks.arrival=true;
  }
  checks.exit=s.stage===3&&s.control&&!s.ride&&Math.hypot(s.player.x+732.839,s.player.y-225.409)<3;
  const key=JSON.stringify(checks);
  if(key!==last){console.log('MANSIO2',key,JSON.stringify(s));last=key;}
  if(!s.active||s.faults.length||start&&!checks.boarded&&s.now-start>15000)throw new Error(JSON.stringify(s));
  return checks.exit;
 },{timeout:200000,intervals:[100]}).toBe(true);
 expect(checks).toEqual({scene:true,boarded:true,drive:true,arrival:true,exit:true});
 expect(misses).toEqual([]);
 expect(errors).toEqual([]);
});

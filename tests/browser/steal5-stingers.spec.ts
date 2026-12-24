import {test,recordScenario} from './recordScenario';
import {expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
test('STEAL5 deploys a strip, disables the target and delivers the repaired car to Wang Cars',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_STEAL5!=='full','Plays Puncture Wounds from the opening scene through the dealership');
 test.setTimeout(360000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,70,'Direct launch and city access. CJ entry, travel and speed assisted. Keyboard deployment and exit. The target, tyres, phone, garage and revenue pickup run under script control.');
 const before=await page.evaluate(stats=>{
  const r=(window as any).__game.missionForProfiling().runtime,game=r.game;
  const initial={progress:game.stats.get(stats.progress),passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money};
  game.stats.set(stats.city,2);r.loadAndLaunchMission(70);
  return initial;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='STEAL5'));
 const steps={start:0,near:0,stage:0,fire:0,spent:0,flat:false,exit:0,driverOut:false,walk:0,home:0,garage:false,back:false};
 const read=()=>page.evaluate(({steps,stats})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state(),game=r.game;
  const t=r.active.find(({thread}:any)=>thread.name==='STEAL5')?.thread,now=g.gameTimeMs();
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),globalInt=(n:number)=>r.globals.getInt32(n*4,true);
  const ready=t&&m.playerControl&&!state.terrainHold&&state.fadeAlpha===0,phase=i(41),step=i(42),left=globalInt(7416);
  const target=i(34),driver=i(35),car=i(39),ride=w.pedVehicle(1),p=w.pedPosition(1);
  const vehicle=target>1&&m.vehicles.exists(target)&&m.vehicles.entity(target);
  let key='';
  const move=(x:number,y:number,z:number,heading:number,speed=0)=>{
   w.setCarCoordinatesNoOffset(ride,x,y,z);w.setVehicleHeading(ride,heading);w.setVehicleForwardSpeed(ride,speed);g.render().yaw=heading*Math.PI/180;
  };
  if(t&&vehicle?.modelId===561){
   const {x,y,z}=w.vehiclePosition(target),gap=Math.hypot(x-p.x,y-p.y);
   const tyres=[0,1,2,3].map(k=>w.vehicleTyreIsBurst(target,k));
   if(ready&&phase===0&&car>1&&m.vehicles.exists(car)&&m.vehicles.entity(car)?.modelId===549){
    if(!ride&&!steps.start){w.warpPedIntoCar(1,car);steps.start=now;}
    if(ride===car&&step===1&&steps.start&&now-steps.start>1100){
     const heading=w.vehicleHeading(target),a=heading*Math.PI/180;
     const forward=(p.y-y)*Math.cos(a)-(p.x-x)*Math.sin(a);
     // Follow the target before moving CJ into its lane. 47@ enables stinger input after the tutorial.
     if(!steps.near||(!i(47)&&gap>110)){
      move(x+22*Math.sin(a),y-22*Math.cos(a),z+1.1,heading,6);steps.near=now;
     }else if(now-steps.near>1200&&i(47)===1&&i(32)>5050&&left>0&&now-steps.fire>5000){
      if(now-steps.stage>2200){
       move(x-19*Math.sin(a),y+19*Math.cos(a),z+.3,heading,Math.max(6,w.vehicleSpeed(target)*.68));steps.stage=now;
      }else if(now-steps.stage>190&&forward>6&&forward<33){
       key='ControlLeft';steps.fire=now;
      }
     }
    }
   }
   if(steps.fire&&left<3&&i(36)>0)steps.spent=3-left;
   if(phase===1){
    if(tyres.every(Boolean))steps.flat=true;
    if(driver>1&&m.peds.exists(driver)&&!w.pedVehicle(driver)&&m.peds.entity(driver)?.order?.kind==='smartFlee')steps.driverOut=true;
    if(ready&&step===0){
     if(ride===car&&now-steps.exit>2200){w.setVehicleForwardSpeed(ride,0);steps.exit=now;key='KeyF';}
     if(!ride&&gap>4&&now-steps.walk>1500){w.setPedCoordinates(1,x+2,y,z-.4);steps.walk=now;}
    }
   }
   if(ready&&phase===2&&ride===target&&!steps.home&&tyres.every(v=>!v)){
    move(-2033.1,178.6,28.6,90);steps.home=now;
   }
   if(steps.home&&state.lighting.area===1&&step===1)steps.garage=true;
  }
  if(steps.garage&&state.lighting.area===0)steps.back=true;
  const pickup=game.pickups.at(globalInt(1938));
  return {steps,key,active:!!t,control:m.playerControl,pass:game.missionPassedKey,progress:game.stats.get(stats.progress),
   passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money,limit:globalInt(1937),
   revenue:pickup&&{daily:pickup.moneyPerDay,cap:pickup.price,position:pickup.position},
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{steps,stats});
 // MAIN's HJ thread can pay during the assisted drive. Measure STEAL5's
 // ADD_SCORE (PC 1805765) from the garage scene after the chase.
 let cashAtGarage:number|undefined;
 const photos=new Set<string>();
 await expect.poll(async()=>{
  const s=await read();Object.assign(steps,s.steps);
  if(s.active&&steps.garage&&!steps.back)cashAtGarage??=s.money;
  if(s.key)await page.keyboard.press(s.key,{delay:95});
  if(process.env.SWEEP_SCENARIO_DIR)for(const k of ['stage','flat','driverOut','home','garage','back'] as const){
   if(steps[k]&&!photos.has(k)){photos.add(k);await page.screenshot({path:info.outputPath(k+'.png')});}
  }
  return !s.active||s.faults.length>0;
 },{timeout:250000,intervals:[75]}).toBe(true);
 const finish=await read();
 console.log('STEAL5 result',JSON.stringify({initialCash:before.money,cashAtGarage,...finish}));
 expect(cashAtGarage).toBeDefined();
 expect(steps.spent).toBeGreaterThan(0);
 expect(steps).toMatchObject({flat:true,driverOut:true,garage:true,back:true});
 expect(finish).toMatchObject({active:false,control:true,pass:'STEAL_5',progress:before.progress+1,passes:before.passes+1,
  respect:before.respect+5,money:cashAtGarage!+5000,limit:8000,revenue:{daily:8000,cap:8000},faults:[]});
 expect(errors).toEqual([]);
});

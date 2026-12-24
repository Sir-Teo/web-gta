import {expect,type Page,type TestInfo} from '@playwright/test';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
export async function scareDriver(page:Page,info:TestInfo,before:{progress:number;passes:number;respect:number;money:number},accelerate:boolean){
 const h={start:0,open:false,clear:false,exitHealth:0,runway:0,turn:0,turns:0,brake:false,scare:0,returned:0,handoff:false};
 const read=()=>page.evaluate(({h,stats,accelerate})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,game=r.game;
  const active=r.active.some(({thread}:any)=>thread.name==='CASINO1'),now=g.gameTimeMs(),state=g.state();
  const i=(n:number)=>r.missionLocals.getInt32(n*4,true),v=(n:number)=>r.globals.getInt32(n*4,true);
  const phase=i(34),step=i(35),id=i(322),car=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id);
  const ready=active&&m.playerControl&&!state.terrainHold&&state.fadeAlpha===0;
  const driver=car&&w.pedVehicle(1)===id,door=v(2658),gate=game.objects.exists(door)?game.objects.at(door).position.z:0;
  let throttle=false,turn=false,pic='';
  if(active&&phase===-1&&gate>15)h.open=true;
  if(active&&phase===-1&&driver&&step===9){
   if(!h.start){h.start=now;pic='opening';}
   // The scripted drive must take the entire car past the door before the
   // script resets its coordinates and gives control back to the player.
   if(!h.clear&&w.vehiclePosition(id).y<964.5&&gate<15){
    h.clear=true;h.exitHealth=car.health;pic='clear';
   }
  }
  if(ready&&driver&&phase===3){
   const move=(speed:number)=>{
    w.setCarCoordinatesNoOffset(id,1477.4,1600,speed?10.52:10.6);
    w.setVehicleHeading(id,180);w.setVehicleForwardSpeed(id,speed);g.render().yaw=Math.PI;
   };
   // Repeat from the same point on the runway. Only the key presses
   // steer the car while the script measures the handbrake turn.
   if(!h.runway){move(0);h.runway=now;pic='runway';}
   if(now-h.runway>1500&&car.wheelsOnGround>=2&&now-h.turn>(accelerate?5100:2500)){
    move(accelerate?0:24);h.turn=now;h.turns++;
   }
   const age=now-h.turn;
   throttle=accelerate&&h.turns>0&&age<3150;
   turn=h.turns>0&&age>(accelerate?3150:230)&&age<(accelerate?4420:1500);
   if(game.pads.state(0,6)>0&&i(39)===1)h.brake=true;
  }
  if(active&&(phase===3||phase===4))h.scare=Math.max(h.scare,v(7528));
  if(ready&&driver&&phase===4&&v(7529)>=6&&!h.returned){
   const coord=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   w.setCarCoordinatesNoOffset(id,coord(79),coord(80),10.56);
   w.setVehicleHeading(id,0);w.setVehicleForwardSpeed(id,0);g.render().yaw=0;
   h.returned=now;pic='return';
  }
  if(active&&phase===5&&car&&!driver&&i(334)>1&&m.peds.exists(i(334))&&w.pedVehicle(i(334))===id&&!h.handoff){
   h.handoff=true;pic='handoff';
  }
  return {h,active,turn,throttle,pic,phase,step,gate,now,control:m.playerControl,pass:game.missionPassedKey,progress:game.stats.get(stats.progress),
   passes:game.stats.get(stats.passes),respect:game.stats.get(stats.respect),money:game.money,wanted:game.wanted.level,
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },{h,stats,accelerate});
 let braking=false,gas=false;
 try{
  await expect.poll(async()=>{
   const s=await read();Object.assign(h,s.h);
   if(s.throttle!==gas){
    gas=s.throttle;
    if(gas)await page.keyboard.down('KeyW');else await page.keyboard.up('KeyW');
   }
   if(s.turn!==braking){
    braking=s.turn;
    if(braking)await page.keyboard.down('Space');else await page.keyboard.up('Space');
   }
   if(process.env.SWEEP_FENDER_TRACE&&s.turn&&s.h.turns)console.log('TURN',s.now,s.h.turns,s.h.scare);
   if(braking)await page.keyboard.press('KeyA',{delay:95});
   if(s.pic){
    console.log('CASINO1',s.pic,s.now,s.gate,h.scare);
    if(process.env.SWEEP_SCENARIO_DIR)await page.screenshot({path:info.outputPath(s.pic+'.png')});
   }
   return !s.active||s.faults.length>0||(h.start>0&&!h.clear&&s.now-h.start>8000);
  },{timeout:350000,intervals:[75]}).toBe(true);
 }finally{if(gas)await page.keyboard.up('KeyW');if(braking)await page.keyboard.up('Space');}
 const finish=await read();
 console.log('CASINO1 result',JSON.stringify(finish));
 expect(h).toMatchObject({open:true,clear:true,exitHealth:1000,brake:true,handoff:true});
 expect(h.scare).toBeGreaterThanOrEqual(100);
 expect(h.turns).toBeGreaterThan(0);
 expect(h.returned).toBeGreaterThan(h.runway);
 expect(finish).toMatchObject({active:false,control:true,pass:'CASINO1',progress:before.progress+1,passes:before.passes+1,
  respect:before.respect+10,money:before.money+5000,wanted:0,faults:[]});
}

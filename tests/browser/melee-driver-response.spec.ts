import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

test('a tough traffic driver gets out to fight the NPC punching their melee-proof car',async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,400);
 const id=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=g.scanVehicle,t=car.body.translation();
  await g.carEntry().clips.load(car.animGroup);
  return m.peds.create(4,'MALE01',{x:t.x+3,y:-t.z,z:-100});
 });
 await page.waitForFunction(id=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(id);
  return p?.view.hasHitSpheres&&p.alpha>240&&!p.collisionWait;
 },id);
 const result=await page.evaluate(async id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,traffic=g.traffic(),crowd=g.pedestrians();
  const car=g.scanVehicle,ref=g.scanDriver,seat=ref.body,attacker=m.peds.entity(id);
  const handle=m.vehicles.handleFor(car,car.modelId),driver=traffic.scriptDriverInSeat(car);
  w.setVehicleProofs(handle,{bullet:false,melee:true,fire:false,explosion:false,collision:false});
  crowd.meleeRandom=()=>.25;
  const health=car.health,respond=car.onWeaponDamage;
  let queued=false,leaving=false;
  car.onWeaponDamage=function(who:string,melee:any){
   if(who!=='ped'||melee?.source.ped!==attacker||melee.weapon!==0)return respond.call(this,who,melee);
   // R_Tough (3), event 41, neutral attacker. Limit the draw to this decision.
   const decision=traffic.driverDecisionMaker,random=traffic.random;
   traffic.driverDecisionMaker=()=>3;traffic.random=()=>.9;
   try{
    respond.call(this,who,melee);
    queued||=driver.fightWait?.ped===attacker;
   }finally{traffic.driverDecisionMaker=decision;traffic.random=random;}
  };
  w.givePedScriptedTask(id,{kind:'destroyCar',vehicle:handle},0x0672);
  const start=g.gameTimeMs();
  while(g.gameTimeMs()-start<9000){
   await new Promise(requestAnimationFrame);
   leaving||=g.carEntry().isAnimatingDriverExit(car);
   if(ref.body!==seat&&ref.body?.retaliate>0)break;
  }
  car.onWeaponDamage=respond;
  const ped=ref.body;
  return {queued,leaving,health,after:car.health,last:car.lastWeaponDamage,
   exited:car.driverOut&&ped!==seat&&crowd.hasPed(ped)&&ped.lastVehicle===car,
   fightingNPC:ped?.foe===attacker&&ped.retaliate>0,rage:!!ped?.rage,
   faults:g.state().subsystemFaults};
 },id);
 console.log('Melee response',JSON.stringify(result));
 expect(result).toMatchObject({queued:true,leaving:true,health:1000,after:1000,last:-1,
  exited:true,fightingNPC:true,rage:false,faults:[]});
});

import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// FightStrike checks the vehicle scanner independently of the intended victim.
// A bat swung parallel to the Greenwood can hit CJ and the adjacent door together.
for(const beside of [true,false])test(`NPC swinging a bat at CJ ${beside?'hits the adjacent door':'misses a scanned car out of reach'}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  return {car:m.vehicles.create(492,{x:2501,y:-1680,z:-100},0),ped:m.peds.create(4,'MALE01',{x:2497,y:-1680,z:-100})};
 });
 await page.waitForFunction(({car,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(ped),c=m.vehicles.entity(car);
  if(c?.wheelsOnGround!==4||!p?.view.hasHitSpheres||p.collisionWait||p.alpha<240)return false;
  const v=c.body.linvel();
  return Math.hypot(v.x,v.y,v.z)<.1&&g.render().nativeCharacter?.hasHitSpheres;
 },ids);
 await page.evaluate(({car,ped,beside})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,p=m.peds.entity(ped),t=m.vehicles.entity(car).body.translation();
  const x=t.x-(beside?1.42:2.5),z=t.z-.3,y=g.groundAt(x,z,16)+.025;
  g.placePlayer(x,y,z);g.turnPlayer(0);
  world.freezePedPosition(ped,true);
  g.pedestrians().placeScriptedPed(p,{x,y,z:z+.84,groundPending:false});
  p.actor.player.heading=Math.PI;
  world.givePedWeapon(ped,5,1);
 },{...ids,beside});
 await page.waitForFunction(({car,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.peds.entity(ped);
  return g.sim.player.grounded&&p.weapon?.info.type===5&&p.weapon.melee&&p.vehicleScanner?.entities.includes(m.vehicles.entity(car));
 },ids);
 await page.evaluate(({car,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,crowd=g.pedestrians(),sim=g.sim;
  const attacker=m.peds.entity(ped),c=m.vehicles.entity(car),step=crowd.stepBrawl;
  crowd.meleeRandom=()=>.25;
  crowd.meleeControlRandom=()=>.03;
  // Sample both victims in the same strike, before any combo follow-up.
  crowd.stepBrawl=function(p:any,foe:any,dt:number){
   if(p!==attacker)return step.call(this,p,foe,dt);
   const hp=sim.player.health,health=c.health,time=p.fight?.time??0;
   const result=step.call(this,p,foe,dt);
   if(p.fight?.struck){
    g.batContact={time,end:p.fight.time,clip:p.view.reactionName,scanned:p.vehicleScanner.entities.includes(c),
     hurtCJ:sim.player.health<hp&&sim.lastDamageSource?.ped===p,weapon:sim.lastWeaponDamage,
     health,after:c.health,door:c.damageState.doors[2],
     byPed:world.vehicleWasDamagedByPed(car,ped),carWeapon:world.vehicleLastWeaponDamage(car)};
    crowd.stepBrawl=step;
   }
   return result;
  };
  world.givePedScriptedTask(ped,{kind:'killPedOnFoot',target:1,time:-1,flags:0,actionDelay:0,actionChance:0,mustBeOnFoot:true},0x05be);
 },ids);
 const hit=await (await page.waitForFunction(()=>(window as any).__game.batContact,undefined,{timeout:10000})).jsonValue();
 console.log('NPC bat contact',JSON.stringify(hit));
 expect(hit).toMatchObject({clip:'wpn_melee_1',scanned:true,hurtCJ:true,weapon:5,health:1000});
 expect(hit.time).toBeLessThan(11/30);
 expect(hit.end).toBeGreaterThanOrEqual(11/30);
 expect(hit).toMatchObject(beside?{after:991.1326293945312,carWeapon:5,byPed:true,door:2}:{after:1000,carWeapon:-1,byPed:false,door:0});
});

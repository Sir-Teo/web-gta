import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// FightHitPed truncates before victim defence. The second knuckle strike
// distinguishes 9 * 1.5 -> 13 from either rounding up or keeping 13.5.
for(const {name,weapon,move,frame,damage} of [
 {name:'bare fist',weapon:0,move:0,frame:5,damage:7},
 {name:'brass knuckles',weapon:1,move:1,frame:8,damage:13},
 {name:'baseball bat',weapon:5,move:0,frame:11,damage:18},
])for(const player of [true,false])test(`NPC ${name} against armoured ${player?'CJ':'pedestrian'}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold&&g.render().nativeCharacter?.hasHitSpheres;
 });
 const ids=await page.evaluate(player=>{
  const g=(window as any).__game,m=g.missionForProfiling(),at=g.sim.player.position;
  const add=(offset:number)=>m.peds.create(4,'MALE01',{x:at.x+offset,y:-at.z,z:at.y});
  return {attacker:add(2),victim:player?1:add(3)};
 },player);
 await page.waitForFunction(ids=>{
  const m=(window as any).__game.missionForProfiling();
  return Object.values(ids).every(id=>{
   if(id===1)return true;
   const p=m.peds.entity(id);
   return p?.view.hasHitSpheres&&!p.collisionWait&&p.alpha>240;
  });
 },ids);
 if(weapon){
  await page.evaluate(({id,weapon})=>(window as any).__game.missionForProfiling().runtime.world.givePedWeapon(id,weapon,1),{id:ids.attacker,weapon});
  await page.waitForFunction(({id,weapon})=>{
   const ped=(window as any).__game.missionForProfiling().peds.entity(id);
   return ped.weapon?.info.type===weapon&&!!ped.weapon.melee;
  },{id:ids.attacker,weapon});
 }
 const before=await page.evaluate(({ids,move,player})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world,crowd=g.pedestrians();
  const attacker=m.peds.entity(ids.attacker),victim=player?g.sim.player:m.peds.entity(ids.victim);
  const feet={...g.sim.player.position};
  if(!player){
   feet.x+=2;
   world.freezePedPosition(ids.victim,true);
   crowd.placeScriptedPed(victim,{...feet,groundPending:false});
   victim.actor.player.heading=Math.PI;
   victim.defendMult=1.1;
  }else g.turnPlayer(Math.PI);
  victim.armour=1;
  world.freezePedPosition(ids.attacker,true);
  crowd.placeScriptedPed(attacker,{...feet,z:feet.z-.84,groundPending:false});
  attacker.actor.player.heading=0;
  attacker.attackMult=1.3;
  crowd.meleeRandom=()=>move===1?.65:.25;
  crowd.meleeControlRandom=()=>.03;
  const step=crowd.stepBrawl;
  crowd.stepBrawl=function(p:any,foe:any,dt:number){
   if(p!==attacker)return step.call(this,p,foe,dt);
   const time=p.fight?.time??0;
   const result=step.call(this,p,foe,dt);
   if(p.fight?.struck){
    const owner=player?g.sim.lastDamageSource:victim.lastDamagedBy;
    g.firstMeleeImpact={time,end:p.fight.time,move:p.fight.stage,clip:p.view.reactionName,
     health:victim.health,armour:victim.armour,weapon:player?g.sim.lastWeaponDamage:victim.lastWeaponDamage,
     source:owner?.ped===p,faults:g.state().subsystemFaults};
    crowd.stepBrawl=step;
   }
   return result;
  };
  world.givePedScriptedTask(ids.attacker,{kind:'killPedOnFoot',target:ids.victim,time:-1,flags:0,
   actionDelay:0,actionChance:0,mustBeOnFoot:true},0x05be);
  return victim.health;
 },{ids,move,player});
 const result=await page.waitForFunction(()=>(window as any).__game.firstMeleeImpact,undefined,{timeout:10000});
 const hit=await result.jsonValue();
 console.log('First contact',JSON.stringify({name,player,before,hit}));
 expect(hit).toMatchObject({weapon,move,source:true,armour:0,faults:[]});
 expect(hit.time).toBeLessThan(frame/30);
 expect(hit.end).toBeGreaterThanOrEqual(frame/30);
 const scaled=Math.fround(damage*Math.fround(player?.33:1.1));
 expect(hit.health).toBe(Math.fround(before-Math.fround(scaled-1)));
});

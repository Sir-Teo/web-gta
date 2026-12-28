import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// KMB_ATM3 (3067) has multiplier 1 and damage effect 20. Above 150 a single
// hit smashes it. FightHitObj keeps fractional strength through the ×10 step.
for(const {name,weapon,weak=false,disabled=false,miss=false,health,last} of [
 {name:'a fist leaves a weapon record',weapon:0,health:940,last:0},
 {name:'a weak bat hit retains fractional damage',weapon:5,weak:true,health:851.9736938476562,last:5},
 {name:'a bat smashes the ATM',weapon:5,health:0,last:5},
 {name:'07F7 suppresses smash and weapon attribution but not health loss',weapon:5,disabled:true,health:820,last:-1},
 {name:'a bat out of reach misses',weapon:5,miss:true,health:1000,last:-1},
])test('CJ strikes a script ATM: '+name,async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const handle=await page.evaluate(({weapon,weak,disabled,miss})=>{
  const g=(window as any).__game,p=g.sim.player.position,r=g.missionForProfiling().runtime,w=g.weapons();
  const o=r.game.objects.create('KMB_ATM3',{x:p.x,y:-p.z+(miss?2:1.06),z:p.y+.66},{external:false,missionCleanup:false});
  if(disabled)r.start(0,[o.handle],{space:Uint8Array.of(0xf7,7,3,0,0,4,0,0x4e,0)});
  r.game.stats.set(21,weak?0:200);r.game.stats.set(23,weak?0:50);
  r.world.givePedWeapon(1,weapon,1);r.world.setPedCurrentWeapon(1,weapon);
  g.turnPlayer(Math.PI);
  const swing=w.onMeleeSwing,resolve=w.resolveStrike;
  w.onMeleeSwing=function(...args:unknown[]){
   g.atmSwing={start:w.nowMs,health:o.health};
   return swing.apply(this,args);
  };
  w.resolveStrike=function(strike:any){
   const before=o.health,result=resolve.call(this,strike);
   g.atmHit={start:g.atmSwing.health,before,elapsed:w.nowMs-g.atmSwing.start,combo:strike.combo,move:strike.move,
    health:o.health,last:r.world.objectLastWeaponDamage(o.handle),damaged:o.damaged,visible:o.visible,collision:o.usesCollision};
   return result;
  };
  return o.handle;
 },{weapon,weak,disabled,miss});
 await page.waitForFunction(({handle,weapon,disabled})=>{
  const g=(window as any).__game,p=g.sim.player.position,w=g.weapons(),o=g.missionForProfiling().runtime.game.objects.at(handle);
  return w.ready&&w.inventory.selected===weapon&&g.sim.player.grounded&&o.colDamageEffect===(disabled?0:20)
   &&g.rayBetween({...p,y:p.y+.78},{x:p.x,y:p.y+.78,z:p.z-4})?.scriptObject===handle;
 },{handle,weapon,disabled});
 await page.keyboard.press('ControlLeft');
 const hit=await (await page.waitForFunction(()=>(window as any).__game.atmHit)).jsonValue();
 expect(hit.elapsed).toBeCloseTo((weapon===0?5:11)*1000/30,0);
 expect(hit).toMatchObject({start:1000,before:1000,combo:weapon===0?'UNARMED':'BBALLBAT',move:0,
  last,damaged:!miss,visible:health>0,collision:health>0});
 expect(hit.health).toBeCloseTo(health,4);
});

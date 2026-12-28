import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// This 1230 is the actual loose Grove Street box. Bat_1 advances CJ about .48 m
// before frame 11. Standing too close lets his feet knock it loose first.
for(const hit of [true,false])test(`CJ's bat ${hit?'smashes':'misses'} the Grove Street cardboard box`,async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(hit=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=g.weapons();
  g.placePlayer(2492.27,12.6,hit?1655.54:1656.39);
  g.turnPlayer(Math.PI);
  r.game.stats.set(21,200);r.game.stats.set(23,50);
  r.world.givePedWeapon(1,5,1);r.world.setPedCurrentWeapon(1,5);
  const sample=()=>{
   const p=g.sim.player.position,y=p.y+.55;
   const ray=g.rayBetween({x:p.x,y,z:p.z},{x:p.x,y,z:p.z-3});
   const moved=g.movedProps().some((q:any)=>q.key==='cardboardbox:2492.27:-1653.99:12.90');
   const broken=g.smashedProps().filter((q:any)=>q.model==='cardboardbox'&&
    Math.hypot(q.position[0]-2492.27,q.position[1]+1653.99,q.position[2]-12.9)<.02).length;
   return {moved,broken,model:ray?.modelId,distance:ray?.at};
  };
  g.boxSample=sample;
  const resolve=w.resolveStrike;
  w.resolveStrike=function(strike:any){
   const before=sample(),result=resolve.call(this,strike);
   g.boxStrike={before,after:sample(),combo:strike.combo,move:strike.move};
   return result;
  };
 },hit);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return g.sim.player.grounded&&w.ready&&w.inventory.selected===5&&g.boxSample().model===1230;
 });
 await page.keyboard.press('ControlLeft');
 const strike=await (await page.waitForFunction(()=>(window as any).__game.boxStrike)).jsonValue();
 expect(strike).toMatchObject({combo:'BBALLBAT',move:0,before:{model:1230,moved:false,broken:0}});
 // The low bat probe is .7 m forward with a .5 m radius.
 expect(strike.before.distance<1.2).toBe(hit);
 expect(strike.after.broken).toBe(hit?1:0);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.boxSample().model===1230)).toBe(!hit);
});

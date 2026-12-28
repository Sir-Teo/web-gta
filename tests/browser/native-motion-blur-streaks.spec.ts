import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const held of [true,false])test(held?'a thrown grenade trails a motion blur streak':'an uncharged drop produces no horizontal streak',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.keyboard.press('Backquote');
 await page.locator('[data-weapon="16"]').click();
 await page.waitForFunction(()=>(window as any).__game.weapons().ready);
 // PreRender registers the streak only above .03 units per frame in 2D.
 // fireAt alone is a zero-duration tap and drops the grenade at the hand.
 if(held)await page.keyboard.down('ControlLeft');
 else expect(await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.fireAt(p.x,p.y+6,p.z-25);
 })).toBe(true);
 try{
  const release=await page.waitForFunction(()=>{
   const g=(window as any).__game,w=g.weapons(),p=w.projectiles.find((q:any)=>q.weapon===16);
   if(!p||p.fuse>1.85)return;
   return {clip:w.throwing?.clip,force:w.lastThrowForce,speed:Math.hypot(p.velocity.x,p.velocity.z),streaks:g.state().streaks};
  },undefined,{timeout:10000});
  const sample=await release.jsonValue();
  if(!sample)throw new Error('No live grenade after release');
  if(held){
   expect(sample.clip).toBe('weapon_throw');
   expect(sample.force).toBeGreaterThan(.65);
   expect(sample.speed).toBeGreaterThan(1.5);
   expect(sample.streaks).toBeGreaterThan(0);
   await page.screenshot({path:info.outputPath('native-motion-blur-streaks.png')});
  }else{
   expect(sample).toMatchObject({clip:'weapon_throwu',force:0,speed:0,streaks:0});
  }
 }finally{if(held)await page.keyboard.up('ControlLeft');}
 expect(errors).toEqual([]);
});

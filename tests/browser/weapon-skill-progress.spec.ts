import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('silenced pistol training reports the first completed hit interval and keeps raw progress',async({page})=>{
 test.setTimeout(90000);
 const reactions=page.waitForResponse(res=>res.url().endsWith('/data/ar_stats.dat')&&res.ok());
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await page.waitForFunction(()=>(window as any).__game?.missionForProfiling()?.snapshot()?.started);
 await endStoryMission(page);
 await (await reactions).finished();
 await page.evaluate(()=>{
  const g=(window as any).__game,inv=g.weapons().inventory;
  inv.give(23,34);inv.select(23);
  g.missionForProfiling().runtime.game.stats.set(70,0);
 });
 const update=page.locator('.stat-update'),help=page.locator('.help-box');
 await expect(update).toBeHidden({timeout:15000});
 await expect(help).toBeHidden({timeout:15000});
 const train=(hits:number)=>page.evaluate(hits=>{
  const g=(window as any).__game,w=g.weapons(),{stats,help}=g.missionForProfiling().runtime.game;
  for(let i=0;i<hits;i++)w.onHit(w.inventory.selected);
  return {raw:stats.get(70),practice:w.inventory.practice.get(23),stat:help.statId,delta:help.statUpdateValue,max:help.maxStatValue};
 },hits);
 // Android 0x4bf99c–4bf9fc. Switching from the initial pistol category awards
 // five points but resets the counter. Equal to the 20-hit limit still increments.
 expect(await train(1)).toMatchObject({raw:5,practice:5});
 expect(await train(21)).toMatchObject({raw:110,practice:110});
 await expect(update).toBeHidden();
 expect(await train(1)).toEqual({raw:115,practice:115,stat:70,delta:105,max:1000});
 await expect(update).toBeVisible();
 await expect(update.locator('.stat-name')).toHaveText('Silenced Pistol Skill');
 await expect(update.locator('.stat-sign')).toHaveText('+');
 await expect(update.locator('.stat-bar i')).toHaveAttribute('style',/width:\s*11\.5%/);
 // The status readout rounds down to complete 20 × 5 point intervals.
 await page.keyboard.down('Tab');
 const row=page.getByRole('group',{name:'Vital stats'}).getByRole('progressbar',{name:'Weapon skill'});
 await expect(row).toHaveAttribute('aria-valuenow','100');
 await page.keyboard.up('Tab');
 await expect(update).toBeHidden({timeout:10000});
 expect(await train(1)).toMatchObject({raw:120,practice:120});
 await expect(update).toBeHidden();
});

test('shotgun practice follows the pellets that land in a single shot at a parked van',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const blast=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const x=2505,z=1680,y=g.groundAt(x,z,20);
  if(y===null)throw Error('No floor for van');
  const van=await g.fleet().spawnScriptCar(498,{x,y,z},0);
  if(!van)throw Error('Could not create the Boxville');
  r.world.givePedWeapon(1,25,2);r.world.setPedCurrentWeapon(1,25);
  r.game.stats.set(72,0);
  g.turnPlayer(-Math.PI/2);
  // The selected pump shotgun does ten points per pellet. Observe actual damage
  // so peripheral misses in the randomized pattern do not count as practice.
  const start=g.gameFrame();
  while(g.gameFrame()-start<12)await new Promise(requestAnimationFrame);
  // Aim at the broad side of the Boxville's rear cargo sphere, away from the tyre and cab.
  const cargo=van.car.body.collider(0),at=cargo.translation(),before=van.health;
  const fired=g.fireAt(at.x+cargo.radius(),at.y,at.z);
  return {fired,weapon:van.lastWeaponDamage,damage:before-van.health,skill:r.game.stats.get(72)};
 });
 expect(blast).toMatchObject({fired:true,weapon:25});
 const pellets=blast.damage/10;
 expect(Number.isInteger(pellets)).toBe(true);
 expect(pellets).toBeGreaterThan(1);
 expect(pellets).toBeLessThanOrEqual(15);
 expect(blast.skill).toBeCloseTo(.6*pellets,4);
});

import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function start(page:Page){
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded).toBe(true);
 // No armour: Explore's CJ wears some, which would take the hit before his health (AccountForPedArmour).
 await page.evaluate(()=>{const g=(window as any).__game;g.sim.player.armour=0;g.placePlayer(2491,12.6,1668);});
 // The empty car twelve metres behind, facing CJ.
 await page.evaluate(()=>(window as any).__game.placeCar(2491,13.3,1680,0));
 await page.waitForTimeout(800);
 return {state,errors,initialHealth:(await state()).player.health};
}

test('a car above 25 m/s knocks CJ down for 30 health and does not stop dead',async({page})=>{
 test.setTimeout(120000);const {state,errors,initialHealth}=await start(page);
 // Keep this high-speed impact above 25 m/s even as the empty car brakes over twelve metres.
 await page.evaluate(()=>(window as any).__game.launchCar(36));
 await expect.poll(async()=>(await state()).playerCarHits.hurt,{timeout:3000}).toBe(1);
 const s=await state();
 // The contact that hurt him; CJ's look back at the car can be recorded after it.
 expect(s.playerCarHits.hurtBy).toBe('hit');
 // 30 x NATIVE_PLAYER_DAMAGE_MULT (0.33), the player's damage scaling (AccountForPedDamageStats).
 expect(s.player.health).toBeCloseTo(initialHealth-30*0.33,3);expect(s.knockdown).toBeGreaterThan(0);
 // The ped branch counts the car ten times heavier: it keeps most of its speed.
 expect(Math.hypot(s.nativeCar.velocity.x,s.nativeCar.velocity.z)).toBeGreaterThan(15);
 expect(errors).toEqual([]);
});

test('a head-on impact at 12 m/s hurts CJ once on open ground',async({page})=>{
 test.setTimeout(120000);const {errors,initialHealth}=await start(page);
 const hit=await page.evaluate(async()=>{
  const g=(window as any).__game,until=g.gameTimeMs()+3000;
  let s=g.state();
  // Compensate for the empty car braking only until its first contact.
  while(!s.playerCarHits.contacts&&g.gameTimeMs()<until){
   g.launchCar(12);
   await new Promise(requestAnimationFrame);
   s=g.state();
  }
  const checkAgain=g.gameTimeMs()+250;
  while(g.gameTimeMs()<checkAgain)await new Promise(requestAnimationFrame);
  return {...s.playerCarHits,health:s.player.health,knockdown:s.knockdown,later:g.state().playerCarHits.hurt};
 });
 expect(hit.contacts).toBeGreaterThan(0);
 expect(hit.stuck).toBe(false);
 expect(hit).toMatchObject({hurt:1,hurtBy:'hit'});
 expect(hit.health).toBeCloseTo(initialHealth-30*.33,3);
 expect(hit.knockdown).toBeGreaterThan(0);
 expect(hit.later).toBe(1);
 expect(errors).toEqual([]);
});

test('a slow car shoves a standing CJ aside without hurting him',async({page})=>{
 test.setTimeout(120000);const {state,errors,initialHealth}=await start(page);
 const before=(await state()).player.position;
 // An empty car brakes, so it is held at 5 m/s as a driver would.
 // Held until it has reached him and a little after (a slow machine runs the game slower than the wall clock).
 let after=0;for(let i=0;i<400&&after<20;i++){await page.evaluate(()=>(window as any).__game.launchCar(5));await page.waitForTimeout(50);if((await state()).playerCarHits.contacts>0)after++;}
 expect((await state()).playerCarHits.contacts).toBeGreaterThan(0);
 const s=await state();
 expect(s.player.health).toBe(initialHealth);expect(s.playerCarHits.hurt).toBe(0);
 // CJ is moved out of the car's path instead of the car meeting a wall.
 expect(Math.hypot(s.player.position.x-before.x,s.player.position.z-before.z)).toBeGreaterThan(.5);
 // He is shoved clear of the car, not left inside it: the bumper stays in front of him.
 expect(await page.evaluate(()=>{const g=(window as any).__game,c=g.state().nativeCar.position,p=g.state().player.position;return p.z<c.z-2;})).toBe(true);
 expect(errors).toEqual([]);
});

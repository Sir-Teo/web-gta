import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** A new pursuer can arrest a rider already in SimpleFall. The officer
 * who initiates the dismount is covered in bike-arrest.spec.ts. */
test('a cop arriving after CJ leaves the bike busts him while he falls',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});await endStoryMission(page);
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:60000});
 await expect.poll(async()=>(await state()).pedestrians?.ready,{timeout:30000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.spawnVehicle(522));
 await expect.poll(()=>page.evaluate(()=>[...(window as any).__game.fleet().bikes].length),{timeout:30000}).toBeGreaterThan(0);
 await expect.poll(()=>page.evaluate(()=>{const g=(window as any).__game;return g.bikeMount().ready([...g.fleet().bikes][0]);}),{timeout:30000}).toBe(true);
 await page.evaluate(()=>{const g=(window as any).__game,t=[...g.fleet().bikes][0].body.translation();g.placePlayer(t.x+1.5,g.groundAt(t.x+1.5,t.z,t.y+5)+.05,t.z);});
 await expect.poll(async()=>{const s=await state();return !s.terrainHold&&s.player.grounded;},{timeout:30000}).toBe(true);
 await page.waitForTimeout(500);
 await page.keyboard.press('KeyF');
 await expect.poll(()=>page.evaluate(()=>!!(window as any).__game.fleet().occupiedBike),{timeout:90000}).toBe(true);
 await page.waitForTimeout(800);
 await page.evaluate(()=>(window as any).__game.setWantedLevel(1));
 const events=await page.evaluate(async()=>{
  const g=(window as any).__game,bike=[...g.fleet().bikes][0],{x,y,z}=bike.body.translation();
  return [bike.pulledOff(),g.sim.playerSimpleFall,await g.placeCop(x-2,y-.5,z)];
 });
 expect(events).toEqual([true,true,true]);
 expect(await page.evaluate(()=>!!(window as any).__game.fleet().occupiedBike)).toBe(false);
 await expect.poll(async()=>(await state()).wanted.arrested,{timeout:10000}).toBe(true);
 expect(errors).toEqual([]);
});

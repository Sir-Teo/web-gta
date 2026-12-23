import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
/** CVehicle::ProcessControlInputs holds the player's car on its brakes while a script has his controls. The brake used to
 * be put on through the pad, where one held at a standstill is the reverse gear: the car backed away for as long as the
 * scene lasted, and CASINO5's closing scene waited for a man it had pushed off his mark. */
test('a car stands still while a script has the player’s controls',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.sim.player.position;return g.missionForProfiling().vehicles.create(416,{x:p.x+5,y:-p.z,z:-100},0);});
 await page.waitForFunction(car=>(window as any).__game.missionForProfiling().vehicles.entity(car)?.wheelsOnGround===4,car,{timeout:30000});
 await page.evaluate(car=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,car),car);
 const read=()=>page.evaluate(car=>{
  const g=(window as any).__game,c=g.missionForProfiling().vehicles.entity(car),{x,z}=c.body.translation(),v=c.body.linvel();
  return {time:g.gameTimeMs(),x,z,gas:c.gasPedal,occupied:c.occupied,disabled:c.controlsDisabled,speed:Math.hypot(v.x,v.y,v.z)};
 },car);
 await expect.poll(async()=>(await read()).occupied).toBe(true);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,false));
 await expect.poll(async()=>{const s=await read();return s.disabled&&s.speed<.3;},{timeout:15000}).toBe(true);
 await page.waitForTimeout(500);
 const before=await read();
 await expect.poll(async()=>(await read()).time,{timeout:30000}).toBeGreaterThan(before.time+3000);
 const after=await read();
 expect(after.disabled).toBe(true);expect(after.gas).toBe(0);
 expect(Math.hypot(after.x-before.x,after.z-before.z)).toBeLessThan(.15);
 expect(errors).toEqual([]);
});

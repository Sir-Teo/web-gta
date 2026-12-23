import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet,stopDrawing} from './freeRoam';

// Grove Street's south kerb has four rubbish bags on its edge. OBJECT.DAT gives them no uproot limit: anyone who walks
// into one knocks it loose (CPhysical::ApplyCollision's ped branch).
const BAGS={x:2488.8,y:-1684.75};

test('a passenger reaches the back door of a car stopped against rubbish bags',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(420,{x:2490,y:-1683,z:-100},11));
 await page.waitForFunction(car=>(window as any).__game.missionForProfiling().vehicles.entity(car)?.wheelsOnGround===4,car,{timeout:30000});
 await stopDrawing(page);
 // From the far side of the car, the road ahead of it, and the pavement behind the bags.
 for(const from of [{x:2493.5,y:-1683},{x:2490,y:-1679.5},{x:2490,y:-1686.5},{x:2493.2,y:-1684.3}]){
  const ped=await page.evaluate(from=>(window as any).__game.missionForProfiling().peds.create(4,'bmyst',{...from,z:-100},0),from);
  await page.waitForFunction(ped=>!!(window as any).__game.missionForProfiling().peds.entity(ped),ped,{timeout:30000});
  await page.evaluate(({ped,car})=>(window as any).__game.missionForProfiling().runtime.world
   .givePedScriptedTask(ped,{kind:'enterCarAsPassenger',vehicle:car,time:-1,seat:1},0x05ca),{ped,car});
  await expect.poll(()=>page.evaluate(ped=>(window as any).__game.missionForProfiling().peds.rideOf(ped)?.vehicle,ped),{timeout:25000,message:`from ${from.x}, ${from.y}`}).toBe(car);
  await page.evaluate(ped=>(window as any).__game.missionForProfiling().peds.delete(ped),ped);
 }
 expect(errors).toEqual([]);
});

test('CJ steps up a kerb with a loose bag on its edge',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(({x})=>{const g=(window as any).__game;g.placePlayer(x,g.groundAt(x,1682,16)+.02,1682);g.turnPlayer(0);},BAGS);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.keyboard.down('KeyW');
 await expect.poll(()=>page.evaluate(()=>-(window as any).__game.sim.player.position.z),{timeout:20000}).toBeLessThan(BAGS.y-1);
 await page.keyboard.up('KeyW');
 expect(errors).toEqual([]);
});

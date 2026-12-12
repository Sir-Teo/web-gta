import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({viewport:{width:800,height:500}});
test('riding a generated bike frees its parking space and arms the return delay',async({page},info)=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 // Use an actual parked bike from the opening script, without forcing a model or a parking spot.
 await page.waitForFunction(()=>{
  const g=(window as any).__game,f=g.fleet();
  return [...f.bikes].some(b=>f.generatedOther.has(b)&&g.bikeMount().ready(b));
 },undefined,{timeout:30000});
 const {before,id,handle}=await page.evaluate(()=>{
  const g=(window as any).__game,f=g.fleet(),bike=[...f.bikes].find(b=>f.generatedOther.has(b)&&g.bikeMount().ready(b));
  const id=f.generatedOther.get(bike);
  const t=bike.body.translation();
  g.placePlayer(t.x+1.5,g.groundAt(t.x+1.5,t.z,t.y+5)+.05,t.z);
  g.turnPlayer(-Math.PI/2);
  return {id,before:f.generatorState.get(id)?.nextGen,handle:bike.body.handle};
 });
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 expect(before).toBeGreaterThan(0);
 await page.keyboard.press('KeyF');
 await page.waitForFunction(handle=>(window as any).__game.fleet().occupiedBike?.body.handle===handle,handle,{timeout:20000});
 const position=()=>page.evaluate(()=>{
  const bike=(window as any).__game.fleet().occupiedBike;
  return {handle:bike.body.handle,...bike.body.translation()};
 });
 const start=await position();
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>{
   const at=await position();
   return at.handle===handle&&Math.hypot(at.x-start.x,at.z-start.z)>1;
  },{timeout:10000}).toBe(true);
 }finally{await page.keyboard.up('KeyW');}
 await page.screenshot({path:info.outputPath('mounted.png')});
 await expect.poll(()=>page.evaluate(id=>{
  const f=(window as any).__game.fleet();
  return {linked:f.generatedOther.has(f.occupiedBike),...f.generatorState.get(id)};
 },id)).toEqual({linked:false,waitFar:true,nextGen:before+60000});
});

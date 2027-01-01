import {test,expect} from '@playwright/test';
import {stagePassengers} from './trafficPassengers';

test('traffic opens occupied windows, closes every pane in rain and reopens just the occupied pair',async({page})=>{
 test.setTimeout(120000);
 await stagePassengers(page,1);
 const sample=async(rain:number)=>page.evaluate(async rain=>{
  const g=(window as any).__game,car=g.passengerCar;
  g.missionForProfiling().runtime.game.forceWeatherNow(rain?16:1);
  g.weather().rain=rain;
  const frame=g.gameFrame();
  while(g.gameFrame()<frame+4)await new Promise(requestAnimationFrame);
  return ['lf','rf','lr','rr'].map(side=>{
   const materials:any[]=[];
   car.car.root.getObjectByName('door_'+side+'_dummy')?.traverse((node:any)=>{
    if(node.isMesh)materials.push(...[node.material].flat());
   });
   if(!materials.some(m=>m.visible))throw Error('Missing door '+side);
   return materials.some(m=>!m.visible);
  });
 },rain);
 const dry=[true,true,false,false];
 expect(await sample(0)).toEqual(dry);
 expect(await sample(.75)).toEqual([false,false,false,false]);
 expect(await sample(0)).toEqual(dry);
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});

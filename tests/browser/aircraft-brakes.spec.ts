import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('Shamal rolls on its extended gear and can brake to a stop on the runway',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.keyboard.press('KeyM');
 await page.getByLabel('Aircraft',{exact:true}).selectOption('519');
 await page.getByRole('button',{name:'Fly from Verdant Meadows',exact:true}).click();
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,a=g.fleet()?.occupiedPlane;
  return a&&{ground:a.grounded,gearUp:a.gearUp,speed:a.airspeed,health:a.health,height:a.altitude,x:a.body.translation().x};
 });
 await expect.poll(sample,{timeout:30000}).toMatchObject({gearUp:false,health:1000});
 await page.keyboard.down('KeyW');
 try{await expect.poll(async()=>(await sample()).speed,{timeout:15000}).toBeGreaterThan(16);}
 finally{await page.keyboard.up('KeyW');}
 const moving=await sample();
 await page.keyboard.down('Space');
 try{await expect.poll(async()=>(await sample()).speed,{timeout:6000}).toBeLessThan(1);}
 finally{await page.keyboard.up('Space');}
 const stopped=await sample();
 expect(stopped).toMatchObject({ground:true,gearUp:false,health:1000});
 expect(Math.abs(stopped.x-moving.x)).toBeLessThan(60);
});

import {test,expect} from '@playwright/test';
import {play,state,visitCourt} from './basketball';

test('the Grove Street basketball court offers a new game after resuming from a pickup',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await visitCourt(page);
 const entry=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null'));
 expect(entry).toMatchObject({quick:{script:'BBALL',kind:2,silent:true},savedLocation:{campaign:{version:1}}});
 console.log('BBALL picked up',JSON.stringify(await state(page)));
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g?.missionForProfiling()?.runtime;
  return r?.globals.getInt32(7612,true)===1&&g.sim.player.grounded&&!g.state().terrainHold&&g.state().fadeAlpha===0;
 },undefined,{timeout:60000});
 const resumed=await state(page);
 console.log('BBALL resumed',JSON.stringify(resumed));
 expect(resumed).toMatchObject({mini:false,control:true,money:entry.money,faults:[]});
 expect(Math.hypot(resumed!.position.x-entry.savedLocation.x,resumed!.position.y-entry.savedLocation.y)).toBeLessThan(.5);
 // The original spawn point is now visible. Walk far enough to put it
 // behind the camera, then return to the newly dropped ball.
 await page.keyboard.down('KeyW');
 try{await expect.poll(()=>state(page),{timeout:10000,intervals:[50]}).toMatchObject({phase:1,model:'BBALL_COL',balls:1});}
 finally{await page.keyboard.up('KeyW');}
 await play(page);
 console.log('BBALL replayed',JSON.stringify(await state(page)));
 await page.keyboard.down('KeyW');
 // BBALL +18560 chooses the running dribble for a full stick.
 try{await expect.poll(async()=>(await state(page))?.action).toBe(2);}
 finally{await page.keyboard.up('KeyW');}
 expect(errors).toEqual([]);
});

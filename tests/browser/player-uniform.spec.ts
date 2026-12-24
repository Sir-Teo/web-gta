import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {inspectOutfit} from './inspectOutfit';

test('a dealer can change to valet and restore the original clothes on the same skeleton',async({page},info)=>{
 test.setTimeout(95000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const read=()=>inspectOutfit(page),base=await read();
 const change=(name:'croupier'|'valet'|'restore')=>page.evaluate(name=>{
  const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
  if(name==='croupier')game.clothes.storeState();
  if(name==='restore')game.clothes.restoreState();
  else game.clothes.setTextureAndModel(name,'valet',17);
  world.buildPlayerModel(0);
 },name);
 await change('croupier');
 await expect.poll(async()=>(await read())[0].texture).toBe('special');
 const dealer=await read();
 expect(dealer.map(p=>p.skeleton)).toEqual(base.map(p=>p.skeleton));
 expect(dealer.map(p=>p.vertices)).toEqual([576,581,258,294,182]);
 expect(dealer[1]).toEqual(base[1]);
 expect(dealer[2].texture).toBe('torso');
 expect(dealer[2].image).not.toBe(dealer[0].image);
 await page.screenshot({path:info.outputPath('dealer.png')});
 await change('valet');
 await expect.poll(async()=>(await read())[0].image).not.toBe(dealer[0].image);
 expect((await read()).slice(1)).toEqual(dealer.slice(1));
 await change('restore');
 await expect.poll(read).toEqual(base);
 expect(errors).toEqual([]);
});

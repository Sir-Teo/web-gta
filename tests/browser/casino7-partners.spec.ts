import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside} from './countryside';
import {casino,visitFourDragons} from './fourDragons';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('The Meat Business opens the Four Dragons signing and Caligula’s call 48',async({page},info)=>{
 const slot=process.env.SWEEP_FISH_FROM;
 test.skip(!slot,'Supply the ranch save after The Meat Business');
 test.setTimeout(300000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 const before=await loadCountryside(page,slot!);
 expect(before.pass).toBe('CASINO6');
 await visitFourDragons(page,87,'The Meat Business save. Assisted travel to the casino and contact. Full signing scene.');
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.game.cutscene.running&&r.game.currentArea===11;
 },undefined,{timeout:30000});
 await expect.poll(()=>campaign(page),{timeout:120000,intervals:[500]}).toMatchObject({pass:'CASINO7',control:true,busy:false});
 await finishScenario(page);
 const reward={pass:'CASINO7',passes:before.passes+1,progress:before.progress+1,respect:before.respect,cash:before.cash};
 expect(await campaign(page)).toMatchObject(reward);
 expect(await casino(page)).toMatchObject({stage:7,marker:0,threads:[1,1]});
 const answer=page.getByRole('button',{name:'Action',exact:true});
 await expect.poll(()=>casino(page),{timeout:65000}).toMatchObject({call:48,busy:true,answered:0});
 await answer.tap({timeout:8000});
 await expect.poll(()=>casino(page),{timeout:85000}).toMatchObject({marker:25,busy:false});
 await checkpoint(page,info,'fish',(await casino(page)).ranch);
 expect(await campaign(page)).toMatchObject(reward);
 expect(await casino(page)).toMatchObject({stage:7,marker:25,threads:[1,1]});
 expect(await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return [r.game.stats.get(306),r.globals.getInt32(5524,true)];
 })).toEqual([1,1]);
 expect(errors).toEqual([]);
});

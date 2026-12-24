import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {scareDriver} from './scareDriver';
import {casino,visitFourDragons} from './fourDragons';
import {campaign,checkpoint,loadCountryside} from './countryside';
import {play} from './angelPine';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

test('the Las Venturas call can be interrupted, answered and saved after N.O.E.',async({page},info)=>{
 const slot=process.env.SWEEP_VENTURAS_FROM;
 test.skip(!slot,'Supply the N.O.E. save before the casino call');
 test.setTimeout(210000);
 const before=await loadCountryside(page,slot!);
 const pending={done:0,threads:[0,0],saves:17,busy:false};
 const state=()=>casino(page);
 console.log('Before',JSON.stringify(await state()));
 expect(await state()).toMatchObject(pending);
 for(let attempt=0;attempt<2;attempt++){
  const answer=page.getByRole('button',{name:'Action',exact:true});
  await expect(answer).toBeVisible({timeout:55000});
  console.log('Ring',JSON.stringify(await state()));
  expect(await state()).toMatchObject({call:35,busy:true,answered:0});
  await answer.tap();
  await expect.poll(state,{timeout:20000}).toMatchObject({call:35,answered:1,busy:true,line:1});
  if(attempt===0){
   await page.reload();await play(page);
   expect(await state()).toMatchObject(pending);
  }
 }
 const ready={done:1,threads:[1,1],stat:1,marker:44,disc:35,saves:18,busy:false,garage:true};
 await expect.poll(state,{timeout:65000}).toMatchObject(ready);
 const after=await state();
 console.log('Unlocked',JSON.stringify(after));
 await checkpoint(page,info,'casino',after.ranch);
 expect(await state()).toMatchObject(ready);
 expect(await campaign(page)).toMatchObject({passes:before.passes,progress:before.progress,pass:before.pass,cash:before.cash});
});

test('the Green Goo save opens Fender Ketchup inside the Four Dragons',async({page},info)=>{
 const slot=process.env.SWEEP_DRAGONS_FROM;
 test.skip(!slot,'Supply the Green Goo save after the casino phone call');
 test.setTimeout(420000);
 const before=await loadCountryside(page,slot!);
 expect(before.pass).toBe('DESER10');
 await visitFourDragons(page,84,'Green Goo reload. Assisted travel to the casino and contact, reset position for each runway turn and assisted return. Keyboard acceleration, steering and handbrake.');
 await scareDriver(page,info,{progress:before.progress,passes:before.passes,respect:before.respect,money:before.cash},true);
 await finishScenario(page);
 const ranch=(await casino(page)).ranch;
 await checkpoint(page,info,'fender',ranch);
 expect(await campaign(page)).toMatchObject({pass:'CASINO1',progress:before.progress+1,passes:before.passes+1,respect:before.respect+10,cash:before.cash+5000});
 expect(await casino(page)).toMatchObject({marker:44,stage:1,done:1,threads:[1,1]});
});

test('the permanent casino door and poster survive a ranch save and reload',async({page},info)=>{
 const slot=process.env.SWEEP_DRAGONS_FROM;
 test.skip(!slot,'Supply the Green Goo save after the casino phone call');
 test.setTimeout(120000);
 await loadCountryside(page,slot!);
 const props=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return [10632,10636,10664].map(at=>{
   const h=r.globals.getInt32(at,true),pool=r.game.objects;
   if(!pool.exists(h))return null;
   const {model,position}=pool.at(h);
   return {h,model,position};
  });
 });
 const before=await props();
 console.log('Restored props',JSON.stringify(before));
 expect(before).toMatchObject([{model:'TRDCSGRGDOOR_LVS',position:{z:11.437999725341797}},{model:'MD_POSTER'},null]);
 await checkpoint(page,info,'props',(await casino(page)).ranch);
 expect(await props()).toEqual(before);
});

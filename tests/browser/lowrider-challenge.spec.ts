import {test,expect} from '@playwright/test';
import {playLowriderContest} from './lowriderContest';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const win of [false,true])
test(win?'the Unity Station challenge pays the adjusted stake twice':'the Unity Station contact opens the repeatable wager and forfeiting ends it',async({page,browserName},info)=>{
 test.skip(win&&process.env.LOWRIDER_FULL!=='1','Set LOWRIDER_FULL=1 for a complete second contest.');
 test.setTimeout(win?280000:120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,c=r.namedThread('LOWRCON'),t=r.namedThread('LOWR');
  return {contact:c?.locals.getInt32(4,true),step:t?.locals.getInt32(35*4,true),wager:t?.locals.getInt32(273*4,true),
   brief:r.game.messages.briefs[0]?.key,rejected:t?.locals.getInt32(62*4,true),
   help:r.game.help.message,active:!!t,cash:r.game.money,control:m.playerControl,
   playing:!!r.namedThread('LOWGAME'),busy:r.globals.getInt32(1636,true),unlocked:r.globals.getInt32(780,true),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 // Stage the post-SWEET6 unlock and cash. MAIN starts stream 22 near the
 // taco stand. The contact's Yes branch launches mission 9.
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.money=501;r.globals.setInt32(780,1,true);
  r.world.setPedCoordinates(1,1813.37,-1929.92,12.549);
 });
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await expect.poll(read,{timeout:30000}).toMatchObject({contact:4,help:'TALK_1',cash:501,faults:[]});
 await page.screenshot({path:info.outputPath('contact.png')});
 await button('Yes').tap({timeout:3000});
 await expect.poll(read,{timeout:35000}).toMatchObject({active:true,control:true,faults:[]});
 // Stage the drive into the marker. LOWR tests the handling flags
 // and hydraulics. Only a Savanna gets the attached passenger at 441142.
 const controls=page.locator('.touch-controls');
 async function enter(model:number,hydraulics:boolean){
  const car=await page.evaluate(model=>(window as any).__game.missionForProfiling().vehicles.create(model,{x:1793.068,y:-1904.254,z:12.399},171.67),model);
  await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.car.body.isEnabled(),car);
  const equipment=await page.evaluate(({car,hydraulics})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setVehicleHydraulics(car,hydraulics);w.warpPedIntoCar(1,car);
   return {hydraulics:w.vehicleHasHydraulics(car),lowrider:w.isCarLowRider(car)};
  },{car,hydraulics});
  expect(equipment).toEqual({hydraulics,lowrider:model!==400});
  await expect(controls).toHaveAttribute('data-mode','vehicle',{timeout:20000});
  const steering=page.locator('.touch-steering-choice [data-steering=stick]');
  if(await steering.isVisible())await steering.tap();
  return car;
 }
 async function refused(car:number,cash:number,label:string){
  const brief=cash<50?'LOW_38':'LOW_36';
  await expect.poll(read,{timeout:15000}).toMatchObject({rejected:1,brief,cash,control:true,faults:[]});
  await expect(button('Place bet')).toBeHidden();
  await expect(page.locator('.status .cash')).toHaveText('$'+cash);
  await page.screenshot({path:info.outputPath(label+'.png')});
  // Leave the marker so LOWR resets its one-shot rejection latch.
  await page.evaluate(({car,label})=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.setCarCoordinatesNoOffset(car,label==='wrong-car'?1780:1803,-1904.254,13.5);
  },{car,label});
  await expect.poll(read).toMatchObject({rejected:0,control:true,cash});
 }
 if(win)await enter(567,true);
 else{
  await refused(await enter(400,true),501,'wrong-car');
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.warpPedFromCarToCoord(1,1784,-1904,13.5));
  const car=await enter(536,false);
  await refused(car,501,'no-hydraulics');
  const returnToMarker=(cash:number)=>page.evaluate(({car,cash})=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   r.game.money=cash;r.world.setVehicleHydraulics(car,true);
   r.world.setCarCoordinatesNoOffset(car,1793.068,-1904.254,13.5);
  },{car,cash});
  await returnToMarker(49);
  await refused(car,49,'short-cash');
  await returnToMarker(501);
 }
 await expect.poll(read,{timeout:35000}).toMatchObject({help:'LOW_37',step:6,wager:50,cash:451,control:false,faults:[]});
 await expect(controls).toHaveAttribute('data-activity','wager');
 await button('Increase wager').tap({timeout:5000});
 await expect.poll(read).toMatchObject({cash:450,wager:51});
 await expect(page.locator('.status .cash')).toHaveText('$450');
 await page.screenshot({path:info.outputPath('wager.png')});
 if(win){
  await button('Place bet').tap();
  await expect.poll(read,{timeout:45000}).toMatchObject({playing:true,cash:450});
  const contest=await playLowriderContest(page,browserName,info,'LOWR');
  expect(contest).toMatchObject({driving:true,attached:true,faults:[]});
  expect(contest.playerScore).toBeGreaterThan(contest.opponentScore);
 }else await button('Forfeit wager').tap();
 const cash=win?552:450;
 await expect.poll(read,{timeout:30000}).toMatchObject({active:false,playing:false,busy:0,control:true,cash,unlocked:1,faults:[]});
 await expect(page.locator('.status .cash')).toHaveText('$'+cash);
 await expect(controls).not.toHaveAttribute('data-activity','wager');
 await expect(button('Forfeit wager')).toBeHidden();
 await expect(page.locator('.help-box')).not.toContainText('Forfeit loses your wager');
 expect((await read()).help).not.toBe('LOW_37');
 await page.screenshot({path:info.outputPath('result.png')});
 console.log('end',JSON.stringify(await read()));
 expect(errors).toEqual([]);
});

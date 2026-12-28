import {expect,test} from '@playwright/test';
import {games,stageCasinoTable} from './casinoTable';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const blackjackTable=games.find(game=>game.name==='blackjack')!;
const rounds=[...games.map(game=>({game,choice:game.name==='blackjack'?'Hit':'Spin'})),
 {game:blackjackTable,choice:'Double'},{game:blackjackTable,choice:'Split'}];
for(const {game,choice} of rounds)test(`touch ${game.name} plays ${choice} and refunds the next uncommitted bet on exit`,async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await stageCasinoTable(page,game,true);
 const controls=page.locator('.touch-controls');
 const button=(name:string)=>controls.getByRole('button',{name,exact:true});
 const tap=(name:string)=>button(name).tap({timeout:15000});
 const cash=()=>page.evaluate(()=>(window as any).__game.sim.money);
 const blackjack=game.name==='blackjack',initial=blackjack?4999:5000,step=blackjack?1:2;
 await controls.locator('.enter').tap();
 await expect(button('Increase wager')).toBeVisible({timeout:10000});
 await expect(button('Jump')).toBeHidden();
 await expect(button('Exit')).toBeVisible();
 await expect.poll(cash).toBe(initial);
 if(!blackjack){
  // WOF stores its chosen segment in global 37336. ROULETE moves the chip
  // horizontally by changing the float at 13996.
  const selection=()=>page.evaluate(wheel=>{
   const b=(window as any).__game.missionForProfiling().runtime.scriptSpace;
   const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
   return wheel?view.getInt32(37336,true):view.getFloat32(13996,true);
  },game.name==='wheel');
  const before=await selection();
  for(const direction of ['Up','Down','Left','Right'])await expect(button(direction)).toHaveCount(1);
  await tap('Right');
  await expect.poll(selection).not.toBe(before);
 }
 await tap('Increase wager');
 await expect.poll(cash).toBe(initial-step);
 await tap('Decrease wager');
 await expect.poll(cash).toBe(initial);
 if(!blackjack){
  for(const viewport of [{width:568,height:320},{width:844,height:390}]){
   await page.setViewportSize(viewport);
   const help=page.locator('.help-box');
   await expect(help).toBeVisible();
   await expect.poll(()=>help.evaluate(e=>e.getBoundingClientRect().right/innerWidth)).toBeLessThan(.3);
   // Let the game repaint the resized canvas before capturing the table.
   await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   await page.screenshot({path:info.outputPath(game.name+'-'+viewport.width+'-wager.png')});
  }
 }else await page.screenshot({path:info.outputPath(game.name+'-wager.png')});
 if(blackjack){
  // A pair of fives hits or doubles to 19 against 17. Split creates two
  // losing hands (14 and 13), each needing its own Stand.
  await page.evaluate(()=>{
   const cards=(window as any).__game.missionForProfiling().runtime.game.cards;
   cards.stack.set([5,10,5,7,9,8],cards.position);
  });
  await tap('Deal');
  await expect(button('Split')).toBeVisible({timeout:15000});
  await expect(button('Double')).toBeVisible();
  await expect(button('Exit')).toBeHidden();
  await tap(choice);
  if(choice==='Hit'){
   await page.waitForFunction(()=>{
    const game=(window as any).__game.missionForProfiling().runtime.game;
    return game.help.message==='BJ_H5'&&game.introText.lines.slice(0,game.introText.count).some((line:any)=>line.key==='BJ_0'&&line.number1===19);
   });
   await expect(button('Double')).toBeHidden();
   await expect(button('Split')).toBeHidden();
   await tap('Stand');
  }else{
   // BLACKJ records PLAYER_HAS_SPLIT at 36664 and PLAYER_HAS_DOUBLED1 at 36672.
   await page.waitForFunction(flag=>{
    const g=(window as any).__game,b=g.missionForProfiling().runtime.scriptSpace;
    return g.sim.money===4998&&new DataView(b.buffer,b.byteOffset,b.byteLength).getInt32(flag,true)===1;
   },choice==='Split'?36664:36672);
   if(choice==='Split'){
    await expect(button('Split')).toBeHidden();
    await tap('Stand');
    // Both hands now have two cards. Wait for the script to register the
    // first Stand and release its button latch before standing again.
    await page.waitForFunction(()=>{
     const r=(window as any).__game.missionForProfiling().runtime,b=r.scriptSpace;
     const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
     return v.getInt32(36680,true)===1&&v.getInt32(36716,true)===14&&v.getInt32(36724,true)===13&&
      r.game.miniGameOwner.locals.getInt32(23*4,true)===0;
    });
    await tap('Stand');
   }
  }
 }else{
  await tap('Increase wager');
  await expect.poll(cash).toBe(initial-step);
  await tap('Spin');
  await expect(button('Exit')).toBeHidden();
 }
 await expect(button('Continue')).toBeVisible({timeout:45000});
 if(blackjack){
  // Widget 90 must work during the result, before the timer changes
  // local 3 from 1 to 3. A late button would otherwise pass this round.
  await expect(page.locator('.help-box')).toHaveText('Tap Continue.');
  expect(await page.evaluate(()=>{
   const {locals}=(window as any).__game.missionForProfiling().runtime.game.miniGameOwner;
   return [locals.getInt32(2*4,true),locals.getInt32(3*4,true)];
  })).toEqual([6,1]);
 }
 // Keep random spins. WOF+8290 and ROULETE+5191 credit these amounts.
 // Their stats use different conventions for net and gross winnings.
 const payout=blackjack?2:await page.evaluate(wheel=>{
  const b=(window as any).__game.missionForProfiling().runtime.scriptSpace;
  return new DataView(b.buffer,b.byteOffset,b.byteLength).getInt32(wheel?37352:34200,true);
 },game.name==='wheel');
 const settled=choice==='Double'?5002:choice==='Split'?4998:5000-step+payout;
 // Inspect the first rendered frame after roulette clears the result.
 // An ordinary locator wait would miss a stale Continue lasting one tick.
 if(game.name==='roulette')await button('Continue').evaluate(button=>{
  const g=(window as any).__game,b=g.missionForProfiling().runtime.scriptSpace;
  const globals=new DataView(b.buffer,b.byteOffset,b.byteLength);
  function inspect(){
   if(globals.getInt32(14020,true)!==0){requestAnimationFrame(inspect);return;}
   g.firstWagerFrame={stillVisible:button.getClientRects().length>0,help:document.querySelector('.help-box')?.textContent};
  }
  requestAnimationFrame(inspect);
 });
 await tap('Continue');
 await expect(button('Exit')).toBeVisible({timeout:10000});
 if(game.name==='roulette')await expect.poll(()=>page.evaluate(()=>(window as any).__game.firstWagerFrame))
  .toEqual({stillVisible:false,help:'Choose a spot with the arrows.'});
 if(blackjack)await expect(page.locator('.help-box')).toHaveText('Adjust your bet, then tap Deal.');
 if(!blackjack)await tap('Increase wager');
 await expect.poll(cash).toBe(settled-step);
 await tap('Exit');
 await expect.poll(cash).toBe(settled);
 await expect(button('Jump')).toBeVisible();
 await expect(button('Right')).toBeHidden();
 await expect(button('Exit')).toBeHidden();
 expect(await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return [m.runtime.game.miniGameInProgress,m.playerControl,m.snapshot().gaveUp,g.state().subsystemFaults];
 })).toEqual([false,true,[],[]]);
 expect(errors).toEqual([]);
});

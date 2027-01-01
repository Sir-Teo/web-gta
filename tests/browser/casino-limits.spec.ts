import {expect,test} from '@playwright/test';
import {games,stageCasinoTable} from './casinoTable';
import {hudPointer} from './hudPointer';

test.use({hasTouch:true,isMobile:true,viewport:{width:568,height:320}});
for(const table of games)test('touch '+table.name+' at the million-dollar limit',async({page,browserName},info)=>{
 test.setTimeout(240000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const limit=1_000_000,money=3*limit;
 const blackjack=table.name==='blackjack',wheel=table.name==='wheel';
 // The roulette local is the chip value. +744 sets its table limit at 50 chips.
 const game={...table,stake:blackjack||wheel?limit:limit/50};
 await stageCasinoTable(page,game,true,false,{money,skill:1000});
 const controls=page.locator('.touch-controls');
 const button=(name:string)=>controls.getByRole('button',{name,exact:true});
 const tap=(name:string)=>button(name).tap({timeout:10000});
 const read=()=>page.evaluate(offset=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {money:g.sim.money,wager:r.globals.getInt32(offset,true),total:r.game.stats.get(35),
   control:m.playerControl,mini:r.game.miniGameInProgress,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },blackjack?36768:wheel?37332:34204);
 await controls.locator('.enter').tap();
 const increase=button('Increase wager');
 await expect(increase).toBeVisible({timeout:15000});
 const first=blackjack?10000:0;
 expect(await read()).toMatchObject({money:money-first,wager:first,mini:true,faults:[]});
 const b=(await increase.boundingBox())!,pointer=await hudPointer(page,browserName);
 try{
  await pointer.down(b.x+b.width/2,b.y+b.height/2);
  try{
   await expect.poll(read,{timeout:120000,intervals:[500,1000]}).toMatchObject({money:money-limit,wager:limit});
  }finally{await pointer.up();}
 }finally{await pointer.detach();}
 await tap('Increase wager');
 await page.screenshot({path:info.outputPath('limit.png')});
 expect(await read()).toMatchObject({money:money-limit,wager:limit,total:0});
 if(blackjack){
  // Stand on 19 against 17 so we know the hand pays even money.
  await page.evaluate(()=>{
   const cards=(window as any).__game.missionForProfiling().runtime.game.cards;
   cards.stack.set([9,10,10,7],cards.position);
  });
  await tap('Deal');
  await tap('Stand');
 }else await tap('Spin');
 await expect(button('Continue')).toBeVisible({timeout:45000});
 const payout=blackjack?2*limit:await page.evaluate(offset=>
  (window as any).__game.missionForProfiling().runtime.globals.getInt32(offset,true),wheel?37352:34200);
 expect(await read()).toMatchObject({total:limit,faults:[]});
 await page.screenshot({path:info.outputPath('result.png')});
 await tap('Continue');
 await tap('Exit');
 await expect.poll(read,{timeout:15000}).toMatchObject({money:money-limit+payout,total:limit,control:true,mini:false,faults:[]});
 expect(errors).toEqual([]);
});

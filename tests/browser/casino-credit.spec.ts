import {expect,test} from '@playwright/test';
import {games,stageCasinoTable} from './casinoTable';
import {hudPointer} from './hudPointer';
import {checkPauseWrites,watchPauseWrites} from './slot-pause';

test.use({hasTouch:true,isMobile:true,viewport:{width:568,height:320}});
test('blackjack debt and earned credit survive Resume and the next hand can repay the balance',async({page,browserName},info)=>{
 test.setTimeout(180000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 // BLACKJ +33768 computes credit on each wager. The dealer retains its
 // original table limit when a hand crosses a gambling skill threshold.
 const game=games.find(g=>g.script==='BLACKJ')!;
 await stageCasinoTable(page,game,true,true,{money:0,skill:.95});
 const controls=page.locator('.touch-controls'),cash=page.locator('.cash');
 const button=(name:string)=>controls.getByRole('button',{name,exact:true});
 const tap=(name:string)=>button(name).tap({timeout:15000});
 const increase=button('Increase wager');
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,game=r.game;
  return {money:g.sim.money,stake:r.globals.getInt32(36768,true),credit:r.globals.getInt32(36800,true),
   total:game.stats.get(35),skill:game.stats.get(81),control:m.playerControl,mini:game.miniGameInProgress,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 const join=async(money:number,credit:number)=>{
  await watchPauseWrites(page);
  await controls.locator('.enter').tap();
  await expect(increase).toBeVisible({timeout:15000});
  await checkPauseWrites(page,'BLACKJ',5033,money,1701);
  expect(await read()).toMatchObject({money:money-1,stake:1,credit,mini:true,faults:[]});
 };
 const play=async(balance:number,cards:number[])=>{
  const b=(await increase.boundingBox())!,pointer=await hudPointer(page,browserName);
  await pointer.down(b.x+b.width/2,b.y+b.height/2);
  try{await expect.poll(read,{timeout:45000}).toMatchObject({money:balance-100,stake:100});}
  finally{await pointer.up();await pointer.detach();}
  await tap('Increase wager');
  await expect(cash).toHaveText('$'+(balance-100));
  await expect(cash).toHaveClass(/negative/);
  expect(await read()).toMatchObject({money:balance-100,stake:100,total:Math.abs(balance)});
  await page.screenshot({path:info.outputPath(balance?'second-wager.png':'credit-limit.png')});
  await page.evaluate(deal=>{
   const deck=(window as any).__game.missionForProfiling().runtime.game.cards;
   deck.stack.set(deal,deck.position);
  },cards);
  await tap('Deal');
  await tap('Stand');
  await expect(button('Continue')).toBeVisible({timeout:35000});
  const result=await read();
  console.log('BLACKJ result',result);
  return result;
 };
 await join(0,100);
 const lost=await play(0,[7,10,10,9]); // 17 against 19
 expect(lost).toMatchObject({money:-100,total:100,credit:1000,faults:[]});
 expect(lost.skill).toBeCloseTo(1.05,5);
 await tap('Continue');
 // The next bet is reserved from the new credit line. Exit refunds just
 // the uncommitted amount. The loss and earned skill stay in the save.
 await expect.poll(read).toMatchObject({money:-200,stake:100,total:100});
 await tap('Exit');
 const debt={money:-100,skill:lost.skill,total:100,control:true,mini:false,faults:[]};
 await expect.poll(read,{timeout:15000}).toMatchObject(debt);
 await expect(page.locator('.help-box')).toContainText('Max Wager $100');
 await join(-100,1000);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!));
 expect(saved).toMatchObject({money:-100,quick:{kind:2,silent:true,script:'BLACKJ',dealer:{limit:100}}});
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').tap({timeout:45000})]);
 await page.waitForFunction(game=>{
  const g=(window as any).__game,r=g?.missionForProfiling()?.runtime;
  return r&&g.sim.player.grounded&&!g.state().fadeAlpha&&!g.state().terrainHold&&r.active.some(({thread:t}:any)=>
   t.name===game.script&&t.locals.getInt32(game.prompt*4,true)===game.ready&&t.locals.getInt32(game.limit*4,true)===game.stake&&
   !r.world.pedIsTalking(t.locals.getInt32(game.dealer*4,true)));
 },game,{timeout:30000});
 expect(await read()).toMatchObject(debt);
 await expect(cash).toHaveText('$-100');
 await page.screenshot({path:info.outputPath('resumed.png')});
 await join(-100,1000);
 const won=await play(-100,[9,10,10,7]); // 19 against 17
 expect(won).toMatchObject({money:0,total:200,credit:1000,faults:[]});
 expect(won.skill).toBeCloseTo(1.15,5);
 await tap('Continue');
 await tap('Exit');
 await expect.poll(read,{timeout:15000}).toMatchObject({money:0,total:200,control:true,mini:false,faults:[]});
 await expect(cash).toHaveText('$0');
 await expect(cash).not.toHaveClass(/negative/);
 await page.screenshot({path:info.outputPath('repaid.png')});
 expect(errors).toEqual([]);
});

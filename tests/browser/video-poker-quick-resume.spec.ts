import {test,expect,type Page} from '@playwright/test';
import {stageCasinoMachine} from './casinoMachine';
import {hudPointer} from './hudPointer';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';
import {doorCheckpoint} from './doorCheckpoint';

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),held=r.globals.getInt32(35468,true);
 const machines=r.active.filter((a:any)=>a.thread.name==='VIDPOK').map(({thread:t}:any)=>{
  const local=(i:number)=>t.locals.getInt32(i*4,true);
  return {id:local(0),prompt:local(2),stage:local(3),step:local(4)};
 });
 const machine=machines.find((o:any)=>held?o.id===held:o.prompt===1);
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:g.sim.player.grounded&&!s.fadeAlpha&&!s.terrainHold,
  mini:r.game.miniGameInProgress,money:g.sim.money,held,credits:r.globals.getInt32(35304,true),machine,control:m.playerControl,position:r.world.pedPosition(1),
  bank:r.game.objects.all.some((o:any)=>o.model==='CJ_SLOT_BANK'),
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

const saved=(page:Page)=>page.evaluate(()=>{
 const d=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null');
 if(d)return {script:d.quick.script,kind:d.quick.kind,silent:d.quick.silent,money:d.money,area:d.savedLocation.area,stack:d.savedLocation.enexStack,
  running:d.savedLocation.campaign.threads.some((t:any)=>t.name==='VIDPOK')};
});

async function play(page:Page){
 await watchPauseWrites(page);
 await page.keyboard.down('KeyF');
 try{await expect.poll(async()=>(await read(page))?.mini,{timeout:15000}).toBe(true);}
 finally{await page.keyboard.up('KeyF');}
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject({mini:true,credits:1,machine:{stage:1,step:1},faults:[]});
 await checkPauseWrites(page,'VIDPOK',1898,5000,1297);
 // The initial button selects the wager. Pad cross at VIDPOK +5072
 // increments credits +5273, without charging the player until Deal.
 await page.keyboard.down('ShiftLeft');
 try{await expect.poll(async()=>(await read(page))?.credits,{timeout:5000}).toBe(2);}
 finally{await page.keyboard.up('ShiftLeft');}
 expect(await read(page)).toMatchObject({money:5000,mini:true,credits:2,faults:[]});
}

async function stageMachine(page:Page,{touch=false,money=5000,maxCoin=false}={}){
 const area=await stageCasinoMachine(page,'CJ_SLOT_BANK',{touch,money,maxCoin});
 const idle={area,stack:['TRICAS'],ready:true,bank:true,money,held:0,mini:false,faults:[]};
 const prompt={...idle,control:true,machine:{prompt:1,stage:0}};
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject(prompt);
 await doorCheckpoint(page,'TRICAS');
 return {area,prompt};
}

test('Resume at a video poker bank restarts VIDPOK before the bet and accepts fresh input',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180));});
 const {area,prompt}=await stageMachine(page);
 await play(page);
 const checkpoint=await saved(page);
 if(!checkpoint)throw new Error('Missing video poker checkpoint');
 expect(checkpoint).toMatchObject({script:'VIDPOK',kind:2,silent:true,money:5000,area,running:false});
 expect(checkpoint.stack.length).toBeGreaterThan(0);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject(prompt);
 const resumed=await read(page);
 const {x,y}=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!).savedLocation);
 console.log('VIDPOK resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-x,resumed!.position.y-y)).toBeLessThan(.5);
 await play(page);
 expect(await saved(page)).toEqual(checkpoint);
 expect(errors).toEqual([]);
});

test.describe('touch video poker',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('tap the console, hold four cards, collect the top prize and play another hand',async({page,browserName},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const wallet=100000;
  const {prompt}=await stageMachine(page,{touch:true,money:wallet,maxCoin:true});
  const controls=page.locator('.touch-controls');
  const button=(name:string)=>controls.getByRole('button',{name,exact:true});
  const tap=(name:string)=>button(name).tap({timeout:8000});
  const state=()=>page.evaluate(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,t=r.game.miniGameOwner;
   const global=(address:number)=>r.globals.getInt32(address,true);
   return {stage:t?.locals.getInt32(12,true),money:g.sim.money,coins:global(35304),
    hand:Array.from({length:5},(_,i)=>global(35308+i*4)),held:Array.from({length:5},(_,i)=>global(35328+i*4)),
    cursor:global(35376),rank:global(35464),stake:global(35488),drawn:r.game.cards.position,
    stats:[35,37,38,39].map(i=>r.game.stats.get(i))};
  });
  await controls.locator('.enter').tap();
  await expect(button('Add coin')).toBeVisible({timeout:15000});
  const checkpoint=await saved(page);
  expect(checkpoint).toMatchObject({script:'VIDPOK',money:wallet,running:false});
  await expect(button('Sprint')).toBeHidden();
  await expect(button('Left')).toBeHidden();
  // Releasing a pressed Deal over the neighbouring Add Coin key must
  // neither deduct a stake nor change the number of coins.
  const pointer=await hudPointer(page,browserName);
  try{
   const a=(await button('Deal').boundingBox())!,b=(await button('Add coin').boundingBox())!;
   await pointer.down(a.x+a.width/2,a.y+a.height/2);
   await pointer.move(b.x+b.width/2,b.y+b.height/2);
   await pointer.up();
  }finally{await pointer.detach();}
  const coin=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime,cards=r.game.cards;
   // Only fix the order of the cards. VIDPOK still deals, replaces
   // discarded cards, evaluates each hand and pays at its actual machine.
   const hands=[[10,11,12,13,2,1],[2,4,6,8,10,15,18,23,32,40]];
   const shuffle=cards.shuffle.bind(cards);
   cards.shuffle=(...args:any[])=>{
    shuffle(...args);
    const hand=hands.shift();
    if(hand)cards.stack.set([...hand,...Array.from(cards.stack as Int16Array).filter(c=>c&&!hand.includes(c))]);
   };
   return r.game.miniGameOwner.locals.getInt32(4,true);
  });
  expect(coin).toBe(10000);
  for(const coins of [2,3,4,5,1,2,3,4,5]){
   await tap('Add coin');
   await expect.poll(state).toMatchObject({coins,money:wallet});
  }
  await page.screenshot({path:info.outputPath('coins.png')});
  await tap('Deal');
  await expect(button('Hold card 1')).toBeVisible({timeout:10000});
  const stake=coin*5;
  expect(await state()).toMatchObject({money:wallet-stake,stake,hand:[10,11,12,13,2],drawn:5});
  await expect(button('Add coin')).toBeHidden();
  for(const i of [5,5,1,3,2,4])await tap('Hold card '+i);
  await expect.poll(state).toMatchObject({held:[1,1,1,1,0],cursor:3});
  await expect(button('Hold card 4')).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:info.outputPath('held.png')});
  await tap('Deal');
  await expect(button('Continue')).toBeVisible({timeout:10000});
  expect(await state()).toMatchObject({stage:6,hand:[10,11,12,13,1],rank:9,drawn:6,money:wallet-stake});
  await page.screenshot({path:info.outputPath('prize.png')});
  await tap('Continue');
  const paid=wallet-stake+4000*coin;
  const gain=paid-wallet;
  await expect.poll(state).toMatchObject({stage:1,money:paid,stake:0,stats:[stake,gain,gain,0]});
  await page.setViewportSize({width:568,height:320});
  await tap('Add coin');
  await expect.poll(state).toMatchObject({coins:1,money:paid});
  await page.screenshot({path:info.outputPath('small.png')});
  await tap('Deal');
  await expect(button('Hold card 1')).toBeVisible({timeout:10000});
  expect(await state()).toMatchObject({held:[0,0,0,0,0],money:paid-coin,drawn:5});
  await tap('Deal');
  await expect(button('Continue')).toBeVisible({timeout:10000});
  expect(await state()).toMatchObject({stage:6,rank:0,hand:[15,18,23,32,40],drawn:10});
  // The native cash label ended past the edge with centring and right
  // alignment set together. Check both edges in design units, including
  // clearance between Continue and the first glyph of the eight-digit cash.
  const cash=await button('Continue').evaluate(button=>{
   let left=640,right=0;
   for(const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas.script-text:not([hidden])')){
    const {width,height}=canvas,y=Math.round(height*385/448),rows=Math.floor(height*25/448);
    const pixels=canvas.getContext('2d')!.getImageData(0,y,width,rows).data;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]>170&&pixels[i+3]>150){
     const x=i/4%width*640/width;
     left=Math.min(left,x);right=Math.max(right,x);
    }
   }
   return {left,right,keyEnd:button.getBoundingClientRect().right*640/innerWidth};
  });
  expect(cash.right).toBeGreaterThan(552);
  expect(cash.right).toBeLessThan(569);
  expect(cash.left).toBeGreaterThan(cash.keyEnd+5);
  await page.screenshot({path:info.outputPath('loss.png')});
  // The script's four-second timeout must also settle without a tap.
  await expect.poll(state,{timeout:10000}).toMatchObject({stage:1,money:paid-coin,stake:0,stats:[stake+coin,gain,gain,coin]});
  await tap('Exit');
  await expect.poll(()=>read(page),{timeout:10000}).toMatchObject({...prompt,money:paid-coin});
  await expect(button('Add coin')).toBeHidden();
  await expect(button('Sprint')).toBeVisible();
  expect(await saved(page)).toEqual(checkpoint);
  expect(errors).toEqual([]);
 });
});

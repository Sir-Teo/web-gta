import {test,expect,type Page} from '@playwright/test';
import {stageCasinoMachine} from './casinoMachine';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';

const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),t=r.game.miniGameOwner??r.active.find(({thread:t}:any)=>
  t.name==='BANDIT'&&t.locals.getInt32(4*4,true)===2)?.thread;
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:!s.terrainHold&&!s.fadeAlpha&&g.sim.player.grounded,
  help:r.game.help.message,mini:r.game.miniGameInProgress,control:m.playerControl,money:g.sim.money,
  machine:t?.name,phase:t?.locals.getInt32(4*4,true),stake:t?.locals.getInt32(14*4,true),
  position:r.world.pedPosition(1),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

async function spin(page:Page){
 const ready=await state(page);
 if(!ready?.stake)throw new Error('No BANDIT wager');
 expect([1,5,10,20,50]).toContain(ready.stake);
 expect(ready.help).toBe('SLOT_02#'+ready.stake);
 await watchPauseWrites(page);
 await page.keyboard.down('KeyF');
 try{await expect.poll(()=>state(page),{timeout:10000}).toMatchObject({machine:'BANDIT',mini:true,control:false,faults:[]});}
 finally{await page.keyboard.up('KeyF');}
 // BANDIT +1153 charges l14 before +1195. No earlier 0A77 at this machine.
 const money=ready.money-ready.stake;
 await checkPauseWrites(page,'BANDIT',1195,money);
 const saved=await page.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!);
  return {quick:d.quick,money:d.money,x:d.savedLocation.x,y:d.savedLocation.y,area:d.savedLocation.area};
 });
 expect(saved).toMatchObject({quick:{kind:2,script:'BANDIT',silent:true},money,area:ready.area});
 expect(Math.hypot(saved.x-ready.position.x,saved.y-ready.position.y)).toBeLessThan(.2);
 return saved;
}

test('Resume at a slot machine keeps the deducted stake and allows a fresh spin',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const area=await stageCasinoMachine(page,'KB_BANDIT_U');
 const idle={area,stack:['TRICAS'],ready:true,mini:false,control:true,faults:[]};
 const prompt={...idle,help:expect.stringMatching(/^SLOT_02#\d+$/),machine:'BANDIT',phase:2};
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({...prompt,money:5000});
 const saved=await spin(page);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({...prompt,money:saved.money});
 const resumed=await state(page);
 console.log('BANDIT resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-saved.x,resumed!.position.y-saved.y)).toBeLessThan(.5);
 await spin(page);
 expect(errors).toEqual([]);
});

test.describe('slot machine on a phone',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:568,height:320}});
 test('touch takes one stake and settles from the three stopped reels',async({page},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const area=await stageCasinoMachine(page,'KB_BANDIT_U',{touch:true});
  const ready={area,ready:true,control:true,mini:false,phase:2,machine:'BANDIT',faults:[]};
  await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({...ready,money:5000});
  const stake=(await state(page))!.stake;
  expect([1,5,10,20,50]).toContain(stake);
  await watchPauseWrites(page);
  const controls=page.locator('.touch-controls');
  await controls.locator('.enter').tap();
  await expect.poll(()=>state(page),{timeout:10000}).toMatchObject({phase:5,control:false,mini:true,money:5000-stake});
  await checkPauseWrites(page,'BANDIT',1195,5000-stake);
  await expect(controls.getByRole('button')).toHaveCount(1);
  await expect(controls.getByRole('button',{name:'Pause'})).toBeVisible();
  const machine=await page.evaluateHandle(()=>(window as any).__game.missionForProfiling().runtime.game.miniGameOwner);
  await expect.poll(()=>machine.evaluate(t=>t.locals.getInt32(24,true)),{timeout:15000,intervals:[100]}).toBe(2);
  await page.screenshot({path:info.outputPath('spin.png')});
  await expect.poll(()=>state(page),{timeout:12000}).toMatchObject(ready);
  // Keep the random spin. +2549 converts each resting angle into one of
  // 18 stops. The same three strips supply the displayed symbols at +2873.
  const result=await machine.evaluate(t=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   const stops=[7,8,9].map(i=>t.locals.getFloat32(i*4,true)/20);
   return {stops,reels:stops.map((stop,i)=>r.globals.getInt32(13652+(18*i+stop)*4,true)),
    stats:[35,37,38,39].map(i=>r.game.stats.get(i))};
  });
  await machine.dispose();
  for(const stop of result.stops)expect(Number.isInteger(stop)&&stop>=0&&stop<18).toBe(true);
  const [a,b,c]=result.reels,payout=a===b&&b===c?a*stake:0;
  expect(result.stats).toEqual([stake,payout,payout,payout?0:stake]);
  expect(await state(page)).toMatchObject({money:5000-stake+payout,stake});
  await expect(controls.getByRole('button',{name:'Sprint'})).toBeVisible();
  await expect(controls.locator('.enter')).toBeVisible();
  expect(errors).toEqual([]);
 });
});

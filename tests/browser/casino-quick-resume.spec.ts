import {expect,test} from '@playwright/test';
import {games,stageCasinoTable} from './casinoTable';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';
import {doorCheckpoint} from './doorCheckpoint';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const key='web-gta.progress.v1.slot9';
const sites=new Map([
 ['BLACKJ',{entry:1701,start:5033,held:36868}],
 ['WOF',{entry:1802,start:2849,held:37760}],
 ['ROULETE',{entry:1822,start:2872,held:13956}],
]);
for(const game of games)test(`Resume at ${game.name} restores the casino before the wager and allows another game`,async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,220));});
 await stageCasinoTable(page,game,true,true);
 const site=sites.get(game.script)!;
 // Remove the guaranteed staff roll for the next launch. Resume must
 // keep this dealer even when the other tables are left empty.
 await page.evaluate(model=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.scriptBrains.brains.find((b:any)=>b.model===model).percentageChance=0;
 },game.model);
 const enter=page.locator('.touch-controls .enter');
 const bet=page.locator('.touch-controls').getByRole('button',{name:'Increase wager',exact:true});
 const stored=()=>page.evaluate(key=>{
  const item=JSON.parse(localStorage.getItem(key)??'null');
  if(item)return {script:item.quick.script,kind:item.quick.kind,silent:item.quick.silent,dealer:item.quick.dealer,money:item.money,
   area:item.savedLocation.area,stack:item.savedLocation.enexStack};
 },key);
 await doorCheckpoint(page,game.door);
 await watchPauseWrites(page);
 await enter.tap();
 await expect(bet).toBeVisible({timeout:15000});
 await checkPauseWrites(page,game.script,site.start,5000,site.entry);
 const saved=await stored();
 if(!saved)throw new Error('Missing casino checkpoint');
 expect(saved).toMatchObject({kind:2,silent:true,script:game.script,money:5000,dealer:{key:expect.any(String),script:game.script,limit:game.stake}});
 expect(saved.area).toBeGreaterThan(0);expect(saved.stack.length).toBeGreaterThan(0);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').tap({timeout:45000})]);
 const state=()=>page.evaluate(({game,held})=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),threads=r.active.map(({thread}:any)=>thread);
  const tables=threads.filter((t:any)=>t.name===game.script);
  return {area:s.lighting.area,ready:!s.terrainHold&&!s.fadeAlpha&&g.sim.player.grounded,money:g.sim.money,
   prompt:tables.some((t:any)=>t.locals.getInt32(game.prompt*4,true)===game.ready&&
    t.locals.getInt32(game.limit*4,true)===game.stake&&!r.world.pedIsTalking(t.locals.getInt32(game.dealer*4,true))),
   held:r.globals.getInt32(held,true),control:m.playerControl,mini:r.game.miniGameInProgress,position:r.world.pedPosition(1),
   tables:tables.length,objects:r.game.objects.all.filter((o:any)=>o.model===game.model).length,
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },{game,held:site.held});
 await expect.poll(state,{timeout:25000}).toMatchObject({area:saved.area,ready:true,money:5000,prompt:true,mini:false,held:0,control:true,faults:[]});
 const resumed=await state();
 const {x,y}=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).savedLocation,key);
 console.log(game.script,'resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-x,resumed!.position.y-y)).toBeLessThan(.5);
 await expect(bet).toBeHidden();
 await watchPauseWrites(page);
 await enter.tap();
 await expect(bet).toBeVisible({timeout:15000});
 await checkPauseWrites(page,game.script,site.start,5000,site.entry);
 expect(await stored()).toEqual(saved);
 expect(errors).toEqual([]);
});

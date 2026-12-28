import {expect,test,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {games} from './casinoTable';
import {resumeRecord} from './doorCheckpoint';
import {enterReturnMarker} from './delayedDoor';
import {endStoryMission} from './freeRoam';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const blackjack=games.find(game=>game.script==='BLACKJ')!;

const read=(page:Page,table?:number)=>page.evaluate(({game,table})=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r||!g.entryExits())return;
 const s=g.state(),doors=g.entryExits(),threads=r.active.map((a:any)=>a.thread);
 const tables=threads.filter((t:any)=>t.name===game.script);
 const dealer=tables.find((t:any)=>(table===undefined||t.locals.getInt32(game.table*4,true)===table)&&
  t.locals.getInt32(game.limit*4,true)===game.stake&&m.peds.entity(t.locals.getInt32(game.dealer*4,true))?.actor);
 return {area:s.lighting.area,door:doors.enteredBy?.name,phase:doors.state,ready:g.sim.player.grounded&&!s.fadeAlpha&&!s.terrainHold,
  control:m.playerControl,money:g.sim.money,skill:r.game.stats.get(81),count:r.globals.getInt32(36828,true),held:r.globals.getInt32(36868,true),
  launcher:threads.find((t:any)=>t.name==='INTMAN')?.locals.getInt32(0,true),tables:tables.length,table:dealer?.locals.getInt32(game.table*4,true),
  prompt:!!dealer&&dealer.locals.getInt32(game.prompt*4,true)===game.ready&&!r.world.pedIsTalking(dealer.locals.getInt32(game.dealer*4,true)),
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
},{game:blackjack,table});

test('a late CASINO2 door checkpoint restarts the lowest-stakes blackjack dealer before the table takes over',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?touch=1&campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(({city,game})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(city,3);g.sim.money=5000;
  r.game.scriptBrains.brains.find((b:any)=>b.model===game.model).percentageChance=100;
  r.world.switchEntryExit(game.door,true);
 },{city:STAT_CITY_UNLOCKED,game:blackjack});
 const {area,leaveMarker}=await enterReturnMarker(page,blackjack.door);
 const staffed={area,door:blackjack.door,launcher:1,ready:true,control:true,money:5000,held:0,count:1,table:expect.any(Number),faults:[]};
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({...staffed,phase:3});
 const held=await read(page);
 console.log('Before clearance',held);
 expect(held!.skill).toBeLessThan(1);
 const save=await leaveMarker();
 const story=JSON.parse(save).savedLocation.campaign;
 // BLACKJ +455 reserves the first table for CJ's skill tier when g36828
 // is zero. A stale counter after reload instead sends it to a random tier.
 expect(Buffer.from(story.globals,'base64').readInt32LE(36828-8)).toBe(1);
 expect(Buffer.from(story.threads.find((t:any)=>t.name==='INTMAN').locals,'base64').readInt32LE()).toBe(1);
 expect(story.threads.some((t:any)=>t.name==='BLACKJ')).toBe(false);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').tap({timeout:45000})]);
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({...staffed,phase:0,skill:held!.skill});
 const resumed=await read(page);
 console.log('Resumed',resumed);
 await page.evaluate(({handle,distance})=>{
  const g=(window as any).__game,{position:p,forward:f}=g.missionForProfiling().runtime.game.objects.matrix(handle);
  g.placePlayer(p.x-distance*f.x,g.sim.player.position.y,-p.y+distance*f.y);
 },{handle:resumed!.table,distance:blackjack.distance});
 await expect.poll(()=>read(page,resumed!.table),{timeout:15000}).toMatchObject({...staffed,prompt:true});
 expect(await resumeRecord(page)).toBe(save);
 await watchPauseWrites(page);
 await page.locator('.touch-controls .enter').tap();
 await expect(page.locator('.touch-controls').getByRole('button',{name:'Increase wager',exact:true})).toBeVisible({timeout:15000});
 await checkPauseWrites(page,'BLACKJ',5033,5000,1701);
 expect(JSON.parse((await resumeRecord(page))!).quick).toMatchObject({kind:2,silent:true,script:'BLACKJ',dealer:{script:'BLACKJ',limit:blackjack.stake}});
 expect(errors).toEqual([]);
});

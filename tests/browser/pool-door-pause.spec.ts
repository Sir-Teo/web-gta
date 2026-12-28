import {expect,test,type Page} from '@playwright/test';
import {enterReturnMarker} from './delayedDoor';
import {resumeRecord} from './doorCheckpoint';
import {endStoryMission} from './freeRoam';

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r||!g.entryExits())return;
 const s=g.state(),threads=r.active.map((a:any)=>a.thread),pool=threads.filter((t:any)=>t.name==='POOL');
 const opponent=pool[0]?.locals.getInt32(4,true),match=threads.find((t:any)=>t.name==='POOL2');
 return {area:s.lighting.area,stack:s.entryExits.stack,phase:g.entryExits().state,ready:g.sim.player.grounded&&!s.fadeAlpha&&!s.terrainHold,
  control:m.playerControl,money:g.sim.money,held:r.globals.getInt32(37848,true),launcher:threads.find((t:any)=>t.name==='INTMAN')?.locals.getInt32(0,true),
  brains:pool.length,stage:pool[0]?.locals.getInt32(12,true),opponent:!!opponent&&m.peds.exists(opponent),
  match:match?.locals.getInt32(34*4,true),sub:match?.locals.getInt32(35*4,true),balls:r.game.objects.all.filter((o:any)=>o.poolBall).length,
  prompt:r.game.help.message,mini:r.game.miniGameInProgress,faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

test('BAR2 door resume releases the omitted POOL brain and lets a new opponent accept the wager',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(()=>{(window as any).__game.sim.money=500;});
 const {area,leaveMarker}=await enterReturnMarker(page,'BAR2');
 const room={area,stack:['BAR2'],launcher:1,control:true,ready:true,money:500,mini:false,faults:[]};
 const game={...room,held:1,brains:1,stage:2,opponent:true};
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({...game,phase:3});
 console.log('Before clearance',await read(page));
 const save=await leaveMarker();
 const story=JSON.parse(save).savedLocation.campaign;
 // POOL +15 terminates at +84 if another POOL thread owns this flag.
 // The omitted thread cannot clear the saved lock on the next launch.
 expect(Buffer.from(story.globals,'base64').readInt32LE(37848-8)).toBe(1);
 expect(story.threads.some((t:any)=>t.name==='POOL')).toBe(false);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({...room,phase:0});
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject(game);
 console.log('Resumed BAR2',await read(page));
 await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const pool=m.runtime.active.find((a:any)=>a.thread.name==='POOL').thread;
  const p=m.peds.positionOf(pool.locals.getInt32(4,true));
  g.placePlayer(p.x+1,p.z,-p.y);
 });
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject({...game,prompt:'POOL_A'});
 await expect(page.locator('.help-box')).toContainText('play pool');
 expect(await resumeRecord(page)===save).toBe(true);
 await page.keyboard.down('KeyF');
 try{await expect.poll(()=>read(page),{timeout:20000}).toMatchObject({match:1,money:450,faults:[]});}
 finally{await page.keyboard.up('KeyF');}
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject({match:1,sub:3,balls:16,money:450,opponent:true,faults:[]});
 console.log('POOL_A accepted',await read(page));
 expect(JSON.parse((await resumeRecord(page))!)).toMatchObject({quick:{script:'POOL',kind:2},money:500});
 expect(errors).toEqual([]);
});

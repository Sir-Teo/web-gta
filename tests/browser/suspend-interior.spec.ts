import {expect,test,type Page} from '@playwright/test';
import {enterReturnMarker} from './delayedDoor';
import {suspend} from './suspendCampaign';
import {doorCheckpoint,resumeRecord} from './doorCheckpoint';
import {endStoryMission} from './freeRoam';
import {enterPoolOpponent} from './poolSession';
import {installTerrainReplyGate} from './terrainReplyGate';

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),threads=r.active.map((a:any)=>a.thread);
 const hosts=threads.filter((t:any)=>t.name==='POOL'),games=threads.filter((t:any)=>t.name==='POOL2');
 const table=hosts[0]?.locals.getInt32(0,true),ped=hosts[0]?.locals.getInt32(4,true);
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:s.player.grounded&&!s.entryExits.loading&&!s.terrainHold&&!s.fadeAlpha,
  loading:s.entryExits.loading,door:s.entryExits.state,
  hosts:hosts.length,opponent:!!ped&&m.peds.exists(ped),table:!!table&&r.game.objects.exists(table),
  games:games.length,stage:games[0]?.locals.getInt32(34*4,true),sub:games[0]?.locals.getInt32(35*4,true),
  balls:r.game.objects.all.filter((o:any)=>o.poolBall).length,prompt:r.game.help.message,
  money:g.sim.money,position:r.world.pedPosition(1),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

test('suspending beside a BAR2 opponent resumes a playable table and protects the pre-wager save',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await enterPoolOpponent(page,true);
 const staffed={area:11,stack:['BAR2'],ready:true,hosts:1,opponent:true,table:true,faults:[]};
 const idle={...staffed,money:500,games:0,balls:0,prompt:'POOL_A'};
 await expect.poll(()=>read(page),{timeout:20000}).toMatchObject(idle);
 const door=await doorCheckpoint(page,'BAR2');
 const record=await suspend(page);
 const data=JSON.parse(record??'null');
 console.log('BAR2 suspend',JSON.stringify({quick:data?.quick,money:data?.money,area:data?.savedLocation?.area}));
 expect(data?.quick).toMatchObject({script:'SUSPEND',kind:2,silent:true});
 expect(data.money).toBe(500);
 expect(data.savedLocation.area).toBe(11);
 expect(data.savedLocation.enexStack).toEqual(JSON.parse(door).savedLocation.enexStack);
 await page.reload();
 await expect(page.locator('#title-resume')).toBeVisible({timeout:60000});
 expect(await resumeRecord(page)===record).toBe(true);
 await page.locator('#title-resume').click();
 await expect.poll(()=>read(page),{timeout:45000}).toMatchObject(idle);
 await expect(page.locator('.help-box')).toContainText('play pool');
 console.log('BAR2 resumed',JSON.stringify(await read(page)));
 await page.keyboard.down('KeyF');
 try{await expect.poll(async()=>(await read(page))?.stage,{timeout:20000}).toBe(1);}
 finally{await page.keyboard.up('KeyF');}
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({...staffed,games:1,stage:1,sub:3,money:450,balls:16});
 const wager=await resumeRecord(page);
 expect(JSON.parse(wager??'null')).toMatchObject({quick:{kind:2,script:'POOL'},money:500,savedLocation:{area:11}});
 console.log('BAR2 wager',JSON.stringify(await read(page)));
 expect(await suspend(page)===wager).toBe(true);
 expect(errors).toEqual([]);
});

test('suspending during the BAR2 transfer leaves the slot empty until the door clears',async({page})=>{
 test.setTimeout(120000);
 await installTerrainReplyGate(page,{interiors:[11]});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({area:0,ready:true});
 const {area,leaveMarker}=await enterReturnMarker(page,'BAR2');
 await page.waitForFunction(()=>(window as any).terrainReplyGate.replies.length===1);
 expect(await read(page)).toMatchObject({area:0,stack:[],loading:true});
 expect(await resumeRecord(page)).toBeNull();
 expect(await suspend(page)).toBeNull();
 await page.evaluate(()=>(window as any).terrainReplyGate.release());
 await page.getByRole('button',{name:'Resume game',exact:true}).click();
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({area,stack:['BAR2'],door:3,ready:true,hosts:1,opponent:true,faults:[]});
 // The terrain and the opponent are ready but the return trigger still
 // holds phase 3. The next hide is eligible only after that marker clears.
 expect(await suspend(page)).toBeNull();
 await page.getByRole('button',{name:'Resume game',exact:true}).click();
 await leaveMarker();
 await expect.poll(()=>read(page)).toMatchObject({door:0,ready:true});
 const saved=JSON.parse((await suspend(page))??'null');
 expect(saved).toMatchObject({quick:{script:'SUSPEND',kind:2,silent:true},savedLocation:{area}});
});

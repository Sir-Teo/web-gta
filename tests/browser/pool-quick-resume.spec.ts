import {test,expect,type Page} from '@playwright/test';
import {enterPoolOpponent} from './poolSession';
import {doorCheckpoint,resumeRecord} from './doorCheckpoint';

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),named=(name:string)=>r.active.filter((a:any)=>a.thread.name===name);
 const brains=named('POOL'),t=brains[0]?.thread,games=named('POOL2'),game=games[0]?.thread;
 const table=t?.locals.getInt32(0,true),ped=t?.locals.getInt32(4,true);
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:!s.entryExits.loading&&s.fadeAlpha===0&&!s.terrainHold,
  brains:brains.length,phase:t?.locals.getInt32(12,true),held:r.globals.getInt32(37848,true),
  table:!!table&&r.game.objects.exists(table),opponent:!!ped&&m.peds.exists(ped),
  games:games.length,stage:game?.locals.getInt32(34*4,true),sub:game?.locals.getInt32(35*4,true),
  prompt:r.game.help.message,brief:r.game.messages.briefs[0]?.key,position:r.world.pedPosition(1),
  money:g.sim.money,frozen:g.sim.playerFrozen,balls:r.game.objects.all.filter((o:any)=>o.poolBall).length,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});
async function wager(page:Page){
 await page.keyboard.down('KeyF');
 try{await expect.poll(async()=>(await read(page))?.stage,{timeout:20000}).toBe(1);}
 finally{await page.keyboard.up('KeyF');}
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({games:1,stage:1,sub:3,money:450,balls:16,opponent:true,table:true,faults:[]});
}

test('BAR2 resumes beside a fresh pool opponent before the wager, even after the stake was taken',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250));});
 await enterPoolOpponent(page,true);
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject({ready:true,brains:1,phase:2,prompt:'POOL_A'});
 const entrance=await doorCheckpoint(page,'BAR2');
 // Below $50, POOL +1459 jumps over the checkpoint at +1466 (Android +1486).
 await page.evaluate(()=>{(window as any).__game.sim.money=49;});
 await page.keyboard.press('KeyF');
 await expect.poll(async()=>(await read(page))?.brief).toBe('NOCASH');
 expect(await resumeRecord(page)===entrance).toBe(true);
 await page.evaluate(()=>{(window as any).__game.sim.money=500;});
 const before=await read(page);
 await wager(page);
 console.log('pool wager',JSON.stringify({before,wager:await read(page)}));
 const entry=JSON.parse((await resumeRecord(page))??'null');
 expect(entry).toMatchObject({quick:{script:'POOL',kind:2},money:500,savedLocation:{area:11,campaign:{version:1}}});
 await page.reload();
 await page.locator('#title-resume').click({timeout:60000});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g?.sim.money===500&&g.state().lighting.area===11;},undefined,{timeout:60000});
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject({area:11,stack:['BAR2'],ready:true,brains:1,
  phase:2,opponent:true,table:true,prompt:'POOL_A',games:0,money:500,frozen:false,balls:0,faults:[]});
 await expect(page.locator('.help-box')).toContainText('play pool');
 const restored=await read(page);
 await wager(page);
 console.log('pool resumed',JSON.stringify({restored,wager:await read(page)}));
 expect(errors).toEqual([]);
});

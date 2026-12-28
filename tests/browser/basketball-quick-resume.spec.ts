import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';

const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const scripts=r.active.filter((s:any)=>s.thread.name==='BBALL'),t=scripts[0]?.thread,local=(i:number)=>t?.locals.getInt32(4*i,true);
 const objects=r.game.objects,ball=objects.exists(local(1))?objects.at(local(1)):undefined;
 return {count:scripts.length,phase:local(16),action:local(17),held:r.globals.getInt32(7712,true),
  enabled:r.globals.getInt32(7612,true),mini:r.game.miniGameInProgress,control:m.playerControl,help:r.game.help.message,money:g.sim.money,
  position:r.world.pedPosition(1),ball:ball?.position,model:ball?.model,
  balls:objects.all.filter((o:any)=>o.model==='BBALL_INGAME'||o.model==='BBALL_COL').length,
  faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
});
async function play(page:Page){
 // BBALL can publish its ball before the court's collision tile arrives.
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({phase:1,model:'BBALL_COL',balls:1,held:1,enabled:1});
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game;
  if(g.state().terrainHold)return;
  const height=g.groundAt(x,-y,z+1);
  if(!Number.isFinite(height))return;
  g.placePlayer(x+.55,height,-y);
  return true;
 },(await state(page))!.ball,{timeout:30000});
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({count:1,phase:2,model:'BBALL_COL',held:1,enabled:1,balls:1,
  mini:false,control:true,help:'BB_01',faults:[]});
 const {money}=(await state(page))!;
 await watchPauseWrites(page);
 await page.keyboard.press('KeyF');
 // Action 10 is the pickup. Wait until the script reaches its idle dribble.
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({count:1,mini:true,phase:3,model:'BBALL_INGAME',action:11,balls:1,faults:[]});
 await checkPauseWrites(page,'BBALL',3792,money,1712);
}

test('the Grove Street basketball court offers a new game after resuming from a pickup',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // Replay SWEET1's basketball unlock. BBALL +633 waits for the ball
 // spawn to be off screen, so face away from the Grove Street hoop.
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const script=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.of(...script.slice(509384,509391),0x4e,0)}).thread.run(g.gameTimeMs(),2,0);
  r.world.setPedCoordinates(1,2510,-1680,13.5);g.turnPlayer(-Math.PI/2);
 });
 await play(page);
 const entry=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null'));
 expect(entry).toMatchObject({quick:{script:'BBALL',kind:2,silent:true},savedLocation:{campaign:{version:1}}});
 console.log('BBALL picked up',JSON.stringify(await state(page)));
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g?.missionForProfiling()?.runtime;
  return r?.globals.getInt32(7612,true)===1&&g.sim.player.grounded&&!g.state().terrainHold&&g.state().fadeAlpha===0;
 },undefined,{timeout:60000});
 const resumed=await state(page);
 console.log('BBALL resumed',JSON.stringify(resumed));
 expect(resumed).toMatchObject({mini:false,control:true,money:entry.money,faults:[]});
 expect(Math.hypot(resumed!.position.x-entry.savedLocation.x,resumed!.position.y-entry.savedLocation.y)).toBeLessThan(.5);
 // The original spawn point is now visible. Walk far enough to put it
 // behind the camera, then return to the newly dropped ball.
 await page.keyboard.down('KeyW');
 try{await expect.poll(()=>state(page),{timeout:10000,intervals:[50]}).toMatchObject({phase:1,model:'BBALL_COL',balls:1});}
 finally{await page.keyboard.up('KeyW');}
 await play(page);
 console.log('BBALL replayed',JSON.stringify(await state(page)));
 await page.keyboard.down('KeyW');
 // BBALL +18560 chooses the running dribble for a full stick.
 try{await expect.poll(async()=>(await state(page))?.action).toBe(2);}
 finally{await page.keyboard.up('KeyW');}
 expect(errors).toEqual([]);
});

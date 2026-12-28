import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const scripts=r.active.filter((s:any)=>s.thread.name==='BBALL'),t=scripts[0]?.thread;
 const local=(i:number)=>t?.locals.getInt32(4*i,true),objects=r.game.objects;
 const ball=objects.exists(local(1))?objects.at(local(1)):undefined;
 return {count:scripts.length,phase:local(16),action:local(17),held:r.globals.getInt32(7712,true),
  enabled:r.globals.getInt32(7612,true),mini:r.game.miniGameInProgress,control:m.playerControl,help:r.game.help.message,
  ball:ball?.position,model:ball?.model,balls:objects.all.filter((o:any)=>o.model==='BBALL_INGAME'||o.model==='BBALL_COL').length,
  faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
});
const quick=(page:Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null')?.quick);

test('suspending beside the unused Grove Street ball lets a new BBALL brain offer one playable ball after Resume',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // SWEET1 unlocks basketball. BBALL +633 requires the spawn point off camera.
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const script=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.of(...script.slice(509384,509391),0x4e,0)}).thread.run(g.gameTimeMs(),2,0);
  r.world.setPedCoordinates(1,2510,-1680,13.5);g.turnPlayer(-Math.PI/2);
 });
 const idle={count:1,phase:1,model:'BBALL_COL',balls:1,held:1,enabled:1,mini:false,control:true,faults:[]};
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject(idle);
 console.log('idle',JSON.stringify(await state(page)));
 // BBALL +742 claims the court before CJ interacts with it or starts the minigame.
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 expect(await quick(page)).toMatchObject({script:'SUSPEND',kind:2,silent:true});
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g?.missionForProfiling()?.runtime;
  return r?.globals.getInt32(7612,true)===1&&g.sim.player.grounded&&!g.state().terrainHold&&g.state().fadeAlpha===0;
 },undefined,{timeout:60000});
 await page.evaluate(()=>(window as any).__game.turnPlayer(-Math.PI/2));
 console.log('resumed',JSON.stringify(await state(page)));
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject(idle);
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game,height=g.groundAt(x,-y,z+1);
  if(g.state().terrainHold||!Number.isFinite(height))return;
  g.placePlayer(x+.55,height,-y);
  return true;
 },(await state(page))!.ball,{timeout:30000});
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({...idle,phase:2,help:'BB_01'});
 await page.keyboard.press('KeyF');
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({count:1,mini:true,phase:3,model:'BBALL_INGAME',action:11,balls:1,faults:[]});
 expect(await quick(page)).toMatchObject({script:'BBALL',kind:2,silent:true});
 console.log('dribbling',JSON.stringify(await state(page)));
 expect(errors).toEqual([]);
});

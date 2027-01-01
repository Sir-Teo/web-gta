import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';

type CourtOptions={court?:'grove'|'full';touch?:boolean};

export const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const scripts=r.active.filter((s:any)=>s.thread.name==='BBALL'),
  t=scripts.find((s:any)=>s.thread.locals.getInt32(16*4,true)>0)?.thread??scripts[0]?.thread,
  local=(i:number)=>t?.locals.getInt32(4*i,true);
 const objects=r.game.objects,ball=objects.exists(local(1))?objects.at(local(1)):undefined;
 return {count:scripts.length,phase:local(16),action:local(17),held:r.globals.getInt32(7712,true),
  enabled:r.globals.getInt32(7612,true),mini:r.game.miniGameInProgress,control:m.playerControl,help:r.game.help.message,money:g.sim.money,
  position:r.world.pedPosition(1),ball:ball?.position,model:ball?.model,
  balls:objects.all.filter((o:any)=>o.model==='BBALL_INGAME'||o.model==='BBALL_COL').length,
  faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
});
export async function play(page:Page,{court='grove',touch=false}:CourtOptions={}){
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
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({phase:2,model:'BBALL_COL',held:1,enabled:1,balls:1,
  mini:false,control:true,help:'BB_01',faults:[]});
 if(court==='grove')expect((await state(page))?.count).toBe(1);
 const {money}=(await state(page))!;
 await watchPauseWrites(page);
 if(touch)await page.locator('.touch-controls .enter').tap();
 else await page.keyboard.press('KeyF');
 // Action 10 is the pickup. Wait until the script reaches its idle dribble.
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({mini:true,phase:3,model:'BBALL_INGAME',action:11,balls:1,faults:[]});
 if(court==='grove')expect((await state(page))?.count).toBe(1);
 await checkPauseWrites(page,'BBALL',3792,money,1712);
}

export async function visitCourt(page:Page,{court='grove',touch=false}:CourtOptions={}){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game']){
  const button=page.getByRole('button',{name,exact:true});
  if(touch)await button.tap({timeout:60000});
  else await button.click({timeout:60000});
 }
 await endStoryMission(page);
 // Replay SWEET1's basketball unlock. BBALL +633 waits for the ball
 // spawn to be off screen, so face away from the hoop.
 await page.evaluate(async court=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const script=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.of(...script.slice(509384,509391),0x4e,0)}).thread.run(g.gameTimeMs(),2,0);
  if(court==='grove')r.world.setPedCoordinates(1,2510,-1680,13.5);
  else r.world.setPedCoordinates(1,2750,-2019,14.5);
  g.turnPlayer(-Math.PI/2);
 },court);
 await play(page,{court,touch});
}

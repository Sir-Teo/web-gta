import {expect,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

/** Stage the city unlock and travel, then let the actual machine script
 * test its activation point, take the entry button and own the game. */
export async function stageCasinoMachine(page:Page,model:'CJ_SLOT_BANK'|'KB_BANDIT_U',{
 touch=false,money=5000,maxCoin=false
}:{touch?:boolean;money?:number;maxCoin?:boolean}={}){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game']){
  const button=page.getByRole('button',{name,exact:true});
  if(touch)await button.tap({timeout:60000});
  else await button.click({timeout:60000});
 }
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const area=await page.evaluate(({city,money,maxCoin})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const door=g.entryExits().pool.find((o:any)=>o.name==='TRICAS'&&o.area===0);
  r.game.stats.set(city,3);g.sim.money=money;
  if(maxCoin){
   // VIDPOK picks a denomination once, before its first WAIT. Pin only
   // the sample at +309. The script decides which coins the wallet allows.
   const start=r.start.bind(r);
   r.start=(...args:any[])=>{
    const slot=start(...args),t=slot.thread,draw=t.host.nextRandom;
    t.host.nextRandom=()=>t.name==='VIDPOK'&&t.ip===309?32767:draw();
    return slot;
   };
  }
  r.world.switchEntryExit(door.name,true);
  r.world.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
  return door.link.area;
 },{city:STAT_CITY_UNLOCKED,money,maxCoin});
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),s=g.state();
  return {area:s.lighting.area,stack:s.entryExits.stack,ready:g.sim.player.grounded&&!s.terrainHold&&!s.fadeAlpha,
   control:m.playerControl,mini:m.runtime.game.miniGameInProgress,money:g.sim.money,
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 }),{timeout:30000}).toEqual({area,stack:['TRICAS'],ready:true,control:true,mini:false,money,faults:[]});
 // VIDPOK +769 and BANDIT +590 check one metre in front of the console.
 await page.waitForFunction(model=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const distance=(o:any)=>Math.hypot(p.x-o.position.x,p.y-o.position.y,p.z-o.position.z);
  const machine=r.game.objects.all.filter((o:any)=>o.model===model).sort((a:any,b:any)=>distance(a)-distance(b))[0];
  if(!machine)return false;
  const {position:a,forward:b}=r.game.objects.matrix(machine.handle);
  const x=a.x-b.x,z=-a.y+b.y;
  g.placePlayer(x,g.groundAt(x,z,a.z+1.5)??p.z-1,z);
  return true;
 },model,{timeout:15000});
 return area;
}

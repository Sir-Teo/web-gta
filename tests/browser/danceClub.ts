import {expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

export const title=(page:Page,name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
export function status(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),named=(name:string)=>r.active.filter(({thread}:any)=>thread.name===name);
  const bars=named('BAR'),dances=named('DANCE'),thread=bars[0]?.thread;
  return {ready:!s.terrainHold&&!s.entryExits.loading&&s.player.grounded&&!s.fadeAlpha,area:s.lighting.area,door:s.entryExits.stack,
   control:m.playerControl,mini:r.game.miniGameInProgress,bar:bars.length,barIp:thread?.ip,latch:thread?.locals.getInt32(8,true),
   dance:dances.length,dancing:!!(r.globals.getUint32(21180,true)>>>31),money:g.sim.money,position:r.world.pedPosition(1),
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
}

export async function place(page:Page,x:number){
 await page.evaluate(x=>{
  const g=(window as any).__game,z=14.0754,floor=g.groundAt(x,z,1003);
  if(floor===null)throw Error('The floor of the club did not load.');
  g.placePlayer(x,floor,z);
 },x);
}
const atClub={area:17,door:['BAR1'],money:631,bar:1,faults:[]};

export const ready={...atClub,ready:true,mini:false,dancing:false,dance:0,control:true};
export const playing={...atClub,mini:true,dance:1,dancing:true,latch:1};

export async function visitClub(page:Page,touch=false){
 await page.goto(touch?'/?campaign&touch=1':'/?campaign');
 for(const name of ['Start Game','New Game','Start new game']){
  if(touch)await page.getByRole('button',{name,exact:true}).tap({timeout:45000});
  else await title(page,name);
 }
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.sim.money=631;
  w.switchEntryExit('BAR1',true);
  const door=g.entryExits().pool.find((v:any)=>v.name==='BAR1'&&v.area===0);
  w.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
 });
 const read=()=>status(page);
 await expect.poll(read,{timeout:35000}).toMatchObject({...ready,latch:0});
}

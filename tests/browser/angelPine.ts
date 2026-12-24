import {expect,type Page} from '@playwright/test';

export async function play(page:Page){
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state(),r=g?.missionForProfiling()?.runtime;
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&r?.active.some(({thread}:any)=>thread.name==='PSAVE1');
 },undefined,{timeout:45000});
}

export async function saveAtDisc(page:Page,disc:{x:number;y:number;z:number}){
 // Distant approaches can start outside the streamed collision window.
 // Load the ground beside the disc before stepping on it.
 const distant=await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game;
  if(g.groundAt(x,-y,z+2)!==null)return false;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,x+5,y,z);
  return true;
 },disc);
 if(distant)await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.groundAt(x,-y,z+2)!==null;
 },disc,{timeout:30000});
 await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,g.groundAt(x,-y,z+2));
 },disc);
 const menu=page.getByRole('dialog',{name:'Save game'});
 await menu.getByRole('button',{name:'Save checkpoint'}).tap({timeout:15000});
 await expect(menu).toBeHidden();
}

export async function startAtPine(page:Page,stage:12|13|14,tagsAwarded=false){
 await page.addInitScript(({stage,tagsAwarded})=>{
  if(localStorage.getItem('web-gta.progress.v1'))return;
  const intro={stage,ryder:3,smoke:4,loc:5,crash:2,tutorial:3,passes:stage+14,progress:stage+14,respect:159,
   flags:['call19','call9','gymTour','housePartyCall','crashContact','cesarContact','dobermanCall','girlfriendTutorial','raceWon','finaleContact'],
   territory:{zones:[['GLN1',0,0,40,0,0,0,0,0,0,0,0]],taken:1,lost:0,record:18}};
  if(tagsAwarded)intro.flags.push('tagsAwarded');
  localStorage.setItem('web-gta.progress.v1',JSON.stringify({version:1,cityUnlocked:stage===12?0:1,savedLocation:{
   x:-2032,y:-2525,z:30.3,heading:0,timeMinutes:690,intro,
  }}));
 },{stage,tagsAwarded});
 await page.goto('/?touch=1');await play(page);
}

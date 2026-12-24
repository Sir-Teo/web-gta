import {expect,type Page} from '@playwright/test';
import {resumeScriptSave} from './campaignReload';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED} from '../../src/engine/ScmGameState';

// Stage the story only before saving. MAIN must own BCESAR and choose the course after loading.
export async function prepareCesarRace(page:Page,second:boolean,story=second?4:2){
 await page.evaluate(({second,story,city,passes})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.globals.setInt32(448*4,2,true);r.globals.setInt32(1972,2,true);
  r.globals.setInt32(256,story,true);r.globals.setInt32(1968,second?5:0,true);
  r.game.stats.set(city,1);r.game.stats.set(passes,27);
  if(!r.active.some(({thread}:any)=>thread.name==='BCESAR'))r.start(66679);
  r.world.activateSaveMenu();
 },{second,story,city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED});
 await resumeScriptSave(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return g.sim.player.grounded&&!g.state().terrainHold&&r.active.some(({thread}:any)=>thread.name==='BCESAR');
 },undefined,{timeout:45000});
 expect(await page.evaluate(()=> (window as any).__game.missionForProfiling().runtime.globals.getInt32(1968,true))).toBe(second?5:0);
}

export async function enterCesarRace(page:Page,second:boolean){
 const marker=await page.evaluate(second=>{
  const w=window as any,r=w.__game.missionForProfiling().runtime,car=r.world.pedVehicle(1);
  if(!car)throw Error('Missing race entry car');
  w.__sweep.visits=[];
  const [x,y,z]=second?[-513.9356,-188.314,77.46]:[2012,2016,2020].map(addr=>r.globals.getFloat32(addr,true));
  r.world.setVehicleCoordinates(car,x,y,z);
  return {x,y,z,car};
 },second);
 console.log('BCESAR contact',marker);
 await page.waitForFunction(()=>(window as any).__sweep.thread?.name==='BCESAR4',undefined,{timeout:35000});
 return true;
}

export async function checkCesarResult(page:Page,second:boolean){
 const read=()=>page.evaluate(({course,passes})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,v=(at:number)=>r.globals.getInt32(at,true);
  return {visit:v(1968),won:v(9200+4*course),rank:v(8840+4*course),seconds:v(8960+4*course),
   passes:r.game.stats.get(passes),control:m.playerControl,active:r.missionRunning};
 },{course:second?8:7,passes:STAT_MISSIONS_PASSED});
 const before=await read();
 console.log('BCESAR before saving',before);
 expect(before).toMatchObject({visit:second?10:5,won:1,rank:1,passes:29,control:true,active:false});
 expect(before.seconds).toBeGreaterThan(0);
 expect(before.seconds).toBeLessThan(999999999);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.activateSaveMenu());
 await resumeScriptSave(page);
 await expect.poll(read,{timeout:45000}).toEqual(before);
 console.log('BCESAR after reload',await read());
}

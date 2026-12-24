import {expect,type Page} from '@playwright/test';
import {startAtPine} from './angelPine';

export async function startExports(page:Page){
 await startAtPine(page,13);
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,2);g.sim.money=1000;
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.from([...bytes.slice(1789832,1789854),...bytes.slice(1795426,1795433),...bytes.slice(1795498,1795540),0x4e,0])});
  r.world.setPedCoordinates(1,-1578.163,63.795,16.328);
 });
 await expect.poll(()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.globals.getInt32(4200,true);
 }),{timeout:15000}).toBe(402);
}

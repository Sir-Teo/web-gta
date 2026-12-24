import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('HEIST9 recognizes a tear gas canister between the vent corners without consuming it',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:70000});
 await endStoryMission(page);
 const checks=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),weapons=g.weapons();
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // PC 2389706 and Android 2441498 both specify the larger X and Z first.
  const code=bytes.slice(2389706,2389738+2);code.set([0x4e,0],code.length-2);
  const check=(x:number,y:number,z:number,weapon=17)=>{
   const item={weapon,position:{x,y:z,z:-y}};
   weapons.projectiles.push(item);
   const slot=m.runtime.start(0,[],{space:code});
   slot.thread.run(g.gameTimeMs(),100,1);
   const retained=weapons.projectiles.pop()===item;
   return {found:slot.thread.condition,retained};
  };
  return [check(2141,1624,1000),check(2145,1624,1000),check(2141,1620,1000),check(2141,1624,997),check(2141,1624,1000,39)];
 });
 expect(checks.map(c=>c.retained)).toEqual([true,true,true,true,true]);
 expect(checks.map(c=>c.found)).toEqual([true,false,false,false,false]);
});

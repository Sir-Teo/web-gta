import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a refused suspension is consumed once, including a failed storage write and a stale campaign tab',async({page})=>{
 test.setTimeout(100000);
 const faults:string[]=[];
 page.on('pageerror',e=>faults.push(e.message));
 await page.goto('/?campaign');
 const click=(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
 for(const name of ['Start Game','New Game','Start new game'])await click(name);
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return g.missionForProfiling()?.playerControl&&s.player.grounded&&!s.fadeAlpha&&!s.terrainHold&&!s.entryExits.state;
 });
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const slot='web-gta.progress.v1.slot9',auto='web-gta.progress.v1.autosave';
  const read=()=>localStorage.getItem(slot);
  const writes:number[]=[];
  const original=Storage.prototype.setItem;
  let reject=false;
  Storage.prototype.setItem=function(key,value){
   if(key===slot&&this===localStorage){
    writes.push(JSON.parse(value).money);
    if(reject)throw new DOMException('Storage full','QuotaExceededError');
   }
   original.call(this,key,value);
  };
  const visibility=(hidden:boolean)=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
   Object.defineProperty(document,'visibilityState',{configurable:true,value:hidden?'hidden':'visible'});
   document.dispatchEvent(new Event('visibilitychange'));
  };
  try{
   // Focus changes alone pause input. Leaving for the history cache
   // must not save again on the following hidden notification.
   window.dispatchEvent(new Event('blur'));
   window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
   visibility(true);
   visibility(false);
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   const departure=writes.length;
   r.game.alreadyRunningAMissionScript=true;
   visibility(true);
   r.game.alreadyRunningAMissionScript=false;
   visibility(true);
   const mission=writes.length;
   visibility(false);

   // The declared ONMISSION global is independent of an actual running
   // mission. A prior mode-1 activity also survives a silent save.
   const flag=r.game.onAMissionFlag;
   r.restoreOddJob(1);
   r.globals.setInt32(flag,1,true);
   g.sim.money=701;
   visibility(true);
   const first=read(),saved=JSON.parse(first??'null');
   const declared=r.playerOnAMission();
   r.globals.setInt32(flag,0,true);
   g.sim.money=702;
   visibility(true);
   visibility(false);
   const deduplicated=read()===first;
   reject=true;g.sim.money=703;
   visibility(true);
   reject=false;g.sim.money=704;
   visibility(true);
   visibility(false);
   const preserved=read()===first;
   g.sim.money=705;
   visibility(true);
   visibility(false);
   const next=read();
   // Another active document wrote a different automatic slot. This
   // page cannot supersede that newer story on losing visibility.
   original.call(localStorage,auto,'changed by a different tab');
   g.sim.money=706;
   visibility(true);
   const stale=read()===next;
   return {departure,mission,declared,deduplicated,preserved,stale,writes,
    first:saved?.quick,job:saved?.savedLocation.oddJobMode,latest:JSON.parse(next??'null')?.money};
  }finally{
   Storage.prototype.setItem=original;
   Reflect.deleteProperty(document,'hidden');
   Reflect.deleteProperty(document,'visibilityState');
   document.dispatchEvent(new Event('visibilitychange'));
  }
 });
 console.log('suspension attempts',JSON.stringify(result));
 expect(result).toMatchObject({departure:0,mission:0,declared:true,deduplicated:true,preserved:true,stale:true,
  writes:[701,703,705],first:{script:'SUSPEND',silent:true,kind:1},job:1,latest:705});
 await page.reload();
 await click('Resume');
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state();
  return g?.sim.money===705&&g.missionForProfiling()?.runtime.oddJobMode===1&&!s.fadeAlpha&&s.player.grounded;
 },undefined,{timeout:40000});
 expect(faults).toEqual([]);
});

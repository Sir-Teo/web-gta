import {expect,type Page} from '@playwright/test';

export const skydiveState=(page:Page)=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {position:g.state().player.position,control:m.playerControl,
   score:r.globals.getInt32(1951*4,true),passed:r.game.missionPassedKey,
   deployed:r.missionLocals.getInt32(176*4,true)===1};
 });

export async function flySkydive(page:Page){
 const held=new Set<string>();
 const hold=async(key:string,on:boolean)=>{
  if(on===held.has(key))return;
  if(on){await page.keyboard.down(key);held.add(key);}
  else{await page.keyboard.up(key);held.delete(key);}
 };
 let deploy=false;
 try{
  const deadline=Date.now()+90000;
  while(Date.now()<deadline){
   const sample=await skydiveState(page);if(sample.passed==='DESERT5')break;
   const {position,control}=sample,remaining=position.x-177.28;
   await hold('KeyW',control&&position.y>16.6&&remaining>(deploy?1:45));
   await hold('KeyS',control&&deploy&&position.y>19&&remaining< -3);
   deploy ||= control&&position.y<246;
   await hold('ControlLeft',deploy&&!sample.deployed);
   await hold('Shift',sample.score>=70&&!control);
   await page.waitForTimeout(130);
  }
 }finally{for(const key of held)await hold(key,false);}

 expect(await skydiveState(page)).toMatchObject({passed:'DESERT5'});
}

export function graduationState(page:Page){
 return page.evaluate(()=>{
  const {globals,game}=(window as any).__game.missionForProfiling().runtime;
  const marker=(address:number)=>{
   const trace=game.radar.traces[game.radar.index(globals.getUint32(address,true))];
   return trace&&{position:trace.position,sprite:trace.sprite,shortRange:trace.shortRange,display:trace.display};
  };
  return {stage:globals.getInt32(593*4,true),completed:globals.getInt32(87*4,true),stat:game.stats.get(331),
   school:marker(592*4),story:marker(581*4),skill:game.stats.get(223),score:globals.getInt32(1951*4,true)};
 });
}

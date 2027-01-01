import type {Page} from '@playwright/test';

/** Read the nearest cue and tap the live HUD. Only direction keys
 * 1 through 4 are playable. Key 33 closes the dance. */
export async function tapDanceCues(page:Page,limit=Infinity,onFifth?:()=>Promise<void>){
 const points=await page.locator('.touch-controls').evaluate(el=>['down','left','up','right'].map(dir=>{
  const box=el.querySelector('.rhythm-'+dir)!.getBoundingClientRect();
  return {x:box.x+box.width/2,y:box.y+box.height/2};
 }));
 let last=-1,count=0;
 while(count<limit){
  const handle=await page.waitForFunction(last=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   if(!r.namedThread('DANCE'))return {number:-1,key:0};
   const b=r.game.cutsceneTrack.beatProximity(0);
   if(b.key>=1&&b.key<=4&&b.number>last&&b.time<=38&&b.time>=-95)return {number:b.number,key:b.key};
  },last,{timeout:45000});
  const cue=await handle.jsonValue();
  await handle.dispose();
  if(!cue?.key)break;
  const {x,y}=points[cue.key-1];
  await page.touchscreen.tap(x,y);
  last=cue.number;count++;
  if(count===5)await onFifth?.();
 }
 return count;
}

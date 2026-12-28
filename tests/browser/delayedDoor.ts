import {expect,type Page} from '@playwright/test';
import {doorCheckpoint,resumeRecord} from './doorCheckpoint';

// These IPL exits normally place CJ outside the return volume. Move him
// once, before the first inactive ENEX scan, to let the room initialize
// while its own enabled return marker still holds the arrival phase.
export async function enterReturnMarker(page:Page,name:string){
 const before=await resumeRecord(page);
 const area=await page.evaluate(name=>{
  const g=(window as any).__game,doors=g.entryExits(),r=g.missionForProfiling().runtime;
  const centre=(d:any)=>[(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2,d.entranceZ-1] as const;
  const distance=(d:any)=>Math.hypot(centre(d)[0]-2495,centre(d)[1]+1687);
  const outside=doors.pool.filter((d:any)=>d.name===name&&d.area===0).sort((a:any,b:any)=>distance(a)-distance(b))[0];
  const inside=outside.link,after=g.sim.afterWorldStep;
  g.sim.afterWorldStep=()=>{
   after();
   if(doors.state!==3||doors.active||doors.enteredBy!==outside)return;
   g.sim.afterWorldStep=after;
   const [x,y,z]=centre(inside);g.placePlayer(x,z,-y);
  };
  r.world.setPedCoordinates(1,...centre(outside));
  return inside.area;
 },name);
 return {area,async leaveMarker(){
  expect(await resumeRecord(page)===before).toBe(true);
  await page.evaluate(()=>{
   const g=(window as any).__game,[x,y,z]=g.entryExits().enteredBy.link.exit;
   g.placePlayer(x,z-1,-y);
  });
  await expect.poll(async()=>await resumeRecord(page)!==before).toBe(true);
  return doorCheckpoint(page,name);
 }};
}

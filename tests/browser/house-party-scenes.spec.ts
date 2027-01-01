import {expect,test} from '@playwright/test';
import {endStoryMission,stopDrawing} from './freeRoam';

test('House Party plays both evening scenes and hands the first street fight to CJ',async({page})=>{
 test.setTimeout(235000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stopDrawing(page);
 // Stage only the invitation and visit. STRAP owns the time gate, mission
 // launch and transition from area 3 back onto Grove Street.
 const before=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,{globals,game}=r;
  globals.setInt32(409*4,0,true);globals.setInt32(455*4,4,true);globals.setInt32(1939*4,1,true);
  if(!r.active.some(({thread}:any)=>thread.name==='STRAP'))r.start(63814);
  g.sim.timeMinutes=20*60;game.clock.setGameClock(20,0,0,g.gameTimeMs());
  const [x,y,z]=[474,475,476].map(i=>globals.getFloat32(i*4,true));
  r.world.setPedCoordinates(1,x,y,z);
  return game.stats.get(147);
 });
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,c=g.cutscene(),s=g.state();
  const t=r.active.find(({thread}:any)=>thread.name==='MUSIC5'&&thread.base>0)?.thread;
  const local=(i:number)=>t?.locals.getInt32(i*4,true);
  return {scene:c?.name,cast:c?.cast.length,time:c?.timeMs,track:s.audio.trackPlaying&&r.game.cutsceneTrack.trackId,
   area:s.lighting.area,skipped:r.game.cutscene.wasSkipped,control:m.playerControl,phase:local(80),
   alive:[47,48,49,50,51,52,53,54].filter(i=>local(i)>1&&w.pedExists(local(i))&&w.pedHealth(local(i))>0).length,
   passes:r.game.stats.get(147),at:w.pedPosition(1),gaveUp:m.snapshot().gaveUp};
 });
 for(const [scene,cast,area,track] of [['strp4b1',10,3,737],['strp4b2',9,0,738]] as const){
  await expect.poll(sample,{timeout:85000,intervals:[350]}).toMatchObject({
   scene,cast,area,track,phase:0,control:false,skipped:false,passes:before,
  });
 }
 await expect.poll(sample,{timeout:95000,intervals:[150]}).toMatchObject({
  area:0,phase:1,control:true,skipped:false,passes:before,gaveUp:[],
 });
 const fight=await sample();
 expect(fight.scene).toBeFalsy();
 expect(fight.alive).toBeGreaterThan(0);
 expect(Math.hypot(fight.at.x-2469.7,fight.at.y+1657)).toBeLessThan(2);
 expect(errors).toEqual([]);
});

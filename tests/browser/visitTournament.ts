import type {Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

// Start the real TRACE contact with the tournament unlocked at one of its
// four markers. Only the starting selection is staged, never a race result.
export function visitTournament(page:Page,race:number){
 return page.evaluate(({race,stat})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,a=race<9?0:race<15?1:race<19?2:3;
  r.game.stats.set(stat,3);
  // PC MAIN 183856 starts TRACE. The unlock call normally sets 5592.
  if(!r.active.some(({thread}:any)=>thread.name==='TRACE'))r.start(69815);
  const pt=[2248,2264,2280].map(off=>r.globals.getFloat32(off+a*4,true));
  r.globals.setInt32(5592,1,true);r.globals.setInt32(1408,race,true);
  if(!pt[0])throw Error('missing venue');
  r.world.setPedCoordinates(1,...pt);
  return {pt,a};
 },{race,stat:STAT_CITY_UNLOCKED});
}

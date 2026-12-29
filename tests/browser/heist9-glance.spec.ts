import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [role,model,slot] of [['dealer',172,89],['guard',163,245]] as const)
test('HEIST9 '+role+' watches CJ without attacking him',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async({model,slot})=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start}=readScmHeader(bytes).missions[101];
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // HEIST9 sets type 26 to dislike the player, then assigns task 300 to both roles.
  const space=new Uint8Array([...bytes.subarray(start+654,start+790),78,0]);
  const t=r.start(0,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
  if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('HEIST9 commands failed');
  const dm=t.locals.getInt32(slot*4,true);
  const p=w.pedPosition(1),id=m.peds.create(26,model,{x:p.x,y:p.y-3,z:p.z});
  while(!m.peds.entity(id)?.actor)await new Promise(requestAnimationFrame);
  w.setCharHeading(id,0);w.setPedDecisionMaker(id,dm);
  const ped=m.peds.entity(id),startAt=g.gameTimeMs();
  while(g.gameTimeMs()-startAt<3500&&!ped.trackedLook)await new Promise(requestAnimationFrame);
  const q=ped.trackedLook?.position(),player=g.sim.player.position;
  const task=ped.trackedLook?.task;
  return {duration:task&&Math.round(task.endTime-task.targetTime+task.blendMs),look:q&&Math.hypot(q.x-player.x,q.z-player.z)<1,
   flee:ped.flee>0,engaged:ped.retaliate>0};
 },{model,slot});
 expect(result).toEqual({duration:2000,look:true,flee:false,engaged:false});
});

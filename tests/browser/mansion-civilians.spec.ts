import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [type,event] of [[24,36],[25,37],[26,0]])test('MANSIO1 civilian sees type '+type,async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async type=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start}=readScmHeader(bytes).missions[102];
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const run=(code:Uint8Array)=>{
   const t=r.start(0,[],{space:code,mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('MANSIO1 commands failed');
   return t.locals.getInt32(37*4,true);
  };
  // MANSIO1 loads local 37 and sets MISSION3 relationships before spawning the civilians.
  const dm=run(new Uint8Array([...bytes.subarray(start+1366,start+1475),...bytes.subarray(start+1523,start+1587),78,0]));
  const p=w.pedPosition(1),a=m.peds.create(26,13,{x:p.x+5,y:p.y,z:p.z}),b=m.peds.create(type,195,{x:p.x+5,y:p.y+3,z:p.z});
  while(!m.peds.entity(a)?.actor||!m.peds.entity(b)?.actor)await new Promise(requestAnimationFrame);
  w.setCharHeading(a,0);w.setPedDecisionMaker(a,dm);
  const ped=m.peds.entity(a),other=m.peds.entity(b);
  let scanned=false;
  const startAt=g.gameTimeMs();
  while(g.gameTimeMs()-startAt<3500){
   await new Promise(requestAnimationFrame);
   if(ped.pedScanner?.entities.includes(other))scanned=true;
   if(ped.flee>0)break;
  }
  return {type:ped.event?.type??0,source:ped.fleePlayer?.shooting?.source===other,flee:ped.flee>0,scanned};
 },type);
 expect(result).toEqual({scanned:true,type:event,flee:!!event,source:!!event});
});

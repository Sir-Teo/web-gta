import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [role,type,event] of [
 ['civilian',24,36],['civilian',25,37],['civilian',26,0],['guard',24,36],
] as const)test('MANSIO1 '+role+' sees type '+type,async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const guard=role==='guard';
 const result=await page.evaluate(async({type,guard})=>{
  const {readScmHeader}=await import('/src/assets/scm.ts' as string);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start}=readScmHeader(bytes).missions[102];
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const run=(code:Uint8Array)=>{
   const t=r.start(0,[],{space:code,mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('MANSIO1 commands failed');
   return t.locals.getInt32((guard?35:37)*4,true);
  };
  // MANSIO1 loads local 35 for guards and 37 for civilians, then sets the groups' relationships.
  const decisions=guard?bytes.subarray(start+1080,start+1189):bytes.subarray(start+1366,start+1475);
  const dm=run(new Uint8Array([...decisions,...bytes.subarray(start+1523,start+1587),78,0]));
  const p=w.pedPosition(1),a=m.peds.create(guard?25:26,13,{x:p.x+5,y:p.y,z:p.z}),b=m.peds.create(type,195,{x:p.x+5,y:p.y+3,z:p.z});
  while(!m.peds.entity(a)?.actor||!m.peds.entity(b)?.actor)await new Promise(requestAnimationFrame);
  if(guard){w.givePedWeapon(b,22,150);w.setPedCurrentWeapon(b,22);}
  w.setCharHeading(a,0);w.setPedDecisionMaker(a,dm);
  const ped=m.peds.entity(a),other=m.peds.entity(b);
  let scanned=false;
  const startAt=g.gameTimeMs();
  while(g.gameTimeMs()-startAt<3500){
   await new Promise(requestAnimationFrame);
   if(ped.pedScanner?.entities.includes(other))scanned=true;
   if(ped.flee>0||ped.retaliate>0)break;
  }
  return {type:ped.event?.type??0,source:(guard?ped.foe:ped.fleePlayer?.shooting?.source)===other,
   flee:ped.flee>0,engaged:ped.retaliate>0,scanned};
 },{type,guard});
 expect(result).toEqual({scanned:true,type:event,flee:!guard&&!!event,source:!!event,engaged:guard});
});

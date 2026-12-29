import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const setup of ['above','neighbour disabled','walker disabled','touching'] as const)
 test(`standing pedestrian separation when ${setup}`,async({page})=>{
 test.setTimeout(70000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async setup=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const x=2506,y=-1681,z=g.groundAt(x,-y,18);
  w.clearExcitingStuffFromArea({x,y,z},20,true,true);
  const h=m.peds.create(4,7,{x,y,z:z+1}),v=m.peds.create(4,7,{x:x+3,y,z:z+1});
  while(!m.peds.entity(h)?.actor||!m.peds.entity(v)?.actor)await new Promise(requestAnimationFrame);
  const witness=m.peds.entity(h),other=m.peds.entity(v);
  while(!witness.groundContactDue||!other.groundContactDue)await new Promise(requestAnimationFrame);
  w.freezePedPosition(v,true);
  if(setup==='neighbour disabled')w.setPedCollision(v,false);
  if(setup==='walker disabled')w.setPedCollision(h,false);
  const start=w.pedPosition(h);
  w.setPedCoordinatesNoOffset(v,start.x+.2,start.y,start.z+(setup==='above'?4:0));
  const at=g.gameTimeMs();
  while(g.gameTimeMs()-at<2200)await new Promise(requestAnimationFrame);
  return {start,end:w.pedPosition(h),other:w.pedPosition(v),walker:witness.collider.isEnabled(),neighbour:other.collider.isEnabled()};
 },setup);
 expect(result.neighbour).toBe(setup!=='neighbour disabled');
 expect(result.walker).toBe(setup!=='walker disabled');
 expect(result.other.z-result.start.z).toBeCloseTo(setup==='above'?4:0,1);
 if(setup==='touching')expect(result.start.x-result.end.x).toBeGreaterThan(.2);
 else expect(Math.abs(result.end.x-result.start.x)).toBeLessThan(.05);
});

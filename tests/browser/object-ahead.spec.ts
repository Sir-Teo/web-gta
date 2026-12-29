import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const cleared of [false,true])test(cleared?'clearing event 44 leaves the collision fallback intact':
 'a scripted walker avoids a barrel before contact',async({page})=>{
 test.setTimeout(70000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async cleared=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const x=2506,y=-1681,z=g.groundAt(x,-y,18);
  w.clearExcitingStuffFromArea({x,y,z},20,true,true);
  const o=r.game.objects.create('barrel2',{x,y,z:z+.30},{external:false,missionCleanup:false});
  const h=m.peds.create(24,147,{x:x-4,y,z:z+1});
  while(!g.scriptObjectViews()?.bodyOf(o.handle)||!m.peds.entity(h)?.actor)await new Promise(requestAnimationFrame);
  const entity=m.peds.entity(h),dm=r.game.decisionMakers.load(1,false);
  if(cleared)w.clearPedDecisionMakerEventResponse(dm,44);
  w.setPedDecisionMaker(h,dm);
  w.setCharHeading(h,270);
  // Read the event on script frames so the one-frame collision cannot fall between browser polls.
  const program:number[]=[];
  for(let i=1;i<=210;i++)program.push(1,0,4,0,0x0e,8,3,0,2,3,i,2);
  const reader=r.start(0,[],{space:new Uint8Array([...program,0x4e,0]),mission:true}).thread;
  // Use the upper locals to stay clear of the two shared timer slots.
  reader.usesMissionCleanup=false;reader.locals.setInt32(512*4,h,true);
  w.givePedScriptedTask(h,{kind:'goStraightToCoord',x:x+4,y,z:-100,speed:4,time:-1},0x05d3);
  const at=g.gameTimeMs();
  let route;
  while(g.gameTimeMs()-at<9000){
   if(entity.walkRoundObject&&!route)route=w.pedPosition(h);
   if(w.pedPosition(h).x>x+3)break;
   await new Promise(requestAnimationFrame);
  }
  const events=Array.from({length:210},(_,i)=>reader.locals.getInt32((513+i)*4,true)).filter(Boolean);
  return {events,route,final:w.pedPosition(h)};
 },cleared);
 expect(result.events).toContain(44);
 if(cleared)expect(result.events).toContain(5);
 else{
  expect(result.events).not.toContain(5);
  expect(result.route.x).toBeLessThan(2505);
 }
 expect(result.final.x).toBeGreaterThan(2509);
});

import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [wander,cleared,player] of [[false,false,false],[false,true,false],[true,true,false],[false,true,true]])
test(player?'a walker with event 13 cleared reports a collision with CJ and walks around him':
 wander?'a wanderer with event 13 cleared goes around a standing pedestrian on contact':
 cleared?'clearing event 13 leaves the walker to go around after contact':
 'a scripted walker steers past a stationary pedestrian before contact',async({page})=>{
 test.setTimeout(70000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async({wander,cleared,player,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const x=2506,y=-1681,z=g.groundAt(x,-y,18);
  w.clearExcitingStuffFromArea({x,y,z},20,true,true);
  if(player){w.setPedCoordinatesNoOffset(1,x,y,z+1);w.setCharHeading(1,90);}
  const h=m.peds.create(4,7,{x:x-4,y,z:z+1}),other=player?1:m.peds.create(4,7,{x,y,z:z+1});
  while(!m.peds.entity(h)?.actor||!player&&!m.peds.entity(other)?.actor)await new Promise(requestAnimationFrame);
  const entity=m.peds.entity(h),blocker=player?'player':m.peds.entity(other),dm=r.game.decisionMakers.load(1,false);
  while(!entity.pedScanner?.entities.includes(blocker))await new Promise(requestAnimationFrame);
  if(cleared)w.clearPedDecisionMakerEventResponse(dm,13);
  w.setPedDecisionMaker(h,dm);
  w.setCharHeading(h,270);
  // Read 080E on script frames. Keep the samples above the shared timer locals.
  const program:number[]=[];
  for(let i=1;i<=210;i++)program.push(1,0,4,0,0x0e,8,3,0,2,3,i,2);
  const reader=r.start(0,[],{space:new Uint8Array([...program,0x4e,0]),mission:true}).thread;
  reader.usesMissionCleanup=false;reader.locals.setInt32(512*4,h,true);
  if(wander){
   w.givePedScriptedTask(h,{kind:'wanderStandard'},opcode);
   entity.target={address:{area:-1,node:0},position:[x+8,y,z],width:0};
   entity.standardScanAt=Infinity;entity.attractScan=Infinity;
  }else w.givePedScriptedTask(h,{kind:'goStraightToCoord',x:x+4,y,z:-100,speed:4,time:-1},0x05d3);
  const at=g.gameTimeMs();
  let route,contact,side=0;
  while(g.gameTimeMs()-at<9000){
   const q=w.pedPosition(h);
   if(entity.avoid?.ped===blocker&&!route)route=q;
   if(entity.walkRoundObject?.collider===(player?g.sim.playerCollider:blocker.collider).handle&&!contact)contact=q;
   side=Math.max(side,Math.abs(q.y-y));
   if(wander?q.x>x+3.2:w.scriptTaskStatus(h,0x05d3)===7)break;
   await new Promise(requestAnimationFrame);
  }
  const events=Array.from({length:210},(_,i)=>reader.locals.getInt32((513+i)*4,true)).filter(Boolean);
  return {events,route,contact,side,final:w.pedPosition(h),other:w.pedPosition(other),status:w.scriptTaskStatus(h,0x05d3),wandering:entity.scriptWanders};
 },{wander,cleared,player,opcode:scmOpcode('TASK_WANDER_STANDARD')});
 expect(result.events).toContain(13);
 if(cleared){
  expect(result.route).toBeUndefined();
  expect(result.events).toContain(player?3:2);
  expect(result.events).not.toContain(player?2:3);
  expect(result.contact.x).toBeGreaterThan(2505.2);
 }else{
  expect(result.events).not.toContain(2);
  expect(result.contact).toBeUndefined();
  expect(result.route.x).toBeGreaterThanOrEqual(2503.5);
  expect(result.route.x).toBeLessThan(2505);
 }
 expect(result.side).toBeGreaterThan(.6);
 expect(Math.abs(result.other.x-2506)).toBeLessThan(cleared?.15:.05);
 expect(result.final.x).toBeGreaterThan(2509);
 if(wander)expect(result.wandering).toBe(true);else expect(result.status).toBe(7);
});

import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const cases={disabledPlayer:'CJ in the path with collision off',pace:'another walker keeping pace',enabled:'a standing pedestrian ahead',disabled:'a non-colliding pedestrian ahead',
 walker:'collision disabled on the walker',aside:'a pedestrian beside the route',above:'a pedestrian above the route'};
for(const setup of Object.keys(cases) as (keyof typeof cases)[])test(`TASK_WANDER_STANDARD with ${cases[setup]}`,async({page})=>{
 test.setTimeout(70000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async({setup,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const x=2506,y=-1681,z=g.groundAt(x,-y,18);
  w.clearExcitingStuffFromArea({x,y,z},20,true,true);
  const h=m.peds.create(4,7,{x:x-3,y,z:z+1}),other=m.peds.create(4,7,{x:setup==='disabledPlayer'?x+10:setup==='pace'?x-1.25:x,y:y+(setup==='aside'?1.2:0),z:z+1});
  while(!m.peds.entity(h)?.actor||!m.peds.entity(other)?.actor)await new Promise(requestAnimationFrame);
  const entity=m.peds.entity(h),blocker=m.peds.entity(other),dm=r.game.decisionMakers.load(1,false);
  while(!entity.groundContactDue||!blocker.groundContactDue||!entity.pedScanner?.entities.includes(blocker))await new Promise(requestAnimationFrame);
  if(setup==='pace'){
   w.setCharHeading(other,270);
   w.givePedScriptedTask(other,{kind:'wanderStandard'},opcode);
   blocker.target={address:{area:-1,node:0},position:[x+7,y,z],width:0};
   blocker.standardScanAt=Infinity;blocker.attractScan=Infinity;
   while(w.pedPosition(other).x<x-1)await new Promise(requestAnimationFrame);
  }else w.freezePedPosition(other,true);
  if(setup==='disabledPlayer'){
   w.setPedCoordinatesNoOffset(1,x,y,z+1);
   w.setPedCollision(1,false);
  }
  if(setup==='disabled')w.setPedCollision(other,false);
  if(setup==='walker')w.setPedCollision(h,false);
  if(setup==='above')w.setPedCoordinatesNoOffset(other,x,y,z+3);
  w.setPedDecisionMaker(h,dm);
  w.setCharHeading(h,270);
  w.givePedScriptedTask(h,{kind:'wanderStandard'},opcode);
  // Fix the next path node so the same path crosses the neighbour in each run.
  entity.target={address:{area:-1,node:0},position:[x+5,y,z],width:0};
  entity.standardScanAt=Infinity;entity.attractScan=Infinity;
  // Sample 080E on the script clock to catch the one-frame advance warning.
  const program:number[]=[];
  for(let i=1;i<=180;i++)program.push(1,0,4,0,0x0e,8,3,0,2,3,i,2);
  const reader=r.start(0,[],{space:new Uint8Array([...program,0x4e,0]),mission:true}).thread;
  reader.usesMissionCleanup=false;reader.locals.setInt32(512*4,h,true);
  const at=g.gameTimeMs();
  let route,side=0;
  while(g.gameTimeMs()-at<4800){
   const q=w.pedPosition(h);
   if(entity.avoid?.ped===blocker&&!route)route=q;
   side=Math.max(side,Math.abs(q.y-y));
   if(q.x>x+1)break;
   await new Promise(requestAnimationFrame);
  }
  const events=Array.from({length:180},(_,i)=>reader.locals.getInt32((513+i)*4,true)).filter(Boolean);
  return {events,route,side,cj:w.pedPosition(1),other:w.pedPosition(other),final:w.pedPosition(h),wandering:entity.scriptWanders};
 },{setup,opcode:scmOpcode('TASK_WANDER_STANDARD')});
 if(setup==='disabledPlayer')expect(result.cj.x).toBeCloseTo(2506,1);
 if(setup==='pace')expect(result.other.x-result.final.x).toBeGreaterThan(1);
 expect(result.wandering).toBe(true);
 if(setup==='enabled'){
  expect(result.events).toContain(13);
  expect(result.route).toBeDefined();
  expect(result.side).toBeGreaterThan(.6);
 }else{
  expect(result.events).not.toContain(13);
  expect(result.route).toBeUndefined();
  expect(result.side).toBeLessThan(.15);
 }
 expect(result.final.x).toBeGreaterThan(2506.5);
});

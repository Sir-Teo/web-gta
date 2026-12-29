import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const wander of [false,true])for(const mode of wander?['normal','cleared']:['normal','cleared','default','reset'])
test((wander?'a wanderer':'a scripted walker')+' approaches a parked car with a '+mode+' response',async({page})=>{
 test.setTimeout(70000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async({mode,wander,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const x=2504,y=-1680,z=g.groundAt(x,-y,18);
  w.clearExcitingStuffFromArea({x,y,z},20,true,true);
  const h=m.peds.create(4,7,{x:x-5,y,z:z+1}),v=m.vehicles.create(492,{x,y,z:-100},0);
  while(!m.peds.entity(h)?.actor||!m.vehicles.entity(v)?.car)await new Promise(requestAnimationFrame);
  const actor=m.peds.entity(h),car=m.vehicles.entity(v);
  while(!actor.groundContactDue||actor.vehicleScanner?.entities[0]!==car)await new Promise(requestAnimationFrame);
  if(mode==='reset')w.setPedDecisionMaker(h,-1);
  else if(mode!=='default'){
   const dm=r.game.decisionMakers.load(1,false);
   if(mode==='cleared')w.clearPedDecisionMakerEventResponse(dm,56);
   w.setPedDecisionMaker(h,dm);
  }
  w.setCharHeading(h,270);
  // Poll 080E on script frames. Store samples above the shared timer locals.
  const program:number[]=[];
  for(let i=1;i<=210;i++)program.push(1,0,4,0,0x0e,8,3,0,2,3,i,2);
  const reader=r.start(0,[],{space:new Uint8Array([...program,0x4e,0]),mission:true}).thread;
  reader.usesMissionCleanup=false;reader.locals.setInt32(512*4,h,true);
  if(wander){
   w.givePedScriptedTask(h,{kind:'wanderStandard'},opcode);
   // Place the next node beyond the car so its route crosses the same obstacle.
   actor.target={address:{area:-1,node:0},position:[x+8,y,z],width:0};
   actor.standardScanAt=Infinity;actor.attractScan=Infinity;
  }else w.givePedScriptedTask(h,{kind:'goStraightToCoord',x:x+4,y,z:-100,speed:4,time:-1},0x05d3);
  const at=g.gameTimeMs();
  let nearest=Infinity,route;
  while(g.gameTimeMs()-at<14000){
   const q=w.pedPosition(h);
   if((wander?actor.wanderLeg:actor.order)?.carRoute&&!route)route=q;
   nearest=Math.min(nearest,Math.hypot(q.x-x,q.y-y));
   if(wander?q.x>x+3.2:w.scriptTaskStatus(h,0x05d3)===7)break;
   await new Promise(requestAnimationFrame);
  }
  const events=Array.from({length:210},(_,i)=>reader.locals.getInt32((513+i)*4,true)).filter(Boolean);
  return {events,route,nearest,dm:actor.decisionMaker,final:w.pedPosition(h),wandering:actor.scriptWanders,status:w.scriptTaskStatus(h,0x05d3)};
 },{mode,wander,opcode:scmOpcode('TASK_WANDER_STANDARD')});
 expect(result.events).toContain(56);
 if(mode==='reset')expect(result.dm).toBe(-1);
 if(mode==='cleared'){
  expect(result.events).toContain(1);
  expect(result.route.x).toBeGreaterThan(2502);
  expect(result.nearest).toBeLessThan(1.8);
 }else{
  expect(result.events).not.toContain(1);
  expect(result.route.x).toBeLessThan(2501);
  expect(result.nearest).toBeGreaterThan(2);
 }
 expect(result.final.x).toBeGreaterThan(2507);
 if(wander)expect(result.wandering).toBe(true);else expect(result.status).toBe(7);
});

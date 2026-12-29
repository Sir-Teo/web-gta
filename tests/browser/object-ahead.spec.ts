import {scmOpcode} from '../../src/engine/scmOpcodes';
import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const wander of [false,true])for(const hazard of ['barrel','fire'])for(const cleared of [false,true])
test(`${wander?'a wanderer':'a scripted walker'} encounters a ${hazard} with the response ${cleared?'cleared':'enabled'}`,async({page})=>{
 test.setTimeout(70000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 const result=await page.evaluate(async({hazard,cleared,wander,opcode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const x=2506,y=-1681,z=g.groundAt(x,-y,18);
  w.clearExcitingStuffFromArea({x,y,z},20,true,true);
  r.game.allowEmergencyServices=false;
  const o=hazard==='barrel'&&r.game.objects.create('barrel2',{x,y,z:z+.30},{external:false,missionCleanup:false});
  const h=m.peds.create(24,147,{x:x-4,y,z:z+1});
  while((o&&!g.scriptObjectViews()?.bodyOf(o.handle))||!m.peds.entity(h)?.actor)await new Promise(requestAnimationFrame);
  const entity=m.peds.entity(h),dm=r.game.decisionMakers.load(1,false);
  if(cleared)w.clearPedDecisionMakerEventResponse(dm,o?44:46);
  w.setPedDecisionMaker(h,dm);
  w.setCharHeading(h,270);
  if(!o){
   // Isolate the path response from the separate on-fire reaction.
   w.setPedProofs(h,{bullet:false,fire:true,explosion:false,collision:false,melee:false});
   if(r.game.fires.startScriptFire({x,y:y+.45,z:z+1},2,0)<0)throw Error('No fire slot');
  }
  // Read the event on script frames so the one-frame collision cannot fall between browser polls.
  const program:number[]=[];
  for(let i=1;i<=210;i++)program.push(1,0,4,0,0x0e,8,3,0,2,3,i,2);
  const reader=r.start(0,[],{space:new Uint8Array([...program,0x4e,0]),mission:true}).thread;
  // Use the upper locals to stay clear of the two shared timer slots.
  reader.usesMissionCleanup=false;reader.locals.setInt32(512*4,h,true);
  if(wander){
   w.givePedScriptedTask(h,{kind:'wanderStandard'},opcode);
   entity.target={address:{area:-1,node:0},position:[x+8,y,z],width:0};
   entity.standardScanAt=Infinity;entity.attractScan=Infinity;
  }else w.givePedScriptedTask(h,{kind:'goStraightToCoord',x:x+4,y,z:-100,speed:4,time:-1},0x05d3);
  const at=g.gameTimeMs();
  let route,side=0;
  while(g.gameTimeMs()-at<12000){
   const pos=w.pedPosition(h);
   if(entity.walkRoundObject&&!route)route=pos;
   if(Math.abs(pos.x-x)<1)side=Math.max(side,y-pos.y);
   if(pos.x>x+3)break;
   await new Promise(requestAnimationFrame);
  }
  const events=Array.from({length:210},(_,i)=>reader.locals.getInt32((513+i)*4,true)).filter(Boolean);
  return {events,side,route,wandering:entity.scriptWanders,final:w.pedPosition(h)};
 },{hazard,cleared,wander,opcode:scmOpcode('TASK_WANDER_STANDARD')});
 expect(result.events).not.toContain(6);
 if(wander)expect(result.wandering).toBe(true);
 expect(result.final.x).toBeGreaterThan(2509);
 if(hazard==='fire'){
  expect(result.events).toContain(46);
  if(cleared)expect(result.side).toBeLessThan(.3);
  else expect(result.side).toBeGreaterThan(.9);
  return;
 }
 expect(result.events).toContain(44);
 if(cleared)expect(result.events).toContain(5);
 else{
  expect(result.events).not.toContain(5);
  expect(result.route.x).toBeLessThan(2505);
 }
});

import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {decodeScmInstructions,readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('WUZI2 walks a short −2 AnyMeans patrol leg before advancing to the guard wait',async({page})=>{
 const bytes=readFileSync('public/play/world/files/scripts/main.scm');
 const {start,end}=readScmHeader(bytes).missions[56];
 const moves=decodeScmInstructions(bytes,start,end).filter(i=>i.name==='TASK_GO_TO_COORD_ANY_MEANS');
 expect(moves.map(i=>[i.offset-start,i.parameters[0].value,i.parameters[4].value,i.parameters[5].value]))
  .toEqual([[25013,-1,4,-2],[25616,-1,4,-2],[25881,-1,4,-2]]);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const ped=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.peds.create(4,'MALE01',{x:2501,y:-1680,z:g.groundAt(2501,1680,20)}) as number;
 });
 await page.waitForFunction(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h);
  return p?.groundContactDue&&!p.collisionWait;
 },ped);
 // Original OPEN → 0603 → HEADING → STAND_STILL → CLOSE/PERFORM/CLEAR.
 // Resolve the mission's guard and waypoint arrays at index 0 on an empty street.
 const slice=(from:number,to:number)=>[...bytes.subarray(start+from,start+to),0x4e,0];
 const goal=await page.evaluate(({ped,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const {thread}=r.start(0,[],{space:new Uint8Array(code),mission:true});
  thread.usesMissionCleanup=false;
  const at={x:2506,y:-1680,z:g.groundAt(2506,1680,20)},index=r.globals.getInt32(29028,true);
  thread.locals.setInt32(436*4,ped,true);
  [at.x,at.y,at.z,0].forEach((v,i)=>thread.locals.setFloat32((466+4*i)*4,v,true));
  r.globals.setInt32(29028,0,true);
  try{thread.run(g.gameTimeMs(),100,1);}finally{r.globals.setInt32(29028,index,true);}
  return at;
 },{ped,code:slice(25008,25082)});
 const state=()=>page.evaluate(({ped,goal})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const p=m.peds.entity(ped),q=w.pedPosition(ped);
  return {index:w.pedSequenceProgress(ped),order:p.order?.kind,move:p.order?.moveState,action:p.view.action,
   distance:Math.hypot(q.x-goal.x,q.y-goal.y),onFoot:w.pedIsOnFoot(ped),faults:g.state().subsystemFaults};
 },{ped,goal});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.order,ped);
 const first=await state();
 console.log('WUZI2 start',first);
 expect(first).toMatchObject({index:0,order:'followNodeRoute',move:4,onFoot:true});
 expect(first.distance).toBeGreaterThan(3);
 await expect.poll(async()=>{
  const s=await state();
  return s.distance>1&&s.distance<4?s:undefined;
 },{timeout:10000,intervals:[150]}).toMatchObject({index:0,action:'walk',onFoot:true});
 await expect.poll(state,{timeout:15000}).toMatchObject({index:2,order:'standStill',onFoot:true,faults:[]});
 const last=await state();
 console.log('WUZI2 wait',last);
 expect(last.distance).toBeLessThan(1);
});

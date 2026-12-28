import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('slow pool balls cross the pocket line before POOL2 settles them',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 const ids=await page.evaluate(()=>{
  const g=(window as any).__game,objects=g.missionForProfiling().runtime.game.objects;
  // Stream a table near the world origin so float32 resolves the 4.5 mm approach.
  g.placePlayer(0,300,4);
  const create=(name:string,x:number,y:number,z:number):number=>objects.create(name,{x,y,z},{external:false,missionCleanup:false}).handle;
  const table=create('k_pooltablesm',0,0,300),y=.4809-.0045;
  return {table,corner:create('k_poolballcue',-.9,y,300.9297),side:create('k_poolball8',.0072,y,300.9297)};
 });
 await page.waitForFunction(({table,corner,side})=>{
  const v=(window as any).__game.scriptObjectViews();
  return v.bodyOf(table)?.numColliders()&&[corner,side].every(id=>v.bodyOf(id)?.isEnabled()&&v.bodyOf(id).isDynamic());
 },ids,{timeout:30000});
 const shot=await page.evaluate(async({table,corner,side})=>{
  const path='/src/assets/scm.ts',{readScmHeader}=await import(/* @vite-ignore */path);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,objects=r.game.objects,v=g.scriptObjectViews();
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer()),block=readScmHeader(bytes).missions[8];
  const run=(start:number,end:number)=>{
   const space=bytes.slice(block.start,block.end);
   space.set([0x4e,0],end-block.start);
   const t=r.start(start-block.start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   if(t.run(g.gameTimeMs(),1000,1)!=='terminated')throw Error('POOL2 stopped at '+t.ip);
  };
  // Run POOL2's real table bounds, ball radius, playing height and pocket check.
  const l=r.missionLocals;
  l.setInt32(163*4,table,true);
  for(let i=0;i<16;i++){
   l.setInt32((82+i)*4,i===0?corner:i===8?side:-1,true);
   l.setInt32((66+i)*4,0,true);
  }
  l.setInt32(271*4,0,true);
  run(368121,368582);
  run(368721,368750);
  const score=()=>{
   run(389412,389693);
   return {exists:objects.exists(corner),potted:l.getInt32(66*4,true),sidePotted:l.getInt32(74*4,true),count:l.getInt32(271*4,true)};
  };
  const before=score(),balls=[corner,side].map(id=>objects.at(id)),edge=objects.poolTable.max.y;
  for(const id of [corner,side]){
   const speed=.008;
   objects.setVelocity(id,{x:0,y:speed,z:0});
   objects.setTurnSpeed(id,{x:-speed/.038,y:0,z:0});
   objects.setDynamic(id,true);
  }
  const step=v.afterPhysics,crossed=[-1,-1];
  let ticks=0,stopped=-1;
  v.afterPhysics=function(){
   step.call(this);
   ticks++;
   balls.forEach((ball,i)=>{
    if(crossed[i]>=0)return;
    if(stopped<0&&ball.isStatic)stopped=ticks;
    if(ball.position.y>=edge&&ball.poolBall.applyGravity)crossed[i]=ticks;
   });
  };
  try{
   while(ticks<120&&balls[0].position.z>300.85)await new Promise(requestAnimationFrame);
  }finally{v.afterPhysics=step;}
  // The corner clears the flat cloth box immediately. Count its pot independently
  // of how long the side ball remains supported after it enters the pocket.
  const z=balls[0].position.z;
  return {before,edge,z,ticks,crossed,stopped,after:score(),skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
 },ids);
 console.log('slow roll',JSON.stringify(shot));
 expect(shot.before).toEqual({exists:true,potted:0,sidePotted:0,count:0});
 expect(shot.edge).toBeCloseTo(.4809,6);
 expect(shot.stopped).toBe(-1);
 for(const tick of shot.crossed){
  expect(tick).toBeGreaterThan(22);
  expect(tick).toBeLessThan(60);
 }
 expect(shot.z).toBeLessThan(300.9297-2*.037);
 expect(shot.after).toMatchObject({exists:false,potted:1});
 expect(shot.after.count).toBe(1+shot.after.sidePotted);
 expect(shot.skipped).toEqual([]);
 expect(shot.gaveUp).toEqual([]);
});

import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('the dock magnet takes the later sideways container first and releases scorched cargo for 60 rope updates',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1551,120,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),arm=m.runtime.globals.getInt32(2729*4,true);
  const hook=m.ropes.find(arm)?.hook;
  return !g.state().terrainHold&&hook&&g.scriptObjectViews().bodyOf(hook.handle)?.isEnabled();
 });
 const handles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,arm=r.globals.getInt32(2729*4,true);
  const create=(x:number)=>r.game.objects.create('KMB_CONTAINER_RED',{x,y:110,z:10},{external:false,missionCleanup:false}).handle as number;
  r.world.setRopeHeightForObject(arm,.8);
  return {arm,older:create(-1553),later:create(-1548)};
 });
 await page.waitForFunction(({older,later})=>{
  const g=(window as any).__game,v=g.scriptObjectViews();
  return v.bodyOf(older)&&v.bodyOf(later)&&v.modelBounds('KMB_CONTAINER_RED');
 },handles);
 const result=await page.evaluate(({arm,older,later})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,objects=r.game.objects;
  const rope=m.ropes.find(arm),hook=objects.at(rope.hook.handle),top=rope.segments[0];
  const h=g.scriptObjectViews().modelBounds('KMB_CONTAINER_RED').max.z;
  const p={x:top.x,y:top.y,z:top.z-(31-rope.wound)*rope.spacing};
  // Stage both roofs within reach. Only the upper side of the second box is in range.
  objects.setPosition(older,{x:p.x-1.8,y:p.y,z:p.z-h});
  objects.setPosition(later,{x:p.x+2.2,y:p.y,z:p.z-h});
  objects.setRotation(later,0,90,0);
  const before=objects.matrix(later).up;
  const roofGap=Math.hypot(2.2+h*before.x,h*before.y,h*(before.z-1));
  objects.setPosition(hook.handle,p);
  const sample=()=>({load:w.grabEntityOnRopeForObject(arm).object,collision:hook.usesCollision,delay:rope.pickupDelay,
   older:!!objects.at(older).carriedByRope,later:!!objects.at(later).carriedByRope});
  // Isolate the exact pickup/release ticks before the next physics step can move either box.
  const tick=()=>m.stepRopes(1/30);
  tick();
  const first=sample(),up=objects.matrix(later).up;
  // 4b9030–88 puts the hook on the old roof before 4b910c turns the container.
  // The next update syncs it to the newly upright load, even on the release tick.
  const roofError=(axis:{x:number;y:number;z:number})=>{
   const c=objects.at(later).position,q=hook.position;
   return Math.hypot(q.x-c.x-h*axis.x,q.y-c.y-h*axis.y,q.z-c.z-h*axis.z);
  };
  const atPickup=roofError(before);
  w.setObjectRenderScorched(later,true);
  tick();
  const released=sample(),atRelease=roofError(objects.matrix(later).up);
  w.winchCanPickObjectUp(later,false);
  // Return the freed magnet over both boxes so only the delay prevents the next pickup.
  objects.setPosition(hook.handle,p);
  for(let i=0;i<60;i++)tick();
  const waited=sample();
  tick();
  return {h,roofGap,first,up,atPickup,atRelease,released,waited,second:sample(),faults:g.state().subsystemFaults};
 },handles);
 console.log('Dock crane competing loads',JSON.stringify({handles,...result}));
 expect(result.h).toBeGreaterThan(0);
 expect(result.roofGap).toBeGreaterThan(2.5);
 expect(result.first).toEqual({load:handles.later,collision:false,delay:0,older:false,later:true});
 expect(result.up.z).toBeCloseTo(1,5);
 expect(result.atPickup).toBeLessThan(.001);
 expect(result.atRelease).toBeLessThan(.001);
 expect(result.released).toEqual({load:-1,collision:true,delay:60,older:false,later:false});
 expect(result.waited).toEqual({...result.released,delay:0});
 expect(result.second).toEqual({load:handles.older,collision:false,delay:0,older:true,later:false});
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});

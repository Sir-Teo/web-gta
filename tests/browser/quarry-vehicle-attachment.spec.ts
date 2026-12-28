import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('QUARRY’s 523 holds its relative pose on the 406 and releases on bed motion',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const truck=m.vehicles.create(406,{x:2496,y:-1676,z:24},0),load=m.vehicles.create(523,{x:2490,y:-1676,z:24},0);
  const [dumper,bike]=await Promise.all([truck,load].map(h=>m.vehicles.whenSettled(h)));
  const frame=()=>new Promise(requestAnimationFrame);
  // Keep the chassis level and above the road to isolate the bed release.
  w.freezeVehiclePosition(truck,true);w.setVehicleHeading(truck,0);
  w.freezeVehiclePosition(load,true);w.setVehicleCollision(load,false);
  const p=dumper.body.translation(),q={x:0,y:0,z:0,w:1};
  dumper.body.setRotation(q,true);
  const seat={x:p.x+.6,y:p.y+3,z:p.z+1};
  bike.body.setTranslation(seat,true);bike.body.setRotation(q,true);
  // Mission 118 uses the retained offset form in both banks.
  const attach=()=>w.attachVehicleToVehicle(load,truck,{x:-1000,y:0,z:0},{x:0,y:0,z:0});
  const read=()=>({attached:w.isVehicleAttached(load),ignored:g.sim.ignoresPair(dumper.body,bike.body),dynamic:bike.body.isDynamic(),rest:bike.fakeFrames,
   at:{...bike.body.translation()},velocity:{...bike.body.linvel()},angle:dumper.movingComponent.angle});
  bike.fakeFrames=8;attach();
  const initial=read();
  const start=g.gameTimeMs();
  while(g.gameTimeMs()===start)await frame();
  const held=read();
  w.controlMovableVehiclePart(truck,.25);
  const raised=g.gameTimeMs();
  while(w.isVehicleAttached(load)&&g.gameTimeMs()-raised<500)await frame();
  const frozen=read();
  // Reattach at a stationary raised bed. Replacing the link while
  // the angle is changing invokes the release test synchronously.
  w.freezeVehiclePosition(load,false);w.setVehicleCollision(load,true);
  attach();
  const second=read();
  w.controlMovableVehiclePart(truck,.5);attach();
  const dropped=read();
  return {seat,initial,held,frozen,second,dropped,faults:g.state().subsystemFaults};
 });
 console.log('QUARRY dumper release',JSON.stringify(result));
 expect(errors).toEqual([]);expect(result.faults).toEqual([]);
 expect(result.initial).toMatchObject({attached:true,rest:8,dynamic:false});
 expect(result.held).toMatchObject({attached:true,ignored:true,angle:0});
 expect(result.frozen).toMatchObject({attached:false,ignored:false,angle:625,dynamic:false,velocity:{x:0,y:0,z:0}});
 expect(result.second).toMatchObject({attached:true,ignored:true,dynamic:false,angle:625});
 expect(result.dropped).toMatchObject({attached:false,ignored:false,dynamic:true,rest:0,angle:1250});
 for(const state of [result.initial,result.held,result.frozen,result.second,result.dropped]){
  for(const key of ['x','y','z'] as const)expect(state.at[key]).toBeCloseTo(result.seat[key],3);
 }
 // One random sample along both chassis axes, plus one metre per second up.
 const {velocity}=result.dropped;
 expect(velocity.y).toBeCloseTo(1,5);
 expect(Math.abs(velocity.x)).toBeLessThanOrEqual(.5);
 expect(velocity.z).toBeCloseTo(-velocity.x,5);
});

for(const model of [406,530])test(`${model} ejection restores contacts while bounding spheres still overlap`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const loader=m.vehicles.create(model,{x:2498,y:-1676,z:32},0),load=m.vehicles.create(523,{x:2490,y:-1676,z:32},0);
  const [carrier,child]=await Promise.all([loader,load].map(h=>m.vehicles.whenSettled(h)));
  const [a,b]=[carrier.body,child.body],q={x:0,y:0,z:0,w:1};
  w.freezeVehiclePosition(loader,true);w.freezeVehiclePosition(load,true);
  a.setRotation(q,true);b.setRotation(q,true);
  if(model===530)w.controlMovableVehiclePart(loader,.25);
  const advance=async()=>{
   const frame=g.gameFrame();
   while(g.gameFrame()===frame)await new Promise(requestAnimationFrame);
  };
  await advance();
  const left=carrier.assets.collision.bounds,right=child.assets.collision.bounds;
  // Separate the COL boxes laterally by 25 cm, align the two sphere centres on Y/Z.
  const delta={x:left.max[0]-right.min[0]+.25,y:left.center[1]-right.center[1],z:left.center[2]-right.center[2]};
  const overlap=left.radius+right.radius-(delta.x+right.center[0]-left.center[0]);
  const attach=()=>w.attachVehicleToVehicle(load,loader,delta,{x:0,y:0,z:0});
  const read=()=>({ignored:g.sim.ignoresPair(a,b),attached:w.isVehicleAttached(load),rest:child.fakeFrames});
  child.fakeFrames=7;attach();w.detachVehicle(load,0,0,0,false);
  const explicit=read();
  attach();const attached=read();
  w.controlMovableVehiclePart(loader,model===406?.25:0);
  await advance();await advance();
  const ejected=read();
  const p=b.translation();b.setTranslation({...p,x:p.x+overlap+1},true);
  await advance();
  return {model,overlap,explicit,attached,ejected,separated:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },model);
 console.log('Loader pair',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.overlap).toBeGreaterThan(0);
 expect(result.explicit).toEqual({ignored:false,attached:false,rest:7});
 expect(result.attached).toEqual({ignored:true,attached:true,rest:7});
 expect(result.ejected).toEqual({ignored:false,attached:false,rest:0});
 expect(result.separated).toMatchObject({ignored:false,attached:false});
});

test('dumper ejection synchronizes the hull on attach and when the last link releases after physics',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const parent=m.vehicles.create(406,{x:2498,y:-1676,z:32},0),child=m.vehicles.create(523,{x:2490,y:-1676,z:32},0);
  const [truck,bike]=await Promise.all([parent,child].map(h=>m.vehicles.whenSettled(h)));
  const a=truck.body,b=bike.body;
  w.freezeVehiclePosition(parent,true);
  a.setRotation({x:0,y:0,z:0,w:1},true);
  const advance=async()=>{
   const frame=g.gameFrame();
   while(g.gameFrame()===frame)await new Promise(requestAnimationFrame);
  };
  await advance();
  const hull=Array.from({length:b.numColliders()},(_,i)=>b.collider(i)).find(c=>!c.isSensor());
  const read=()=>{
   // Both transforms are level, with identity rotation and a 5 m vertical offset.
   const p=a.translation(),q=b.translation(),local=hull.translationWrtParent(),center=hull.translation();
   return {attached:w.isVehicleAttached(child),dynamic:b.isDynamic(),
    poseError:Math.hypot(q.x-p.x,q.y-p.y-5,q.z-p.z),
    hullError:Math.hypot(q.x+local.x-center.x,q.y+local.y-center.y,q.z+local.z-center.z)};
  };
  const attach=()=>w.attachVehicleToVehicle(child,parent,{x:0,y:0,z:5},{x:0,y:0,z:0});
  w.controlMovableVehiclePart(parent,.25);attach();
  const immediate=read();
  await advance();
  attach();await advance();
  const held=read();
  // Observe the last link releasing before another Rapier step can mask stale geometry.
  let released:ReturnType<typeof read>|undefined;
  const prior=truck.afterStep;
  truck.afterStep=function(...args:any[]){
   if(!released&&!w.isVehicleAttached(child))released=read();
   return prior.apply(this,args);
  };
  try{
   const p=a.translation(),to={...p,x:p.x+6};
   a.setTranslation(to,true);a.setNextKinematicTranslation(to);
   w.controlMovableVehiclePart(parent,.5);
   await advance();
  }finally{truck.afterStep=prior;}
  return {immediate,held,released,faults:g.state().subsystemFaults};
 });
 console.log('Dumper hull sync',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.held).toMatchObject({attached:true,dynamic:false});
 expect(result.held.hullError).toBeLessThan(.001);
 for(const phase of ['immediate','released'] as const){
  const state=result[phase];
  expect(state).toMatchObject({attached:false,dynamic:true});
  expect(state!.poseError).toBeLessThan(.001);
  expect.soft(state!.hullError,phase).toBeLessThan(.001);
 }
});

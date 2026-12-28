import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const main=readFileSync('public/play/world/files/scripts/main.scm');

for(const preload of [true,false])test('STEAL4 0939 attaches the Club inside the open container '+(preload?'before its first draw':'after original CREATE_CAR'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 // 00AA and 0407 from the tipping branch. In the preloaded case,
 // query immediately after 0939, before 050E can yield for collision.
 const query=Array.from(main.subarray(1790770,1790861));
 const result=await page.evaluate(async({attach,query,release,preload})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects;
  // Preload l84 so the CREATE_OBJECT...ATTACH block cannot yield for vehicle streaming.
  let car=0;
  if(preload){
   car=w.createCar(589,0,0,0);
   await m.vehicles.whenSettled(car);
  }
  const run=(code:number[],start=0,box=0)=>{
   const space=new Uint8Array(start+code.length+2);
   space.set(code,start);
   space[start+code.length]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(84*4,car,true);
   if(box){
    t.locals.setInt32(101*4,box,true);
    t.locals.setInt32(135*4,1,true);
   }
   if(car)t.run(g.gameTimeMs(),100,1);
   return t.locals;
  };
  const wait=async(done:()=>boolean)=>{
   const end=performance.now()+15000;
   while(!done()){
    if(performance.now()>end)throw Error('STEAL4 container did not reach expected state');
    await new Promise(requestAnimationFrame);
   }
  };
  const locals=run(attach);
  if(!preload)await wait(()=>locals.getInt32(135*4,true)===1);
  car=locals.getInt32(84*4,true);
  const club=m.vehicles.entity(car),b=club.body,box=locals.getInt32(101*4,true),obj=o.at(box);
  const body=()=>g.scriptObjectViews()?.bodyOf(box);
  const read=()=>{
   const {position,right,forward,up}=w.vehicleMatrix(car),basis=o.matrix(box);
   const error=(a:any,b:any)=>Math.hypot(a.x+b.x,a.y+b.y,a.z+b.z);
   const root=club.car.root,drawn=root.quaternion,q=b.rotation();
   // Read the matrix without forcing a compose. The car disables automatic updates.
   const e=root.matrix.elements;
   return {attached:w.isVehicleAttached(car),kinematic:b.isKinematic(),materialized:!!body(),enabled:body()?.isEnabled(),
    visible:g.scriptObjectViews()?.groupFor(box)?.visible,carVisible:root.visible,position,
    drawError:Math.hypot(root.position.x-position.x,root.position.y-position.z,root.position.z+position.y),
    drawAlignment:Math.abs(drawn.x*q.x+drawn.y*q.y+drawn.z*q.z+drawn.w*q.w),
    matrixError:Math.hypot(e[12]-position.x,e[13]-position.z,e[14]+position.y),
    matrixFacing:Math.hypot(e[8]+forward.x,e[9]+forward.z,e[10]-forward.y),
    offsetError:Math.hypot(...['x','y','z'].map(k=>position[k]-obj.position[k]+.8*basis.up[k])),
    rotationError:Math.max(error(right,basis.right),error(forward,basis.forward),Math.hypot(up.x-basis.up.x,up.y-basis.up.y,up.z-basis.up.z))};
  };
  const instant=read();
  const measured=preload?locals:run(query);
  const point=[292,296,300].map(i=>r.globals.getFloat32(i,true));
  const forward=[179,180,181].map(i=>measured.getFloat32(i*4,true));
  await wait(()=>!!body()&&locals.getInt32(135*4,true)===1);
  const flag=locals.getInt32(135*4,true);
  const streamed=read();
  o.setAreaVisible(box,3);
  await wait(()=>!body()?.isEnabled());
  o.setPosition(box,{x:-1621,y:77,z:8});
  o.setRotation(box,70,12,130);
  const now=g.gameTimeMs();
  await wait(()=>g.gameTimeMs()>=now+100);
  const hidden=read();
  o.setAreaVisible(box,0);
  await wait(()=>!!body()?.isEnabled());
  const visibleAt=g.gameTimeMs();
  await wait(()=>g.gameTimeMs()>=visibleAt+100);
  const shown=read();
  // The original tip-angle branch includes a local jump to 26336. Keep it
  // at its original mission-relative address through 0684 and the phase change.
  const after=run(release,26034,box);
  return {model:club.modelId,instant,streamed,hidden,shown,detached:read(),flag,point,forward,
   angle:after.getFloat32(46*4,true),phase:after.getInt32(135*4,true),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{preload,query,attach:[...main.subarray(1768813,1768853),...main.subarray(1771512,1771537),
  ...(preload?[]:main.subarray(1771537,1771588)),...main.subarray(1771588,1771626),
  ...(preload?query:[]),...main.subarray(1771626,1771641)],release:Array.from(main.subarray(1790635,1790937))});
 console.log('STEAL4',JSON.stringify(result));
 expect(errors).toEqual([]);
 if(preload)expect(result.instant.materialized).toBe(false);
 expect(result).toMatchObject({model:589,flag:1,phase:2,faults:[],streamed:{visible:true,enabled:true},
  hidden:{visible:false,enabled:false},shown:{visible:true,carVisible:true,enabled:true},detached:{attached:false,kinematic:false}});
 for(const state of [result.instant,result.streamed,result.hidden,result.shown]){
  expect(state).toMatchObject({attached:true,kinematic:true});
  expect(state.offsetError).toBeLessThan(.0002);
  expect(state.rotationError).toBeLessThan(.00001);
 }
 expect(result.angle).toBeGreaterThan(120);
 for(const state of [result.instant,result.shown]){
  expect(state.carVisible).toBe(true);
  expect(state.drawError).toBeLessThan(.0002);
  expect(state.drawAlignment).toBeCloseTo(1,5);
  expect(state.matrixError).toBeLessThan(.0002);
  expect(state.matrixFacing).toBeLessThan(.00001);
 }
 const heading=20.779499*Math.PI/180;
 [-1620.937866,75.419502,3.3].forEach((v,k)=>expect(result.point[k]).toBeCloseTo(v,3));
 [Math.sin(heading),-Math.cos(heading),0].forEach((v,k)=>expect(result.forward[k]).toBeCloseTo(v,3));
});

test('TORENO2 0683 holds CJ’s PCJ-600 alongside the moving tanker until 0684',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({attach,release})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const cab=m.vehicles.create(514,{x:2470,y:-1664,z:-100},0),bike=m.vehicles.create(461,{x:2466,y:-1662,z:-100},20);
  await Promise.all([cab,bike].map(h=>m.vehicles.whenSettled(h)));
  const truck=m.vehicles.entity(cab),body=m.vehicles.entity(bike).body;
  const wait=async(done:()=>boolean)=>{
   const end=performance.now()+15000;
   while(!done()){
    if(performance.now()>end)throw Error('TORENO2 tanker did not reach expected state');
    await new Promise(requestAnimationFrame);
   }
  };
  await wait(()=>truck.wheelsOnGround===4&&body.isEnabled());
  w.warpPedIntoCar(1,bike);
  const run=(code:number[])=>{
   const t=r.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(34*4,cab,true);
   t.locals.setInt32(36*4,bike,true);
   t.run(g.gameTimeMs(),100,1);
   return t.locals;
  };
  const read=()=>{
   const p=w.vehicleMatrix(cab),b=w.vehicleMatrix(bike),axes=['x','y','z'];
   const offsetError=Math.hypot(...axes.map(k=>p.position[k]-2.692*p.right[k]+2.484*p.forward[k]-p.up[k]-b.position[k]));
   const rotationError=Math.max(...['right','forward','up'].map(row=>Math.hypot(...axes.map(k=>b[row][k]-p[row][k]))));
   return {attached:w.isVehicleAttached(bike),kinematic:body.isKinematic(),rider:w.pedVehicle(1)===bike,
    offsetError,rotationError,position:b.position,speed:w.getCarSpeedVector(bike),truck:w.getCarSpeedVector(cab)};
  };
  w.setVehicleForwardSpeed(cab,8);
  const phase=run(attach).getInt32(41*4,true),held=read();
  await wait(()=>w.vehiclePosition(bike).y-held.position.y>1);
  const moving=read();
  const step=run(release).getInt32(42*4,true);
  return {phase,step,held,moving,dropped:read(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{attach:Array.from(main.subarray(1930218,1930284)),release:Array.from(main.subarray(1932179,1932215))});
 console.log('TORENO2',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({phase:3,step:3,dropped:{attached:false,kinematic:false,rider:true},faults:[]});
 for(const state of [result.held,result.moving]){
  expect(state).toMatchObject({attached:true,kinematic:true,rider:true});
  expect(state.offsetError).toBeLessThan(.0003);
  expect(state.rotationError).toBeLessThan(.00001);
 }
 expect(result.moving.speed.y).toBeGreaterThan(1);
 expect(result.dropped.speed).toEqual(result.dropped.truck);
});

test('DES10 0683 keeps the Rhino on carriage 4 as the mission train moves',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2110,2694,11));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 // Keep the original train creation, speed, spawn coordinates, carriage index,
 // Rhino creation and 0683. Omit the unrelated soldiers and crates.
 const result=await page.evaluate(async code=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.start(0,[],{space:Uint8Array.from(code),mission:true}).thread;
  t.usesMissionCleanup=false;
  t.thisMustBeTheOnlyMissionRunning=false;
  const end=performance.now()+30000;
  while(!(t.wakeTime>g.gameTimeMs()+50000)){
   if(performance.now()>end)throw Error('DES10 stopped at '+t.ip);
   await new Promise(requestAnimationFrame);
  }
  const l=(i:number)=>t.locals.getInt32(i*4,true),engine=l(58),carriage=l(62),tank=l(103);
  const read=()=>{
   const a=w.vehicleMatrix(carriage),b=w.vehicleMatrix(tank),axes=['x','y','z'];
   const gap=(row:string)=>Math.hypot(...axes.map(k=>a[row][k]-b[row][k]));
   return {attached:w.isVehicleAttached(tank),position:b.position,offsetError:gap('position'),
    rotationError:Math.max(gap('right'),gap('forward'),gap('up'))};
  };
  const first=read(),start=g.gameTimeMs();
  while(g.gameTimeMs()<start+1000)await new Promise(requestAnimationFrame);
  const last=read();
  return {model:m.vehicles.entity(tank).modelId,carriage:w.trainCarriage(engine,4)===carriage,
   first,last,distance:Math.hypot(last.position.x-first.position.x,last.position.y-first.position.y),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },[...main.subarray(2035692,2035743),...main.subarray(2035759,2035783),...main.subarray(2036978,2036988),
  ...main.subarray(2037020,2037082),1,0,1,0x60,0xea,0,0]);
 console.log('DES10',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({model:432,carriage:true,faults:[]});
 for(const state of [result.first,result.last]){
  expect(state.attached).toBe(true);
  expect(state.offsetError).toBeLessThan(.0003);
  expect(state.rotationError).toBeLessThan(.00001);
 }
 expect(result.distance).toBeGreaterThan(3);
});

test('STEAL4 0939 releases a car if DELETE_OBJECT runs before the container materializes',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async({attach,remove})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const car=w.createCar(589,0,0,0);
  await m.vehicles.whenSettled(car);
  const body=m.vehicles.entity(car).body;
  const run=(code:number[],slot:number,handle:number)=>{
   const t=r.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(slot*4,handle,true);
   t.run(g.gameTimeMs(),100,1);
   return t.locals;
  };
  const box=run(attach,84,car).getInt32(101*4,true);
  const read=()=>({attached:w.isVehicleAttached(car),dynamic:body.isDynamic(),exists:r.game.objects.exists(box),
   materialized:!!g.scriptObjectViews()?.bodyOf(box)});
  const before=read();
  // Substitute our container for the old one named by this mission's 0108.
  run(remove,104,box);
  const after=read(),now=g.gameTimeMs();
  while(g.gameTimeMs()<now+100)await new Promise(requestAnimationFrame);
  return {before,after,later:read(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{attach:[...main.subarray(1768813,1768853),...main.subarray(1771512,1771537),...main.subarray(1771588,1771626)],
  remove:Array.from(main.subarray(1771507,1771512))});
 console.log('STEAL4 deletion',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.before).toEqual({attached:true,dynamic:false,exists:true,materialized:false});
 expect(result.after).toEqual({attached:false,dynamic:true,exists:false,materialized:false});
 expect(result.later).toEqual(result.after);
 expect(result.faults).toEqual([]);
});

test('a paused 0939 load keeps 0519 and explicit velocity writes until the next world step',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects;
  const box=o.create('KMB_CONTAINER_OPEN',{x:2470,y:-1664,z:28},{external:false,missionCleanup:false}).handle;
  const car=w.createCar(589,2460,-1666,15);
  await m.vehicles.whenSettled(car);
  while(!g.scriptObjectViews()?.bodyOf(box))await new Promise(requestAnimationFrame);
  o.setVelocity(box,{x:3,y:0,z:0});
  w.attachCarToObject(car,box,0,0,-.8,0,0,180);
  const read=()=>({time:g.gameTimeMs(),speed:w.getCarSpeedVector(car),parent:o.getVelocity(box)});
  const pause=async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);};
  w.setTimeScale(0);
  try{
   await pause();
   const attached=read();
   w.freezeVehiclePosition(car,true);
   const frozen=read();
   await pause();
   const held=read();
   w.setVehicleForwardSpeed(car,7);
   const written=read();
   await pause();
   const still=read();
   w.setTimeScale(1);
   while(g.gameTimeMs()===still.time)await new Promise(requestAnimationFrame);
   return {attached,frozen,held,written,still,resumed:read(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  }finally{w.setTimeScale(1);}
 });
 console.log('0939 paused',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.attached.speed.x).toBeCloseTo(3,5);
 expect(Math.hypot(result.frozen.speed.x,result.frozen.speed.y,result.frozen.speed.z)).toBe(0);
 expect(result.held).toEqual(result.frozen);
 expect(result.written.speed.y).toBeCloseTo(-7,5);
 expect(result.still).toEqual(result.written);
 expect(result.resumed.speed).toEqual(result.resumed.parent);
});

for(const wreck of [false,true])test('STEAL4 BREAK_OBJECT '+(wreck?'skips detach and explosion for a wreck':'releases the Club before exploding it'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 const result=await page.evaluate(async({create,drop,wreck})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects;
  const thread=(code:number[],start:number)=>{
   const space=new Uint8Array(start+code.length+2);
   space.set(code,start);space[start+code.length]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   return t;
  };
  const setup=thread(create,2528);
  setup.run(g.gameTimeMs(),100,1);
  // The crane picked l92. Stage the collision with l106 holding that
  // container and l84 already loaded, immediately before the original 0939.
  const box=setup.locals.getInt32(92*4,true),obj=o.at(box);
  const car=w.createCar(589,0,0,0);
  const club=await m.vehicles.whenSettled(car);
  while(!g.scriptObjectViews()?.bodyOf(box))await new Promise(requestAnimationFrame);
  if(wreck)w.explodeVehicle(car);
  const t=thread(drop,6571);
  t.locals.setInt32(84*4,car,true);
  t.locals.setInt32(106*4,box,true);
  const events:string[]=[];
  const read=()=>({attached:w.isVehicleAttached(car),dynamic:club.body.isDynamic(),wrecked:club.wrecked,
   sorted:g.sortedOutCollisions().includes(box),ignored:g.sim.ignoresPair(club.body,g.scriptObjectViews().bodyOf(box)),
   broken:obj.broken,visible:obj.visible,collision:obj.usesCollision});
  // Observe the two guarded commands without splitting the native conditional.
  const detach=w.detachVehicle,explode=w.explodeVehicle;
  let before,detached;
  w.detachVehicle=(...args:any[])=>{events.push('detach');before=read();return detach(...args);};
  w.explodeVehicle=(...args:any[])=>{events.push('explode');detached=read();return explode(...args);};
  let status;
  try{status=t.run(g.gameTimeMs(),100,1);}
  finally{w.detachVehicle=detach;w.explodeVehicle=explode;}
  const after=read();
  const broken=o.broken.some((b:any)=>b.handle===box&&b.justFaces);
  const phase=[139,140].map(i=>t.locals.getInt32(i*4,true));
  const now=g.gameTimeMs();
  while(g.gameTimeMs()<now+100)await new Promise(requestAnimationFrame);
  return {status,events,before,detached,after,broken,phase,visible:g.scriptObjectViews()?.groupFor(box)?.visible,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{create:Array.from(main.subarray(1767129,1767162)),drop:Array.from(main.subarray(1771172,1771282)),wreck});
 console.log('STEAL4 break',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({status:'terminated',phase:[2,1],broken:true,visible:false,faults:[]});
 const held={attached:true,dynamic:false,sorted:true,ignored:true,broken:true,visible:false,collision:false};
 expect(result.events).toEqual(wreck?[]:['detach','explode']);
 if(!wreck){
  expect(result.before).toMatchObject({...held,wrecked:false});
  expect(result.detached).toMatchObject({...held,attached:false,dynamic:true,wrecked:false});
 }
 expect(result.after).toMatchObject({...held,attached:wreck,dynamic:!wreck,wrecked:true});
});

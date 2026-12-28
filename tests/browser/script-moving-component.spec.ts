import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('script-controlled loader parts move their original COL and visible frames without changing shared assets',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const handles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  return [530,486,443,406].map((id,i)=>m.vehicles.create(id,{x:p.x+15+i*12,y:p.y,z:p.z+10}));
 });
 await page.waitForFunction(hs=>hs.every(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h)),handles,{timeout:90000});
 const samples=await page.evaluate(async hs=>{
  const dependencies='/tests/fixtures/native-render-dependencies.ts', {RAPIER,THREE}=await import(/* @vite-ignore */ dependencies),g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  return hs.map(h=>{
   const car=m.vehicles.entity(h),original=car.assets.collision,frame=car.car.root.getObjectByName('misc_a'),rest=frame.matrix.clone();
   const meshEntry=[...car.car.sources].find(([,s]:any)=>s.kind==='mesh'&&s.component!=='fixed') as any,source=meshEntry[1].mesh,collider=g.sim.world.getCollider(meshEntry[0]),before=[...source.positions];
   // Test at a front-most moving triangle, away from the stationary chassis.
   let index=-1,front=-Infinity;
   for(let t=0;t<original.mesh.materials.length;t++)if(original.mesh.materials[t]===65){const ids=[0,1,2].map(i=>original.mesh.indices[t*3+i]*3),y=ids.reduce((v,i)=>v+original.mesh.positions[i+1],0)/3;if(y>front){front=y;index=t;}}
   if(index<0)throw new Error(`No surface-65 triangle on ${car.modelId}`);
   const ids=[0,1,2].map(i=>original.mesh.indices[index*3+i]*3),point=[0,1,2].map(a=>ids.reduce((v,i)=>v+original.mesh.positions[i+a],0)/3);
   let physical:undefined|{old:boolean;raisedBefore:boolean;raisedAfter:boolean;oldAfter:boolean};
   if(car.modelId===530){
    const toWorld=(z:number)=>new THREE.Vector3(point[0],z,-point[1]).applyQuaternion(car.car.body.rotation()).add(car.car.body.translation());
    const hit=(z:number)=>collider.intersectsShape(new RAPIER.Ball(.01),toWorld(z),{x:0,y:0,z:0,w:1});
    physical={old:hit(point[2]),raisedBefore:hit(point[2]+1.5),raisedAfter:false,oldAfter:false};
    w.controlMovableVehiclePart(h,1);physical.raisedAfter=hit(point[2]+1.5);physical.oldAfter=hit(point[2]);
   }else w.controlMovableVehiclePart(h,1);
   const raised=w.getCarMovingComponentOffset(h),changed=source.positions.some((v:number,i:number)=>v!==before[i]),drawn=frame.matrix.elements.some((v:number,i:number)=>v!==rest.elements[i]);
   w.controlMovableVehiclePart(h,.5);const half=w.getCarMovingComponentOffset(h);
   w.controlMovableVehiclePart(h,0);const reset=[...source.positions].every((v,i)=>Math.abs(v-before[i])<1e-5),drawReset=frame.matrix.elements.every((v:number,i:number)=>Math.abs(v-rest.elements[i])<1e-6);
   const untouched=original.mesh.positions.every((v:number,i:number)=>v===before[i]);
   return {model:car.modelId,raised,half,changed,drawn,reset,drawReset,untouched,physical};
  });
 },handles);
 console.log('moving parts',JSON.stringify(samples));
 for(const s of samples){expect(s.changed).toBe(true);expect(s.drawn).toBe(true);expect(s.reset).toBe(true);expect(s.drawReset).toBe(true);expect(s.untouched).toBe(true);expect(s.half).toBeCloseTo(s.raised/2,6);}
 const forklift=samples.find(s=>s.model===530)!;expect(forklift.raised).toBeCloseTo(1.5,6);
 expect(forklift.physical).toEqual({old:true,raisedBefore:false,raisedAfter:true,oldAfter:false});
 expect(samples.find(s=>s.model===443)!.raised).toBeCloseTo(-.25,6);expect(samples.find(s=>s.model===486)!.raised).toBeCloseTo(.5,6);expect(samples.find(s=>s.model===406)!.raised).toBeCloseTo(.5,6);
 // The same mechanism must respond to the real car-gun pad, not only direct script calls.
 const h=handles[0];await page.evaluate(h=>{const m=(window as any).__game.missionForProfiling();m.runtime.world.taskWarpCharIntoCarAsDriver(1,h);},h);
 await expect.poll(()=>page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).occupied,h)).toBe(true);
 const offset=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.getCarMovingComponentOffset(h),h);
 await page.keyboard.down('Numpad2');await expect.poll(offset,{timeout:10000}).toBeGreaterThan(.25);await page.keyboard.up('Numpad2');
 const high=await offset();await page.keyboard.down('Numpad8');await expect.poll(offset,{timeout:10000}).toBeLessThan(high-.1);await page.keyboard.up('Numpad8');
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,false));const held=await offset();
 await page.keyboard.down('Numpad2');await page.waitForTimeout(500);await page.keyboard.up('Numpad2');expect(await offset()).toBe(held);
 expect(errors).toEqual([]);
});

for(const {frozen,slope} of [{frozen:false,slope:0},{frozen:true,slope:0},{frozen:false,slope:.07}])
test(`forklift tines ${frozen?'leave a frozen crate in place':slope?'lift and carry a crate across a four-degree cross-slope':'lift, carry and lower a settled Ryder2 crate fixture'}`,async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);await stageGroveStreet(page);
 const setup=await page.evaluate(async slope=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  // Keep the cargo fixture clear of Grove Street's curbs and road camber.
  const at={x:p.x+10,y:p.y+2,z:p.z+8},rotation={x:0,y:0,z:Math.sin(slope/2),w:Math.cos(slope/2)};
  const ground=g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(7,.25,7).setTranslation(at.x,at.z-.25,-at.y).setRotation(rotation));
  const car=m.vehicles.create(530,at);
  return {car,at,rotation,ground:ground.handle};
 },slope);

 await page.waitForFunction(car=>{
  const v=(window as any).__game.missionForProfiling().vehicles.entity(car),velocity=v?.body.linvel();
  return !!v&&v.wheelsOnGround>=3&&Math.hypot(velocity.x,velocity.y,velocity.z)<.1;
 },setup.car,{timeout:60000});
 await page.evaluate(({car,rotation})=>{
  const v=(window as any).__game.missionForProfiling().vehicles.entity(car);
  v.body.setRotation(rotation,true);v.body.setLinvel({x:0,y:0,z:0},true);v.body.setAngvel({x:0,y:0,z:0},true);
 },setup);
 const box=await page.evaluate(({at,frozen})=>{
  const m=(window as any).__game.missionForProfiling(),objects=m.runtime.game.objects;
  const box=objects.create('CJ_CARDBRD_PICKUP',{...at,x:at.x+4},{external:false,missionCleanup:false}).handle;
  objects.setMass(box,1000);objects.setTurnMass(box,1000);objects.freezePosition(box,frozen);objects.setDynamic(box,false);
  return box;
 },{at:setup.at,frozen});
 await page.waitForFunction(box=>{
  const g=(window as any).__game,v=g.scriptObjectViews();
  return v.bodyOf(box)&&v.modelBounds('CJ_CARDBRD_PICKUP');
 },box,{timeout:60000});
 const handles={car:setup.car,box};
 const fixture=await page.evaluate(async({car,box})=>{
  const dependencies='/tests/fixtures/native-render-dependencies.ts',{THREE}=await import(/* @vite-ignore */ dependencies);
  const g=(window as any).__game,m=g.missionForProfiling(),objects=m.runtime.game.objects,loader=m.vehicles.entity(car);
  const mesh=loader.assets.collision.mesh,points:number[][]=[];
  for(let t=0;t<mesh.materials.length;t++)if(mesh.materials[t]===65){
   for(let j=0;j<3;j++){const i=mesh.indices[3*t+j]*3;points.push([...mesh.positions.slice(i,i+3)]);}
  }
  if(!points.length)throw new Error('Forklift has no surface-65 triangles');
  const front=Math.max(...points.map(p=>p[1])),top=Math.max(...points.filter(p=>p[1]>front-.5).map(p=>p[2]));
  // Center the crate on the marked tine surface, clear of the vertical heel face.
  const p=new THREE.Vector3(0,top,-(front-.54)).applyQuaternion(loader.body.rotation()).add(loader.body.translation());
  const bounds=g.scriptObjectViews().modelBounds('CJ_CARDBRD_PICKUP');
  const position={x:p.x,y:-p.z,z:p.y-.05-bounds.min.z};
  objects.setPosition(box,position);
  m.runtime.world.taskWarpCharIntoCarAsDriver(1,car);
  return position;
 },handles);
 const start=fixture;
 await expect.poll(()=>page.evaluate(car=>(window as any).__game.missionForProfiling().vehicles.entity(car).occupied,handles.car)).toBe(true);
 const probe=await page.evaluateHandle(({box,car,ground,frozen})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),object=m.runtime.game.objects.at(box);
  const body=g.scriptObjectViews().bodyOf(box),loader=m.vehicles.entity(car);
  type Pair=import('@dimforge/rapier3d-compat').TempContactManifold;
  const contacts=()=>{
   let n=0;
   for(let i=0;i<body.numColliders();i++)for(let j=0;j<loader.body.numColliders();j++){
    const crate=body.collider(i),vehicle=loader.body.collider(j);
    const source=loader.car.sources.get(vehicle.handle);
    if(source?.kind!=='mesh')continue;
    g.sim.world.contactPair(vehicle,crate,(manifold:Pair,flipped:boolean)=>{
     const face=flipped?manifold.subshape2():manifold.subshape1();
     if(source.mesh.materials[face]===65)n+=manifold.numContacts();
    });
   }
   return n;
  };
  // The physical pickup and the first filtered step can occur in one rendered
  // frame. Observe both before Playwright polls for the raised crate.
  const step=loader.afterStep;
  let pickup=0,carryContacts=0,filteredSteps=0,released=false,groundImpulse=0;
  if(!frozen)loader.afterStep=function(seconds:number){
   const before=this.carriesLoad(body.handle);
   step.call(this,seconds);
   const after=this.carriesLoad(body.handle);
   if(!before)pickup+=contacts();
   if(before&&after){carryContacts+=contacts();filteredSteps++;}
   if(before&&!after&&this.movingComponentOffset()===0&&body.isDynamic())released=true;
   if(released&&!groundImpulse)for(let i=0;i<body.numColliders();i++){
    g.sim.world.contactPair(body.collider(i),g.sim.world.getCollider(ground),(pair:Pair)=>{
     for(let j=0;j<pair.numContacts();j++)groundImpulse+=pair.contactImpulse(j);
    });
   }
  };
  return {sample(){
   const p=loader.body.translation(),{x,y,z}=object.position;
   return {x,y,z,carX:p.x,carY:-p.z,static:object.isStatic,offset:loader.movingComponentOffset(),movingContacts:contacts(),
    attached:m.runtime.world.objectIsAttached(box),carried:loader.carriesLoad(body.handle),pickup,carryContacts,filteredSteps,released,groundImpulse};
  },dispose(){if(!frozen)loader.afterStep=step;}};
 },{...handles,ground:setup.ground,frozen});
 const sample=()=>probe.evaluate(p=>p.sample());
 await expect.poll(async()=>(await sample()).z).toBeCloseTo(start.z,4);
 expect(await sample()).toMatchObject({static:true,offset:0,movingContacts:0});
 await page.keyboard.down('Space');
 await page.keyboard.down('Numpad2');
 try {
  await expect.poll(async()=>(await sample())[frozen?'movingContacts':'pickup'],{timeout:10000}).toBeGreaterThan(0);
  await expect.poll(async()=>(await sample()).offset,{timeout:10000}).toBeGreaterThan(.65);
  const raised=await sample();
  if(frozen){
   expect(raised.static).toBe(true);expect(raised.z).toBeCloseTo(start.z,4);
  }else{
   expect(raised.static).toBe(false);expect(raised.z-start.z,JSON.stringify({start,raised})).toBeGreaterThan(.25);
   await page.keyboard.up('Numpad2');
   // Hold well beyond eleven 30 Hz rest checks. A load supported by
   // surface 65 must not freeze in space when the truck begins moving.
   const hold=await page.evaluate(async({box})=>{
    const g=(window as any).__game,load=g.missionForProfiling().runtime.game.objects.at(box);
    const until=g.gameTimeMs()+1200;
    let lowest=load.position.z,settled=false;
    while(g.gameTimeMs()<until){
     await new Promise(requestAnimationFrame);
     lowest=Math.min(lowest,load.position.z);
     settled||=load.isStatic;
    }
    return {settled,lowest};
   },handles);
   expect(hold.settled).toBe(false);
   expect(hold.lowest-start.z).toBeGreaterThan(.25);
   const held=await sample();
   expect(held.z-start.z).toBeGreaterThan(.25);
   expect(held).toMatchObject({attached:true,carried:true,movingContacts:0,carryContacts:0});
   expect(held.filteredSteps).toBeGreaterThan(0);
   await page.keyboard.up('Space');
   await page.keyboard.down('KeyW');
   try {
    await expect.poll(async()=>{
     const {carX,carY}=await sample();
     return Math.hypot(carX-held.carX,carY-held.carY);
    },{timeout:5000}).toBeGreaterThan(.8);
   } finally {
    await page.keyboard.up('KeyW');
    await page.keyboard.down('Space');
   }
   const carried=await sample();
   expect(Math.hypot(carried.x-held.x,carried.y-held.y)).toBeGreaterThan(.4);
   expect(carried.z-start.z).toBeGreaterThan(.25);
   expect(carried).toMatchObject({attached:true,carried:true,movingContacts:0,carryContacts:0});
   expect(carried.filteredSteps).toBeGreaterThan(held.filteredSteps);
   await page.keyboard.down('Numpad8');
   try {
    await expect.poll(async()=>(await sample()).offset,{timeout:10000}).toBe(0);
    await expect.poll(async()=>(await sample()).z,{timeout:10000}).toBeLessThan(carried.z-.25);
    await expect.poll(async()=>(await sample()).groundImpulse,{timeout:5000}).toBeGreaterThan(0);
    expect(await sample()).toMatchObject({attached:false,carried:false,released:true,carryContacts:0});
   } finally {
    await page.keyboard.up('Numpad8');
   }
  }
 } finally {
  await page.keyboard.up('Numpad2');
  await page.keyboard.up('Space');
  await probe.evaluate(p=>p.dispose());
  await probe.dispose();
 }
 expect(errors).toEqual([]);
});

test('forklift drives into and lifts a grounded Ryder2 crate on streamed dock terrain',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 const crate={x:2780.851,y:-2392.737,z:13.230};
 await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game,game=g.missionForProfiling().runtime.game;
  game.carDensityMultiplier=0;game.pedDensityMultiplier=0;
  g.placePlayer(x+5,z,-y+5);
 },crate);
 await page.waitForFunction(({x,y})=>{
  const ground=(window as any).__game.groundAt(x,-y,13);
  return ground!==null&&ground>12.5&&ground<12.8;
 },crate,{timeout:60000});
 const handles=await page.evaluate(crate=>{
  const m=(window as any).__game.missionForProfiling(),objects=m.runtime.game.objects;
  const box=objects.create('CJ_CARDBRD_PICKUP',crate,{external:false,missionCleanup:false}).handle;
  objects.setMass(box,1000);objects.setTurnMass(box,1000);objects.freezePosition(box,false);objects.setDynamic(box,false);
  const car=m.vehicles.create(530,{x:crate.x,y:crate.y-4,z:crate.z+.5});
  return {box,car};
 },crate);
 await page.waitForFunction(({car,box})=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car);
  return !!v?.isForkObjectCollider&&v.wheelsOnGround>=3&&g.scriptObjectViews().bodyOf(box);
 },handles,{timeout:60000});
 const filter=await page.evaluate(({car,box})=>{
  const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car),state=v.movingComponent;
  const crate=g.scriptObjectViews().bodyOf(box),body=v.body;
  const handles=[...v.car.sources.entries()] as [number,import('../../src/simulation/nativeCollision').NativeCollisionSource][];
  const fork=handles.find(([,s])=>s.kind==='mesh'&&s.component==='moving')![0];
  const chassis=handles.find(([,s])=>s.kind==='mesh'&&s.component==='fixed')![0];
  const {filterContactPair}=g.sim.physicsHooks;
  const suppressed=(self:number,other=crate.collider(0).handle,otherBody=crate.handle)=>
   filterContactPair(self,other,body.handle,otherBody)===null;
  const before={angle:state.angle,previous:state.previous};
  try{
   const lowered=suppressed(fork),chassisSuppressed=suppressed(chassis);
   const playerSuppressed=suppressed(fork,g.sim.playerCollider.handle,g.sim.playerBody.handle);
   state.angle=1;
   const lifting=suppressed(fork);
   state.angle=0;state.previous=1;
   const justLowered=suppressed(fork);
   state.previous=0;
   return {lowered,chassisSuppressed,playerSuppressed,lifting,justLowered,settled:suppressed(fork)};
  }finally{Object.assign(state,before);}
 },handles);
 expect(filter).toEqual({lowered:true,chassisSuppressed:false,playerSuppressed:false,lifting:false,justLowered:false,settled:true});
 await page.evaluate(car=>{
  const m=(window as any).__game.missionForProfiling();m.runtime.world.taskWarpCharIntoCarAsDriver(1,car);
 },handles.car);
 const sample=()=>page.evaluate(({car,box})=>{
  const m=(window as any).__game.missionForProfiling(),v=m.vehicles.entity(car),load=m.runtime.game.objects.at(box);
  const w=m.runtime.world;
  return {gap:load.position.y+v.body.translation().z,height:load.position.z,static:load.isStatic,occupied:v.occupied,
   seated:w.pedIsSittingInCar(1,car),status:w.scriptTaskStatus(1,0x072a),offset:v.movingComponentOffset()};
 },handles);
 await expect.poll(sample).toMatchObject({occupied:true,seated:true,status:7,static:true,offset:0});
 try{
  // At full throttle the chassis reaches the crate near a 1.54 m gap.
  // Allow for braking distance and stop with only the lowered tines underneath.
  await page.evaluate(async({car,box})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),loader=m.vehicles.entity(car),load=m.runtime.game.objects.at(box);
   const key=(type:string,code:string)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
   key('keydown','KeyW');
   const deadline=g.gameTimeMs()+5000;
   try{
    while(load.position.y+loader.body.translation().z>2.1){
     if(g.gameTimeMs()>deadline)throw new Error('Fully lowered tines could not reach the crate');
     await new Promise(requestAnimationFrame);
    }
   }finally{key('keyup','KeyW');key('keydown','Space');}
   while(Math.abs(loader.body.linvel().z)>.1){
    if(g.gameTimeMs()>deadline)throw new Error('Forklift failed to stop under the crate');
    await new Promise(requestAnimationFrame);
   }
  },handles);
  const stopped=await sample();
  expect(stopped).toMatchObject({static:true,offset:0});
  expect(stopped.gap).toBeGreaterThan(1.55);
  expect(stopped.gap).toBeLessThan(2.12); // Tine tips at 2.117 m in the forklift COL.
  await page.keyboard.down('Numpad2');
  await expect.poll(async()=>(await sample()).height,{timeout:7500}).toBeGreaterThan(crate.z+.25);
  await expect.poll(async()=>(await sample()).offset,{timeout:4000}).toBeGreaterThan(.9);
  const raised=await sample();
  expect(raised.static).toBe(false);
  expect(raised.height).toBeGreaterThan(crate.z+.25);
  await page.keyboard.up('Numpad2');
  const turn=await page.evaluate(async({car,box})=>{
   const g=(window as any).__game,loader=g.missionForProfiling().vehicles.entity(car),load=g.scriptObjectViews().bodyOf(box);
   const key=(code:string,down:boolean)=>document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
   const origin=loader.body.translation(),cargo=load.translation(),heading=loader.heading();
   const distance=(p:typeof origin,q:typeof origin)=>Math.hypot(p.x-q.x,p.z-q.z);
   const deadline=g.gameTimeMs()+7500;
   let carried=true,rotation=0,lowest=cargo.y;
   const frame=async()=>{
    if(g.gameTimeMs()>deadline)throw new Error('Dock forklift failed to reverse and stop');
    await new Promise(requestAnimationFrame);
    carried&&=loader.carriesLoad(load.handle);
    lowest=Math.min(lowest,load.translation().y);
    const dh=loader.heading()-heading;
    rotation=Math.abs(Math.atan2(Math.sin(dh),Math.cos(dh)));
   };
   key('Space',false);key('KeyS',true);key('KeyA',true);
   try{
    while(rotation<.6)await frame();
   }finally{key('KeyS',false);key('KeyA',false);key('Space',true);}
   while(Math.hypot(loader.body.linvel().x,loader.body.linvel().z)>.1)await frame();
   return {carried,rotation,lowest,travel:distance(loader.body.translation(),origin),cargo:distance(load.translation(),cargo)};
  },handles);
  console.log('Dock reverse',JSON.stringify({stopped,raised,turn}));
  expect(turn.carried).toBe(true);
  expect(turn.rotation).toBeGreaterThan(.5);
  expect(turn.travel).toBeGreaterThan(1);
  expect(turn.cargo).toBeGreaterThan(1);
  expect(turn.lowest).toBeGreaterThan(crate.z+.25);
 }finally{
  await page.keyboard.up('Numpad2');
  await page.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keyup',{code:'Space',bubbles:true})));
 }
 expect(errors).toEqual([]);
});

test.describe('touch loader controls',()=>{
 test.use({hasTouch:true});
 test('the Lift widget drives the forklift stick and releases it when the finger lifts',async({page})=>{
  test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
  await page.goto('/?touch=1');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
  await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
  const h=await page.evaluate(()=>{const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);return m.vehicles.create(530,{x:p.x+10,y:p.y,z:p.z+2});});
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.taskWarpCharIntoCarAsDriver(1,h),h);
  const lift=page.getByRole('button',{name:'Lift',exact:true});await expect(lift).toBeVisible();const b=(await lift.boundingBox())!;
  const drag=(type:string,y:number)=>lift.evaluate((button,{type,y,b})=>button.dispatchEvent(new PointerEvent(type,{pointerId:51,pointerType:'touch',clientX:b.x+b.width/2,clientY:y,bubbles:true,cancelable:true})),{type,y,b});
  const offset=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.getCarMovingComponentOffset(h),h);
  await drag('pointerdown',b.y+b.height/2);await drag('pointermove',b.y+b.height/2+b.width);
  await expect.poll(offset,{timeout:10000}).toBeGreaterThan(.2);await drag('pointerup',b.y+b.height/2+b.width);
  const after=await offset();await page.waitForTimeout(500);expect(await offset()).toBe(after);expect(errors).toEqual([]);
 });
});

test('the cement mixer rotates its original drum at the native rate and stops when wrecked',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const h=await page.evaluate(()=>{const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);return m.vehicles.create(524,{x:p.x+20,y:p.y,z:p.z+40});});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
 const result=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(h),a=car.car.root.getObjectByName('misc_a'),b=car.car.root.getObjectByName('misc_b');
  if(!a||!b)throw new Error('Cement mixer frames are missing');car.body.setEnabled(true);car.cementClock=0;car.cementDrumPhase=0;
  const positions=[...a.matrix.elements.slice(12,15),...b.matrix.elements.slice(12,15)],deltas:number[]=[];
  for(const fraction of [0,.5,1]){w.controlMovableVehiclePart(h,fraction);const old=car.cementDrumPhase;car.afterStep(1/30);deltas.push(car.cementDrumPhase-old);}
  const phase=car.cementDrumPhase,drawnA=[...a.matrix.elements],drawnB=[...b.matrix.elements],offset=w.getCarMovingComponentOffset(h);
  car.blowUp();car.afterStep(1/30);
  return {positions,afterPositions:[...a.matrix.elements.slice(12,15),...b.matrix.elements.slice(12,15)],deltas,phase,drawnA,drawnB,offset,wrecked:car.wrecked,afterPhase:car.cementDrumPhase};
 },h);
 expect(result.deltas[0]).toBeCloseTo(.01*50/30,7);expect(result.deltas[1]/result.deltas[0]).toBeCloseTo(2,6);expect(result.deltas[2]/result.deltas[0]).toBeCloseTo(3,6);
 const pitch=Math.fround(-Math.PI/18);expect(result.drawnA[6]).toBeCloseTo(Math.sin(pitch),6);
 expect(result.drawnB[0]).toBeCloseTo(Math.cos(result.phase),6);expect(result.drawnB[1]).toBeCloseTo(Math.sin(pitch)*Math.sin(result.phase),6);expect(result.drawnB[8]).toBeCloseTo(Math.sin(result.phase),6);
 expect(result.offset).toBe(0);expect(result.wrecked).toBe(true);expect(result.afterPhase).toBe(result.phase);expect(result.afterPositions).toEqual(result.positions);expect(errors).toEqual([]);
});

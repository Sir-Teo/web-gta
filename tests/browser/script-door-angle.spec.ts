import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('FINALEC reads the fire ladder’s raw seventh-door angle and moving pitch reaches its original frame',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});await endStoryMission(page);
 const h=await page.evaluate(()=>{const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);return m.vehicles.create(544,{x:p.x+20,y:p.y,z:p.z+40});});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
 const result=await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(h),body=car.body,frame=car.car.root.getObjectByName('misc_b');
  if(!frame)throw new Error('Fire ladder frame is missing');
  body.setEnabled(true);body.setRotation({x:0,y:0,z:0,w:1},true);body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
  car.previousSwingMotion=undefined;car.swingingClock=0;car.swingingChassis.angle=0;car.swingingChassis.angVel=0;
  w.controlMovableVehiclePart(h,.7);const pitch=[...frame.matrix.elements];
  car.afterStep(1/30);body.setLinvel({x:5,y:0,z:0},true);car.afterStep(1/30);
  const code=new Uint8Array([0x5f,9,1,0,0,0,0,4,6,3,0,0,0x4e,0]);new DataView(code.buffer).setInt32(3,h,true);
  const slot=m.runtime.start(0,[],{space:code});slot.thread.run(g.gameTimeMs(),1000,0);
  car.openDoor(2,.5);
  return {raw:slot.thread.locals.getFloat32(0,true),angle:car.swingingChassis.angle,alias:w.getDoorAngleRatio(h,8),ratio:car.swingingChassis.ratio,
   door:w.getDoorAngleRatio(h,2),expectedDoor:Math.fround(car.doors[2].angle),pitch,drawn:[...frame.matrix.elements],partAngle:car.movingComponent.angle,
   skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
 },h);
 expect(result.raw).toBe(Math.fround(-.05));expect(result.raw).toBe(result.angle);expect(result.alias).toBe(result.raw);expect(result.ratio).not.toBeCloseTo(result.raw,3);
 expect(result.door).toBe(result.expectedDoor);expect(result.door).toBeLessThan(0);
 const pitch=result.partAngle*Math.fround(-.0001);expect(result.pitch[6]).toBeCloseTo(Math.sin(pitch),6);expect(result.pitch[9]).toBeCloseTo(-Math.sin(pitch),6);
 expect(result.drawn[0]).toBeCloseTo(Math.cos(result.raw),6);expect(result.drawn[1]).toBeCloseTo(Math.sin(result.raw)*Math.cos(pitch),6);
 expect(result.skipped).toEqual([]);expect(result.gaveUp).toEqual([]);expect(errors).toEqual([]);
});

test('FINALEC keeps Sweet and the officer on the moving fire ladder and the roof guard on the cab',async({page},info)=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().player.grounded);
 const handles=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  m.runtime.game.specialCharacters.load(1,'SWEET');
  const truck=m.vehicles.create(544,{x:2494,y:-1666,z:13.4},0);
  const actors=[290,280,280].map((model,i)=>m.peds.create(i===0?23:24,model,{x:p.x+i+1,y:p.y,z:p.z}));
  return {truck,actors:actors as number[]};
 });
 await page.waitForFunction(({truck,actors})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(truck)&&actors.every(h=>m.peds.entity(h));
 },handles);
 // Use the original three ATTACH_CHAR_TO_CAR commands. Only the pool bindings are supplied here.
 await page.evaluate(async({truck,actors})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const code=new Uint8Array([2676882,2680305,2690300].flatMap(at=>[...bytes.slice(at,at+32)]).concat(0x4e,0));
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;
  const old=r.globals.getInt32(131*4,true);
  r.globals.setInt32(131*4,actors[0],true);
  for(const [slot,h] of [[152,truck],[158,actors[1]],[159,actors[2]]])t.locals.setInt32(slot*4,h,true);
  try{t.run(g.gameTimeMs(),100,1);}finally{r.globals.setInt32(131*4,old,true);}
 },handles);
 await page.waitForFunction(({actors})=>actors.every(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.offset),handles);
 const equipped=await page.evaluate(handles=>{
  const m=(window as any).__game.missionForProfiling();
  return handles.map(h=>{
   const held=m.peds.entity(h).weapon;
   return held?[held.type,held.ammo]:null;
  });
 },handles.actors);
 expect(equipped).toEqual([null,null,[28,30000]]);
 await page.evaluate(sweet=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.givePedScriptedTask(sweet,{kind:'playAnim',animationName:'FIN_HANG_LOOP',animationFile:'FINALE',blendSpeed:8,
   loop:true,lockX:false,lockY:false,keepLastFrame:true,time:-1,interruptable:false},0x0812);
 },handles.actors[0]);
 const measure=()=>page.evaluate(({truck,actors})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,car=m.vehicles.entity(truck);
  const root=car.car.root,ladder=root.getObjectByName('misc_b');
  return actors.map((h,i)=>{
   const a=m.peds.entity(h),o=a.offset,key='script:'+car.body.handle+':on:'+a.attachmentId;
   const view=g.occupants().views.get(key)?.view;
   const point=root.position.clone().set(o.x,o.y,o.z);
   if(i<2){point.z+=1000;ladder.localToWorld(point);}
   else root.localToWorld(point.set(o.x,o.z,-o.y));
   const local=root.worldToLocal(point.clone()),rot=car.body.rotation();
   const expected=local.clone().applyQuaternion(root.quaternion.clone().copy(rot)).add(car.body.translation());
   const p=w.pedPosition(h),pose=w.pedMatrix(h);
   return {height:o.z,local:local.toArray(),distance:expected.distanceTo({x:p.x,y:p.z,z:-p.y}),
    drawn:view?.root.visible?point.distanceTo(view.root.position):null,
    aim:pose.forward,up:pose.up};
  });
 },handles);
 for(const pitch of [.7,.2]){
  await page.evaluate(({truck,pitch})=>(window as any).__game.missionForProfiling().runtime.world.controlMovableVehiclePart(truck,pitch),{truck:handles.truck,pitch});
  const positions=await measure();
  expect(positions.map(x=>Math.round(x.height))).toEqual([-1000,-999,2]);
  for(const p of positions)expect(p.distance).toBeLessThan(.01);
  await expect.poll(async()=>(await measure()).every(p=>p.drawn!==null&&p.drawn<.05),{timeout:20000}).toBe(true);
  const [sweet,officer,cab]=await measure();
  expect(Math.abs(sweet.up.z-cab.up.z)).toBeGreaterThan(.0001);
  expect(sweet.aim.x*officer.aim.x+sweet.aim.y*officer.aim.y+sweet.aim.z*officer.aim.z).toBeCloseTo(-1,4);
 }
 await page.evaluate(truck=>{
  const r=(window as any).__game.missionForProfiling().runtime,p=r.world.vehiclePosition(truck);
  r.game.camera.setCamPositionForFixedMode({x:p.x-13,y:p.y-10,z:p.z+5},{x:0,y:0,z:0});
  r.game.camera.takeControlNoEntity({x:p.x,y:p.y-3,z:p.z+1},2,1);
 },handles.truck);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().runtime.world.pedIsOnScreen(h),handles.actors[0]);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),a=m.peds.entity(h);
  return g.occupants().bonePoseOf('script:'+a.car.body.handle+':on:'+a.attachmentId,3)?.clip==='fin_hang_loop';
 },handles.actors[0],{timeout:15000});
 const guard=handles.actors[2];
 await page.waitForFunction(h=>{
  const g=(window as any).__game,a=g.missionForProfiling().peds.entity(h);
  return !!g.occupants().views.get('script:'+a.car.body.handle+':on:'+a.attachmentId)?.gun;
 },guard,{timeout:12000});
 await page.screenshot({path:info.outputPath('ladder.png')});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.detachPedFromCar(h),guard);
 await page.waitForFunction(h=>{
  const m=(window as any).__game.missionForProfiling();
  return m.peds.entity(h)&&!m.peds.rideOf(h);
 },guard);
 expect(await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(h,28),guard)).toBe(0);
 expect(errors).toEqual([]);
});

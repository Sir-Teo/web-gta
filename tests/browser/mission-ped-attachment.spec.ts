import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const main=readFileSync('public/play/world/files/scripts/main.scm');
const segment=(start:number,end:number)=>Array.from(main.subarray(start,end));

test.beforeEach(async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
});

test('ZERO1 04F4 carries CJ in the stand’s current frame before and after its model loads',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-2239,120,57));
 await page.waitForFunction(()=>!(window as any).__game.state().terrainHold);
 const result=await page.evaluate(async({create,turn,attach,query,ahead,below,release})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,o=r.game.objects;
  let stand=0;
  const run=(code:number[])=>{
   const t=r.start(0,[],{space:Uint8Array.from([...code,0x4e,0]),mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(34*4,stand,true);
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('ZERO1 block did not finish');
   return t.locals.getInt32(34*4,true);
  };
  const group=()=>g.scriptObjectViews()?.groupFor(stand);
  const read=()=>{
   const {position,right,forward,up}=o.matrix(stand);
   const output=()=>[292,296,300].map(i=>r.globals.getFloat32(i,true));
   const point=output();
   const expected=['x','y','z'].map(k=>position[k]-.25*right[k]-.5*forward[k]+1.25*up[k]);
   // DES3 and RYDER3 ask for points one metre ahead, one metre apart
   // along the ped's local up. Their difference is independent of CJ's aim.
   run(ahead);
   const high=output(),facing=Math.atan2(point[0]-high[0],high[1]-point[1]);
   const delta=r.globals.getFloat32(288,true)*Math.PI/180-facing;
   run(below);
   const low=output(),upError=Math.hypot(...['x','y','z'].map((k,i)=>high[i]-low[i]-up[k]));
   return {point,expected,upError,yawError:Math.atan2(Math.sin(delta),Math.cos(delta)),
    loaded:!!group(),heading:o.at(stand).heading,attached:m.world.playerAttachedObject()===stand,
    weapon:g.weapons().inventory.selected,collider:g.sim.playerCollider.isEnabled()};
  };
  const inv=g.weapons().inventory;
  inv.give(22,50);inv.select(22);
  stand=run(create);
  // Supplemental tilt on the same stand exercises the transform before any renderer group exists.
  o.setRotation(stand,32,-19,90);
  run([...attach,...query]);
  const cold=read();
  run(release);
  o.setRotation(stand,0,0,0);
  const deadline=performance.now()+15000;
  while(!group()){
   if(performance.now()>deadline)throw Error('ZERO1 stand did not load');
   await new Promise(requestAnimationFrame);
  }
  // Compact ZERO1's heading and attach into one tick. 00A0 is a separate SMOKE3
  // query inserted immediately after the attach, before another render can run.
  run([...turn,...attach,...query]);
  const instant=read(),now=g.gameTimeMs();
  while(g.gameTimeMs()<now+120)await new Promise(requestAnimationFrame);
  run(query);
  const drawn=read();
  run(release);
  const released={attached:!!m.world.playerAttachedObject(),weapon:inv.selected,collider:g.sim.playerCollider.isEnabled()};
  return {cold,instant,drawn,released,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{create:[...segment(1856973,1857003),...segment(1857493,1857517)],turn:segment(1857567,1857577),
  attach:segment(1861296,1861328),query:segment(911462,911476),release:segment(1872912,1872917),
  ahead:[...segment(1950049,1950078),...segment(2225818,2225826)],below:segment(806531,806560)});
 console.log('ZERO1 stand',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({cold:{loaded:false},instant:{loaded:true},drawn:{loaded:true},
  released:{attached:false,weapon:22,collider:true},faults:[]});
 for(const pose of [result.instant,result.cold,result.drawn]){
  expect(pose).toMatchObject({attached:true,weapon:38,collider:false});
  expect(pose.heading).toBeCloseTo(Math.PI/2,5);
  pose.point.forEach((v,i)=>expect(v).toBeCloseTo(pose.expected[i],3));
  expect(pose.upError).toBeLessThan(.0005);
  expect(Math.abs(pose.yawError)).toBeLessThan(.0005);
 }
});

test('CASINO5 0362 → 04F4 transfers the ambulance passenger to the rotated chair and 0465 releases him before cleanup',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,968,2141,10));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 const result=await page.evaluate(async({board,sit,detach,remove})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects;
  const van=w.createCar(416,960,2141,10);
  await m.vehicles.whenSettled(van);
  w.freezeVehiclePosition(van,true);
  let ped=0,chair=0;
  const run=(code:number[],start=0)=>{
   const space=new Uint8Array(start+code.length+2);
   space.set(code,start);space[start+code.length]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(57*4,van,true);
   t.locals.setInt32(72*4,ped,true);
   t.locals.setInt32(174*4,chair,true);
   t.run(g.gameTimeMs(),100,1);
   return t.locals;
  };
  const wait=async(done:()=>boolean)=>{
   const deadline=performance.now()+15000;
   while(!done()){
    if(performance.now()>deadline)throw Error('CASINO5 transfer did not complete');
    await new Promise(requestAnimationFrame);
   }
  };
  ped=run(board).getInt32(72*4,true);
  await wait(()=>m.peds.settledFor(ped));
  const passenger=w.pedVehicle(ped)===van;
  // Preserve the mission offset of the conditional: 0362 can yield while the
  // passenger returns to the walking population before the 04F4 and SEAT_DOWN.
  chair=run(sit,12042).getInt32(174*4,true);

  const read=()=>{
   const actor=w.pedPosition(ped),b=o.matrix(chair),pose=w.pedMatrix(ped);
   // CASINO5's 2,0 arguments turn the ped backwards without tilting him off the chair.
   const axisError=Math.max(...['right','forward','up'].map(axis=>
    Math.hypot(...['x','y','z'].map(k=>pose[axis][k]-(axis==='up'?1:-1)*b[axis][k]))));
   return {position:actor,chairZ:b.position.z,heading:w.pedHeading(ped),frozen:m.peds.entity(ped).frozen,
    axisError,error:Math.hypot(...['x','y','z'].map(k=>actor[k]-b.position[k]+.575*b.forward[k]-.525*b.up[k]))};
  };
  const originalZ=o.at(chair).position.z;
  // Capture the first completed mission frame with the model's base lift.
  // The actor must move with the chair in that frame, even with no further script.
  const step=m.step;
  let placed:ReturnType<typeof read>|undefined;
  m.step=(...args:any[])=>{
   step.apply(m,args);
   if(!placed&&!o.at(chair).pendingBaseLift&&m.peds.settledFor(ped)&&m.peds.entity(ped)?.frozen)placed=read();
  };
  try{await wait(()=>!!placed&&!!g.scriptObjectViews()?.groupFor(chair));}
  finally{m.step=step;}
  if(!placed)throw Error('Chair attachment did not resolve');
  const seat=w.vehiclePassengerCount(van);
  o.setRotation(chair,15,25,140);
  const now=g.gameTimeMs();
  await wait(()=>g.gameTimeMs()>=now+120);
  const tilted=read();
  run(detach);
  const released=read();
  run(remove);
  return {passenger,originalZ,placed,seat,tilted,released,ped:w.pedExists(ped),chair:o.exists(chair),
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{board:segment(2179599,2179632),sit:segment(2183734,2183871),detach:segment(2184442,2184447),
   remove:[...segment(2184447,2184452),...segment(2184462,2184467)]});
 console.log('CASINO5 chair',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({passenger:true,seat:0,placed:{frozen:true},tilted:{frozen:true},
  released:{frozen:false},ped:false,chair:false,faults:[]});
 expect((result.placed.heading+180)%360-180).toBeCloseTo(0,3);
 expect(result.tilted.heading).toBeCloseTo(320,3);
 for(const state of [result.placed,result.tilted])expect(state.axisError).toBeLessThan(.00001);
 for(const state of [result.placed,result.tilted,result.released])expect(state.error).toBeLessThan(.001);
});

test('SYN1 06A7 mounts the camera on the hidden mountain bike, then 0465 precedes its guarded deletion',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-2171,-2422,33.3));
 await page.waitForFunction(()=>!(window as any).__game.state().terrainHold);
 const result=await page.evaluate(async({create,attach,release})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,inv=g.weapons().inventory;
  inv.give(22,50);inv.select(22);
  let bike=0;
  const run=(code:number[],start=0)=>{
   const space=new Uint8Array(start+code.length+2);
   space.set(code,start);space[start+code.length]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.locals.setInt32(386*4,bike,true);
   t.run(g.gameTimeMs(),100,1);
   return t.locals.getInt32(386*4,true);
  };
  bike=run(create);
  const vehicle=await m.vehicles.whenSettled(bike);
  run(attach);
  const read=()=>{
   const b=w.vehicleMatrix(bike),p=w.pedPosition(1),aim=g.render().attachedAim;
   return {error:Math.hypot(...['x','y','z'].map(k=>p[k]-b.position[k]+.2*b.right[k]-.5*b.forward[k])),
    collider:g.sim.playerCollider.isEnabled(),visible:vehicle.root.visible,weapon:inv.selected,
    attached:m.world.playerAttachedVehicle()===vehicle,heading:w.isAttachedPlayerHeadingAchieved(0),
    limit:aim?.limit,verticalLimit:aim?.verticalLimit};
  };
  const first=read(),deadline=performance.now()+15000;
  while(!w.isAttachedPlayerHeadingAchieved(0)||!g.render().firstPersonReady){
   if(performance.now()>deadline)throw Error('SYN1 camera did not settle');
   await new Promise(requestAnimationFrame);
  }
  const focused=read(),mode=g.render().firstPerson;
  run(release,9357);
  return {model:vehicle.modelId,first,focused,mode,removed:!m.vehicles.exists(bike),attached:!!m.world.playerAttachedVehicle(),
   weapon:inv.selected,collider:g.sim.playerCollider.isEnabled(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },{create:[...segment(1552688,1552728),...segment(1551240,1551257)],
  attach:[...segment(1552718,1552728),...segment(1551257,1551346),...segment(1551350,1551357)],
  release:segment(1560218,1560244)});
 console.log('SYN1 camera',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({model:510,mode:'camera',first:{heading:false},focused:{heading:true},removed:true,
  attached:false,weapon:22,collider:true,faults:[]});
 for(const state of [result.first,result.focused]){
  expect(state).toMatchObject({collider:false,attached:true,visible:false,weapon:43});
  expect(state.error).toBeLessThan(.001);
  expect(state.limit).toBeCloseTo(110*Math.PI/180,5);
  expect(state.verticalLimit).toBeCloseTo(70*Math.PI/180,5);
 }
});

for(const landing of [false,true])test('DRUGS4 waits for the camera turn before 0887 on the Greenwood '+(landing?'when mounting during a landing':'from standing'),async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2208,-1217,24));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return !s.terrainHold&&s.player.grounded;});
 const scene=await page.evaluateHandle(async({landing,create,orient,attach,turn,gate,release,restore})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,inv=g.weapons().inventory;
  const run=(code:number[],start=0)=>{
   const space=new Uint8Array(start+code.length+2);
   space.set(code,start);space[start+code.length]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.thisMustBeTheOnlyMissionRunning=false;
   t.run(g.gameTimeMs(),100,1);
   return t.locals;
  };
  inv.give(22,50);inv.select(22);
  run(create);
  const car=r.globals.getInt32(544,true),vehicle=await m.vehicles.whenSettled(car);
  const wait=async(done:()=>boolean)=>{
   const deadline=performance.now()+15000;
   while(!done()){
    if(performance.now()>deadline)throw Error('DRUGS4 stage did not settle');
    await new Promise(requestAnimationFrame);
   }
  };
  await wait(()=>g.sim.player.grounded&&!g.render().nativeCharacter.jumping);
  if(landing){
   // Drop CJ into a genuine landing. A frozen on-foot clip used to suppress
   // the mounted gun for the whole chase, even after 0861 was true.
   const p=w.pedPosition(1);
   w.setPedCoordinates(1,p.x,p.y,p.z+1.5);
   await wait(()=>g.sim.player.grounded&&g.render().nativeCharacter.action==='landing');
  }
  const entering=g.render().nativeCharacter.jumping;
  run(orient);
  run(attach,47728);
  const read=()=>{
   const p=w.pedPosition(1),b=w.vehicleMatrix(car);
   return {attached:m.world.playerAttachedVehicle()===vehicle,weapon:inv.selected,limit:g.render().attachedAim.limit,
    mode:g.render().firstPerson,ready:g.render().firstPersonReady,aim:g.weapons().aiming,jump:g.render().nativeCharacter.jumping,
    error:Math.hypot(...['x','y','z'].map(k=>p[k]-b.position[k]+.5*b.forward[k]-.8*b.up[k]))};
  };
  const first=read(),settled=()=>w.isAttachedPlayerHeadingAchieved(0);
  await wait(()=>settled()&&g.render().firstPersonReady);
  const rounds=()=>({shots:inv.shots,clip:inv.ammo.get(30).clip,disabled:r.game.pads.disabled[0].fireWeapon});
  const before=rounds(),step=m.step;
  let accepted:ReturnType<typeof rounds>|undefined;
  if(landing)m.step=(...args:any[])=>{
   if(!accepted&&w.pedIsShooting(1))accepted=rounds();
   step.apply(m,args);
  };
  return {
   before,
   advance:async()=>{
    if(landing)await wait(()=>!!accepted);
    // The second 0858 is immediately followed here by the original 0881
    // fire lock. Leave out the unrelated police bike removal between them.
    run(turn);
    // 0861 skips the 0887, proof and prop block until the turn completes.
    // Keep both jump labels and read the mission's own l323.
    const phase=()=>run(gate,55138).getInt32(323*4,true);
    const early=phase();
    await wait(settled);
    const ready=phase(),now=g.gameTimeMs();
    await wait(()=>g.gameTimeMs()>=now+150);
    return {first,entering,model:vehicle.modelId,early,ready,limited:read(),accepted,locked:rounds()};
   },
   hold:async()=>{
    const now=g.gameTimeMs();
    await wait(()=>g.gameTimeMs()>=now+600);
   },
   finish:()=>{
    const after=rounds();
    if(landing)m.step=step;
    run(release);
    run(restore);
    return {after,attached:!!m.world.playerAttachedVehicle(),weapon:inv.selected,collider:g.sim.playerCollider.isEnabled(),
     restored:!r.game.pads.disabled[0].fireWeapon,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
   }
  };
 },{landing,create:segment(1135853,1135876),orient:segment(1135887,1135897),attach:segment(1147727,1147803),
  turn:[...segment(1155084,1155099),...segment(1155109,1155116)],gate:segment(1155137,1155294),
  release:segment(1157547,1157552),restore:segment(1168291,1168298)});
 const before=await scene.evaluate(s=>s.before);
 if(landing)await page.keyboard.press('ControlLeft');
 const mounted=await scene.evaluate(s=>s.advance());
 if(landing){
  await page.keyboard.down('ControlLeft');
  try{await scene.evaluate(s=>s.hold());}
  finally{await page.keyboard.up('ControlLeft');}
 }
 const end=await scene.evaluate(s=>s.finish());
 await scene.dispose();
 const result={before,...mounted,...end};
 console.log('DRUGS4 Greenwood',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({model:492,entering:landing,early:1,ready:2,limited:{mode:'heliCannon',aim:true,ready:true},
  attached:false,weapon:22,collider:true,restored:true,faults:[]});
 if(landing){
  expect(result.accepted).toMatchObject({shots:before.shots+1,clip:before.clip-1,disabled:false});
  expect(result.locked.disabled).toBe(true);
  expect(result.after).toEqual(result.locked);
 }
 expect(result.first.limit).toBeCloseTo(2*Math.PI,5);
 expect(result.limited.limit).toBeCloseTo(Math.PI/3,5);
 for(const state of [result.first,result.limited]){
  expect(state).toMatchObject({weapon:30,attached:true,jump:false});
  expect(state.error).toBeLessThan(.001);
 }
});

import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstruction,readScmHeader} from '../../src/assets/scm';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

const main=readFileSync('public/play/world/files/scripts/main.scm');
const {start}=readScmHeader(main).missions[98];

// HEIST2 plays recording 805 on its Nevada and releases the hold if the plane
// is alive. The other cases keep that same recording under 0519 for longer.
for(const end of ['0519','finish','01C3'] as const)test(`Nevada 805 after a script freeze and ${end}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(805));
 await page.waitForFunction(()=>((window as any).__game.carRecordings().framesOf(805)?.length??0)>1);
 const bytes=(a:number,b:number)=>Array.from(main.subarray(start+a,start+b));
 expect(decodeScmInstruction(main,start+3226).name).toBe('FREEZE_CAR_POSITION');
 expect(decodeScmInstruction(main,start+3382).name).toBe('START_PLAYBACK_RECORDED_CAR');
 const result=await page.evaluate(async({begin,release,cleanup,end})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,rec=r.game.vehicleRecordings;
  const frames=g.carRecordings().framesOf(805),[x,y,z]=frames[0].position;
  const h=m.vehicles.create(553,{x,y,z},180);
  if(!await m.vehicles.whenSettled(h))throw Error('Nevada failed to stream');
  const v=m.vehicles.entity(h),body=v.body,types=g.RAPIER.RigidBodyType;
  const run=(code:number[])=>{
   const t=r.start(0,[],{mission:true,space:Uint8Array.from([...code,0x4e,0])}).thread;
   t.usesMissionCleanup=false;r.missionLocals.setInt32(4*168,h,true);
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Incomplete Nevada commands');
  };
  const read=()=>{
   const p=rec.playbacks[v.recordingSlot],pos=body.translation(),vel=w.getCarSpeedVector(h),spin=body.angvel();
   const status={time:p?.runningTime??-1,enabled:body.isEnabled(),visible:v.root.visible,frozen:v.frozen,
    mode:types[body.bodyType()],speed:w.vehicleSpeed(h),turn:Math.hypot(spin.x,spin.y,spin.z),slot:v.recordingSlot};
   if(!p)return {...status,error:undefined,speedError:undefined};
   const i=p.index/32,a=frames[i],b=frames[i+1],u=(p.runningTime-a.time)/(b.time-a.time);
   const want=(k:'velocity'|'position',j:number)=>a[k][j]+u*(b[k][j]-a[k][j]);
   return {...status,error:Math.hypot(pos.x-want('position',0),-pos.z-want('position',1),pos.y-want('position',2)),
    speedError:Math.hypot(vel.x-50*want('velocity',0),vel.y-50*want('velocity',1),vel.z-50*want('velocity',2))};
  };
  const wait=async(n:number)=>{const frame=g.gameFrame();while(g.gameFrame()-frame<n)await new Promise(requestAnimationFrame);};
  run(begin);
  if(end==='0519')run(release);
  const initial=read();
  await wait(5);
  const moving=read();
  rec.setPaused(h,true);
  w.setVehicleRotationVelocity(h,1,2,3);
  await wait(3);
  const paused=read();
  rec.setPaused(h,false);
  await wait(3);
  const resumed=read();
  if(end==='01C3')run(cleanup);
  else{
   rec.setSpeed(h,frames.at(-1).time/150);
   while(rec.isPlaybackGoingOn(h))await new Promise(requestAnimationFrame);
  }
  const ended=read();
  if(end==='finish')run(release);
  return {initial,moving,paused,resumed,ended,released:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{begin:[...bytes(3226,3268),...bytes(3382,3390)],release:bytes(3469,3476),cleanup:bytes(4439,4444),end});
 console.log('Frozen Nevada',end,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 for(const s of [result.moving,result.paused,result.resumed]){
  expect(s).toMatchObject({enabled:true,visible:true,frozen:end!=='0519',mode:end==='0519'?'KinematicVelocityBased':'KinematicPositionBased'});
  expect(s.turn).toBeLessThan(.0001);
  expect(s.error).toBeLessThan(.005);
  expect(s.speedError).toBeLessThan(.005);
 }
 expect(result.moving.time).toBeGreaterThan(0);
 expect(result.paused.time).toBe(result.moving.time);
 expect(result.resumed.time).toBeGreaterThan(result.paused.time);
 expect(result.ended).toMatchObject({slot:-1,frozen:end==='finish'});
 if(end==='finish')expect(result.ended).toMatchObject({mode:'KinematicPositionBased',speed:0});
 expect(result.released).toMatchObject({slot:-1,frozen:false,mode:'Dynamic',turn:0});
 if(end==='01C3')expect(result.released.speed).toBeCloseTo(result.resumed.speed,4);
});

test('RYDER2 frozen Mule recording 523 stays active at the docks until AI takes the slot',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const base=readScmHeader(main).missions[26].start;
 const at=(offset:number)=>Array.from(main.subarray(base+offset,decodeScmInstruction(main,base+offset).end));
 const ai=scmOpcode('CHANGE_PLAYBACK_TO_USE_AI');
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(523));
 await page.waitForFunction(()=>((window as any).__game.carRecordings().framesOf(523)?.length??0)>1);
 const result=await page.evaluate(async({begin,change})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const [x,y,z]=g.carRecordings().framesOf(523)[0].position,h=m.vehicles.create(414,{x,y,z},0);
  if(!await m.vehicles.whenSettled(h))throw Error('Mule failed to stream');
  const v=m.vehicles.entity(h),body=v.body;
  const run=(ops:number[])=>{
   const t=r.start(0,[],{mission:true,space:Uint8Array.from([...ops,0x4e,0])}).thread;
   t.usesMissionCleanup=false;r.missionLocals.setInt32(4*95,h,true);
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Incomplete Mule commands');
  };
  const read=async()=>{
   const frame=g.gameFrame();
   while(g.gameFrame()-frame<5)await new Promise(requestAnimationFrame);
   const p=r.game.vehicleRecordings.playbacks[v.recordingSlot];
   return {enabled:body.isEnabled(),frozen:v.frozen,slot:v.recordingSlot,ai:p?.useCarAI,time:p?.runningTime};
  };
  run(begin);
  const held=await read();
  // Separate control after the original 0519 and 05EB. An AI path keeps
  // the same slot but hands motion and distance checks back to the vehicle.
  run(change);
  return {held,ai:await read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{begin:[...at(11880),...at(12049)],change:[ai&255,ai>>8,3,95,0]});
 console.log('Frozen Mule',JSON.stringify(result));
 expect(result.faults).toEqual([]);
 expect(result.held).toMatchObject({enabled:true,frozen:true,ai:false});
 expect(result.held.time).toBeGreaterThan(0);
 expect(result.ai).toMatchObject({enabled:false,frozen:true,ai:true,slot:result.held.slot});
});

// TWAR7 uses PCJ-600 recording 30. Apply the same hold/release sequence
// to a Speeder using the Boat School course to cover the boat controller.
for(const [model,file] of [[461,30],[452,752]])test(`0574 retains velocity over same-tick release and direct playback on ${model}`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(file=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(file),file);
 await page.waitForFunction(file=>((window as any).__game.carRecordings().framesOf(file)?.length??0)>1,file);
 const state=await page.evaluate(async({model,file})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const [x,y,z]=g.carRecordings().framesOf(file)[0].position,h=m.vehicles.create(model,{x,y,z},0);
  if(!await m.vehicles.whenSettled(h))throw Error('Vehicle failed to stream');
  const v=m.vehicles.entity(h),b=v.body;
  const hold=(on:boolean)=>w.freezeVehiclePositionAndDontLoadCollision(h,on);
  const read=()=>{
   const spin=b.angvel();
   return {visible:v.root.visible,enabled:b.isEnabled(),mode:g.RAPIER.RigidBodyType[b.bodyType()],
    speed:w.vehicleSpeed(h),turn:Math.hypot(spin.x,spin.y,spin.z),frozen:v.frozen,slot:v.recordingSlot};
  };
  w.setVehicleForwardSpeed(h,12);
  w.setVehicleRotationVelocity(h,0,0,.25);
  hold(true);
  const immediate=read();
  hold(false);
  const free=read();
  if(g.startCarPlayback(h,file)<0)throw Error('Playback failed');
  hold(true);
  const start=g.gameFrame();
  while(g.gameFrame()-start<6)await new Promise(requestAnimationFrame);
  const held=read();
  hold(false);
  const playing=read();
  w.markVehicleNoLongerNeeded(h);
  return {immediate,free,held,playing,after:read(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{model,file});
 console.log('0574 motion',model,JSON.stringify(state));
 expect(state.faults).toEqual([]);
 expect(state.immediate.speed).toBeCloseTo(12,4);
 expect(state.free.speed).toBeCloseTo(12,4);
 expect(state.free.turn).toBeCloseTo(.25,4);
 expect(state.held).toMatchObject({enabled:true,visible:true,frozen:true,mode:'KinematicPositionBased'});
 expect(state.held.turn).toBeLessThan(.0001);
 expect(state.playing).toMatchObject({frozen:false,mode:'KinematicVelocityBased',turn:0});
 expect(state.playing.speed).toBeCloseTo(state.held.speed,4);
 expect(state.after).toMatchObject({frozen:false,mode:'Dynamic',slot:-1,turn:0});
 expect(state.after.speed).toBeCloseTo(state.held.speed,4);
});

test('a load on the frozen RYDER2 Mule follows recording 523 before rendering and collision queries',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(523));
 await page.waitForFunction(()=>((window as any).__game.carRecordings().framesOf(523)?.length??0)>1);
 const state=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const [x,y,z]=g.carRecordings().framesOf(523)[0].position;
  const a=m.vehicles.create(414,{x,y,z},0),b=m.vehicles.create(400,{x:x+12,y,z},0);
  if(!(await Promise.all([a,b].map(h=>m.vehicles.whenSettled(h)))).every(Boolean))throw Error('Vehicles failed to spawn');
  const parent=m.vehicles.entity(a),child=m.vehicles.entity(b),root=parent.car.root;
  const vec=(p:any)=>root.position.clone().copy(p);
  const expected=(body:any,offset:any)=>vec(offset).applyQuaternion(root.quaternion.clone().copy(body.rotation())).add(body.translation());
  const shapeError=(body:any)=>{
   const shape=body.collider(0);
   return expected(body,shape.translationWrtParent()).distanceTo(shape.translation());
  };
  const offset={x:0,y:4,z:1};
  w.freezeVehiclePosition(a,true);
  w.attachVehicleToVehicle(b,a,{x:0,y:-1,z:4},{x:0,y:0,z:0});
  if(g.startCarPlayback(a,523)<0)throw Error('Recording did not start');
  const start=g.gameTimeMs();
  let samples=0,body=0,render=0,carrierShape=0,loadShape=0,speedError=0,turn=0;
  while(g.gameTimeMs()-start<2500){
   await new Promise(requestAnimationFrame);
   if(g.gameTimeMs()-start<1200)continue;
   samples++;
   body=Math.max(body,expected(parent.body,offset).distanceTo(child.body.translation()));
   render=Math.max(render,vec(offset).applyQuaternion(root.quaternion).add(root.position).distanceTo(child.car.root.position));
   carrierShape=Math.max(carrierShape,shapeError(parent.body));
   loadShape=Math.max(loadShape,shapeError(child.body));
   turn=Math.max(turn,vec(parent.body.angvel()).length());
   speedError=Math.max(speedError,vec(w.getCarSpeedVector(a)).distanceTo(w.getCarSpeedVector(b)));
  }
  const moved=vec(parent.body.translation()).distanceTo({x,y:z,z:-y});
  return {samples,moved,body,render,carrierShape,loadShape,speedError,turn,loadEnabled:child.body.isEnabled(),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 });
 console.log('Attached 523',JSON.stringify(state));
 expect(state.faults).toEqual([]);
 expect(state.samples).toBeGreaterThan(1);
 expect(state.moved).toBeGreaterThan(5);
 expect(state.body).toBeLessThan(.001);
 expect(state.render).toBeLessThan(.002);
 expect(state.carrierShape).toBeLessThan(.001);
 expect(state.loadShape).toBeLessThan(.001);
 expect(state.turn).toBeLessThan(.0001);
 expect(state.speedError).toBeLessThan(.001);
 expect(state.loadEnabled).toBe(true);
});

// Just Business, mission 30 (DRUGS1 in the web data, SMOKE4 on Android).
// The second Packer starts both cars' own recordings before detaching them.
for(const split of [false,true])test('Packer '+(split?'269 hands the two loads to recordings 270 and 271':'265 carries both attached Sultans off-camera'),async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const files=split?[269,270,271]:[265];
 await page.evaluate(ids=>{
  const rec=(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings;
  for(const id of ids)rec.requestRecordingFile(id);
 },files);
 await page.waitForFunction(ids=>ids.every(id=>((window as any).__game.carRecordings().framesOf(id)?.length??0)>1),files);
 const base=readScmHeader(main).missions[30].start;
 const offsets=split?[33125,33225,33816,33840,33864,33912,33950]:[28288,28388,28526];
 const commands=offsets.flatMap(i=>Array.from(main.subarray(base+i,decodeScmInstruction(main,base+i).end)));
 const result=await page.evaluate(async({commands,files})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const [x,y,z]=g.carRecordings().framesOf(files[0])[0].position;
  const ids=[443,560,560].map((model,i)=>m.vehicles.create(model,{x:x+12*i,y,z},0));
  if(!(await Promise.all(ids.map(h=>m.vehicles.whenSettled(h)))).every(Boolean))throw Error('Packer and loads failed to spawn');
  // Give the deck a nonzero velocity before the original handoff commands.
  // A normal detach would pass it on to the loads even with zero push.
  if(files.length>1){
   w.setVehicleForwardSpeed(ids[0],7);
   w.setVehicleRotationVelocity(ids[0],0,0,.25);
  }
  const t=r.start(0,[],{mission:true,space:Uint8Array.from([...commands,0x4e,0])}).thread;
  t.usesMissionCleanup=false;
  ids.forEach((id,i)=>r.missionLocals.setInt32(4*[188,208,207][i],id,true));
  if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Incomplete Packer commands');
  const released=files.length===1?[]:ids.slice(1).map(id=>{
   const v=m.vehicles.entity(id),spin=v.body.angvel();
   return {fixed:v.fixedPedCollision,speed:w.vehicleSpeed(id),turn:Math.hypot(spin.x,spin.y,spin.z)};
  });
  const start=g.gameTimeMs();
  while(g.gameTimeMs()-start<700)await new Promise(requestAnimationFrame);
  const parent=m.vehicles.entity(ids[0]),root=parent.car.root;
  const cars=ids.map((id,i)=>{
   const v=m.vehicles.entity(id),b=v.body,p=r.game.vehicleRecordings.playbacks[v.recordingSlot];
   const desired=root.position.clone();
   if(p){
    const a=p.frames[p.index/32],next=p.frames[p.index/32+1],u=(p.runningTime-a.time)/(next.time-a.time);
    const at=(j:number)=>a.position[j]+(next.position[j]-a.position[j])*u;
    desired.set(at(0),at(2),-at(1));
   }else desired.set(0,i===1?.65:2.4,i===1?4.6:-1.15).applyQuaternion(parent.body.rotation()).add(parent.body.translation());
   return {attached:w.isVehicleAttached(id),mode:g.RAPIER.RigidBodyType[b.bodyType()],enabled:b.isEnabled(),visible:v.car.root.visible,
    file:p?.fileNumber??null,speed:w.vehicleSpeed(id),stopped:w.vehicleIsStopped(id),error:desired.distanceTo(b.translation())};
  });
  return {released,cars,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },{commands,files});
 console.log('Just Business',files,JSON.stringify(result));
 expect(result.faults).toEqual([]);
 if(split)expect(result.released).toEqual(Array(2).fill({fixed:true,speed:0,turn:0}));
 for(const [i,state] of result.cars.entries()){
  const attached=i>0&&!split;
  expect(state).toMatchObject({attached,mode:attached?'KinematicPositionBased':'KinematicVelocityBased',enabled:true,visible:true,file:files[i]??null});
  expect(state.speed).toBeGreaterThan(1);
  // Direct car playback clears the collision-travel sample (01C1),
  // while the script can still read the speed from the recording.
  if(split)expect(state.stopped).toBe(true);
  if(attached)expect(state.speed).toBeCloseTo(result.cars[0].speed,4);
  expect(state.error).toBeLessThan(.001);
 }
});

import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const scenarios=[[12,537,'CJ warp'],[11,538,'replacement'],[15,538,'train deletion'],[10,537,'driver deletion'],[9,449,'tram'],[11,538,'F after 039E']] as const;
for(const [profile,model,action] of scenarios)
 test(`train profile ${profile} engine driver and ${action}`,({page})=>driverCase(page,profile,model,action));

for(const phase of ['open','closeInside'] as const)
 test(`0792 interrupts a live Freight cab during ${phase} after a quiet 0687`,({page})=>driverCase(page,10,537,phase));

test.describe('touch',()=>{
 test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
 test('rail controls keep the pedals and defer steering choices until CJ drives a car',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/?touch=1');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
  await endStoryMission(page);
  const train=await page.evaluate(async()=>{
   const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
   const h=w.createMissionTrain(10,2278.18,-1144.88,27.51,true);
   await m.vehicles.whenSettled(h);
   w.setTrainSpeed(h,0);w.setTrainCruiseSpeed(h,0);w.warpPedIntoCar(1,h);
   return h;
  });
  const choice=page.locator('.touch-steering-choice'),stick=page.locator('.touch-stick-zone');
  const left=page.getByRole('button',{name:'Steer left',exact:true});
  await expect(page.getByRole('button',{name:'Gas',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Brake',exact:true})).toBeVisible();
  await expect(choice).toBeHidden();
  await expect(stick).toBeHidden();
  await expect(left).toBeHidden();
  const car=await page.evaluate(async()=>{
   const m=(window as any).__game.missionForProfiling(),h=m.vehicles.create(420,{x:2285,y:-1134,z:28},90);
   await m.vehicles.whenSettled(h);m.runtime.world.warpPedIntoCar(1,h);return h;
  });
  await expect(choice).toBeVisible();
  await choice.locator('[data-steering=arrows]').tap();
  await expect(left).toBeVisible();
  const switchTo=(h:number)=>page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,h),h);
  await switchTo(train);await expect(left).toBeHidden();
  await switchTo(car);await expect(left).toBeVisible();
  await expect(choice).toBeHidden();
 });
 test('a protected Streak driver can be replaced from the left once 039E clears',({page})=>driverCase(page,15,538,'touch after 039E'));
});

async function approachLeftDoor(page:Page){
 await page.evaluate(()=>{
  const g=(window as any).__game,{train}=g.engineTest,c=train.carriage,[x,y,z]=c.position,side=train.nativeBody.boundsMax.x+1;
  const px=x-c.right[0]*side,pz=-y+c.right[1]*side,ground=g.groundAt(px,pz,z+1);
  if(ground===null)throw Error('Missing ground beside the cab');
  g.placePlayer(px,ground+.05,pz);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.sim.knockdown&&!g.render().nativeCharacter?.jumping&&
   g.missionForProfiling().playerControl&&g.fleet().trainForEntry()===g.engineTest.train;
 },undefined,{timeout:15000});
}

async function watchCabSounds(page:Page){
 // The initial Unity drop can itself post 60 dB. Let it land and
 // drain before observing any entry request or visual panel update.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.position.y<18&&g.sim.player.grounded&&!g.sim.knockdown&&!g.pedestrians().soundEvents.events.some((e:any)=>e.source==='player'&&e.level===60);
 },undefined,{timeout:15000});
 await page.evaluate(()=>{
  const g=(window as any).__game,{train}=g.engineTest,crowd=g.pedestrians(),group=crowd.soundEvents;
  const post=group.postQuiet.bind(group),hear=crowd.hearSoundQuiet.bind(crowd);
  const sounds=g.engineTest.sounds={posted:[] as unknown[],heard:[] as number[]};
  const door=(e:any)=>e.source==='player'&&(e.level===60||e.level===120);
  group.postQuiet=(event:any)=>{
   post(event);
   if(!door(event))return;
   const {x,y,z}=g.sim.player.position,p=event.position,m=g.missionForProfiling();
   const q=train.cabExit?m.world.playerPed().matrix.position:{x,y:-z,z:y+1};
   const at=m.runtime.world.getSoundLevelAtCoords(1,q.x,q.y,q.z);
   sounds.posted.push({phase:(train.cabEntry??train.cabExit)?.phase,level:event.level,
    origin:p.x===q.x&&p.y===q.y&&p.z===q.z,at});
  };
  crowd.hearSoundQuiet=(event:any,...args:any[])=>{
   if(door(event))sounds.heard.push(event.level);
   return hear(event,...args);
  };
 });
}

async function checkCabSounds(page:Page,phases:string[]){
 // A redraw can skip over a whole script tick. Check both admission
 // and delivery after a world sweep, including any duplicate posts.
 const now=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(now=>(window as any).__game.gameTimeMs()>=now+70,now);
 const sounds=await page.evaluate(()=>(window as any).__game.engineTest.sounds);
 const heard=phases.map(phase=>phase==='closeOutside'?120:60);
 console.log('Cab sounds',JSON.stringify(sounds));
 expect(sounds).toEqual({heard,posted:phases.map((phase,i)=>({phase,level:heard[i],origin:true,at:Math.fround(heard[i]-.01)}))});
}

async function checkCabEntry(page:Page,occupied:boolean){
 const trace=await page.evaluate(async()=>{
  const g=(window as any).__game,{train,body,h,id,p,lookup}=g.engineTest,f=g.fleet(),m=g.missionForProfiling();
  const start=g.gameTimeMs(),frames:{at:number;phase:string;player:string;driver:string;owner:number;elapsed?:number}[]=[];
  let retained=true,pair=false,previous='';
  while(g.gameTimeMs()-start<12000&&f.occupiedTrain!==train){
   await new Promise(requestAnimationFrame);
   const entry=train.cabEntry,cj=g.render().nativeCharacter,other=g.occupants().views.get('script:'+body+':driver')?.view;
   const player=cj?.root.visible&&cj.snapshot().vehicleClip||'',driver=other?.root.visible&&other.snapshot().vehicleClip||'';
   const phase=entry?.phase??'',key=[phase,player,driver].join('/');
   if(key!==previous){
    frames.push({at:g.gameTimeMs()-start,phase,player,driver,owner:lookup(h),elapsed:entry?.elapsed});
    previous=key;
   }
   if(driver==='truck_jackedlhs'){
    pair||=player==='truck_pullout_lhs';
    retained&&=f.entryTrain===train&&m.runtime.world.vehicleDriver(h)===id&&m.peds.entity(id)===p;
   }
  }
  return {frames,retained,pair,aboard:f.occupiedTrain===train};
 });
 console.log('Visible cab entry',JSON.stringify(trace));
 expect(trace).toMatchObject({pair:occupied,retained:true,aboard:true});
 const clips=trace.frames.map(f=>f.player);
 const open=clips.indexOf('truck_open_lhs'),pull=clips.indexOf('truck_pullout_lhs'),getIn=clips.indexOf('truck_getin_lhs');
 expect(open).toBeGreaterThanOrEqual(0);expect(getIn).toBeGreaterThan(open);
 expect(clips.indexOf('truck_closedoor_lhs')).toBeGreaterThan(getIn);
 if(!occupied){
  expect(pull).toBe(-1);
  expect(trace.frames.every(f=>!f.driver&&(f.owner===-1||f.owner===1))).toBe(true);
  return;
 }
 expect(pull).toBeGreaterThan(open);expect(getIn).toBeGreaterThan(pull);
 // The 104-tick victim clip outlasts the opener's 54-tick pull.
 expect(trace.frames[getIn].driver).toBe('truck_jackedlhs');
}

async function interruptCabEntry(page:Page,phase:'open'|'closeInside'){
 await approachLeftDoor(page);
 await watchCabSounds(page);
 await page.evaluate(phase=>{
  const g=(window as any).__game,m=g.missionForProfiling(),step=m.step,{train,sounds}=g.engineTest;
  // Use the SCM tick so a slow redraw can't skip the .41 s opening threshold.
  const samples=g.engineTest.interrupts=[] as unknown[];
  m.step=function(...args:unknown[]){
   const entry=train.cabEntry;
   const immediate=samples.length>0;
   if(entry?.phase!==phase||entry.elapsed<(immediate ? .18 : .05))return step.apply(this,args);
   const before=sounds.posted.length;
   const opcode=immediate?0x0792:0x0687;
   const {thread}=m.runtime.start(0,[],{space:Uint8Array.from([opcode&255,opcode>>8,4,1,0x4e,0])});
   step.apply(this,args);
   samples.push({elapsed:entry.elapsed,ran:thread.terminated,active:train.cabEntry===entry,before,
    emitted:sounds.posted.slice(before).map((e:any)=>e.level)});
   if(immediate){m.step=step;g.engineTest.cleared=g.gameTimeMs();}
  };
 },phase);
 await page.keyboard.press('KeyF');
 // Wait beyond the abandoned entry's normal completion and the sound sweep.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.gameTimeMs()>g.engineTest.cleared+3000;
 },undefined,{timeout:15000});
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,{train,sounds,interrupts,h,lookup}=g.engineTest,m=g.missionForProfiling();
  return {interrupts,heard:sounds.heard,origins:sounds.posted.map((e:any)=>e.origin),
   free:!g.fleet().entryTrain&&!g.fleet().occupiedTrain&&!train.occupied&&g.sim.playerCollider.isEnabled(),
   driver:lookup(h),errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('Freight interruption',phase,JSON.stringify(result));
 const early=phase==='open',before=early?0:1;
 expect(result.interrupts[1].elapsed).toBeLessThan(early ? .41 : .40);
 expect(result).toMatchObject({free:true,driver:-1,errors:[],heard:[60,120],origins:[true,true],
  interrupts:[{ran:true,active:true,before,emitted:[]},{ran:true,active:false,before,emitted:early?[60,120]:[120]}]});
}

async function driverCase(page:Page,profile:number,model:number,action:typeof scenarios[number][2]|'touch after 039E'|'open'|'closeInside'){
 test.setTimeout(100000);
 const touch=action==='touch after 039E',manual=touch||action==='F after 039E';
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(touch?'/?touch=1':'/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.disableRandomTrains=true;r.game.pedDensityMultiplier=0;
  g.placePlayer(1725,24,1946);
 });
 // The initial drop while Unity streams can leave CJ grounded but still
 // recovering. The enter button is consumed during that animation.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.sim.knockdown&&!g.render().nativeCharacter?.jumping&&
   !g.state().terrainHold&&Math.abs(g.sim.player.position.x-1725)<3;
 });
 const before=await page.evaluate(async profile=>{
  const threadPath='/src/engine/ScmThread.ts',decoderPath='/src/assets/scm.ts';
  const {ScmThread}=await import(threadPath),{decodeScmInstruction}=await import(decoderPath);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  // Keep the shipped command, operands and destination. Terminate only the
  // short test thread so the regular campaign continues to simulate.
  const run=(offset:number,name:string,source:number,value:number,output?:number)=>{
   const cmd=decodeScmInstruction(bytes,offset);
   if(cmd.name!==name)throw Error(cmd.name);
   const code=new Uint8Array(cmd.end-offset+2);
   code.set(bytes.subarray(offset,cmd.end));code[code.length-2]=0x4e;
   const locals=new DataView(new ArrayBuffer(1024*4));locals.setInt32(source*4,value,true);
   new ScmThread(code,0,0,locals,r,r.scriptSpace).run(10,4);
   if(output!==undefined)return locals.getInt32(output*4,true);
  };
  const lookup=(car:number)=>run(2166683,'GET_DRIVER_OF_CAR',79,car,303)!; // CASINO4
  const h=w.createMissionTrain(profile,1725.55,-1953.278,12.5,true);
  await m.vehicles.whenSettled(h);
  w.setTrainSpeed(h,0);w.setTrainCruiseSpeed(h,0);
  const train=m.vehicles.entity(h),body=train.body.handle;
  const seats=g.weapons().seatedPeds(false,body),first=seats[0]?.rider;
  const scan=first&&m.world.scriptPedCarried(first)?.driveScan;
  const unreferenced=first&&m.peds.handleOf(first)===undefined;
  const id=lookup(h),again=lookup(h),p=id>1?m.peds.entity(id):undefined;
  const tail=profile===12||profile===11?w.trainCarriage(h,profile===12?4:1):undefined;
  g.engineTest={h,id,p,body,train,lookup,run,scan};
  return {model:train.modelId,id,again,count:w.vehiclePassengerCount(h),seats:seats.length,
   tail:tail&&[m.vehicles.entity(tail).modelId,lookup(tail),g.weapons().seatedPeds(false,m.vehicles.entity(tail).body.handle).length],
   driver:p&&{unreferenced,model:w.pedModelId(id),name:g.pedestrians().modelNameForRef(p.model)?.toLowerCase(),
    type:p.pedType,dm:p.decisionMaker,borrowed:!m.peds.isMissionRider(id),same:first===p&&scan?.body===p,seat:p.seat,aboard:w.pedVehicle(id)===h}};
 },profile);
 console.log('Fresh train',profile,JSON.stringify(before));
 expect(before).toMatchObject({model,count:0,again:before.id});
 if(profile===12)expect(before.tail).toEqual([537,-1,0]);
 if(profile===11)expect(before.tail).toEqual([570,-1,0]);
 if(model===449){expect(before).toMatchObject({seats:0,id:-1});expect(errors).toEqual([]);return;}
 expect(before.id).toBeGreaterThan(1);
 expect(before).toMatchObject({seats:1,driver:{unreferenced:true,model:7,name:'male01',type:'CIVMALE',dm:6,borrowed:true,same:true,seat:'driver',aboard:true}});
 const seat=()=>page.evaluate(()=>{
  const g=(window as any).__game,{body,train}=g.engineTest,w=g.weapons(),crowd=g.pedestrians();
  const seats=w.seatedPeds(false,body),s=seats[0],view=g.occupants().views.get('script:'+body+':driver')?.view;
  const candidates=w.automaticAimTargets(w.inventory.info(30)).filter((t:any)=>t.vehicleBody===body),t=candidates[0];
  return {riders:[...crowd.seatedPeds()].filter((p:any)=>p.car===train&&!p.offset).length,seats:seats.length,slot:s?.seat,
   model:s&&crowd.modelNameForRef(s.rider.model)?.toLowerCase(),local:s?.local,posed:!!(view?.root.visible&&view.inVehiclePose),targets:candidates.length,
   tracked:!!(t?.inTrain&&t.rangeMultiplier===3&&s?.head&&Math.hypot(s.head.x-t.position.x,s.head.y-t.position.y,s.head.z-t.position.z)<.001)};
 });
 await expect.poll(seat,{timeout:12000}).toMatchObject({riders:1,seats:1,slot:0,model:'male01',posed:true,targets:1,tracked:true});
 const pose=await seat(),[x,y,z]=model===537?[-.462793,5.130721,.534439]:[-.707389,5.990610,.365495];
 expect(pose.local.x).toBeCloseTo(x,5);expect(pose.local.y).toBeCloseTo(y,5);expect(pose.local.z).toBeCloseTo(z,5);
 if(action==='CJ warp'){
  await watchCabSounds(page);
  // Visual-only panel updates have no ped operating the door.
  await page.evaluate(()=>{
   const {train}=(window as any).__game.engineTest;
   train.setCabDoor('left',1);train.setCabDoor('left',0);
  });
  await checkCabSounds(page,[]);
 }
 if(manual){
  await approachLeftDoor(page);
  await watchCabSounds(page);
  const ready=()=>page.evaluate(touch=>{
   const g=(window as any).__game,{train}=g.engineTest;
   return g.sim.player.grounded&&g.missionForProfiling().playerControl&&g.fleet().trainForEntry()===train&&(!touch||g.touchEntryVehicle()===train);
  },touch);
  await expect.poll(ready,{timeout:15000}).toBe(true);
  await page.evaluate(()=>{
   const {id,run}=(window as any).__game.engineTest;
   run(458550,'SET_CHAR_CANT_BE_DRAGGED_OUT',65,id);
  });
  await expect.poll(ready).toBe(false);
  if(touch)await expect.poll(()=>page.evaluate(()=>{const g=(window as any).__game;return g.touchEntryVehicle()===g.engineTest.train;})).toBe(false);
  else await page.keyboard.press('KeyF');
  const at=await page.evaluate(()=>(window as any).__game.gameTimeMs());
  await page.waitForFunction(at=>(window as any).__game.gameTimeMs()>at+1000,at);
  expect(await page.evaluate(()=>{
   const g=(window as any).__game,{h,id,lookup}=g.engineTest;
   return !g.fleet().occupiedTrain&&lookup(h)===id&&g.sim.playerCollider.isEnabled();
  })).toBe(true);
  await checkCabSounds(page,[]);
  await page.evaluate(()=>{const g=(window as any).__game;g.missionForProfiling().runtime.world.setPedCantBeDraggedOut(g.engineTest.id,false);});
  await expect.poll(ready).toBe(true);
  if(touch)await page.locator('.touch-button.enter').tap();else await page.keyboard.press('KeyF');
  await checkCabEntry(page,true);
 }
 const next=manual?1:await page.evaluate(action=>{
  const g=(window as any).__game,{run,h,id}=g.engineTest;
  if(action==='train deletion'){run(907370,'DELETE_MISSION_TRAIN',41,h);return -1;}
  if(action==='driver deletion'||action==='open'||action==='closeInside'){run(2846683,'DELETE_CHAR',39,id);return -1;}
  if(action==='replacement')return run(2815824,'CREATE_CHAR_INSIDE_CAR',37,h,39);
  run(2847203,'WARP_CHAR_INTO_CAR',37,h); // g12 is CJ
  return 1;
 },action);
 if(action==='replacement')expect(next).toBeGreaterThan(1);
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{h,id,p,lookup,scan,train}=g.engineTest,w=m.runtime.world;
  const live=m.vehicles.exists(h),d=live?lookup(h):-1,actor=m.peds.entity(id),onFoot=actor&&g.pedestrians().people.includes(actor);
  const owner=d>1?!!train.engineDriver&&train.engineDriver.actor===m.peds.entity(d):!train.engineDriver;
  return {live,driver:d,occupied:g.fleet().occupiedTrain===train,exists:m.peds.exists(id),owner,retired:train.engineDriver?.actor!==p&&m.world.scriptPedCarried(p)?.driveScan===undefined,
   walker:!!onFoot&&actor.health===100&&actor.decisionMaker===6&&actor.lastVehicle===train&&m.peds.handleOf(actor)===id&&w.pedVehicle(id)===undefined&&
    m.world.scriptPedCarried(actor)?.driveScan===scan&&scan.body===actor,
   errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 const replaced=action==='replacement',player=manual||action==='CJ warp';
 const result={live:action!=='train deletion',driver:next,occupied:player,exists:replaced||player,owner:true,retired:true,walker:replaced||player,errors:[]};
 await expect.poll(state,{timeout:12000}).toEqual(result);
 const finalSeat=replaced?{riders:1,seats:1,targets:1,model:'omoboat',posed:true,tracked:true}:{riders:0,seats:0,targets:0,posed:false};
 await expect.poll(seat,{timeout:12000}).toMatchObject(finalSeat);
 // Cross a population update with the original driver gone. No refill,
 // stale occupant or duplicate scripted seat should appear.
 const now=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(now=>(window as any).__game.gameTimeMs()>=now+1200,now);
 expect(await state()).toEqual(result);expect(await seat()).toMatchObject(finalSeat);
 console.log('Engine handoff',action,JSON.stringify({pose,after:await state(),seat:await seat()}));
 if(action==='open'||action==='closeInside')await interruptCabEntry(page,action);
 if(action==='driver deletion'){
  await approachLeftDoor(page);
  await watchCabSounds(page);
  await page.keyboard.press('KeyF');
  await checkCabEntry(page,false);
  expect(await state()).toEqual({...result,driver:1,occupied:true});
 }
 if(action==='CJ warp')await checkCabSounds(page,[]);
 if(manual||action==='driver deletion'){
  // Group 2's truck_closedoor_lhs lasts .40 s. Its .45 s window
  // never reaches zero before the silent forced close (0x644d08).
  const phases=['open'];
  if(!touch){
   // No movement or aim input, so the outside close plays to completion.
   await page.keyboard.press('KeyF');
   await page.waitForFunction(()=>{
    const g=(window as any).__game;
    return !g.fleet().occupiedTrain&&g.sim.playerCollider.isEnabled();
   },undefined,{timeout:12000});
   phases.push('getOut','closeOutside');
  }
  await checkCabSounds(page,phases);
 }
 expect(errors).toEqual([]);
}

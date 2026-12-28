import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const cleanup of [false,true])test((cleanup?'Mission cleanup':'01C3')+' stops only mission-owned playbacks and restores the passenger car',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.vehicleRecordings.requestRecordingFile(706));
 await page.waitForFunction(()=>(window as any).__game.carRecordings().framesOf(706)?.length>1);
 const result=await page.evaluate(async cleanup=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,rec=r.game.vehicleRecordings;
  const spawn=(x:number)=>m.vehicles.create(596,{x,y:-1664,z:-100},0);
  const first=spawn(2480),second=spawn(2493);
  const [car,other]=await Promise.all([first,second].map(id=>m.vehicles.whenSettled(id)));
  const start=(h:number,ops:number[])=>{
   const {thread}=r.start(0,[],{space:Uint8Array.from([...ops,0x4e,0])});
   thread.locals.setInt32(0,h,true);
   return thread;
  };
  const run=(h:number,ops:number[],mission=false)=>{
   const thread=start(h,ops);
   thread.usesMissionCleanup=mission;
   if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Vehicle commands did not complete');
   thread.usesMissionCleanup=false;
  };
  const release=[0xc3,1,3,0,0],claim=[0x63,7,3,0,0];
  // The second vehicle belongs to the world. Its AI playback uses the
  // same file and must survive releasing an already released handle.
  run(second,release);
  run(second,[0x05,7,3,0,0,5,0xc2,2]);
  w.warpPedIntoCarAsPassenger(1,first,0);
  if(cleanup)run(first,release);
  g.startCarPlayback(first,706,true);
  const read=()=>({first:{exists:m.vehicles.entity(first)===car,mission:car.missionCar,
   slot:car.recordingSlot,playing:rec.isPlaybackGoingOn(first),dynamic:car.body.isDynamic(),
   riding:w.pedVehicle(1)===first},second:{mission:other.missionCar,slot:other.recordingSlot,
   playing:rec.isPlaybackGoingOn(second),order:g.scriptCars().mission(other)??null},
   loaded:!!g.carRecordings().framesOf(706)});
  const before=read();
  if(cleanup){
   // The scheduled thread registers the claim and triggers cleanup at 004E.
   const thread=start(first,claim);
   thread.usesMissionCleanup=true;
   while(!thread.terminated)await new Promise(requestAnimationFrame);
  }else run(first,release);
  const after=read();
  run(second,release);
  const repeated=read();
  run(second,[...claim,...release],true);
  const last=read();
  return {before,after,repeated,last,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },cleanup);
 console.log('Recording release',JSON.stringify(result));
 const playing={mission:false,slot:0,playing:true,order:'recordedPath'};
 expect(result.before).toEqual({first:{exists:true,mission:!cleanup,slot:1,playing:true,dynamic:false,riding:true},second:playing,loaded:true});
 expect(result.after).toEqual({first:{exists:true,mission:false,slot:-1,playing:false,dynamic:true,riding:true},second:playing,loaded:true});
 expect(result.repeated).toEqual(result.after);
 expect(result.last).toEqual({...result.after,second:{mission:false,slot:-1,playing:false,order:null},loaded:false});
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});

test('01C3 drops the motion hold, preserving the door lock and the distinct 0519 and 0574 side effects',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const handles=[2480,2493].map(x=>m.vehicles.create(567,{x,y:-1664,z:-100},0));
  await Promise.all(handles.map(h=>m.vehicles.whenSettled(h)));
  const samples=handles.map((h,index)=>{
   const car=m.vehicles.entity(h),body=car.body;
   w.setVehicleDoorLock(h,3);
   w.setVehicleStatus(h,2);
   body.setLinvel({x:2,y:0,z:3},true);body.setAngvel({x:0,y:.25,z:0},true);
   const freeze=index===0?[0x19,5]:[0x74,5];
   const run=(ops:number[])=>{
    const {thread}=r.start(0,[],{space:Uint8Array.from([...ops,0x4e,0])});
    thread.locals.setInt32(0,h,true);
    if(thread.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('Unexpected freeze command result');
   };
   run([...freeze,3,0,0,4,1]);
   const held=car.frozen&&body.isKinematic();
   run([0xc3,1,3,0,0]);
   const {x,z}=body.linvel(),turn=body.angvel().y;
   const released={held,dynamic:body.isDynamic(),frozen:car.frozen,fixed:car.fixedPedCollision,lock:w.vehicleDoorLockStatus(h),
    status:car.scriptStatus,mission:car.missionCar,x,z,turn};
   // 0574 false clears the motion hold only. 0519 false also clears bit 3.
   run([0x74,5,3,0,0,4,0]);
   const after574=car.fixedPedCollision;
   run([0x19,5,3,0,0,4,0]);
   return {...released,after574,after519:car.fixedPedCollision};
  });
  return {samples,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 console.log('Freeze release',JSON.stringify(result));
 const common={held:true,dynamic:true,frozen:false,lock:3,status:2,mission:false,after519:false};
 expect(result.samples).toEqual([
  {...common,fixed:true,after574:true,x:0,z:0,turn:0},
  {...common,fixed:false,after574:false,x:2,z:3,turn:.25},
 ]);
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});

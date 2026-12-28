import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const start of ['pillion','pillion with a second 05CA during jump-on','driver','driver with 200 ms timeout','driver of target'] as const)
test(`05CA with CJ already riding as ${start}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async start=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const cj=g.render().nativeCharacter,frame=()=>new Promise(requestAnimationFrame);
  const same=start==='driver of target',pillion=start.startsWith('pillion'),short=start==='driver with 200 ms timeout';
  const replace=start==='pillion with a second 05CA during jump-on';
  const create=(x:number)=>m.vehicles.create(522,{x,y:-1680,z:-100},0);
  const source=create(2504),target=same?source:create(2498);
  await Promise.all([m.vehicles.whenSettled(source),m.vehicles.whenSettled(target)]);
  const a=m.vehicles.entity(source),b=m.vehicles.entity(target);
  const occupied=same?[]:pillion?[source,target]:[target];
  const riders=occupied.map(id=>({
   id,driver:m.peds.createInCar(4,'MALE01',id,'driver'),
  }));
  await mount.clips.load(a.assets.animGroup);
  const deadline=g.gameTimeMs()+7000;
  while(!a.body.isEnabled()||!b.body.isEnabled()||!a.canStepOut()||!b.canStepOut()||
    riders.some(({driver})=>!m.peds.entity(driver))){
   if(g.gameTimeMs()>deadline)throw Error('Stopped riders not ready');
   await frame();
  }
  const drivers=riders.map(r=>({...r,actor:m.peds.entity(r.driver)}));
  w.freezeVehiclePosition(source,true);
  if(!same)w.freezeVehiclePosition(target,true);
  w.setPlayerControl(0,false);
  const status=()=>w.scriptTaskStatus(1,0x05ca);
  const board=(vehicle:number,seat:number,time=-1)=>
   w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle,seat,time},0x05ca);
  let driversKept=true;
  const checkDrivers=()=>driversKept&&=drivers.every(({id,driver,actor})=>w.vehicleDriver(id)===driver&&m.peds.entity(driver)===actor);
  let firstMount;
  if(replace){
   const left=mount.exitPoint(a,'left',true,1,true);
   g.placePlayer(left.x,g.groundAt(left.x,left.z,left.y+4)+.025,left.z);
   await frame();
   board(source,0);
   const limit=g.gameTimeMs()+3000;
   while(mount.phase!=='mount'||mount.time<.2){
    if(g.gameTimeMs()>limit)throw Error('First 807 did not start');
    await frame();
   }
   const clip=cj.snapshot().vehicleClip,remaining=mount.clipFor().clip.duration-mount.time;
   const start=g.gameTimeMs();
   board(target,2);
   // The replacement is event-associated until the next script tick.
   let held=status()===0,associated=false;
   while(mount.bike===a&&mount.phase==='mount'){
    if(g.gameTimeMs()>start+2000)throw Error('First 807 did not release');
    associated||=status()===1;
    held&&=mount.reservesEntry(a,0)&&!mount.reservesEntry(b,0)&&!a.playersVehicle&&!b.playersVehicle&&
     !g.sim.playerCollider.isEnabled()&&status()===(associated?1:0);
    checkDrivers();
    await frame();
   }
   firstMount={clip,held,associated,remaining,delta:g.gameTimeMs()-start-1000*remaining};
  }else{
   if(pillion)w.warpPedIntoCarAsPassenger(1,source,0);
   else w.warpPedIntoCar(1,source);
   const initial=g.gameFrame();
   while(g.gameFrame()<initial+3)await frame();
  }
  const sourceSeat=()=>w.pedVehicle(1)===source&&(pillion?w.pedInPassengerSeat(source,0)===1:
   a.occupied&&w.vehicleDriver(source)===1)&&!g.sim.playerCollider.isEnabled();
  if(!sourceSeat())throw Error('CJ missing from initial seat');
  const phases:string[]=[],clips:string[]=[];
  const begin=g.gameTimeMs();
  let valid=true,walked=0,footX:number|undefined,footAt=0,boardedAt=0;
  if(short){
   // 704 and the expired approach can finish between consecutive renders.
   // Sample the actual set-out and set-in callbacks on the physics clock.
   const leave=a.finishExit,board=b.setPlayerInAsPassenger;
   a.finishExit=function(foot:unknown){
    const result=leave.call(this,foot);
    footAt=g.gameTimeMs()-begin;
    valid&&=!a.playersVehicle&&!b.playersVehicle&&g.sim.playerCollider.isEnabled();
    return result;
   };
   b.setPlayerInAsPassenger=function(seat:number){
    boardedAt=g.gameTimeMs()-begin;
    return board.call(this,seat);
   };
  }
  // 704 releases the old ride before the timed approach or 807 jump-on.
  if(!replace)board(target,2,short?200:-1);
  const issuedFrame=g.gameFrame();
  while(g.gameTimeMs()-begin<10000){
   await frame();
   const clip=cj.snapshot().vehicleClip;
   if(clip&&clips.at(-1)!==clip)clips.push(clip);
   checkDrivers();
   const phase=mount.phase??(w.pedVehicle(1)==null?'walk':w.pedVehicle(1)===target?'target':'source');
   if(phases.at(-1)!==phase)phases.push(phase);
   if(same)valid&&=sourceSeat()&&!mount.active;
   else if(phase==='getOff'){
    // GetOff can start one physics tick before the 30 Hz script record advances.
    const pending=!replace&&g.gameFrame()===issuedFrame;
    valid&&=mount.bike===a&&mount.pinned&&sourceSeat()&&status()===(pending?0:1);
   }
   else if(phase==='walk'){
    const x=Number(g.sim.player.position.x);
    footX??=x;
    walked=Math.max(walked,footX-x);
    valid&&=g.sim.playerCollider.isEnabled()&&!a.playersVehicle&&!b.playersVehicle&&status()===1;
   }else if(phase==='mount'){
    valid&&=mount.bike===b&&mount.reservesEntry(b,0)&&!a.playersVehicle&&!b.playersVehicle&&
      !g.sim.playerCollider.isEnabled()&&status()===1;
   }
   if(status()===7&&g.gameTimeMs()-begin>1000)break;
  }
  return {phases,clips,firstMount,valid,driversKept,walked,footAt,boardedAt,status:status(),released:!mount.active&&!mount.bike,
   sourceOccupied:a.playersVehicle,vehicle:w.pedVehicle(1)===target,
   passenger:w.pedInPassengerSeat(target,0),count:w.vehiclePassengerCount(target),
   collider:g.sim.playerCollider.isEnabled(),faults:g.state().subsystemFaults};
 },start);
 console.log(start,JSON.stringify(result));
 expect(errors).toEqual([]);
 const same=start==='driver of target';
 if(start==='pillion with a second 05CA during jump-on'){
  expect(result.firstMount).toMatchObject({clip:'bikes_jumponr',held:true,associated:true});
  expect(result.firstMount!.remaining).toBeGreaterThan(.4);
  expect(result.firstMount!.delta).toBeGreaterThanOrEqual(-1);
  expect(result.firstMount!.delta).toBeLessThan(150);
 }
 expect(result).toMatchObject({valid:true,driversKept:true,status:7,released:true,vehicle:true,sourceOccupied:same,
  passenger:same?-1:1,count:same?0:1,collider:false,faults:[]});
 if(same)expect(result.phases).toEqual(['target']);
 else{
  const phases=result.phases.filter(phase=>phase!=='source');
  expect(result.clips).toContain('bikes_getoffrhs');
  if(start==='driver with 200 ms timeout'){
   // The timer starts with 704. Only the subsequent 800 can be aborted
   // (0x637ddc, 0x634a3c), so there is no fresh 200 ms wait after release.
   expect(phases.filter(p=>p!=='walk')).toEqual(['getOff','target']);
   expect(result.footAt).toBeGreaterThan(1000);
   expect(result.boardedAt-result.footAt).toBeGreaterThanOrEqual(0);
   expect(result.boardedAt-result.footAt).toBeLessThan(100);
   expect(result.walked).toBeLessThan(2);
  }else{
   expect(phases).toEqual(['getOff','walk','mount','target']);
   expect(result.walked).toBeGreaterThan(2);
   expect(result.clips).toContain('bikes_jumponl');
  }
  expect(result.clips.at(-1)).toBe('bikes_passenger');
 }
});

test('05CA refuses a BMX before CJ leaves his NRG-500, then 05CB can take the handlebars',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const src=m.vehicles.create(522,{x:2504,y:-1680,z:-100},0),dest=m.vehicles.create(481,{x:2498,y:-1680,z:-100},0);
  await Promise.all([m.vehicles.whenSettled(src),m.vehicles.whenSettled(dest)]);
  const nrg=m.vehicles.entity(src),bmx=m.vehicles.entity(dest),deadline=g.gameTimeMs()+7000;
  while(!nrg.body.isEnabled()||!bmx.body.isEnabled()||!nrg.canStepOut()){
   if(g.gameTimeMs()>deadline)throw Error('Bikes did not settle');
   await frame();
  }
  w.freezeVehiclePosition(src,true);w.freezeVehiclePosition(dest,true);
  await Promise.all([mount.clips.load(nrg.assets.animGroup),mount.clips.load(bmx.assets.animGroup)]);
  w.setPlayerControl(0,false);w.warpPedIntoCar(1,src);
  await frame();
  const driving=()=>nrg.occupied&&w.vehicleDriver(src)===1&&w.pedVehicle(1)===src&&!g.sim.playerCollider.isEnabled();
  if(!driving()||bmx.hasDriver||bmx.maximumPassengers!==0)throw Error('Expected occupied NRG and vacant solo BMX');
  // 0x634b6c checks capacity before 0x634dd0 can start LeaveCar.
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:dest,time:-1,seat:0},0x05ca);
  const until=g.gameTimeMs()+600;
  let held=true;
  while(g.gameTimeMs()<until){
   await frame();
   held&&=driving()&&!mount.active&&!bmx.playersVehicle;
  }
  const rejected={held,status:w.scriptTaskStatus(1,0x05ca)};
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:dest,time:-1},0x05cb);
  const end=g.gameTimeMs()+10000;
  let exit=false,approach=false,jumpOn=false;
  while(g.gameTimeMs()<end){
   await frame();
   exit||=mount.phase==='getOff'&&mount.bike===nrg&&driving();
   approach||=!!g.bikeApproach()&&!nrg.playersVehicle;
   jumpOn||=mount.phase==='mount'&&mount.reservesEntry(bmx,'driver');
   if(w.scriptTaskStatus(1,0x05cb)===7)break;
  }
  return {rejected,exit,approach,jumpOn,status:w.scriptTaskStatus(1,0x05cb),driver:w.vehicleDriver(dest),
   transferred:!nrg.playersVehicle&&bmx.occupied&&w.pedVehicle(1)===dest,passengers:w.vehiclePassengerCount(dest),
   collider:g.sim.playerCollider.isEnabled(),faults:g.state().subsystemFaults};
 });
 console.log('Solo bicycle capacity',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({rejected:{held:true,status:7},exit:true,approach:true,jumpOn:true,status:7,
  driver:1,transferred:true,passengers:0,collider:false,faults:[]});
});

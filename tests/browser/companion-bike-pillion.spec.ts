import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const approach of ['left','right','both','across'] as const)test(approach==='across'?
 '05CA with explicit seat zero walks around a PCJ-600 from the right to the left rear':
 approach==='both'?
 '05CA seats only one pillion when two passengers approach the PCJ-600 together':
 `05CA boards a PCJ-600 pillion from the ${approach}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async approach=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const sides=approach==='both'?['left','right']:[approach==='across'?'right':approach];
  const riders=sides.map(side=>m.peds.create(24,side==='left'?'SMOKE':'RYDER',{x:side==='left'?2498:2504,y:-1680.5,z:-100}));
  const ready=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)||!riders.every(h=>m.peds.entity(h)?.actor.player.grounded)){
   if(g.gameTimeMs()>ready)throw Error('PCJ-600 and passengers did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const original=m.peds.entity(driver),walkers=riders.map(h=>m.peds.entity(h));
  const requested=approach==='across'?0:-1;
  for(const h of riders)w.givePedScriptedTask(h,{kind:'enterCarAsPassenger',vehicle:id,seat:requested,time:-1},0x05ca);
  const mounting=new Set<number>(),end=g.gameTimeMs()+9000;
  let crossedOutside=false;
  let sameDriver=true,earlySeat=false,side:string|undefined,clip:string|undefined,rear=false,gap=Infinity,anchorGap=Infinity;
  while(g.gameTimeMs()<end){
   sameDriver&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original;
   for(const [i,h] of riders.entries()){
    const p=m.peds.entity(h),entry=p?.order?.bikeEntry;
    if(approach==='across'&&p===walkers[i]&&!entry){
     // At heading zero the PCJ's length is along renderer Z.
     const q=p.actor.player.position,center=bike.body.translation(),bounds=bike.assets.collision.bounds;
     if(Math.abs(q.x-center.x)<.3&&(center.z-q.z<bounds.min[1]||center.z-q.z>bounds.max[1]))crossedOutside=true;
    }
    if(p!==walkers[i]||entry?.phase!=='mount')continue;
    mounting.add(h);
    earlySeat||=!!m.peds.rideOf(h)||w.vehiclePassengerCount(id)>0;
    side=entry.side;rear=entry.rear;
    clip=p.view.snapshot().vehicleClip??clip;
    // PCJ front and rear share the jump-on clip. Check the actual rear
    // line-up too, once the initial approach offset has blended away.
    if(entry.time>=.65){
     const at=mount.exitPoint(bike,side,true,1-entry.time/entry.clip.clip.duration);
     const q=p.actor.player.position;
     gap=Math.hypot(q.x-at.x,q.z-at.z);
     // Rendering can trail the physics sample by a fraction of a step.
     // A front-seat render here is nearly half a metre away.
     anchorGap=p.view.root.position.distanceTo(at);
    }
   }
   const winner=m.peds.occupantOf(id,0);
   const view=g.occupants().views.get(`script:${bike.body.handle}:pillion`)?.view;
   if(view?.root.visible&&riders.includes(winner)&&riders.every(h=>w.scriptTaskStatus(h,0x05ca)===7)){
    const seat=bike.backSeat(),pos=view.root.position;
    const expected=bike.root.localToWorld(pos.clone().set(seat.x,seat.z,-seat.y));
    return {sameDriver,earlySeat,rear,side,clip,gap,anchorGap,crossedOutside,expectedSide:approach==='across'?'left':sides[riders.indexOf(winner)],
     onlyWinnerMounted:mounting.size===1&&mounting.has(winner),
     othersOnFoot:riders.every((h,i)=>h===winner||m.peds.entity(h)===walkers[i]&&!m.peds.rideOf(h)&&!walkers[i].view.inVehiclePose),
     seated:w.pedVehicle(winner)===id&&w.pedInPassengerSeat(id,0)===winner,count:w.vehiclePassengerCount(id),
     riding:view.snapshot().vehicleClip,off:pos.distanceTo(expected),faults:g.state().subsystemFaults};
   }
   await frame();
  }
  throw Error('Missing pillion '+JSON.stringify({side,clip,driver:w.vehicleDriver(id),riders:riders.map(h=>[w.scriptTaskStatus(h,0x05ca),m.peds.rideOf(h)])}));
 },approach);
 expect(errors).toEqual([]);
 expect(result).toMatchObject({sameDriver:true,earlySeat:false,rear:true,onlyWinnerMounted:true,othersOnFoot:true,
  seated:true,count:1,riding:'bikes_passenger',faults:[]});
 expect(result.side).toBe(result.expectedSide);
 if(approach==='across')expect(result.crossedOutside).toBe(true);
 // For the sports group the left and right slots intentionally name the opposite jump.
 expect(result.clip).toBe(result.side==='left'?'bikes_jumponr':'bikes_jumponl');
 expect(result.gap).toBeLessThan(.05);
 expect(result.anchorGap).toBeLessThan(.05);
 expect(result.off).toBeLessThan(.05);
});

for(const first of ['CJ','Smoke'] as const)test(`05CA keeps the pillion for ${first} while the other actor waits at the opposite side`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async first=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),crowd=g.pedestrians();
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const wait=async(done:()=>boolean,label:string)=>{
   const deadline=g.gameTimeMs()+6000;
   while(!done()){
    if(g.gameTimeMs()>deadline)throw Error('Timed out waiting for '+label);
    await new Promise(requestAnimationFrame);
   }
  };
  await wait(()=>bike.body.isEnabled()&&!!m.peds.entity(driver),'driver');
  w.freezeVehiclePosition(id,true);
  await mount.clips.load(bike.assets.animGroup);
  // Stage both actors at the actual rear doors, then issue the competing
  // request as soon as the first actor owns the saddle via the jump-on.
  const left=mount.exitPoint(bike,'left',true,1,true),right=mount.exitPoint(bike,'right',true,1,true);
  const smoke=m.peds.create(24,'SMOKE',{x:left.x,y:-left.z,z:-100});
  g.placePlayer(right.x,g.groundAt(right.x,right.z,25)+.025,right.z);
  await wait(()=>m.peds.entity(smoke)?.actor.player.grounded&&g.sim.player.grounded,'walkers');
  w.setPlayerControl(0,false);
  const original=m.peds.entity(driver),walker=m.peds.entity(smoke);
  const winner=first==='CJ'?1:smoke,other=winner===1?smoke:1;
  const enter=(h:number)=>w.givePedScriptedTask(h,{kind:'enterCarAsPassenger',vehicle:id,seat:-1,time:-1},0x05ca);
  const owns=(h:number)=>h===1?mount.reservesEntry(bike,0):crowd.bikeEntryInUse(bike,0);
  enter(winner);
  await wait(()=>owns(winner),'first rear reservation');
  enter(other);
  let contested=false,stolen=false,sameDriver=true;
  await wait(()=>{
   sameDriver&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original&&!bike.occupied;
   stolen||=owns(other)||w.pedVehicle(other)===id;
   contested||=owns(winner)&&!owns(other)&&w.scriptTaskStatus(other,0x05ca)===1&&w.vehiclePassengerCount(id)===0;
   return w.pedVehicle(winner)===id&&[winner,other].every(h=>w.scriptTaskStatus(h,0x05ca)===7);
  },'the sole passenger');
  return {sameDriver,contested,stolen,free:!owns(1)&&!owns(smoke),
   seated:w.pedInPassengerSeat(id,0)===winner&&w.vehiclePassengerCount(id)===1,
   onFoot:w.pedVehicle(other)==null&&(other===1?g.sim.playerCollider.isEnabled()&&!g.render().nativeCharacter.inVehiclePose:
    m.peds.entity(smoke)===walker&&!walker.view.inVehiclePose),faults:g.state().subsystemFaults};
 },first);
 expect(errors).toEqual([]);
 expect(result).toEqual({sameDriver:true,contested:true,stolen:false,free:true,seated:true,onFoot:true,faults:[]});
});

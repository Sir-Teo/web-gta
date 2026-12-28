import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('SMOKE1 skips to CJ on the PCJ-600 and queues Loc with the selected Tec-9 and group orders',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const at={x:2501,y:-1680,z:g.groundAt(2501,1680,30)};
  const vehicle=m.vehicles.create(461,at,0),loc=m.peds.create(25,'ogloc',{...at,x:2498});
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const bike=m.vehicles.entity(vehicle),key='script:'+bike.body.handle+':pillion';
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Keep both conditional jumps intact. The two task clears through
  // SET_CHAR_RELATIONSHIP occupy Android SMOKE1 [8381,8506) and web
  // TWAR7 [8388,8513) in mission 27.
  const base=851584,begin=8388,end=8513,space=new Uint8Array(end+2);
  space.set(bytes.subarray(base+begin,base+end),begin);
  space[end]=0x4e;
  const ready=g.gameTimeMs()+6000;
  while(!m.peds.entity(loc)?.actor&&g.gameTimeMs()<ready)await frame();
  const foot=m.peds.entity(loc),ref=m.world.scriptPedCarried(foot)?.driveScan;
  if(!foot?.actor||!ref)throw Error('OG Loc did not stream in on foot');
  const t=r.start(begin,[],{space,mission:true}).thread;
  t.usesMissionCleanup=false;
  t.locals.setInt32(36*4,vehicle,true);
  r.globals.setInt32(536,loc,true);
  t.run(g.gameTimeMs(),1000,0);
  const status=()=>w.scriptTaskStatus(loc,0x072b);
  const pending={cj:w.vehicleDriver(vehicle)===1,onFoot:foot===m.peds.entity(loc)&&!m.peds.rideOf(loc),
   free:w.vehiclePassengerSeatIsFree(vehicle,0),task:status(),orders:t.locals.getInt32(72*4,true)===1&&t.locals.getInt32(71*4,true)===1,
   weapon:w.pedActiveWeapon(loc).type,ammo:w.pedWeaponInSlot(loc,4).ammo,group:m.groups.get(0).isFollower(loc),relationship:foot.acquaintance?.idFor(24)};
  const deadline=g.gameTimeMs()+5000;
  while((!m.peds.entity(loc)?.rider||!g.occupants().hitSpheresOf(key)?.length||status()!==7)&&g.gameTimeMs()<deadline)await frame();
  const rider=m.peds.entity(loc);
  return {pending,task:status(),driver:w.vehicleDriver(vehicle),loc,passenger:w.pedInPassengerSeat(vehicle,0),
   count:w.vehiclePassengerCount(vehicle),same:ref.body===rider&&m.world.scriptPedCarried(rider)?.driveScan===ref,
   visible:g.occupants().views.get(key)?.view.snapshot().vehicleClip,weapon:w.pedActiveWeapon(loc).type,
   gun:w.pedWeaponInSlot(loc,4),group:m.groups.get(0).isFollower(loc),relationship:rider?.acquaintance?.idFor(24),
   faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('SMOKE1 skip',JSON.stringify(result));
 expect(result.pending).toEqual({cj:true,onFoot:true,free:true,task:0,orders:true,weapon:32,ammo:30000,group:true,relationship:4});
 expect(result).toMatchObject({task:7,driver:1,passenger:result.loc,count:1,same:true,visible:'bikes_passenger',
  weapon:32,gun:{type:32,ammo:30000},group:true,relationship:4,faults:[]});
 expect(errors).toEqual([]);
});

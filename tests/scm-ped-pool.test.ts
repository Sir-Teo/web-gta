import {describe,expect,test,vi} from 'vitest';
import {ScmPedPool,type ScmPedPoolHost} from '../src/simulation/ScmPedPool';

/** A ped the fake browser holds, with everything the script can say about one. */
interface FakePed {area?:number;id:number;position:{x:number;y:number;z:number};heading:number;health:number;armour?:number;accuracy:number;shootingRate?:number;
 invulnerable:boolean;proofs:string[];alive:boolean;scripted:boolean;animGroup?:string;weapon?:{type:number;ammo:number};kept?:unknown}
/** A host whose spawning finishes only when the test says so, which is what the browser's really does. */
function pool(options:{currentArea?:()=>number;fails?:boolean;scriptDriverChanged?:ScmPedPoolHost<FakePed>['scriptDriverChanged']}={}){
 let nextId=1;
 const spawned:FakePed[]=[];
 const pending:(()=>void)[]=[];
 const host:ScmPedPoolHost<FakePed>={
  currentArea:options.currentArea,areaOf:ped=>ped.area,setArea:(ped,area)=>{ped.area=area;},
  scriptDriverChanged:options.scriptDriverChanged,
  spawn:(_type,_model,position)=>new Promise(resolve=>{
   pending.push(()=>{
    if(options.fails){resolve(undefined);return;}
    const ped:FakePed={id:nextId++,position:{...position},heading:0,health:100,accuracy:60,invulnerable:false,
     proofs:[],alive:true,scripted:true};
    spawned.push(ped);resolve(ped);
   });
  }),
  spawnRandomInCar:(vehicle,seat)=>host.spawnInCar(4,'random',vehicle,seat),
  spawnOnCar:(type,model,vehicle)=>host.spawnInCar(type,model,vehicle,0),
  spawnInCar:(_type,_model,_vehicle,_seat)=>new Promise(resolve=>{
   pending.push(()=>{
    if(options.fails){resolve(undefined);return;}
    const ped:FakePed={id:nextId++,position:{x:0,y:0,z:0},heading:0,health:100,accuracy:60,invulnerable:false,
     proofs:[],alive:true,scripted:true};
    spawned.push(ped);resolve(ped);
   });
  }),
  place:(ped,position)=>{ped.position={...position};},
  setHeading:(ped,degrees)=>{ped.heading=degrees;},
  positionOf:ped=>ped.position,
  headingOf:ped=>ped.heading,
  healthOf:ped=>ped.health,
  setHealth:(ped,health)=>{ped.health=health;},
  armourOf:ped=>ped.armour??0,
  setArmour:(ped,armour)=>{ped.armour=armour;},
  kill:ped=>{ped.health=0;},
  setAccuracy:(ped,accuracy)=>{ped.accuracy=accuracy;},
  setShootingRate:(ped,rate)=>{ped.shootingRate=rate;},
  setInvulnerable:(ped,enabled)=>{ped.invulnerable=enabled;},
  setAnimGroup:(ped,group)=>{ped.animGroup=group;return true;},
  giveWeapon:(ped,type,ammo)=>{ped.weapon={type,ammo};},
  clearWeapon:(ped,type)=>{if(ped.weapon?.type===type)ped.weapon=undefined;},
  weaponOf:ped=>ped.weapon,
  weaponSlot:type=>type===28||type===29||type===32?4:type===30||type===31?5:undefined,
  carried:ped=>ped.kept,
  carry:(ped,kept)=>{ped.kept=kept;},
  setProofs:(ped,proofs)=>{ped.proofs=Object.entries(proofs).filter(([,on])=>on).map(([name])=>name);},
  aliveOf:ped=>ped.alive,
  remove:ped=>{ped.alive=false;},
  release:ped=>{ped.scripted=false;},
 };
 return {pool:new ScmPedPool(host),host,spawned,settle:async(newestFirst=false)=>{
  const queued=pending.splice(0);
  for(const run of newestFirst?queued.reverse():queued)run();
  await Promise.resolve();await Promise.resolve();
 }};
}

describe('non-owning street passenger references',()=>{
 const body=(id:number):FakePed=>({id,position:{x:id,y:0,z:0},heading:id,health:100-id,accuracy:60,
  invulnerable:false,proofs:[],alive:true,scripted:false});
 const ride={vehicle:9,seat:0};
 test.each(['driver',0] as const)('a referenced train boarder keeps the same handle in seat %s without removing the walker twice',async seat=>{
  const {pool:peds,host,settle}=pool(),foot=body(1),rider=body(2),exit=body(3);
  const remove=vi.spyOn(host,'remove');
  const h=peds.adoptPopulationReference(foot,4,'male01',foot.position,0);
  expect(peds.rebindTrainBoarder(h,foot,rider,9,seat)).toBe(true);
  expect(remove).not.toHaveBeenCalled();
  expect(peds.entity(h)).toBe(rider);
  expect(peds.handleOf(foot)).toBeUndefined();
  expect(peds.damageSourceHandle(foot)).toBe(h);
  expect(peds.forgetPopulationReference(h,foot)).toBe(false);
  expect(peds.occupantOf(9,seat)).toBe(h);
  expect(peds.isMissionRider(h)).toBe(false);
  expect(peds.leavePopulationSeat(h,exit.position,async()=>exit)).toBe(true);
  await settle();
  expect(remove).toHaveBeenCalledExactlyOnceWith(rider);
  expect(peds.entity(h)).toBe(exit);
  expect(peds.occupantOf(9,seat)).toBeUndefined();
  expect(peds.rebindTrainBoarder(h,exit,body(4),10,seat)).toBe(true);
  expect(peds.isMissionRider(h)).toBe(false);
 });
 test('a coach cannot acquire a mission ped, stale reference or occupied seat',()=>{
  const {pool:peds}=pool(),foot=body(1),rider=body(2),other=body(3);
  const h=peds.adopt(foot,4,'male01',foot.position,0);
  expect(peds.rebindTrainBoarder(h,foot,rider,9,0)).toBe(false);
  peds.releaseToPopulation(h);
  const taken=peds.borrowDriver(other,4,'male01',9);
  expect(peds.rebindTrainBoarder(h,foot,rider,9,'driver')).toBe(false);
  expect(peds.rebindTrainBoarder(h,body(4),rider,9,0)).toBe(false);
  expect(peds.rebindTrainBoarder(h,foot,other,9,0)).toBe(false);
  expect(peds.rebindTrainBoarder(h,foot,rider,9,1)).toBe(false);
  expect(peds.driverOf(9)).toBe(taken);
  expect(peds.entity(h)).toBe(foot);
  expect(peds.rebindTrainBoarder(h,foot,rider,9,0)).toBe(true);
  expect(peds.rebindTrainBoarder(h,rider,body(5),10,0)).toBe(false);
  expect(peds.isMissionRider(h)).toBe(false);
  expect(peds.occupantOf(9,0)).toBe(h);
 });
 test('a mounted shot resolves when the walker is first named, through boarding and until removal',()=>{
  const {pool:peds}=pool(),shooter={},foot=body(1),seat=body(2),other=body(3);
  peds.dismountedShooter(shooter,foot);
  expect(peds.count).toBe(0);
  expect(peds.damageSourceHandle(shooter)).toBeUndefined();
  const handle=peds.adoptPopulationReference(foot,8,'FAM1',foot.position,foot.heading);
  expect(peds.damageSourceHandle(shooter)).toBe(handle);
  expect(peds.handleOf(shooter)).toBeUndefined();
  expect(peds.rebindPopulationReference(handle,foot,seat,ride)).toBe(true);
  expect(peds.damageSourceHandle(shooter)).toBe(handle);
  expect(peds.forgetPopulationReference(handle,seat)).toBe(true);
  peds.adopt(other,8,'FAM1',other.position,other.heading);
  expect(peds.damageSourceHandle(shooter)).toBeUndefined();
 });
 test.each([true,false])('a mission pickup resolves mounted damage when adoption precedes exit callback = %s',early=>{
  const {pool:peds}=pool(),shooter={},foot=body(1);
  if(!early)peds.dismountedShooter(shooter,foot);
  const handle=peds.adopt(foot,8,'FAM1',foot.position,foot.heading);
  if(early)peds.dismountedShooter(shooter,foot);
  expect(peds.damageSourceHandle(shooter)).toBe(handle);
  peds.delete(handle);
  expect(peds.damageSourceHandle(shooter)).toBeUndefined();
 });
 test('a reference follows the current body without replaying state or taking over its voice',()=>{
  const {pool:peds,host}=pool();
  host.assignVoice=vi.fn();host.holdVoice=vi.fn();host.holdScan=vi.fn();
  const untouched=[host.assignVoice,host.holdVoice,host.holdScan,vi.spyOn(host,'remove'),vi.spyOn(host,'release'),
   vi.spyOn(host,'spawn'),vi.spyOn(host,'spawnInCar'),vi.spyOn(host,'setHealth'),vi.spyOn(host,'carried')];
  const foot=body(1),seat=body(2),exit=body(3);
  const handle=peds.adoptPopulationReference(foot,8,'FAM1',foot.position,foot.heading,foot.health);
  peds.setAccuracy(handle,83);
  expect(peds.rebindPopulationReference(handle,foot,seat,ride)).toBe(true);
  expect(peds.entity(handle)).toBe(seat);
  expect(peds.handleOf(foot)).toBeUndefined();
  expect(peds.damageSourceHandle(foot)).toBe(handle);
  expect(peds.handleOf(seat)).toBe(handle);
  expect(peds.occupantOf(9,0)).toBe(handle);
  expect(peds.isMissionRider(handle)).toBe(false);
  expect(peds.protectedOccupant(9)).toBe(false);
  expect(peds.healthOf(handle)).toBe(seat.health);
  expect(seat.accuracy).toBe(60);
  expect(peds.rebindPopulationReference(handle,seat,exit)).toBe(true);
  expect(peds.rideOf(handle)).toBeUndefined();
  expect(peds.passengersOf(9)).toBe(0);
  expect(peds.handleOf(seat)).toBeUndefined();
  expect(peds.handleOf(exit)).toBe(handle);
  expect(peds.positionOf(handle)).toEqual(exit.position);
  expect(peds.modelOf(handle)).toBe('FAM1');
  expect(peds.forgetPopulationReference(handle,seat)).toBe(false);
  expect(peds.rebindPopulationReference(handle,seat,foot)).toBe(false);
  expect(peds.entity(handle)).toBe(exit);
  expect(peds.count).toBe(1);
  for(const call of untouched)expect(call).not.toHaveBeenCalled();
 });
 test('a first lookup in a seat can be repeated and forgotten without disposing of the rider',()=>{
  const {pool:peds,host}=pool();
  const remove=vi.spyOn(host,'remove');
  host.assignVoice=vi.fn();
  const seat=body(1);
  const lookup=()=>peds.adoptPopulationReference(seat,8,'FAM1',seat.position,seat.heading,seat.health,ride);
  const handle=lookup();
  expect(handle).toBeGreaterThan(0);
  expect(lookup()).toBe(handle);
  expect(peds.ridersOf(9)).toEqual([handle]);
  expect(peds.protectedOccupant(9)).toBe(false);
  expect(peds.forgetPopulationReference(handle,seat)).toBe(true);
  expect(peds.handleOf(seat)).toBeUndefined();
  expect(peds.occupantOf(9,0)).toBeUndefined();
  expect(peds.rebindPopulationReference(handle,seat,body(2))).toBe(false);
  expect(peds.count).toBe(0);
  expect(remove).not.toHaveBeenCalled();
  expect(host.assignVoice).not.toHaveBeenCalled();
 });
 test('recruitment can transfer a released walker on boarding, then mission adoption takes back ownership',async()=>{
  const {pool:peds,settle,host}=pool();
  const handle=peds.create(8,'FAM1',{x:1,y:2,z:3});
  await settle();
  const foot=peds.entity(handle)!,seat=body(2),exit=body(3);
  expect(peds.rebindPopulationReference(handle,foot,seat,ride)).toBe(false);
  expect(peds.releaseToPopulation(handle)).toBe(true);
  expect(peds.rebindPopulationReference(handle,foot,exit)).toBe(false);
  expect(peds.rebindPopulationReference(handle,foot,seat,ride)).toBe(true);
  expect(peds.protectedOccupant(9)).toBe(false);
  expect(peds.rebindPopulationReference(handle,seat,exit)).toBe(true);
  expect(peds.adopt(exit,8,'FAM1',exit.position,exit.heading)).toBe(handle);
  expect(peds.isMissionRider(handle)).toBe(true);
  expect(peds.forgetPopulationReference(handle,exit)).toBe(false);
  expect(peds.rebindPopulationReference(handle,exit,seat,ride)).toBe(false);
  const release=vi.spyOn(host,'release');
  expect(peds.releaseToPopulation(handle)).toBe(true);
  expect(release).toHaveBeenCalledWith(exit,false);
 });
 test('GET_DRIVER_OF_CAR cannot promote or transfer a borrowed driver during exit',()=>{
  const {pool:peds}=pool();
  const driver=body(1);
  const handle=peds.borrowDriver(driver,8,'FAM1',7);
  peds.releaseToPopulation(handle);
  expect(peds.borrowDriver(driver,8,'FAM1',7)).toBe(handle);
  expect(peds.isMissionRider(handle)).toBe(false);
  expect(peds.rebindPopulationReference(handle,driver,body(2),ride)).toBe(false);
  peds.beginPopulationExit(handle);
  expect(peds.rebindPopulationReference(handle,driver,body(2),ride)).toBe(false);
  expect(peds.entity(handle)).toBe(driver);
 });
 test('a script warp supersedes a street reference and owns the pending and settled seat',async()=>{
  const {pool:peds,settle}=pool();
  const foot=body(1);
  const handle=peds.adoptPopulationReference(foot,8,'FAM1',foot.position,foot.heading);
  peds.warpIntoCar(handle,7,1);
  expect(peds.rebindPopulationReference(handle,foot,body(2),ride)).toBe(false);
  await settle();
  const seated=peds.entity(handle)!;
  expect(peds.rebindPopulationReference(handle,seated,body(2),ride)).toBe(false);
  expect(peds.forgetPopulationReference(handle,seated)).toBe(false);
  expect(peds.occupantOf(7,1)).toBe(handle);
 });
 test('a pending seat, mission ped or released script rider cannot be claimed by a street lookup',async()=>{
  const {pool:peds,settle}=pool();
  const foot=body(1),seat=body(2);
  const handle=peds.adoptPopulationReference(foot,8,'FAM1',foot.position,foot.heading);
  const mission=peds.createInCar(8,'FAM2',9,0);
  expect(peds.rebindPopulationReference(handle,foot,seat,ride)).toBe(false);
  expect(peds.adoptPopulationReference(seat,8,'FAM1',seat.position,seat.heading,seat.health,ride)).toBe(-1);
  await settle();
  const occupant=peds.entity(mission)!;
  expect(peds.adoptPopulationReference(occupant,8,'FAM2',occupant.position,occupant.heading)).toBe(-1);
  expect(peds.rebindPopulationReference(handle,foot,occupant)).toBe(false);
  expect(peds.forgetPopulationReference(mission,occupant)).toBe(false);
  peds.releaseToPopulation(mission);
  expect(peds.rebindPopulationReference(mission,occupant,seat)).toBe(false);
  expect(peds.rebindPopulationReference(mission,occupant,seat,{vehicle:8,seat:1})).toBe(false);
  expect(peds.occupantOf(9,0)).toBe(mission);
  expect(peds.handleOf(foot)).toBe(handle);
  expect(peds.rideOf(handle)).toBeUndefined();
  expect(peds.count).toBe(2);
 });
});

describe('ped scanner references across a scripted body change',()=>{
 async function boarding(){
  const options={fails:false};
  const {pool:peds,host,settle,spawned}=pool(options);
  const ref:{body?:FakePed}={};
  const cancel=vi.fn(),events:string[]=[];
  host.carried=ped=>{
   events.push('read');
   return ref.body===ped?ref:undefined;
  };
  host.holdScan=ped=>{
   events.push('hold');
   if(ref.body!==ped||!ped.alive)return;
   ref.body=undefined;
   return cancel;
  };
  host.remove=ped=>{events.push('remove');ped.alive=false;};
  host.carry=(ped,kept)=>{
   events.push('carry');
   if(kept===ref)ref.body=ped;
  };
  const handle=peds.create(8,'FAM1',{x:1,y:2,z:3});
  await settle();
  ref.body=peds.entity(handle);
  peds.warpIntoCar(handle,9,0);
  expect(events).toEqual(['read','hold','remove']);
  expect(ref.body).toBeUndefined();
  return {peds,host,settle,spawned,options,handle,ref,cancel,events};
 }
 test('a silent walker retains the same reference in the seat and back on foot',async()=>{
  const {peds,handle,settle,spawned,ref,cancel}=await boarding();
  await settle();
  expect(ref.body).toBe(spawned[1]);
  peds.detachFromCar(handle,{x:2,y:3,z:4});
  expect(ref.body).toBeUndefined();
  await settle();
  expect(ref.body).toBe(spawned[2]);
  peds.delete(handle);
  expect(cancel).not.toHaveBeenCalled();
 });
 test('a failed superseded seat cannot clear the reference while the new attachment loads',async()=>{
  const {peds,handle,settle,spawned,options,ref,cancel,events}=await boarding();
  options.fails=true;
  const stale=settle();
  peds.attachToCar(handle,10,{x:2,y:3,z:4});
  options.fails=false;
  await stale;
  expect(cancel).not.toHaveBeenCalled();
  await settle();
  expect(ref.body).toBe(spawned[1]);
  expect(events).toEqual(['read','hold','remove','carry']);
  expect(cancel).not.toHaveBeenCalled();
 });
 test('deleting the handle cancels immediately and rejects the late rider',async()=>{
  const {peds,handle,settle,spawned,ref,cancel}=await boarding();
  peds.delete(handle);
  expect(cancel).toHaveBeenCalledTimes(1);
  await settle();await Promise.resolve();
  expect(spawned[1].alive).toBe(false);
  expect(ref.body).toBeUndefined();
  expect(cancel).toHaveBeenCalledTimes(1);
 });
 test('a superseded seat is discarded and failure of the last swap cancels exactly once',async()=>{
  const {peds,handle,settle,spawned,options,ref,cancel}=await boarding();
  const stale=settle();
  peds.warpIntoCar(handle,10,0);
  options.fails=true;
  await stale;
  expect(spawned[1].alive).toBe(false);
  expect(cancel).not.toHaveBeenCalled();
  await settle();await Promise.resolve();
  expect(ref.body).toBeUndefined();
  expect(cancel).toHaveBeenCalledTimes(1);
  peds.delete(handle);
  expect(cancel).toHaveBeenCalledTimes(1);
 });
 test.each(['releaseToPopulation','markNoLongerNeeded'] as const)('%s before arrival leaves the scan with the released rider',async release=>{
  const {peds,handle,settle,spawned,ref,cancel}=await boarding();
  peds[release](handle);
  expect(cancel).not.toHaveBeenCalled();
  await settle();await Promise.resolve();
  expect(ref.body).toBe(spawned[1]);
  expect(ref.body?.scripted).toBe(false);
  expect(cancel).not.toHaveBeenCalled();
 });
 test('a failed spawn still cancels after the script gives up its handle',async()=>{
  const {peds,handle,settle,options,cancel}=await boarding();
  peds.markNoLongerNeeded(handle);
  options.fails=true;
  await settle();await Promise.resolve();
  expect(cancel).toHaveBeenCalledTimes(1);
 });
 test('a rejected walker load cancels both held speech and the scan reference',async()=>{
  const {peds,host,handle,settle,cancel}=await boarding();
  await settle();
  const stopVoice=vi.fn();
  host.holdVoice=()=>stopVoice;
  host.spawn=async()=>{throw new Error('model unavailable');};
  peds.detachFromCar(handle,{x:2,y:3,z:4});
  await vi.waitFor(()=>expect(cancel).toHaveBeenCalledTimes(1));
  expect(stopVoice).toHaveBeenCalledTimes(1);
  peds.delete(handle);
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(stopVoice).toHaveBeenCalledTimes(1);
 });
});

describe('a pending line when a script rebuilds the speaker',()=>{
 async function speakingRider(){
  const options={fails:false};
  const {pool:peds,host,spawned,settle}=pool(options);
  // Only the current owner can pass the line on, and only before its body is removed.
  let owner:object|undefined;
  const cancel=vi.fn(()=>{owner=undefined;});
  const assign=vi.fn((ped:FakePed,identity:object)=>{if(owner===identity)owner=ped;});
  host.assignVoice=assign;
  host.holdVoice=(ped,identity)=>{
   if(owner!==ped||!ped.alive)return;
   owner=identity;
   return cancel;
  };
  const handle=peds.createInCar(8,'FAM1',9,0);
  await settle();
  owner=peds.entity(handle)!;
  const identity=assign.mock.calls[0][1];
  assign.mockClear();
  peds.detachFromCar(handle,{x:1,y:2,z:3});
  expect(owner).toBe(identity);
  expect(spawned[0].alive).toBe(false);
  return {peds,handle,settle,spawned,options,identity,owner:()=>owner,assign,cancel};
 }
 test('the same line moves from the rider to the walker and back',async()=>{
  const {peds,handle,settle,spawned,identity,owner,cancel}=await speakingRider();
  await settle();
  expect(owner()).toBe(spawned[1]);
  peds.warpIntoCar(handle,10,0);
  expect(owner()).toBe(identity);
  await settle();
  expect(owner()).toBe(spawned[2]);
  peds.delete(handle);
  expect(cancel).not.toHaveBeenCalled();
 });
 test('a superseded walker arriving last never takes the new rider’s voice',async()=>{
  const {peds,handle,settle,spawned,owner,assign,cancel}=await speakingRider();
  peds.warpIntoCar(handle,10,0);
  await settle(true);
  expect(peds.entity(handle)).toBe(spawned[1]);
  expect(spawned[2].alive).toBe(false);
  expect(assign).toHaveBeenCalledTimes(1);
  expect(owner()).toBe(spawned[1]);
  expect(cancel).not.toHaveBeenCalled();
 });
 test('a superseded spawn failing before the new rider arrives leaves the line pending',async()=>{
  const {peds,handle,settle,options,identity,owner,cancel}=await speakingRider();
  options.fails=true;
  const stale=settle(); // Finish streaming but replace the body before its promise runs.
  peds.warpIntoCar(handle,10,0);
  options.fails=false;
  await stale;
  expect(owner()).toBe(identity);
  await settle();
  expect(owner()).toBe(peds.entity(handle));
  expect(cancel).not.toHaveBeenCalled();
 });
 test.each(['walker','new rider'])('a failed %s replacement cancels once even if the handle is then deleted',async which=>{
  const {peds,handle,settle,options,owner,cancel}=await speakingRider();
  if(which==='new rider')peds.warpIntoCar(handle,10,0);
  options.fails=true;
  await settle();await Promise.resolve();
  expect(peds.exists(handle)).toBe(false);
  expect(owner()).toBeUndefined();
  expect(cancel).toHaveBeenCalledTimes(1);
  peds.delete(handle);
  expect(cancel).toHaveBeenCalledTimes(1);
 });
 test('deleting the handle cancels immediately and a late body cannot reclaim the line',async()=>{
  const {peds,handle,settle,spawned,assign,cancel}=await speakingRider();
  peds.delete(handle);
  expect(cancel).toHaveBeenCalledTimes(1);
  await settle();await Promise.resolve();
  expect(spawned[1].alive).toBe(false);
  expect(assign).not.toHaveBeenCalled();
  expect(cancel).toHaveBeenCalledTimes(1);
 });
});

describe('the peds a script creates before the browser can load them',()=>{
 test('driver changes follow script order when two bodies finish loading in reverse order',async()=>{
  const seats:[number,boolean][]=[];
  const {pool:peds,settle}=pool({scriptDriverChanged:(vehicle,present)=>seats.push([vehicle,present])});
  const handle=peds.createInCar(24,210,9,'driver');
  peds.warpIntoCar(handle,10,'driver');
  peds.delete(handle);
  expect(seats).toEqual([[9,true],[9,false],[10,true],[10,false]]);
  await settle(true);
  expect(seats).toEqual([[9,true],[9,false],[10,true],[10,false]]);
 });
 test.each(['driver',0] as const)('a released mission occupant in seat %s stays addressable until the body disappears',async seat=>{
  const {pool:peds,settle}=pool();
  const handle=peds.createInCar(24,283,9,seat);
  expect(peds.protectedOccupant(9)).toBe(true);
  expect(peds.protectedOccupant(10)).toBe(false);
  await settle();
  const body=peds.entity(handle)!;
  expect(peds.releaseToPopulation(handle)).toBe(true);
  expect(peds.releaseToPopulation(handle)).toBe(true);
  expect(peds.protectedOccupant(9)).toBe(false);
  expect(peds.protectedOccupant(9,h=>h===handle)).toBe(seat!=='driver');
  expect(peds.rideOf(handle)).toEqual({vehicle:9,seat});
  expect(body.scripted).toBe(false);
  expect(peds.entity(handle)).toBe(body);
  body.alive=false;
  expect(peds.forgetIfGone(handle)).toBe(true);
  expect(peds.handleOf(body)).toBeUndefined();
  expect(peds.count).toBe(0);
 });
 test('a borrowed street driver does not make the car a mission vehicle',()=>{
  const {pool:peds}=pool();
  const driver:FakePed={id:21,position:{x:0,y:0,z:0},heading:0,health:100,accuracy:60,invulnerable:false,
   proofs:[],alive:true,scripted:false};
  const handle=peds.borrowDriver(driver,4,7,9);
  expect(peds.driverOf(9)).toBe(handle);
  expect(peds.protectedOccupant(9)).toBe(false);
 });
 test('a released random driver can receive the parking sequence and leave the car before reclamation',async()=>{
  const {pool:peds,settle}=pool(),driver=peds.createRandomInCar(9,'driver');
  expect(peds.releaseToPopulation(driver)).toBe(true);
  expect(peds.rideOf(driver)).toEqual({vehicle:9,seat:'driver'});
  await settle();
  expect(peds.entity(driver)?.scripted).toBe(false);
  peds.detachFromCar(driver,{x:1,y:2,z:3},undefined,101);
  await settle();
  const walker=peds.entity(driver)!;
  expect(peds.handleOf(walker)).toBe(driver);
  expect(walker.scripted).toBe(false);
  walker.alive=false;
  expect(peds.forgetIfGone(driver)).toBe(true);
  expect(peds.count).toBe(0);
 });
 test('a released pedestrian remains addressable for a subsequent flee order until streamed out',async()=>{
  const {pool:peds,settle}=pool();
  const handle=peds.create(24,34,{x:1,y:2,z:3});
  await settle();
  const body=peds.entity(handle)!;
  expect(peds.releaseToPopulation(handle)).toBe(true);
  expect(body.scripted).toBe(false);
  expect(peds.entity(handle)).toBe(body);
  expect(peds.forgetIfGone(handle)).toBe(false);
  body.alive=false;
  expect(peds.forgetIfGone(handle)).toBe(true);
  expect(peds.handleOf(body)).toBeUndefined();
  expect(peds.count).toBe(0);
 });
 test('a failed driver spawn releases its reserved seat',async()=>{
  const seats:[number,boolean][]=[];
  const {pool:peds,settle}=pool({fails:true,scriptDriverChanged:(vehicle,present)=>seats.push([vehicle,present])});
  const handle=peds.createInCar(24,210,9,'driver');
  expect(seats).toEqual([[9,true]]);
  await settle();await Promise.resolve();
  expect(peds.exists(handle)).toBe(false);
  expect(seats).toEqual([[9,true],[9,false]]);
  peds.markNoLongerNeeded(handle);
  expect(peds.count).toBe(0);
  expect(seats).toEqual([[9,true],[9,false]]);
 });
 test('cleanup forgets a streamed-out driver without handing its disposed body back to the host',async()=>{
  const seats:[number,boolean][]=[];
  const {pool:peds,settle}=pool({scriptDriverChanged:(vehicle,present)=>seats.push([vehicle,present])});
  const handle=peds.createInCar(24,210,9,'driver');
  await settle();
  const driver=peds.entity(handle)!;
  driver.alive=false;
  peds.markNoLongerNeeded(handle);
  peds.markNoLongerNeeded(handle);
  expect(seats).toEqual([[9,true],[9,false]]);
  expect(driver.scripted).toBe(true);
  expect(peds.handleOf(driver)).toBeUndefined();
  expect(peds.count).toBe(0);
 });
 test('damage references still name the attacker when its body is replaced, until its script handle is released',async()=>{
  const {pool:peds,settle}=pool(),handle=peds.create(4,'MALE01',{x:1,y:2,z:3});
  await settle();
  const onFoot=peds.entity(handle)!;
  expect(peds.damageSourceHandle(onFoot)).toBe(handle);
  peds.warpIntoCar(handle,9,'driver');
  expect(peds.handleOf(onFoot)).toBeUndefined();
  expect(peds.damageSourceHandle(onFoot)).toBe(handle);
  await settle();
  const seated=peds.entity(handle)!;
  peds.detachFromCar(handle,{x:4,y:5,z:6});
  await settle();
  expect(peds.damageSourceHandle(onFoot)).toBe(handle);
  expect(peds.damageSourceHandle(seated)).toBe(handle);
  peds.markNoLongerNeeded(handle);
  expect(peds.damageSourceHandle(onFoot)).toBeUndefined();
  expect(peds.damageSourceHandle(seated)).toBeUndefined();
 });
 test.each([false,true])('a rapid seat change keeps the newest body and its carried state (newest loads first: %s)',async newestFirst=>{
  const {pool:peds,settle,spawned}=pool(),handle=peds.create(4,'MALE01',{x:1,y:2,z:3});
  await settle();
  const original=peds.entity(handle)!;
  const carried={weaponDamage:28,attacker:{}};
  original.health=71;original.kept=carried;
  peds.warpIntoCar(handle,9,'driver');
  const destination={x:4,y:5,z:6},arrivals:FakePed[]=[];
  peds.detachFromCar(handle,destination,ped=>arrivals.push(ped));
  await settle(newestFirst);
  expect(peds.entity(handle)).toBe(arrivals[0]);
  expect(peds.entity(handle)).toMatchObject({health:71,position:destination,alive:true});
  expect(peds.entity(handle)?.kept).toBe(carried);
  expect(spawned.filter(ped=>ped.alive)).toEqual(arrivals);
  expect(peds.damageSourceHandle(original)).toBe(handle);
 });
 test('the creation area survives slow model loads, explicit moves and vehicle rebuilds',async()=>{
  let area=9;
  const {pool:peds,settle}=pool({currentArea:()=>area});
  const clerk=peds.create(4,'MALE01',{x:1,y:2,z:3}),visitor=peds.create(4,'MALE01',{x:4,y:5,z:6});
  area=0;
  expect(peds.areaOf(clerk)).toBe(9);
  peds.setArea(visitor,13);
  await settle(true);
  expect(peds.entity(clerk)?.area).toBe(9);
  expect(peds.entity(visitor)?.area).toBe(13);
  peds.warpIntoCar(clerk,9,'driver');await settle();
  peds.detachFromCar(clerk,{x:3,y:2,z:1});await settle();
  expect(peds.entity(clerk)?.area).toBe(9);
 });
 test('vehicle changes preserve implicit visibility and explicit area assignments separately',async()=>{
  const {pool:peds,settle}=pool(),h=peds.create(4,'MALE01',{x:1,y:2,z:3});
  await settle();expect(peds.areaOf(h)).toBe(0);
  peds.warpIntoCar(h,9,'driver');await settle();
  expect(peds.entity(h)?.area).toBeUndefined();
  peds.setArea(h,5);peds.detachFromCar(h,{x:3,y:2,z:1});expect(peds.areaOf(h)).toBe(5);
  peds.setArea(h,0);await settle();expect(peds.entity(h)?.area).toBe(0);
 });
 test('armour assigned before loading reads live losses and survives both vehicle rebuilds',async()=>{
  const {pool:peds,settle}=pool(),h=peds.create(4,'MALE01',{x:1,y:2,z:3});
  peds.setArmour(h,75);expect(peds.armourOf(h)).toBe(75);await settle();
  expect(peds.entity(h)?.armour).toBe(75);peds.entity(h)!.armour=31;
  expect(peds.armourOf(h)).toBe(31);peds.warpIntoCar(h,9,'driver');await settle();
  expect(peds.entity(h)?.armour).toBe(31);peds.setArmour(h,45);
  peds.detachFromCar(h,{x:3,y:2,z:1});await settle();expect(peds.entity(h)?.armour).toBe(45);
 });
 test('the handle comes back at once and the ped follows',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:10,y:20,z:3});
  expect(peds.exists(handle)).toBe(true);
  expect(peds.isDead(handle)).toBe(false);
  expect(spawned.length).toBe(0);
  await settle();
  expect(spawned.length).toBe(1);
  expect(peds.positionOf(handle)).toEqual({x:10,y:20,z:3});
 });

 test('everything the script says before the ped arrives is applied when it does, in order',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  peds.setPosition(handle,{x:5,y:6,z:7});
  peds.setHeading(handle,90);
  peds.setHealth(handle,250);
  peds.setAccuracy(handle,95);
  // m_nWeaponShootingRate is a byte.
  peds.setShootingRate(handle,300);
  peds.setInvulnerable(handle,true);
  peds.setProofs(handle,{bullet:true,fire:false,explosion:true,collision:false,melee:false});
  // Reading back before it arrives gives what the script itself set.
  expect(peds.positionOf(handle)).toEqual({x:5,y:6,z:7});
  expect(peds.headingOf(handle)).toBe(90);
  expect(peds.healthOf(handle)).toBe(250);
  await settle();
  const ped=spawned[0];
  expect(ped.position).toEqual({x:5,y:6,z:7});
  expect(ped.heading).toBe(90);expect(ped.health).toBe(250);expect(ped.accuracy).toBe(95);expect(ped.shootingRate).toBe(44);
  expect(ped.invulnerable).toBe(true);expect(ped.proofs).toEqual(['bullet','explosion']);
 });

 test('no health kills the ped rather than setting the field',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  peds.setHealth(handle,0);
  expect(peds.isDead(handle)).toBe(true);
  expect(peds.healthOf(handle)).toBe(0);
  await settle();
  expect(spawned[0].health).toBe(0);
  expect(peds.isDead(handle)).toBe(true);
 });

 test('a ped still on the default maximum takes its new health as the maximum too',()=>{
  const {pool:peds}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  expect(peds.maxHealthOf(handle)).toBe(100);
  peds.setHealth(handle,250);
  expect(peds.maxHealthOf(handle)).toBe(250);
  // A maximum the script set itself is not raised again by a later health.
  const other=peds.create(4,'MALE01',{x:0,y:0,z:0});
  peds.setMaxHealth(other,400);
  peds.setHealth(other,150);
  expect(peds.maxHealthOf(other)).toBe(400);
 });

 test('a ped killed after it arrives is dead at once',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  await settle();
  peds.kill(handle);
  expect(spawned[0].health).toBe(0);
  expect(peds.isDead(handle)).toBe(true);
 });

 test('a ped deleted before it arrives never joins the world',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  peds.delete(handle);
  expect(peds.exists(handle)).toBe(false);
  await settle();
  expect(spawned[0].alive).toBe(false);
  expect(peds.count).toBe(0);
 });

 test('a ped let go before it arrives is still handed back to the streamer when it does',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  peds.markNoLongerNeeded(handle);
  expect(peds.exists(handle)).toBe(false);
  await settle();
  expect(spawned[0].alive).toBe(true);
  expect(spawned[0].scripted).toBe(false);
 });

 test('a ped let go after it arrives stays in the world and stops being the script’s',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  await settle();
  peds.markNoLongerNeeded(handle);
  expect(spawned[0].alive).toBe(true);expect(spawned[0].scripted).toBe(false);
  expect(peds.exists(handle)).toBe(false);
 });

 test('a model the browser cannot load leaves a handle that names a dead ped',async()=>{
  const {pool:peds,settle}=pool({fails:true});
  const handle=peds.create(4,'NOSUCH',{x:0,y:0,z:0});
  expect(peds.exists(handle)).toBe(true);
  await settle();
  expect(peds.exists(handle)).toBe(false);
  expect(peds.isDead(handle)).toBe(true);
 });

 test('a street ped taken twice keeps one handle, as CPools::GetPedRef gives one reference per ped',()=>{
  const {pool:peds}=pool();
  const street:FakePed={id:99,position:{x:1,y:2,z:3},heading:0,health:100,accuracy:60,invulnerable:false,proofs:[],alive:true,scripted:false};
  const first=peds.adopt(street,4,254,street.position,0);
  expect(peds.adopt(street,4,254,street.position,0)).toBe(first);
  // Deleted, the ped's next adoption is a new handle.
  peds.delete(first);
  expect(peds.adopt(street,4,254,street.position,0)).not.toBe(first);
 });
 test('the ped is the type the script asked for, and only two types are female',()=>{
  const {pool:peds}=pool();
  // ePedType: 4 is PED_TYPE_CIVMALE, 5 PED_TYPE_CIVFEMALE, 22 PED_TYPE_PROSTITUTE, 17 PED_TYPE_DEALER.
  expect(peds.typeOf(peds.create(4,'MALE01',{x:0,y:0,z:0}))).toBe(4);
  expect(peds.isMale(peds.create(4,'MALE01',{x:0,y:0,z:0}))).toBe(true);
  expect(peds.isMale(peds.create(5,'WFYST',{x:0,y:0,z:0}))).toBe(false);
  expect(peds.isMale(peds.create(22,'WFYPRO',{x:0,y:0,z:0}))).toBe(false);
  expect(peds.isMale(peds.create(17,'DEALER',{x:0,y:0,z:0}))).toBe(true);
 });

 test('a ped made inside a car rides there, and one on foot rides nowhere',async()=>{
  const {pool:peds,settle,spawned}=pool();
  // CREATE_CHAR_INSIDE_CAR: the seat is the driver's or one the script numbers.
  const rider=peds.createInCar(4,'MALE01',1024,'driver'),walker=peds.create(4,'MALE01',{x:0,y:0,z:0});
  expect(peds.rideOf(rider)).toEqual({vehicle:1024,seat:'driver'});
  expect(peds.rideOf(walker)).toBeUndefined();
  expect(peds.exists(rider)).toBe(true);
  await settle();
  expect(spawned.length).toBe(2);
  expect(peds.exists(rider)).toBe(true);
  // A rider the script lets go stops being addressable, as any other ped does.
  peds.markNoLongerNeeded(rider);
  expect(peds.rideOf(rider)).toBeUndefined();
 });

 test('a ped warped into a car stops walking and keeps its handle',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:1,y:2,z:3});
  await settle();
  const walker=spawned[0];
  expect(peds.rideOf(handle)).toBeUndefined();
  peds.warpIntoCar(handle,1024,'driver');
  // The ride is the script's word at once; the browser's rider follows.
  expect(peds.rideOf(handle)).toEqual({vehicle:1024,seat:'driver'});
  await settle();
  // The walking ped is taken out of the world, and the handle now names the new one.
  expect(walker.alive).toBe(false);
  expect(spawned.length).toBe(2);
  expect(peds.entity(handle)).toBe(spawned[1]);
  expect(peds.exists(handle)).toBe(true);
 });

 test('a holstered weapon stays off the actor through seat changes',async()=>{
  const {pool:peds,settle}=pool(),h=peds.create(7,'FAM1',{x:1,y:2,z:3});
  await settle();
  peds.setWeapon(h,29,37,true);
  peds.warpIntoCar(h,1024,0);await settle();
  expect(peds.entity(h)?.weapon).toBeUndefined();
  peds.detachFromCar(h,{x:2,y:3,z:4});await settle();
  expect(peds.entity(h)?.weapon).toBeUndefined();
  expect(peds.weaponOf(h)).toEqual({type:29,ammo:37,holstered:true});
 });

 test('a ped carries its remaining ammo through both seat rebuilds',async()=>{
  const {pool:peds,settle}=pool(),h=peds.create(7,'FAM1',{x:1,y:2,z:3});
  await settle();
  peds.setWeapon(h,32,12);
  peds.entity(h)!.weapon={type:32,ammo:9};
  peds.warpIntoCar(h,1024,0);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:32,ammo:9});
  peds.entity(h)!.weapon!.ammo=4;
  peds.detachFromCar(h,{x:2,y:3,z:4});await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:32,ammo:4});
 });

 test('the first attachment saves live ammunition and later attachments retain that original slot',async()=>{
  const {pool:peds,settle}=pool(),h=peds.create(4,'MALE01',{x:0,y:0,z:0}),offset={x:0,y:0,z:1};
  await settle();
  peds.setWeapon(h,29,50);
  peds.entity(h)!.weapon={type:29,ammo:11};
  peds.attachToCar(h,1024,offset,0,28);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:28,ammo:30011});
  peds.entity(h)!.weapon!.ammo=5;
  peds.attachToCar(h,1024,offset,2,30);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:30,ammo:30000});
  peds.detachFromCar(h,offset);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:28,ammo:11});
 });

 test('unarmed, holstered and pending weapon changes survive attachment and release',async()=>{
  const {pool:peds,settle}=pool(),h=peds.create(4,'MALE01',{x:0,y:0,z:0}),offset={x:0,y:0,z:1};
  await settle();
  peds.attachToCar(h,1024,offset,0,29);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:29,ammo:30000});
  peds.detachFromCar(h,offset);await settle();
  expect(peds.entity(h)?.weapon).toBeUndefined();
  peds.setWeapon(h,30,8,true);
  peds.attachToCar(h,1024,offset,0,29);peds.detachFromCar(h,offset);await settle(true);
  expect(peds.weaponOf(h)).toEqual({type:30,ammo:8,holstered:true});
  expect(peds.entity(h)?.weapon).toBeUndefined();
  peds.setWeapon(h,29,81000);peds.entity(h)!.weapon={type:29,ammo:81000};
  peds.attachToCar(h,1024,offset,0,29);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:29,ammo:99999});
  peds.attachToCar(h,1024,offset,0,0);await settle();
  expect(peds.entity(h)?.weapon).toBeUndefined();
  peds.detachFromCar(h,offset);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:29,ammo:81000});
 });

 test('vehicle → object → vehicle keeps the first weapon, native heading and ped identity',async()=>{
  const {pool:peds,host,settle}=pool(),offset={x:0,y:0,z:1};
  const h=peds.create(4,'MALE01',offset),origin={x:5,y:6,z:9};
  await settle();
  const spawn=vi.spyOn(host,'spawnOnCar'),initial=peds.entity(h)!;
  initial.heading=223;initial.weapon={type:22,ammo:13};initial.health=71;initial.armour=34;
  peds.attachToCar(h,8,offset,1,28,.5);await settle();
  expect(spawn).toHaveBeenCalledWith(4,'MALE01',8,offset,1,.5,223);
  const rider=peds.entity(h)!,freeze=vi.fn();
  expect(peds.attachToObject(h,origin,51,30,freeze)).toBe(true);
  expect(peds.rideOf(h)).toBeUndefined();
  expect(peds.positionOf(h)).toEqual(origin);
  expect(peds.headingOf(h)).toBe(51);
  expect(freeze).not.toHaveBeenCalled();
  await settle();
  const foot=peds.entity(h)!;
  expect(rider.alive).toBe(false);
  expect(freeze).toHaveBeenCalledWith(foot);
  expect(foot).toMatchObject({position:{x:5,y:6,z:8},heading:51,weapon:{type:30,ammo:30000},health:71,armour:34});
  peds.attachToCar(h,9,offset,0,31);await settle();
  expect(spawn).toHaveBeenLastCalledWith(4,'MALE01',9,offset,0,undefined,51);
  expect(peds.entity(h)?.weapon).toEqual({type:31,ammo:60000});
  peds.detachFromCar(h,offset);await settle();
  expect(peds.entity(h)).toMatchObject({weapon:{type:22,ammo:13},health:71,armour:34});
 });

 test('a foot attachment keeps its existing body and restores its unarmed selection after switching parents',async()=>{
  const {pool:peds,settle}=pool(),p={x:0,y:0,z:3},h=peds.create(4,'MALE01',p);
  await settle();
  const actor=peds.entity(h)!,ready=vi.fn();
  expect(peds.attachToObject(h,p,92,28,ready)).toBe(true);
  expect(ready).toHaveBeenCalledWith(actor);
  expect(actor).toMatchObject({position:{x:0,y:0,z:2},heading:92,weapon:{type:28,ammo:30000}});
  peds.attachToCar(h,8,p,2,29);
  peds.attachToObject(h,p,93,30,ready);
  await settle(true);
  const final=peds.entity(h)!;
  expect(ready).toHaveBeenCalledTimes(2);
  expect(final).toMatchObject({heading:93,weapon:{type:30,ammo:30000}});
  const unfreeze=vi.fn();
  peds.detachFromObject(h,unfreeze);
  expect(unfreeze).toHaveBeenCalledWith(final);
  expect(final.weapon).toBeUndefined();
  expect(peds.stowedForType(h,30)?.ammo).toBe(0);
 });

 test('a superseded object spawn cannot freeze the next rider or overwrite the saved pistol',async()=>{
  const {pool:peds,settle}=pool(),p={x:1,y:2,z:3},h=peds.create(4,'MALE01',p);
  await settle();
  peds.entity(h)!.weapon={type:22,ammo:16};
  peds.attachToCar(h,8,p,1,29);await settle();
  const pending=vi.fn();
  peds.attachToObject(h,p,45,0,pending);
  peds.attachToCar(h,9,p,1,30);
  await settle(true);
  expect(pending).not.toHaveBeenCalled();
  expect(peds.rideOf(h)?.vehicle).toBe(9);
  peds.detachFromCar(h,p);await settle();
  expect(peds.entity(h)?.weapon).toEqual({type:22,ammo:16});
 });

 test('a same-tick heading limit applies to the pending attachment only',async()=>{
  const {pool:peds,host,settle}=pool(),p={x:0,y:0,z:0},h=peds.create(4,'MALE01',p);
  host.setAttachedHeadingLimit=vi.fn();
  await settle();
  peds.attachToCar(h,8,p,0,0);
  peds.setAttachedHeadingLimit(h,2,1.25);
  expect(host.setAttachedHeadingLimit).not.toHaveBeenCalled();
  await settle();
  expect(host.setAttachedHeadingLimit).toHaveBeenCalledWith(peds.entity(h),2,1.25);
  peds.attachToCar(h,9,p,0,0);
  peds.setAttachedHeadingLimit(h,3,.5);
  peds.detachFromCar(h,p);await settle(true);
  peds.setAttachedHeadingLimit(h,1,0);
  expect(host.setAttachedHeadingLimit).toHaveBeenCalledTimes(1);
 });

 test('a ped attached to a car hangs from it, and letting go puts it back on the ground',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:1,y:2,z:3});
  await settle();
  peds.attachToCar(handle,1024,{x:0,y:1,z:2});
  expect(peds.rideOf(handle)).toEqual({vehicle:1024,seat:0,offset:{x:0,y:1,z:2}});
  await settle();
  // The ped that was walking has gone and the handle names the one hanging from the car.
  expect(spawned[0].alive).toBe(false);
  expect(peds.entity(handle)).toBe(spawned[1]);
  peds.detachFromCar(handle,{x:9,y:8,z:7});
  expect(peds.rideOf(handle)).toBeUndefined();
  await settle();
  expect(spawned[1].alive).toBe(false);
  expect(peds.positionOf(handle)).toEqual({x:9,y:8,z:7});
  expect(()=>peds.attachToCar(handle,1024,{x:Number.NaN,y:0,z:0})).toThrow(/Invalid/);
 });

 test('handles are distinct and a placement that is not a number is refused',()=>{
  const {pool:peds}=pool();
  const first=peds.create(4,'MALE01',{x:0,y:0,z:0}),second=peds.create(4,'MALE01',{x:0,y:0,z:0});
  expect(first).not.toBe(second);
  expect(()=>peds.create(4,'MALE01',{x:Number.NaN,y:0,z:0})).toThrow(/Invalid/);
  expect(()=>peds.positionOf(999)).toThrow(/names nothing/);
 });
});

describe('the seats a script’s peds sit in',()=>{
 test('blocked named and random passengers ride without claiming a seat, even while loading',async()=>{
  const {pool:peds,settle}=pool();
  const driver=peds.createInCar(4,'MALE01',7,'driver'),seated=peds.createRandomInCar(7,0);
  const blocked=peds.createInCar(8,'FAM1',7,-1),random=peds.createRandomInCar(7,-1);
  peds.createOnCar(4,'MALE01',7,{x:0,y:0,z:1});
  const checkRiders=()=>{
   expect(peds.ridersOf(7)).toEqual([driver,seated,blocked,random]);
   expect(peds.occupantsOf(7)).toEqual([driver,seated]);
   expect(peds.driverOf(7)).toBe(driver);
   expect(peds.occupantOf(7,0)).toBe(seated);
   expect(peds.passengersOf(7)).toBe(1);
   expect(peds.seatTaken(7,-1)).toBe(false);
   expect(peds.occupantOf(7,-1)).toBeUndefined();
   for(const handle of [blocked,random])expect(peds.rideOf(handle)).toEqual({vehicle:7,seat:-1});
  };
  checkRiders();
  peds.setHealth(blocked,65);
  await settle(true);
  checkRiders();
  expect(peds.entity(blocked)?.health).toBe(65);
  expect(peds.entity(random)?.alive).toBe(true);
  peds.delete(seated);
  expect(peds.passengersOf(7)).toBe(0);
  expect(peds.seatTaken(7,0)).toBe(false);
  peds.detachFromCar(blocked,{x:1,y:2,z:3});
  peds.delete(random);
  await settle();
  expect(peds.rideOf(blocked)).toBeUndefined();
  expect(peds.healthOf(blocked)).toBe(65);
  expect(peds.exists(random)).toBe(false);
  expect(peds.ridersOf(7)).toEqual([driver]);
 });
 test('CanBeDeleted only checks physical seats when a passenger has no slot',async()=>{
  const {pool:peds,settle}=pool();
  const blocked=peds.createInCar(8,'FAM1',7,-1);
  await settle();
  expect(peds.ridersOf(7)).toEqual([blocked]);
  expect(peds.occupantsOf(7)).toEqual([]);
  expect(peds.protectedOccupant(7,()=>true)).toBe(false);
 });
 test('a seat holds its rider through death until removal and ignores roof attachments',async()=>{
  const {pool:peds,settle}=pool();
  const rider=peds.createInCar(4,'MALE01',7,0);
  peds.createInCar(4,'MALE01',7,'driver');
  const roof=peds.create(4,'MALE01',{x:0,y:0,z:0});peds.attachToCar(roof,7,{x:0,y:0,z:1});
  await settle();
  expect(peds.seatTaken(7,0)).toBe(true);expect(peds.seatTaken(7,'driver')).toBe(true);
  expect(peds.seatTaken(7,1)).toBe(false);expect(peds.seatTaken(8,0)).toBe(false);
  peds.kill(rider);expect(peds.seatTaken(7,0)).toBe(true);
  expect(peds.passengersOf(7)).toBe(1);
  expect(peds.occupantsOf(7)).not.toContain(rider);
  peds.detachFromCar(rider,{x:0,y:0,z:0});
  expect(peds.seatTaken(7,0)).toBe(false);expect(peds.passengersOf(7)).toBe(0);
 });
});

describe('the driver and the armour of a script’s peds',()=>{
 test('the driver pointer and armour survive death until the driver is removed',async()=>{
  const {pool:peds,settle}=pool();
  peds.createInCar(4,'MALE01',7,0);
  expect(peds.driverOf(7)).toBeUndefined();
  const driver=peds.createInCar(4,'MALE01',7,'driver');
  await settle();
  expect(peds.driverOf(7)).toBe(driver);expect(peds.driverOf(8)).toBeUndefined();
  expect(peds.armourOf(driver)).toBe(0);peds.setArmour(driver,40);expect(peds.armourOf(driver)).toBe(40);
  peds.kill(driver);expect(peds.driverOf(7)).toBe(driver);
  peds.detachFromCar(driver,{x:0,y:0,z:0});
  expect(peds.driverOf(7)).toBeUndefined();
  await settle();
  expect(peds.isDead(driver)).toBe(true);
  expect(peds.armourOf(driver)).toBe(40);
 });
});

describe('SET_ANIM_GROUP_FOR_CHAR',()=>{
 test('a group named before the ped is built lands on it, and stays through a ride and back out',async()=>{
  const {pool:peds,settle,spawned}=pool();
  const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});
  peds.setAnimGroup(handle,'gang1');
  await settle();
  expect(spawned[0].animGroup).toBe('gang1');
  peds.warpIntoCar(handle,1024,'driver');await settle();
  peds.detachFromCar(handle,{x:9,y:8,z:7});await settle();
  expect(spawned.at(-1)!.animGroup).toBe('gang1');
 });
});

test('a ped keeps its health and what the script set on it through getting in and out of a car',async()=>{
 const {pool:peds,settle,spawned}=pool();
 const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});await settle();
 peds.setHealth(handle,2000);peds.setAccuracy(handle,90);peds.setShootingRate(handle,70);peds.setInvulnerable(handle,true);
 peds.setProofs(handle,{bullet:true,fire:false,explosion:true,collision:false,melee:false});
 // Hurt on foot before getting in: the body in the car carries the health it has now.
 spawned[0].health=1500;
 peds.warpIntoCar(handle,1024,'driver');await settle();
 const rider=spawned[1];
 expect(rider).toMatchObject({health:1500,accuracy:90,shootingRate:70,invulnerable:true,proofs:['bullet','explosion']});
 expect(peds.healthOf(handle)).toBe(1500);
 rider.health=1200;
 peds.detachFromCar(handle,{x:5,y:5,z:0});await settle();
 expect(spawned[2]).toMatchObject({health:1200,accuracy:90,shootingRate:70,invulnerable:true,proofs:['bullet','explosion']});
});
test('a rider killed by the world stays dead while detachment builds its replacement and after it arrives',async()=>{
 const {pool:peds,settle,spawned}=pool(),h=peds.createOnCar(4,'MALE01',1024,{x:0,y:2,z:1});await settle();spawned[0].health=0;
 peds.detachFromCar(h,{x:3,y:4,z:5});expect(peds.isDead(h)).toBe(true);expect(peds.healthOf(h)).toBe(0);expect(peds.exists(h)).toBe(true);await settle();expect(spawned[1].health).toBe(0);expect(peds.isDead(h)).toBe(true);expect(peds.maxHealthOf(h)).toBe(100);
 peds.warpIntoCar(h,1025,0);await settle();expect(spawned[2].health).toBe(0);expect(peds.exists(h)).toBe(true);
});
test('the script’s killed flag is applied to a newly built body instead of leaving its default health',async()=>{
 const {pool:peds,settle,spawned}=pool(),h=peds.createOnCar(4,'MALE01',1024,{x:0,y:2,z:1});await settle();peds.kill(h);peds.detachFromCar(h,{x:3,y:4,z:5});await settle();expect(spawned[1].health).toBe(0);expect(peds.isDead(h)).toBe(true);expect(peds.exists(h)).toBe(true);
});
test('a ped revived by the world does not inherit the stale killed cache when its body is rebuilt',async()=>{
 const {pool:peds,settle,spawned}=pool(),h=peds.createOnCar(4,'MALE01',1024,{x:0,y:2,z:1});await settle();peds.kill(h);spawned[0].health=100;
 peds.detachFromCar(h,{x:3,y:4,z:5});expect(peds.isDead(h)).toBe(false);expect(peds.healthOf(h)).toBe(100);await settle();expect(spawned[1].health).toBe(100);expect(peds.isDead(h)).toBe(false);
});
test('a ped keeps the weapon a script gave it through getting in and out of a car, until the script takes it',async()=>{
 // SWEET1: Sweet is given the spray can on foot, rides to the wall and sprays with it once out.
 const {pool:peds,settle,spawned}=pool();
 const handle=peds.create(4,'MALE01',{x:0,y:0,z:0});await settle();
 peds.setWeapon(handle,41,30000);spawned[0].weapon={type:41,ammo:30000};
 peds.warpIntoCar(handle,1024,'driver');await settle();
 expect(spawned[1].weapon).toEqual({type:41,ammo:30000});
 peds.detachFromCar(handle,{x:5,y:5,z:0});await settle();
 expect(spawned[2].weapon).toEqual({type:41,ammo:30000});
 peds.clearWeapon(handle,22);peds.warpIntoCar(handle,1024,'driver');await settle();
 expect(spawned[3].weapon).toEqual({type:41,ammo:30000});
 peds.clearWeapon(handle);spawned[3].weapon=undefined;peds.detachFromCar(handle,{x:5,y:5,z:0});await settle();
 expect(spawned[4].weapon).toBeUndefined();
});
test('what else of CPed the body holds goes with the ped into a car and out of it',async()=>{
 // TWAR7: OG Loc's hate for Freddy's ped type is set with him on CJ's bike, and his decision maker before that; he
 // keeps both when he comes off it.
 const {pool:peds,settle,spawned}=pool();
 const handle=peds.create(4,'OGLOC',{x:0,y:0,z:0});await settle();
 spawned[0].kept={decisionMaker:148};
 peds.warpIntoCar(handle,1024,1);await settle();
 expect(spawned[1].kept).toEqual({decisionMaker:148});
 spawned[1].kept={decisionMaker:148,hates:24};
 peds.detachFromCar(handle,{x:5,y:5,z:0});await settle();
 expect(spawned[2].kept).toEqual({decisionMaker:148,hates:24});
});

test('bike knock-off settings follow a mission ped across seat and model changes',async()=>{
 const {pool:peds,settle}=pool(),h=peds.create(4,'MALE01',{x:1,y:2,z:3});
 expect(peds.bikeKnockOffMode(h)).toBe(0);
 peds.setBikeKnockOffMode(h,2);await settle();
 peds.warpIntoCar(h,9,'driver');await settle();
 expect(peds.isMissionRider(h)).toBe(true);expect(peds.bikeKnockOffMode(h)).toBe(2);
 peds.setBikeKnockOffMode(h,3);
 peds.detachFromCar(h,{x:3,y:2,z:1});await settle();
 expect(peds.bikeKnockOffMode(h)).toBe(3);
 peds.warpIntoCar(h,10,0);await settle();
 expect(peds.bikeKnockOffMode(h)).toBe(3);
});

import {beforeAll,expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {pedCanBeTargettedVehicleWise} from '../src/ped/nativeVehicleTargeting';
import {ScmMission} from '../src/simulation/ScmMission';
import {readScmHeader,decodeScmInstructions} from '../src/assets/scm';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem,type AttachedTarget,type SeatedTarget,type SeatedVehicle} from '../src/weapons/WeaponSystem';
import {WEAPON_FLAG} from '../src/weapons/weaponData';
import {PED_ORIGIN_HEIGHT} from '../src/simulation/nativeSwim';
import {pickAimTarget} from '../src/input/aimAssist';
beforeAll(async()=>RAPIER.init());

test('native vehicle-wise targeting accepts on-foot peds, flagged occupants and all bike occupants',()=>{
 expect(pedCanBeTargettedVehicleWise(false)).toBe(true);expect(pedCanBeTargettedVehicleWise(true)).toBe(false);
 expect(pedCanBeTargettedVehicleWise(true,{})).toBe(false);expect(pedCanBeTargettedVehicleWise(true,{pedTargetable:true})).toBe(true);
 expect(pedCanBeTargettedVehicleWise(true,{bike:true,pedTargetable:false})).toBe(true);
});

test('SYN6’s original instruction enables its vehicle, independently of the heat-seeker flag',async()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm')),car={hsTargetable:false,pedTargetable:false},m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{spawnScriptVehicle:async()=>car} as any),h=m.vehicles.create(487,{x:0,y:0,z:10});await m.vehicles.whenSettled(h);
 const block=readScmHeader(script).missions[62],sites=decodeScmInstructions(script,block.start,block.end).filter(i=>i.opcode===0x84e);expect(sites).toHaveLength(1);expect(sites[0].offset).toBe(1637887);
 const i=sites[0],code=new Uint8Array(i.end-i.offset+2);code.set(script.subarray(i.offset,i.end));code.set([0x4e,0],i.end-i.offset);const slot=m.runtime.start(0,[],{space:code,mission:true});slot.thread.usesMissionCleanup=false;slot.thread.locals.setInt32(149*4,h,true);slot.thread.run(1000,100,1);
 expect(car).toEqual({hsTargetable:false,pedTargetable:true});m.runtime.world!.setVehicleCanBeTargetted!(h,false);expect(car.pedTargetable).toBe(false);expect(m.snapshot().skipped).toEqual([]);
});

test('the PC target list keeps stable seat identities, native vehicle gates and pedestrian exclusions',()=>{
 const sim=new Simulation(),walking={handle:5,position:{x:0,y:1,z:-5}},weapons=new WeaponSystem(sim,()=>({targets:()=>[walking]}) as any,()=>undefined);
 const car:SeatedVehicle={car:{body:{handle:99,translation:()=>({x:10,y:2,z:-20}),rotation:()=>({x:0,y:0,z:0,w:1})}}},driver:SeatedTarget<SeatedVehicle>={car,kind:'script',seat:0,local:{x:1,y:0,z:1}},passenger={...driver,seat:1,head:{x:12,y:4,z:-19}};
 try{
  weapons.seatedPeds=()=>[driver,passenger];expect(weapons.automaticAimTargets()).toEqual([walking]);car.pedTargetable=true;
  const first=weapons.automaticAimTargets();expect(first).toHaveLength(3);expect(first[1].position).toEqual({x:11,y:3.64,z:-19.77});expect(first[2].position).toEqual(passenger.head);expect(first[1].handle).toBeLessThan(0);expect(first[1].handle).not.toBe(first[2].handle);
  weapons.seatedPeds=()=>[passenger,driver];expect(weapons.automaticAimTargets().slice(1).map(t=>t.handle)).toEqual([first[2].handle,first[1].handle]);
  driver.neverTargeted=true;expect(weapons.automaticAimTargets()).toHaveLength(2);driver.neverTargeted=false;car.driverDead=true;expect(weapons.automaticAimTargets()).toHaveLength(2);car.driverDead=false;
  car.pedTargetable=false;driver.bike=true;expect(weapons.automaticAimTargets()).toHaveLength(2);driver.canBeShot=false;expect(weapons.automaticAimTargets()).toHaveLength(2);
  for(const flag of ['occupied','wrecked','disposed'] as const){car[flag]=true;expect(weapons.automaticAimTargets()).toEqual([walking]);car[flag]=false;}
 }finally{weapons.dispose();sim.dispose();}
});

test('touch selection scans live pedestrian slots in descending order across seats and walking bodies',()=>{
 const sim=new Simulation(),position={x:0,y:PED_ORIGIN_HEIGHT,z:-12};
 const walking={handle:5,position,pedSlot:4};
 const weapons=new WeaponSystem(sim,()=>({targets:()=>[walking]}) as any,()=>undefined);
 sim.placePlayerFeet(0,0,0);
 const car:SeatedVehicle={car:{body:{handle:99,translation:()=>position,rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const driver:SeatedTarget<SeatedVehicle>={car,seat:0,kind:'script',local:{x:0,y:0,z:0},pedSlot:2};
 const passenger={...driver,seat:1,pedSlot:7};
 const origin={x:0,y:PED_ORIGIN_HEIGHT,z:0},view={origin,direction:{x:0,y:0,z:-1}};
 try{
  weapons.seatedPeds=()=>[driver,passenger];
  const scan=()=>weapons.automaticAimTargets({targetRange:30,flags:0});
  expect(scan().map(c=>c.pedSlot)).toEqual([7,4,2]);
  // Both seats have the same matrix and score. The lower slot wins only when the other is hidden.
  const choose=()=>pickAimTarget(scan().filter(c=>c.seated),view,origin,30)?.pedSlot;
  expect(choose()).toBe(7);
  passenger.hidden=true;
  expect(choose()).toBe(2);
  passenger.hidden=false;
  passenger.pedSlot=1;
  expect(choose()).toBe(2);
 }finally{weapons.dispose();sim.dispose();}
});

test('Android lock uses target range at the seat, class 9 and the arm-aim descent limit, independently of 084E',()=>{
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 sim.placePlayerFeet(0,0,0);
 const p={x:0,y:PED_ORIGIN_HEIGHT,z:-30};
 const car:SeatedVehicle={car:{body:{handle:99,translation:()=>p,rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const t:SeatedTarget<SeatedVehicle>={car,kind:'script',seat:0,local:{x:0,y:0,z:0}};
 const seats=(flags=0)=>weapons.automaticAimTargets({targetRange:10,flags});
 try{
  weapons.seatedPeds=()=>[t];
  const first=seats()[0];
  expect(first.vehicleBody).toBe(99);
  expect(weapons.automaticAimTargets()).toEqual([]);
  car.pedTargetable=true;
  expect(weapons.automaticAimTargets()[0].handle).toBe(first.handle);
  p.z=-30.01;expect(seats()).toEqual([]);
  t.bike=true;p.z=-10.01;expect(seats()).toEqual([]);
  p.z=-10;expect(seats()[0].handle).toBe(first.handle);
  p.z=-4;p.y=PED_ORIGIN_HEIGHT-4;expect(seats()).toHaveLength(1);
  p.y-=.01;expect(seats()).toEqual([]);
  expect(seats(WEAPON_FLAG.aimWithArm)).toHaveLength(1);
  p.y=PED_ORIGIN_HEIGHT+5;expect(seats()).toHaveLength(1);
  t.hidden=true;expect(seats()).toEqual([]);
  t.hidden=false;t.neverTargeted=true;expect(seats()).toEqual([]);
  t.neverTargeted=false;t.canBeShot=false;expect(seats()).toHaveLength(1);
 }finally{weapons.dispose();sim.dispose();}
});

test('touch aim follows the rider when seats change and does not transfer to a replacement driver',()=>{
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 sim.placePlayerFeet(0,0,0);
 const origin={x:0,y:1,z:0},ray={origin,direction:{x:0,y:0,z:-1}};
 const car:SeatedVehicle={car:{body:{handle:99,translation:()=>({x:0,y:1,z:-10}),rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const original={},replacement={};
 const driver:SeatedTarget<SeatedVehicle>={car,seat:0,kind:'script',rider:original,local:{x:1,y:0,z:0},pedSlot:5};
 const passenger={...driver,rider:{},seat:1,local:{x:0,y:0,z:0},targetPriority:true,pedSlot:6};
 const scan=()=>weapons.automaticAimTargets({targetRange:30,flags:0});
 try{
  weapons.seatedPeds=()=>[{...driver},{...passenger}];
  const held=scan().find(c=>c.pedSlot===5)!.handle;
  expect(pickAimTarget(scan(),ray,origin,30,held)?.pedSlot).toBe(5);
  // Delete and re-create a driver before the next scan, even reusing the pool slot.
  driver.rider=replacement;
  expect(pickAimTarget(scan(),ray,origin,30,held)?.pedSlot).toBe(6);
  expect(scan().find(c=>c.pedSlot===5)!.handle).not.toBe(held);
  // The same actor changing seats keeps a registered CPed reference.
  driver.rider=original;driver.seat=2;
  expect(pickAimTarget(scan(),ray,origin,30,held)?.pedSlot).toBe(5);
 }finally{weapons.dispose();sim.dispose();}
});

test('a marked seat takes priority over a centred passenger without stealing an active lock or seeing through cover',()=>{
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 sim.placePlayerFeet(0,0,0);
 const origin={x:0,y:1,z:0},ray={origin,direction:{x:0,y:0,z:-1}};
 const car:SeatedVehicle={car:{body:{handle:99,translation:()=>({x:0,y:1,z:-10}),rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const pilot:SeatedTarget<SeatedVehicle>={car,kind:'script',seat:0,local:{x:1,y:0,z:0},head:{x:1,y:1,z:-10},targetPriority:true};
 const passenger={...pilot,seat:2,local:{x:0,y:0,z:0},head:{x:0,y:1,z:-10},targetPriority:false};
 try{
  weapons.seatedPeds=()=>[passenger,pilot];
  const seats=()=>weapons.automaticAimTargets({targetRange:30,flags:0});
  const [other,marked]=seats();
  expect(pickAimTarget(seats(),ray,origin,30)).toEqual(marked);
  expect(pickAimTarget(seats(),ray,origin,30,other.handle)).toEqual(other);
  expect(pickAimTarget(seats(),ray,origin,30,undefined,c=>c.handle!==marked.handle)).toEqual(other);
  pilot.crew=true;expect(pickAimTarget(seats(),ray,origin,30)).toEqual(other);
  // Android 0x5b9b80 reads the ped origin. A head animation changes the point we track,
  // while moving the underlying seat outside the acquisition angle drops the pilot.
  pilot.crew=false;pilot.head!.x=5;
  const moved=pickAimTarget(seats(),ray,origin,30);
  expect(moved?.handle).toBe(marked.handle);
  expect(moved?.position.x).toBe(5);
  pilot.local.x=40;expect(pickAimTarget(seats(),ray,origin,30)).toEqual(other);
  pilot.local.x=1;pilot.head!.x=1;pilot.targetPriority=false;expect(pickAimTarget(seats(),ray,origin,30)).toEqual(other);
 }finally{weapons.dispose();sim.dispose();}
});

test('attachments keep their own identity, heading and range separate from vehicle seats',()=>{
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 sim.placePlayerFeet(0,0,0);
 const far={x:0,y:1,z:-27};
 const car:SeatedVehicle={car:{body:{handle:3,translation:()=>far,rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const mount:AttachedTarget={kind:'attached',attachmentId:0,rider:{},car,aimOrigin:far,targetPriority:true,
  hitBounds:()=>undefined,hitSpheres:()=>undefined,hitOrigin:()=>undefined};
 weapons.seatedPeds=()=>[{car,kind:'script',seat:0,local:{x:0,y:0,z:0}}];
 weapons.attachedPeds=()=>[mount];
 const targets=()=>weapons.automaticAimTargets({targetRange:25,flags:0});
 try{
  expect(weapons.automaticAimTargets()).toEqual([]);
  const [seat,attached]=targets();
  expect(attached.handle).not.toBe(seat.handle);
  expect(attached).toMatchObject({origin:far,attached:true,targetPriority:true,rangeMultiplier:3});
  mount.attachedToBike=true;
  expect(targets()).toEqual([seat]);
  mount.attachedToBike=false;
  expect(targets()[1].handle).toBe(attached.handle);
  mount.hidden=true;expect(targets()).toEqual([seat]);
  mount.hidden=false;mount.crew=true;expect(targets()).toEqual([seat]);
 }finally{weapons.dispose();sim.dispose();}
});

test('disabling automatic targeting leaves bullet head intersection active; shot-proof occupants still reject bullets',()=>{
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined),car:SeatedVehicle={pedTargetable:false,car:{body:{handle:99,translation:()=>({x:0,y:0,z:-10}),rotation:()=>({x:0,y:0,z:0,w:1})}}},target:SeatedTarget<SeatedVehicle>={car,kind:'script',seat:0,local:{x:0,y:0,z:0},head:{x:0,y:1,z:-10}};
 try{weapons.seatedPeds=()=>[target];expect(weapons.automaticAimTargets()).toEqual([]);expect(weapons.seatedHit({x:0,y:1.1,z:0},{x:0,y:0,z:-1},20,car.car.body)?.target).toBe(target);target.canBeShot=false;expect(weapons.seatedHit({x:0,y:1.1,z:0},{x:0,y:0,z:-1},20,car.car.body)).toBeUndefined();}finally{weapons.dispose();sim.dispose();}
});

test('a van occupant without a drawn head uses its quarter-turned seat for fallback aim and bullet checks',()=>{
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined),car:SeatedVehicle={pedTargetable:true,car:{body:{handle:99,translation:()=>({x:0,y:0,z:-10}),rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const target:SeatedTarget<SeatedVehicle>={car,kind:'script',seat:2,local:{x:0,y:0,z:0},headingOffset:Math.PI/2};
 try{
  weapons.seatedPeds=()=>[target];const position=weapons.automaticAimTargets()[0].position;
  expect(position.x).toBeCloseTo(.23,8);expect(position.y).toBeCloseTo(.64,8);expect(position.z).toBeCloseTo(-10,8);
  expect(weapons.seatedHit({x:.23,y:.74,z:0},{x:0,y:0,z:-1},20,car.car.body)?.target).toBe(target);
  expect(weapons.seatedHit({x:0,y:.74,z:0},{x:0,y:0,z:-1},20,car.car.body)).toBeUndefined();
 }finally{weapons.dispose();sim.dispose();}
});

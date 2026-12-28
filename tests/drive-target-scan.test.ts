import {expect,test} from 'vitest';
import {NativeDriveTargetScan,type DriveTargetScanWorld} from '../src/ped/nativeDriveTargetScan';
import {PedScanView} from '../src/ped/nativePedScanner';

const point=(x=0,y=0,z=0)=>({x,y,z});
const ped=(position=point())=>({position,dead:false,removed:false});
const vehicle=(position=point(),radius=1)=>({position,radius,removed:false});
function fixture(driver=ped(),own=vehicle()){
 const peds=[driver],vehicles=[own],goal=point();
 const scan=new NativeDriveTargetScan({
  peds:()=>peds,vehicles:()=>vehicles,
  ped:p=>p.removed?undefined:p,
  vehicle:v=>v.removed?undefined:v,
 });
 return {scan,peds,vehicles,blocked:()=>scan.blocked(driver,own,goal),
  tick:(player=false,seated=true)=>scan.tick(driver,{alive:true,seated,player,missionCreated:!player,range:15})};
}

test('a ped must enclose the target strictly, and its own position is checked in 3D without rescanning',()=>{
 const driver=ped(point(6)),own=vehicle(point(4),4),f=fixture(driver,own),target=ped(point(0,0,1));
 f.peds.push(target);f.tick();
 expect(f.blocked()).toBe(false);
 target.position.z=.875;expect(f.blocked()).toBe(true);
 driver.position.x=6.125;expect(f.blocked()).toBe(false);
 driver.position=point(0,0,6);expect(f.blocked()).toBe(true);
 target.removed=true;expect(f.blocked()).toBe(false);
});

test('vehicle blockers use their own bound radius and a strict 3D cutoff from the driven vehicle',()=>{
 const own=vehicle(point(1,1,2)),f=fixture(ped(point(1)),own),target=vehicle(point(0,0,1));
 f.vehicles.push(target);f.tick();
 expect(f.blocked()).toBe(false);
 target.position.z=.875;expect(f.blocked()).toBe(false);
 own.position.z=1.875;expect(f.blocked()).toBe(true);
 target.removed=true;expect(f.blocked()).toBe(false);
});

test('the driven vehicle takes a slot but cannot block; there is no replacement for a removed cached entity until refresh',()=>{
 const f=fixture(ped(),vehicle()),closer=Array.from({length:15},()=>vehicle(point(2))),next=vehicle(point(4),5);
 f.vehicles.push(...closer,next);f.tick();
 expect(f.blocked()).toBe(false);
 closer[0].removed=true;
 for(let i=0;i<16;i++)f.tick();
 expect(f.blocked()).toBe(false);
 f.tick();expect(f.blocked()).toBe(true);
});

test('a seated non-mission player keeps the on-foot vehicle list but keeps scanning for peds',()=>{
 const f=fixture(ped(),vehicle(point(4),3)),cached=vehicle(point(4),2);
 f.vehicles.push(cached);f.tick(true,false);
 const late=vehicle(point(),2);f.vehicles.push(late);
 for(let i=0;i<17;i++)f.tick(true);
 expect(f.blocked()).toBe(false);
 cached.position=point();expect(f.blocked()).toBe(true);
 cached.removed=true;expect(f.blocked()).toBe(false);
 const dead=ped();dead.dead=true;f.peds.push(dead);
 for(let i=0;i<17;i++)f.tick(true);
 expect(f.blocked()).toBe(true);
 dead.removed=true;
 for(let i=0;i<17;i++)f.tick(true,false);
 expect(f.blocked()).toBe(true);
});

test('seated observers retain scan order and resolve deaths, duck state and removal between scans',()=>{
 const f=fixture(),near=ped(point(1)),far=ped(point(4));
 f.peds.push(far,near);f.tick();
 const dead=()=>f.scan.deadCandidates(p=>({alive:!p.dead,ducking:p===near}));
 expect(dead()).toEqual([]);
 near.dead=far.dead=true;far.position.x=.5;
 expect(dead()).toEqual([{position:near.position,ducking:true},{position:far.position,ducking:false}]);
 near.removed=true;
 expect(dead()).toHaveLength(1);
 for(let i=0;i<17;i++)f.tick();
 expect(dead()).toEqual([]);
});

test('walker and driver share one ped refresh and the same holes while vehicles tick independently',()=>{
 const driver=ped(point(3)),rider=ped(),walker=ped(point(8)),late=ped(point(9));
 const own=vehicle(point(1)),other=vehicle(),peds=[driver,rider,walker],vehicles=[own];
 let pedScans=0,vehicleScans=0;
 const world:DriveTargetScanWorld<typeof driver,typeof own>={
  peds:()=>{pedScans++;return peds;},ped:p=>p,
  vehicles:()=>{vehicleScans++;return vehicles;},vehicle:v=>v,
 };
 const view=new PedScanView(driver,world,p=>p===rider?undefined:p);
 const scan=new NativeDriveTargetScan(world,view);
 const drive=()=>scan.tick(driver,{alive:true,seated:true,missionCreated:true,range:15});
 const advance=()=>view.advance(true,false,15);
 const blocked=()=>scan.blocked(driver,own,point());
 const dead=()=>scan.deadCandidates(p=>({alive:!p.dead,ducking:false}));
 drive();
 expect([pedScans,vehicleScans]).toEqual([0,1]);
 expect(advance()).toBe(true);
 const slots=view.references;
 expect(scan.pedEntries).toBe(slots);
 expect(slots).toEqual([rider,walker]);
 expect(view.entities).toEqual([undefined,walker]);
 expect(blocked()).toBe(true);
 rider.dead=true;
 expect(dead()).toEqual([{position:rider.position,ducking:false}]);
 scan.forgetPed(walker);
 expect(view.entities).toEqual([undefined,undefined]);
 scan.forgetPed(rider);
 expect(slots).toEqual([undefined,undefined]);
 expect(dead()).toEqual([]);
 expect(blocked()).toBe(false);
 peds.splice(1,2,late);
 vehicles.push(other);
 // Either consumer may run first. Only advance spends a ped scanner tick.
 for(let i=0;i<16;i++){
  if(i%2)drive();
  expect(advance()).toBe(false);
  if(!(i%2))drive();
  expect(scan.pedEntries).toBe(slots);
 }
 expect([pedScans,vehicleScans]).toEqual([1,1]);
 expect(advance()).toBe(true);
 expect(scan.pedEntries).toBe(view.references);
 expect(view.entities).toEqual([late]);
 expect(blocked()).toBe(false);
 drive();
 expect(blocked()).toBe(true);
 expect([pedScans,vehicleScans]).toEqual([2,2]);
});

test('boarding keeps the ped slot live and deletion leaves a hole until the next sector scan',()=>{
 const at=(x:number)=>({body:ped(point(x))});
 const driver=at(.1),rider=at(2),late=at(2),others=Array.from({length:15},()=>at(2));
 const calls:{origin:ReturnType<typeof point>;range:number}[]=[];
 const scan=new NativeDriveTargetScan({
  peds:(origin,range)=>{
   calls.push({origin,range});
   return origin.x<1?[driver,...others,rider,late]:[late,driver,...others];
  },
  vehicles:()=>[],ped:p=>p.body.removed?undefined:p.body,vehicle:()=>undefined,
 });
 const tick=(seated:boolean)=>scan.tick(driver,{alive:true,seated,range:seated?30:15.1});
 tick(false);
 expect(calls).toEqual([{origin:point(Math.fround(.1)),range:Math.fround(15.1)}]);
 expect(scan.pedEntries).toHaveLength(16);
 expect(scan.pedEntries[15]).toBe(rider);
 const slots=scan.pedEntries;
 // The host keeps the actor's reference as its backing body changes on entry and exit.
 driver.body=ped(point(10));
 rider.body.removed=true;
 tick(true);
 expect(scan.pedEntries[15]).toBe(rider);
 expect(scan.deadCandidates(()=>({alive:false,ducking:false}))).toHaveLength(15);
 rider.body=ped(point(11));
 rider.body.dead=true;
 tick(true);
 expect(scan.pedEntries).toBe(slots);
 expect(scan.deadCandidates(p=>({alive:!p.body.dead,ducking:false}))).toEqual([{position:point(11),ducking:false}]);
 rider.body=ped(point(12));
 expect(scan.pedEntries[15]).toBe(rider);
 expect(scan.deadCandidates(p=>({alive:!p.body.dead,ducking:false}))).toEqual([]);
 scan.forgetPed(rider);
 for(let i=0;i<14;i++)tick(true);
 expect(calls).toHaveLength(1);
 expect(scan.pedEntries[15]).toBeUndefined();
 expect(scan.pedEntries).not.toContain(late);
 tick(true);
 expect(calls[1]).toEqual({origin:point(10),range:30});
 expect(scan.pedEntries[0]).toBe(late);
 expect(scan.pedEntries[15]).toBe(others[14]);
});

test('a mission-created seated player scans the observer’s sectors and keeps a hole until the next refresh',()=>{
 const driver=ped(point(0,0,1)),own=vehicle(point(0,0,1),2);
 const near=Array.from({length:14},()=>vehicle(point(1,0,1)));
 const a=vehicle(point(3,0,1),1),b=vehicle(point(-3,0,1),4);
 let calls=0;
 const scan=new NativeDriveTargetScan({
  peds:()=>[driver],vehicles:(origin,range)=>{
   calls++;
   expect(origin).toEqual(driver.position);expect(range).toBe(30);
   return [own,...near,b,a];
  },
  ped:p=>p,vehicle:v=>v,
 });
 const tick=()=>scan.tick(driver,{alive:true,player:true,seated:true,missionCreated:true,range:30});
 const blocked=()=>scan.blocked(driver,own,driver.position);
 tick();expect(blocked()).toBe(true);
 scan.forgetVehicle(b);
 a.position=point(0,0,1);
 for(let i=0;i<16;i++)tick();
 expect(calls).toBe(1);expect(blocked()).toBe(false);
 tick();expect(calls).toBe(2);expect(blocked()).toBe(true);
});

test('drive blockers use the APK float32 accumulation at both decision boundaries',()=>{
 const driver=ped(point(1.38,1.56,5.626899719238281)),f=fixture(driver);
 // The driver is exactly six metres out. The obstacle is one float below the unit sphere.
 f.vehicles.push(vehicle(point(.18,.01,.9836157560348511)));
 f.tick();expect(f.blocked()).toBe(true);
 driver.position=point(3.66,.54,4.723642826080322);
 expect(f.blocked()).toBe(false);
});

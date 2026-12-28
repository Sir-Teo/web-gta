import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('0684 resolves the push in the carrier frame and optional torque about the load centre',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const sample=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=w.pedPosition(1);
  const a=w.createCar(443,p.x+12,p.y,p.z+10),b=w.createCar(560,p.x+22,p.y,p.z+10);
  const [carrier,load]=await Promise.all([m.vehicles.whenSettled(a),m.vehicles.whenSettled(b)]);
  const parent=carrier.body,child=load.body;
  w.setVehicleHeading(a,90);
  parent.setLinvel({x:4,y:2,z:-3},true);
  parent.setAngvel({x:0,y:.25,z:0},true);
  const release=(pitch:number,yaw:number,push:number,force:boolean)=>{
   w.attachVehicleToVehicle(b,a,{x:1,y:-2,z:3},{x:0,y:0,z:-90});
   const center=child.localCom(),mass=load.assets.handling.values.turnMass;
   const code=new Uint8Array(24),v=new DataView(code.buffer);
   v.setUint16(0,0x684,true);code.set([3,0,0],2);
   [pitch,yaw,push].forEach((n,i)=>{code[5+i*5]=6;v.setFloat32(6+i*5,n,true);});
   code.set([4,+force,0x4e,0],20);
   const t=r.start(0,[],{space:code}).thread;
   t.locals.setInt32(0,b,true);
   if(t.run(g.gameTimeMs(),100,1)!=='terminated')throw Error('DETACH_CAR failed');
   const spin=child.angvel();
   return {attached:w.isVehicleAttached(b),dynamic:child.isDynamic(),move:w.getCarSpeedVector(b),turn:[spin.x,-spin.z,spin.y],
    com:[center.x,-center.z,center.y],mass};
  };
  const up=release(30,0,2,false),side=release(30,90,2,false),turn=release(30,0,2,true);
  return {up,side,turn,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('Release motion',JSON.stringify(sample));
 expect(errors).toEqual([]);
 expect(sample.faults).toEqual([]);
 for(const row of [sample.up,sample.side,sample.turn])expect(row).toMatchObject({attached:false,dynamic:true});
 // Heading 90 faces west. Pitch supplies lift along the truck's up axis.
 const west=-Math.sqrt(3);
 const expected={x:4+50*west,y:3,z:52};
 for(const row of [sample.up,sample.turn])for(const k of ['x','y','z'] as const)expect(row.move[k]).toBeCloseTo(expected[k],4);
 expect(sample.side.move.x).toBeCloseTo(4,4);
 expect(sample.side.move.y).toBeCloseTo(103,4);
 expect(sample.side.move.z).toBeCloseTo(2,4);
 expect(sample.up.turn).toEqual([0,-0,.25]);
 // The load faces north. Its local centre is in world axes. Half of
 // the impulse vector is parallel to it, leaving only -COM cross push.
 const {com:[x,y,z],mass}=sample.turn;
 const delta=[-y,x-z*west,y*west].map(v=>50*v/mass);
 expect(Math.hypot(...delta)).toBeGreaterThan(.0001);
 for(let i=0;i<3;i++)expect(sample.turn.turn[i]).toBeCloseTo(sample.up.turn[i]+delta[i],6);
});

test('0939 uses the turning container’s offset centre before streaming and 0684 inherits its linear speed',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const sample=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,o=r.game.objects,p=w.pedPosition(1);
  const id=w.createCar(589,p.x+12,p.y,p.z+10),load=await m.vehicles.whenSettled(id);
  const box=o.create('KMB_CONTAINER_RED',{x:100,y:200,z:20},{external:false,missionCleanup:false});
  const h=box.handle;
  o.setHeading(h,90);
  o.setVelocity(h,{x:5,y:8,z:1});
  o.setTurnSpeed(h,{x:0,y:0,z:2});
  box.centreOfMass={x:.5,y:-.25,z:1};
  const read=()=>({attached:w.isVehicleAttached(id),speed:w.getCarSpeedVector(id),pose:w.vehicleMatrix(id),
   materialized:!!g.scriptObjectViews()?.bodyOf(h),dynamic:load.body.isDynamic()});
  w.attachCarToObject(id,h,2,3,4,0,0,-90);
  const before=read();
  w.detachVehicle(id,0,0,0,false);
  const after=read(),turn=load.body.angvel().y;
  o.remove(h);
  return {before,after,turn,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('Container motion',JSON.stringify(sample));
 expect(errors).toEqual([]);
 expect(sample.faults).toEqual([]);
 // The 90 degree heading rotates the offset to (-3,2,4) and centre to (.25,.5,1).
 // The angular term at the load is (-3,-6.5,0) m/s.
 expect(sample.before).toMatchObject({attached:true,materialized:false,dynamic:false,speed:{x:2,y:1.5,z:1},
  pose:{position:{x:97,y:202,z:24}}});
 expect(sample.before.pose.forward.y).toBeCloseTo(1,6);
 expect(sample.after).toMatchObject({attached:false,materialized:false,dynamic:true,speed:{x:5,y:8,z:1}});
 expect(sample.turn).toBe(2);
});

test('0683 places a load before testing the carrier tilt and releases along the pitched forward axis',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const sample=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const a=w.createCar(443,p.x+12,p.y,p.z+10),b=w.createCar(560,p.x+22,p.y,p.z+10);
  const [parent,child]=await Promise.all([m.vehicles.whenSettled(a),m.vehicles.whenSettled(b)]);
  const tilt=(degrees:number)=>{
   const angle=degrees*Math.PI/360;
   w.setVehicleQuaternion(a,Math.sin(angle),0,0,Math.cos(angle));
   parent.body.setLinvel({x:2,y:-1,z:-3},true);
   w.attachVehicleToVehicle(b,a,{x:0,y:2,z:0},{x:0,y:0,z:0});
   const start=w.vehiclePosition(a),end=w.vehiclePosition(b);
   return {attached:w.isVehicleAttached(b),dynamic:child.body.isDynamic(),speed:w.getCarSpeedVector(b),
    offset:{x:end.x-start.x,y:end.y-start.y,z:end.z-start.z}};
  };
  return {low:tilt(44),high:tilt(60),negative:tilt(-60),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('Tip motion',JSON.stringify(sample));
 expect(errors).toEqual([]);
 expect(sample.faults).toEqual([]);
 expect(sample.low).toMatchObject({attached:true,dynamic:false});
 for(const [row,sign] of [[sample.high,1],[sample.negative,-1]] as const){
  expect(row).toMatchObject({attached:false,dynamic:true});
  expect(row.offset.x).toBeCloseTo(0,4);
  expect(row.offset.y).toBeCloseTo(1,3);
  expect(row.offset.z).toBeCloseTo(sign*Math.sqrt(3),4);
  expect(row.speed.x).toBeCloseTo(2,4);
  expect(row.speed.y).toBeCloseTo(28,4);
  expect(row.speed.z).toBeCloseTo(-1+sign*25*Math.sqrt(3),4);
 }
});

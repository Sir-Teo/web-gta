import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';
import {HeatSeekLock,distToLine,evaluateHeatSeekTarget,pickHeatSeekTarget} from '../src/weapons/nativeHeatSeeker';

const o={x:0,y:0,z:0},ahead={x:1,y:0,z:0};
test('CCollision::DistToLine clamps to the segment ends',()=>{
 expect(distToLine(o,{x:10,y:0,z:0},{x:5,y:3,z:0})).toBeCloseTo(3,6);
 expect(distToLine(o,{x:10,y:0,z:0},{x:-4,y:3,z:0})).toBeCloseTo(5,6);
 expect(distToLine(o,{x:10,y:0,z:0},{x:13,y:4,z:0})).toBeCloseTo(5,6);
 expect(distToLine(o,o,{x:3,y:4,z:0})).toBe(5);
 // 0x3b9b40–60 rounds both squared lengths to 10000 before subtraction.
 expect(distToLine(o,{x:250,y:0,z:0},{x:100,y:0,z:.01})).toBe(0);
});
test('EvaluateTargetForHeatSeekingMissile: sqrt(distance) / 10 plus the off-line share, rejected outside the cone',()=>{
 expect(evaluateHeatSeekTarget({x:100,y:0,z:0},o,ahead,1.2)).toBeCloseTo(1,6);
 expect(evaluateHeatSeekTarget({x:100,y:20,z:0},o,ahead,1.2)).toBeCloseTo(Math.sqrt(Math.hypot(100,20))/10+20/Math.hypot(100,20),6);
 // Off the line by more than distance / 1.2 (about 56 degrees): rejected; behind the origin too.
 expect(evaluateHeatSeekTarget({x:10,y:20,z:0},o,ahead,1.2)).toBe(-1);
 expect(evaluateHeatSeekTarget({x:-50,y:0,z:0},o,ahead,1.2)).toBe(-1);
 expect(evaluateHeatSeekTarget({x:100,y:0,z:0},o,ahead,1.2,{preferred:true})).toBeCloseTo(.25,6);
 expect(evaluateHeatSeekTarget({x:100,y:0,z:0},o,ahead,1.2,{aircraft:true,planesPriority:true})).toBeCloseTo(.25,6);
 expect(evaluateHeatSeekTarget({x:100,y:0,z:0},o,ahead,1.2,{aircraft:true,planesPriority:true,preferred:true})).toBe(.0625);
});
test('the rounded cone boundary is excluded, even for the preferred aircraft',()=>{
 // 0x702260–26c compares equal at 1.8090680837631226f.
 const edge={x:1,y:0,z:1.507556676864624};
 expect(evaluateHeatSeekTarget(edge,o,ahead,1.2,{aircraft:true,planesPriority:true,preferred:true})).toBe(-1);
 expect(evaluateHeatSeekTarget({...edge,z:1.5075557231903076},o,ahead,1.2)).toBe(0.9678347110748291);
});
test('PickTargetForHeatSeekingMissile prefers the near, on-line and previously picked vehicle, skipping wrecks',()=>{
 const cars=[{key:'far',position:{x:200,y:0,z:0},health:1},{key:'near',position:{x:50,y:5,z:0},health:1},{key:'wreck',position:{x:20,y:0,z:0},health:0},{key:'side',position:{x:5,y:40,z:0},health:1}];
 expect(pickHeatSeekTarget(cars,o,ahead,1.2)).toBe('near');
 // The rating runs from five units along the aim; the last target's rating is quartered.
 expect(pickHeatSeekTarget(cars,o,ahead,1.2,{preferred:'far'})).toBe('far');
 expect(pickHeatSeekTarget(cars,o,ahead,1.2,{ignore:'near'})).toBe('far');
 expect(pickHeatSeekTarget([],o,ahead,1.2)).toBeUndefined();
});
test('the highest vehicle slot wins a rounded tie, regardless of fleet or insertion order',()=>{
 const a={key:0,slot:18,position:{x:105,y:0,z:.01},health:1000};
 const b={key:1,slot:3,position:{x:105,y:0,z:0},health:1000};
 for(const vehicles of [[a,b],[b,a]])expect(pickHeatSeekTarget(vehicles,o,ahead,1.2)).toBe(a.key);
 expect(pickHeatSeekTarget([a,b],o,ahead,1.2,{ignore:a.key})).toBe(b.key);
 expect(pickHeatSeekTarget([a,b],o,ahead,1.2,{preferred:b.key})).toBe(b.key);
 expect(pickHeatSeekTarget([{...a,targetable:false},b],o,ahead,1.2)).toBe(b.key);
 expect(pickHeatSeekTarget([{...a,health:0},b],o,ahead,1.2)).toBe(b.key);
 expect(pickHeatSeekTarget([{...a,health:NaN}],o,ahead,1.2)).toBeUndefined();
 expect(pickHeatSeekTarget([{...b,key:0,slot:undefined},{...b,slot:undefined}],o,ahead,1.2)).toBe(1);
});
test('aircraft priority can tie a preferred ground vehicle at the same range',()=>{
 const ground={key:0,slot:5,position:{x:105,y:0,z:0},health:1000};
 const air={...ground,key:1,slot:17,aircraft:true};
 expect(pickHeatSeekTarget([air,ground],o,ahead,1.2,{preferred:ground.key})).toBe(ground.key);
 expect(pickHeatSeekTarget([air,ground],o,ahead,1.2,{preferred:ground.key,planesPriority:true})).toBe(air.key);
});
test('Process_Rocket tests the first sight line at 1002 ms of game time, then checks every candidate frame',()=>{
 const lock=new HeatSeekLock<number>(),checked:number[]=[];
 lock.enter(1000);
 const step=(now:number,target?:number)=>lock.update(now,()=>target,vehicle=>{checked.push(vehicle);return true;});
 step(1000,0);step(1001,0);
 expect(checked).toEqual([]);expect(lock.marked).toBeUndefined();
 step(1002,0);expect(lock.marked).toBe(0);
 step(1003,0);step(1004,1);step(1005);
 expect(checked).toEqual([0,0,1]);expect(lock.marked).toBeUndefined();
});
test('a hidden vehicle immediately loses the mark and preference, and must earn a fresh red lock',()=>{
 const lock=new HeatSeekLock<string>();
 lock.enter(5000);
 const step=(now:number,target:string|undefined,sight=true)=>lock.update(now,()=>target,()=>sight);
 step(5000,'a');expect(lock.marked).toBe('a');
 step(6500,'a');expect(lock.locked(6500)).toBe(false);
 step(6501,'a');expect(lock.locked(6501)).toBe(true);
 step(6502,'a',false);
 expect(lock.marked).toBeUndefined();expect(lock.locked(6502)).toBe(false);
 lock.update(6503,preferred=>{expect(preferred).toBeUndefined();return 'a';},()=>true);
 step(8003,'a');expect(lock.locked(8003)).toBe(false);
 step(8004,'a');expect(lock.locked(8004)).toBe(true);
 step(8005,'b');expect(lock.marked).toBe('b');expect(lock.locked(8005)).toBe(false);
 step(8006,undefined);expect(lock.marked).toBeUndefined();expect(lock.lastTarget).toBeUndefined();
});

test('a missile uses the launch facing while the ped is still turning to the scope',async()=>{
 await RAPIER.init();
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(20,101,0));
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],boats:[{body,wrecked:false,health:1000}]}) as any);
 try{
  sim.player.position={x:0,y:100,z:0};sim.player.heading=0;
  weapons.installNative(readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat'))));
  weapons.inventory.give(36,3);
  weapons.firstPerson='rocketHs';
  const camera={origin:{x:0,y:101,z:0},direction:{x:1,y:0,z:0}};
  for(let i=0;i<180;i++)weapons.tick(1/60,camera);
  expect(weapons.snapshot().heatSeek.locked).toBe(true);
  expect(weapons.fire(camera,Math.PI/2)).toBe(true);
  expect(weapons.projectiles[0]).toMatchObject({kind:'guided',target:body.handle});
 }finally{weapons.dispose();sim.dispose();}
});

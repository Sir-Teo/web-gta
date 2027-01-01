import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {CHEATS} from '../src/simulation/nativeCheats';
import {GangDriveBy} from '../src/simulation/GangDriveBy';
import {readWeaponData,nativeWeaponInfo} from '../src/weapons/weaponData';

test.each([true,false])('a gang shooter reaches an occupant with a physical body hit present=%s',physicalHit=>{
 const info=nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),28,1)!;
 const shootingBody={handle:11,translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:.5,w:Math.sqrt(.75)})},hitBody={handle:12};
 const collider={handle:13,parent:()=>hitBody},hit=vi.fn(),damage=vi.fn(),onShot=vi.fn(),seatedShot=vi.fn((..._args:unknown[])=>({t:6,hit}));
 const host={random:()=>.5,sim:{world:{castRay:()=>({collider}),castRayAndGetNormal:()=>physicalHit?{collider,timeOfImpact:5,normal:{x:1,y:0,z:0}}:null},player:{health:100,speed:0},playerCollider:{handle:14}},fleet:{cars:[]},gunCache:{info,reloadSeconds:1},seatedShot,onShot};
 const seat={x:.3,y:.1,z:.2},center={x:.4,y:.2,z:-.1};
 const car={car:{body:shootingBody},seatPosition:vi.fn(()=>seat),worldPoint:vi.fn(()=>center)},target={car:{body:hitBody},damage},unit={car,shooter:{side:'right',seconds:0,shots:0,gunState:{time:0,burstLeft:0,rounds:info.clip,reload:0,active:false}}};
 for(let i=0;i<120&&!hit.mock.calls.length;i++)(GangDriveBy.prototype as any).stepShooter.call(host,unit,1/60,{x:10,y:0,z:0},target);
 expect(hit).toHaveBeenCalledExactlyOnceWith(info.damage,info.type);expect(damage).not.toHaveBeenCalled();expect(unit.shooter.shots).toBe(1);
 expect(seatedShot.mock.calls[0][3]).toBe(car);expect(seatedShot.mock.calls[0][4]).toBe(physicalHit?hitBody:undefined);
 const [from,to]=onShot.mock.calls[0];expect(Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)).toBeCloseTo(6,8);
 expect(car.seatPosition).toHaveBeenCalledWith(0);expect(car.worldPoint).toHaveBeenCalledWith(seat);
 expect(onShot.mock.calls[0][4]).toMatchObject({origin:center,right:{x:.5,y:expect.closeTo(Math.sqrt(.75),6),z:0},start:from,aim:{x:10,y:1,z:0}});
});

test.each([false,true])('gang passenger spaces bursts by attack frequency and waits out the reload pose (wave=%s)',wave=>{
 const info={...nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),28,1)!,clip:4};
 const body={handle:11,translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})};
 const car={car:{body},seatPosition:()=>({}),worldPoint:()=>({x:0,y:1,z:0})};
 const gunState={time:0,rounds:4,reload:0,active:false,burstLeft:0};
 const unit={car,shooter:{side:'right',seconds:0,shots:0,gunState},wave:wave?{fireRate:50,firing:false}:undefined};
 const collider={handle:14},world={castRay:()=>({collider}),castRayAndGetNormal:()=>null};
 const frames:number[]=[];
 let frame=0;
 const host={sim:{world,player:{health:100,speed:0},playerCollider:collider},fleet:{cars:[]},
  random:()=>.5,gunCache:{info,reloadSeconds:1},onShot:()=>frames.push(frame)};
 const run=(count:number)=>{
  for(let i=0;i<count;i++){
   frame++;
   (GangDriveBy.prototype as any).stepShooter.call(host,unit,1/60,{x:10,y:0,z:0});
  }
 };
 // Attack delay midpoint, in frames. The first marker is two frames
 // after aim. Subsequent bursts finish the five native frames of the
 // preceding loop (ten simulation frames here) before that delay.
 const attack=wave?156:36,first=attack+2,second=first+10+10+attack;
 run(second+10);
 expect(frames).toEqual([first,first+10,second,second+10]);
 expect(gunState.rounds).toBe(0);
 expect(unit.shooter.seconds).toBe(.3);
 run(75);
 expect(gunState.rounds).toBe(4);
 expect(unit.shooter.seconds).toBe(.2667);
 expect(frames).toHaveLength(4);
 run(45);
 expect(frames).toHaveLength(4);
 // At the loop end, RELOADING overrides the random delay for both
 // frequencies. One complete loop plus two seconds separates markers.
 run(9);
 expect(frames).toHaveLength(4);
 run(1);
 expect(frames[4]).toBe(second+10+130);
});

test('a wave passenger waits for a clear first pose and returns to aim when crossing the roof',()=>{
 const info=nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),28,1)!;
 const body={handle:11,translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})};
 const car={car:{body},seatPosition:()=>({}),worldPoint:()=>({x:0,y:1,z:0})};
 const shooter={side:'right',seconds:0,shots:0,gunState:{time:0,rounds:info.clip,reload:0,active:false,burstLeft:0}};
 const unit={car,shooter,wave:{fireRate:100,firing:false}};
 const collider={handle:14};
 let clear=false;
 const world={castRay:()=>clear?{collider}:null,castRayAndGetNormal:()=>null};
 const host={sim:{world,player:{health:100,speed:0},playerCollider:collider},fleet:{cars:[]},
  random:()=>.999,gunCache:{info,reloadSeconds:1}};
 const run=(frames:number,x:number)=>{
  for(let i=0;i<frames;i++)(GangDriveBy.prototype as any).stepShooter.call(host,unit,1/60,{x,y:0,z:0});
 };
 run(60,10);
 expect(shooter.seconds).toBe(0);
 clear=true;
 run(17,10);
 expect(shooter.shots).toBe(0);
 run(1,10);
 expect(shooter.shots).toBe(1);
 run(9,10);
 run(15,-10);
 expect(shooter.shots).toBe(1);
 expect(shooter.gunState.burstLeft).toBe(0);
 run(1,-10);
 expect(shooter.shots).toBe(2);
});

test('a wave passenger exhausts the issued ammunition or retires after leaving the abort radius',()=>{
 const info=nativeWeaponInfo(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),28,1)!;
 const body={handle:11,translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})};
 const seat={x:.4,y:1,z:0};
 const car={car:{body},seatPosition:()=>seat,worldPoint:()=>seat,restoreDriverStatus:()=>{}};
 const collider={handle:14},world={castRay:()=>({collider}),castRayAndGetNormal:()=>null};
 const host:any=Object.assign(Object.create(GangDriveBy.prototype),{units:[],gangs:[['BALLAS1','BALLAS2']],
  sim:{world,player:{health:100,speed:0},playerCollider:collider},fleet:{cars:[]},
  random:()=>.5,gunCache:{info,reloadSeconds:1}});
 expect(host.adoptAttackCar(car,0)).toBe(true);
 const unit=host.units[0],s=unit.shooter;
 expect(s.ammo).toBe(1500);
 const step=(distance:number,frames=1)=>{
  for(let i=0;i<frames;i++)host.stepShooter(unit,1/60,{x:seat.x+distance,y:0,z:0});
 };
 // The wave spawns outside the radius. Equality does not arm or trip it.
 step(160);step(100);step(120);
 expect(unit.wave.reachedAbortRange).toBe(false);
 step(15,158);
 expect(s.ammo).toBe(1499);
 expect(s.shots).toBe(1);
 expect(unit.wave.reachedAbortRange).toBe(true);
 step(100);step(10,180);
 expect(s.shots).toBeGreaterThan(1);
 const before=s.shots;
 host.clips=new Map([[s.aim.clip,{duration:.8333}]]);
 const held=s.seconds;
 step(100.01);
 expect(unit.wave.finished).toBeFalsy();
 expect(s.seconds).toBeGreaterThan(held);
 expect(unit.wave.firing).toBe(false);
 step(10,36);
 expect(s.poseBlend).toBeGreaterThan(0);
 step(10,324);
 expect(s.poseBlend).toBe(0);
 expect(unit.wave.finished).toBe(true);
 expect(s.shots).toBe(before);
 expect(unit.wave.firing).toBe(false);
 expect(s.gunState.active).toBe(false);
 expect(unit.wave.stopped).toBe(false);
 host.adoptAttackCar(car,0);
 const last=host.units[1];
 last.shooter.ammo=2;
 last.shooter.gunState.rounds=2;
 const runLast=(frames:number)=>{
  for(let i=0;i<frames;i++)host.stepShooter(last,1/60,{x:10,y:0,z:0});
 };
 CHEATS.enable('infiniteAmmo');
 try{
  runLast(200);
  expect(last.shooter.shots).toBeGreaterThan(2);
  expect(last.shooter.ammo).toBe(2);
  expect(last.shooter.gunState.rounds).toBe(2);
 }finally{CHEATS.reset();}
 const unlimited=last.shooter.shots;
 runLast(600);
 expect(last.shooter.shots).toBe(unlimited+2);
 expect(last.shooter.ammo).toBe(0);
 expect(last.shooter.gunState.rounds).toBe(0);
 expect(last.wave.firing).toBe(false);
});

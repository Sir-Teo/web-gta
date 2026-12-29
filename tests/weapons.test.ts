import {Matrix4} from 'three';
import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {WEAPONS} from '../src/weapons/catalog';
import {WeaponInventory} from '../src/weapons/Inventory';
import {WeaponSystem,criminalEventCrime} from '../src/weapons/WeaponSystem';
import {CRIME} from '../src/simulation/nativeWanted';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';
import {EXPLOSION} from '../src/combat/nativeExplosion';
beforeAll(async()=>{await RAPIER.init();});
const camera={origin:{x:0,y:1.3,z:3},direction:{x:0,y:0,z:-1}};
function setup(gunShot?:WorldPedestrians['gunShot']){const sim=new Simulation();sim.world.createCollider(RAPIER.ColliderDesc.cuboid(100,.5,100).setTranslation(0,-.5,0));const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,-10));const target=sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.4),body);sim.world.step();let damage=0;
 const weapons=new WeaponSystem(sim,()=>({damageCollider:(handle,amount)=>{if(handle!==target.handle)return false;damage+=amount;return true;},targets:()=>[{handle:target.handle,id:1,fireProof:false,position:{...body.translation()},inAir:false,officer:false,armed:false,attacking:false,down:false,noCriticalHits:false,crew:false}],frighten:()=>{},gunShot}),()=>undefined);weapons.inventory.refill();
 return {sim,weapons,target,damage:()=>damage,tick:(seconds:number)=>{for(let t=0;t<seconds;t+=1/60){weapons.tick(1/60);sim.world.step();}},dispose:()=>{weapons.dispose();sim.dispose();}};
}
test('all 44 handheld IDs are selectable and ammo is isolated by weapon',()=>{
 expect(WEAPONS).toHaveLength(44);expect(new Set(WEAPONS.map(w=>w.id)).size).toBe(44);
 const inv=new WeaponInventory();inv.refill();for(const w of WEAPONS){expect(inv.select(w.id)).toBe(true);expect(inv.weapon).toBe(w);}expect(inv.select(19)).toBe(false);
 inv.select(22);expect(inv.fire()).toBe(true);expect(inv.fire()).toBe(false);expect(inv.ammo.get(22)!.clip).toBe(16);inv.select(31);expect(inv.ammo.get(31)!.clip).toBe(50);
});
test('reload transfers only missing rounds, a reload put away finishes when its weapon comes back, and empty reserves stay empty',()=>{
 const inv=new WeaponInventory();inv.refill();inv.select(24);inv.fire();inv.reload();inv.tick(.5);inv.select(22);inv.tick(4);expect(inv.ammo.get(24)!.clip).toBe(6);
 inv.select(24);inv.reload();inv.tick(2);expect(inv.ammo.get(24)).toEqual({clip:7,reserve:55});inv.ammo.set(24,{clip:0,reserve:0});expect(inv.fire()).toBe(false);expect(inv.reload()).toBe(false);
});
test('bullets hit the nearest collider; muzzle obstructions block a clear camera sightline',()=>{
 const f=setup();try{f.weapons.inventory.select(22);f.weapons.aiming=true;expect(f.weapons.fire(camera)).toBe(true);expect(f.damage()).toBe(25);
 const wall=f.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(3,3,.2).setTranslation(0,1,-2));f.sim.world.step();f.tick(1);f.weapons.fire({origin:{x:0,y:1.3,z:-3},direction:{x:0,y:0,z:-1}});expect(f.damage()).toBe(25);f.sim.world.removeCollider(wall,true);
 }finally{f.dispose();}
});
test('shotguns emit separate pellets and consume one shell',()=>{const f=setup();try{f.weapons.inventory.select(25);f.weapons.fire(camera);expect(f.weapons.effects.filter(e=>e.kind==='tracer')).toHaveLength(8);expect(f.weapons.inventory.ammo.get(25)!.clip).toBe(0);expect(f.damage()).toBeGreaterThan(0);}finally{f.dispose();}});
test('grenades have a fuse, rockets explode on collision, and remote charges wait for the detonator',()=>{
 for(const id of [16,35,39]){const f=setup();try{f.weapons.inventory.select(id);f.weapons.fire(camera);
  // A tap uses WEAPON_throwu's first fire marker after the windup.
  if(id!==35){expect(f.weapons.projectiles).toHaveLength(0);f.tick(.6);}expect(f.weapons.projectiles).toHaveLength(1);expect(f.weapons.explosions).toBe(0);f.tick(4);if(id===39){expect(f.weapons.explosions).toBe(0);expect(f.weapons.projectiles).toHaveLength(1);f.weapons.inventory.select(40);f.weapons.fire(camera);}expect(f.weapons.explosions).toBeGreaterThan(0);expect(f.weapons.projectiles).toHaveLength(0);}finally{f.dispose();}}
});
test('gas leaves a hazard, molotovs light native fires, and extinguishers put fire out without removing gas',()=>{
 // 16386 / 32768 gives AddExplosion zero initial fires ((16386 & 3) ^ 2).
 // This isolates the contact fire and prevents a fresh spread or merge during the spray.
 const f=setup(),rng=vi.spyOn(Math,'random').mockReturnValue(.50006103515625);
 try{for(const id of [17,18]){f.weapons.inventory.select(id);f.weapons.fire({origin:camera.origin,direction:{x:0,y:-.7,z:-1}});f.tick(4.2);}
 expect(f.weapons.hazards.some(h=>h.kind==='gas')).toBe(true);
 // The molotov's explosion window sets the world on fire where it landed (CWorld::SetWorldOnFire).
 expect(f.weapons.fires.active.length).toBeGreaterThan(0);
 const fire=f.weapons.fires.active[0].position,at={x:fire.x,y:fire.z,z:-fire.y};
 f.sim.player.position={x:at.x,y:at.y,z:at.z+2};f.sim.playerBody.setTranslation({...f.sim.player.position,y:f.sim.player.position.y+.9},true);f.sim.world.step();
 // Water strength 2 per second: every fire in reach goes out after about half a second of spraying.
 f.weapons.inventory.select(42);
 for(let i=0;i<90&&f.weapons.fires.active.length;i++){f.weapons.fire({origin:{...f.sim.player.position,y:at.y+.1},direction:{x:0,y:-.3,z:-1}});f.tick(1/60);}
 expect(f.weapons.fires.active.filter(x=>Math.hypot(x.position.x-fire.x,x.position.y-fire.y)<1).length).toBe(0);expect(f.weapons.hazards.some(h=>h.kind==='gas')).toBe(true);
 }finally{rng.mockRestore();f.dispose();}
});
test('vision toggles, camera captures and parachute deployment do not consume ammunition',()=>{const f=setup();try{for(const id of [44,45]){f.weapons.inventory.select(id);f.weapons.fire(camera);expect(f.weapons.vision).toBeNull();f.tick(1);expect(f.weapons.vision).not.toBeNull();f.weapons.fire(camera);f.tick(1);expect(f.weapons.vision).toBeNull();}f.weapons.inventory.select(43);f.weapons.fire(camera);expect(f.weapons.photoRequested).toBe(true);f.tick(1);f.weapons.inventory.select(46);f.sim.player.grounded=true;expect(f.weapons.fire(camera)).toBe(false);f.sim.player.grounded=false;f.weapons.fire(camera);expect(f.weapons.parachute).toBe(true);f.sim.player.grounded=true;f.tick(.1);expect(f.weapons.parachute).toBe(false);}finally{f.dispose();}});
test('dead and seated players cannot spend ammunition or fire',()=>{const f=setup();try{f.weapons.inventory.select(22);f.sim.player.health=0;expect(f.weapons.fire(camera)).toBe(false);f.sim.player.health=100;f.sim.playerBody.setEnabled(false);expect(f.weapons.fire(camera)).toBe(false);expect(f.weapons.inventory.ammo.get(22)!.clip).toBe(17);}finally{f.dispose();}});
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readWorldWeaponData} from '../src/weapons/assets';
import {readWeaponData,nativeWeaponInfo,nativeWeaponReloadMs} from '../src/weapons/weaponData';
const nativeData=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
test('twin FireGun calls send distinct hand starts and full camera endpoints with each round’s spread',()=>{
 const event=vi.fn(),f=setup(event);
 try{
  const w=f.weapons;w.installNative(nativeData);w.inventory.practice.set(22,999);w.inventory.select(22);
  w.handPosition=left=>({x:left?-.25:.25,y:1,z:-.5});
  w.muzzle=()=>({x:0,y:1.3,z:0});
  const impact=vi.fn(),sound=vi.fn();w.onPlayerBulletImpact=impact;w.onSound=sound;
  expect(w.fire(camera)).toBe(true);
  expect(event).not.toHaveBeenCalled();
  for(let i=0;i<13;i++)w.tick(1/60);
  expect(event).toHaveBeenCalledOnce();
  for(let i=0;i<12;i++)w.tick(1/60);
  expect(event).toHaveBeenCalledTimes(2);
  expect(event.mock.invocationCallOrder[0]).toBeLessThan(impact.mock.invocationCallOrder[0]);
  expect(sound.mock.calls.filter(([kind])=>kind==='fire')).toHaveLength(2);
  const [right,left]=event.mock.calls;
  // The nearby target at 10 m clips the visible tracer. Event 49 still uses 3 × 35 m,
  // measured from the hand's projection onto the camera line.
  expect(right).toEqual([{x:.25,y:expect.closeTo(1+.09+.15,5),z:-.5},false,undefined,{x:0,y:1.3,z:-105.5}]);
  // The right shot adds 1 to the counter, which decays until the left marker.
  const radius=5/1.25*15/35*.75*Math.pow(.96,12*50/60),angle=25*1000/60*Math.fround(.0062831854);
  expect(left).toEqual([{x:-.25,y:expect.closeTo(1+.09+.15,5),z:-.5},false,undefined,
   {x:expect.closeTo(Math.sin(angle)*radius,5),y:expect.closeTo(1.3+Math.cos(angle)*radius,5),z:-105.5}]);
  expect(f.damage()).toBe(50);
  f.tick(1);w.inventory.ammo.get(22)!.clip=1;event.mockClear();
  expect(w.fire(camera)).toBe(true);f.tick(.5);expect(event).toHaveBeenCalledOnce();
  expect(event.mock.calls[0][0].x).toBe(.25);
 }finally{f.dispose();}
});
test.each(['duck','switch','knockdown','swimming','death','skill','vehicle','clear','disabled'])('%s cancels the pending left weapon marker',reason=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(22,999);w.inventory.select(22);
  const a=w.inventory.ammo.get(22)!,before=a.clip;
  expect(w.fire(camera)).toBe(true);w.tick(.22);
  expect(w.inventory.shots).toBe(1);
  switch(reason){
   case 'duck':f.sim.player.crouched=true;break;
   case 'switch':w.inventory.select(28);break;
   case 'knockdown':f.sim.knockdown=1;break;
   case 'swimming':f.sim.player.swimming=true;break;
   case 'death':f.sim.player.health=0;break;
   case 'skill':w.inventory.practice.set(22,998);break;
   case 'vehicle':f.sim.playerBody.setEnabled(false);break;
   case 'clear':w.interruptGunTask();break;
  }
  w.tick(.2,undefined,undefined,true,reason!=='disabled');
  expect(w.gunFiring).toBe(false);expect(w.inventory.shots).toBe(1);
  expect(a.clip).toBe(before-1);expect(w.lastHand).toBe('right');
 }finally{f.dispose();}
});
test('a blocked left hand skips only that marker and does not shorten the held loop',()=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(28,999);w.inventory.select(32);
  const probe=vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
  w.leftGunBlocked=probe;w.fireHeld=true;
  expect(w.fire(camera)).toBe(true);
  const hands:string[]=[];
  for(let i=1;i<=36;i++){
   const n=w.inventory.shots;
   w.tick(1/60);
   if(w.inventory.shots>n)hands.push(w.lastHand);
   if(i===29)expect(hands).toEqual(['right']);
  }
  expect(hands).toEqual(['right','right','left']);expect(probe).toHaveBeenCalledTimes(2);
 }finally{f.dispose();}
});
test.each([[22,false,false],[22,true,true],[31,false,true],[33,false,true],[34,false,false],
 [35,false,false],[36,false,false],[37,false,true],[38,false,true],[41,true,true],[42,false,true]] as const)(
 'extended contact for %i, crouched %s, respects arm aim and the raw first-person flag',(id,crouched,blocked)=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(id,500);w.inventory.select(id);
  f.sim.player.crouched=crouched;w.aiming=true;
  if(id===33)w.firstPerson='m16';
  if(id===34)w.firstPerson='sniper';
  if(id===35)w.firstPerson='rocket';
  if(id===36)w.firstPerson='rocketHs';
  const probe=vi.fn(()=>true);w.gunBlocked=probe;
  w.tick(1/60,camera);expect(w.gunObstructed).toBe(blocked);
  expect(probe).toHaveBeenCalledTimes(Number(blocked));
  // A scoped weapon requires a fresh press after the AIM pose settles.
  if(!blocked&&w.firstPerson)f.tick(.5);
  expect(w.fire(camera,0,undefined,'trigger')).toBe(!blocked);
  if(blocked){
   expect(w.inventory.shots).toBe(0);expect(w.gunFiring).toBe(false);
   probe.mockReturnValue(false);w.tick(1/60,camera);
   if(w.firstPerson)f.tick(.5);
   expect(w.fire(camera,0,undefined,'trigger')).toBe(true);
  }
 }finally{f.dispose();}
});
test('a low obstruction between crouched pistol markers cancels the left shot and clears the pose',()=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(22,999);w.inventory.select(22);
  f.sim.player.crouched=true;w.aiming=true;f.tick(.4);
  expect(w.fire(camera)).toBe(true);w.tick(1/60,camera);
  expect(w.inventory.shots).toBe(1);
  w.gunBlocked=()=>true;w.tick(1/60,camera);
  expect(w.gunPoseTime).toBeUndefined();
  w.gunBlocked=()=>false;f.tick(.4);
  expect(w.inventory.shots).toBe(1);expect(w.lastHand).toBe('right');
 }finally{f.dispose();}
});
test('mounted twin pistols keep the hand markers and use the current camera for each round',()=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(22,999);w.inventory.select(22);
  const muzzle=vi.fn(),recoil=vi.fn();w.muzzle=muzzle;w.onMountedRecoil=recoil;
  w.firstPerson='heliCannon';w.aiming=true;f.tick(.3);
  expect(w.fire(camera)).toBe(true);w.tick(1/60,camera);
  expect(w.lastHand).toBe('right');expect(f.damage()).toBe(25);
  w.tick(.2,{origin:camera.origin,direction:{x:1,y:0,z:0}});
  expect(w.lastHand).toBe('left');expect(f.damage()).toBe(25);
  expect(recoil).toHaveBeenCalledTimes(2);expect(muzzle).not.toHaveBeenCalled();
 }finally{f.dispose();}
});
test('both sawed-off shells spend a round and report one crime apiece even in a single long frame',()=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(26,999);w.inventory.select(26);
  w.inventory.ammo.set(26,{clip:2,reserve:0});
  const crime=vi.fn();w.onCrime=crime;
  expect(w.fire(camera)).toBe(true);w.tick(.55);
  expect(w.inventory.shots).toBe(2);expect(w.inventory.ammo.get(26)?.clip).toBe(0);
  expect(crime.mock.calls.filter(([c])=>c===CRIME.fireWeapon)).toHaveLength(2);
  expect(w.gunFlash).toEqual({right:10000,left:10000});
  expect(w.fire(camera)).toBe(false);expect(w.gunFiring).toBe(false);
 }finally{f.dispose();}
});
test.each([23,25,26,27])('weapon %i produces one near-miss line per shot before pellet handling',id=>{
 const event=vi.fn(),f=setup(event);
 try{
  const w=f.weapons;w.installNative(nativeData);w.inventory.select(id);
  if(id===25)w.firstPerson='heliCannon'; // Shotguns still take the normal path.
  const info=w.inventory.info()!;
  expect(w.fire(camera)).toBe(true);
  expect(event).toHaveBeenCalledExactlyOnceWith({x:0,y:1.3,z:0},id===23,undefined,{x:0,y:1.3,z:-3*info.weaponRange});
 }finally{f.dispose();}
});
test.each([37,41,42,43,31])('area effects, photography and mounted M16 fire omit ped gunshot events (%i)',id=>{
 const event=vi.fn(),f=setup(event);
 try{
  const w=f.weapons;w.installNative(nativeData);w.inventory.select(id);
  if(id===43)w.firstPerson='camera';
  if(id===31)w.firstPerson='heliCannon';
  expect(w.fire(camera)).toBe(true);
  expect(event).not.toHaveBeenCalled();
 }finally{f.dispose();}
});
test.each([16,17,35,36])('projectile %i reports hearing only at launch',id=>{
 const event=vi.fn(),f=setup(event);
 try{
  const w=f.weapons;w.installNative(nativeData);w.inventory.select(id);
  if(id>=35)w.firstPerson=id===35?'rocket':'rocketHs';
  expect(w.fire(camera)).toBe(true);
  if(id<35){expect(event).not.toHaveBeenCalled();f.tick(.6);}
  expect(event).toHaveBeenCalledExactlyOnceWith(id>=35?{x:0,y:1.7,z:-1}:expect.any(Object),id===17);
 }finally{f.dispose();}
});
test('a driver alerts listeners only, a scripted passenger also sends the near-miss ray',()=>{
 const event=vi.fn(),f=setup(event);
 try{
  const w=f.weapons;w.installNative(nativeData);w.inventory.select(28);
  const body=f.sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const car={modelId:492,occupied:true,assets:{},car:{body},playerPassengerSeat:1} as any;
  expect(w.fireDriveby(car,camera)).toBe(true);
  expect(event).toHaveBeenCalledExactlyOnceWith(expect.any(Object),false);
  w.vehicleFirePose=()=>({handMatrix:[[1,0,0],[0,1,0],[0,0,1],[0,0,1]],owner:[0,0,1]});
  f.tick(1);event.mockClear();
  expect(w.fireDriveby(car,camera,'left')).toBe(true);
  expect(event).toHaveBeenCalledExactlyOnceWith(expect.any(Object),false);
  expect(w.firingWeapon).toBe(false);
  f.tick(1);event.mockClear();
  expect(w.firePassengerDriveby(car,camera)).toBe(true);
  expect(w.firingWeapon).toBe(true);
  expect(event).toHaveBeenCalledExactlyOnceWith(expect.any(Object),false,undefined,expect.any(Object));
 }finally{f.dispose();}
});
test.each([0,4,22,25,31,34,35,37,40,41,42,43,44,45])('IS_CHAR_SHOOTING follows accepted CWeapon::Fire for weapon %i',id=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.select(id);w.aiming=true;
  if(id===34)w.firstPerson='sniper';
  if(id===35)w.firstPerson='rocket';
  if(id===43)w.firstPerson='camera';
  w.fireHeld=true;w.tick(1/60);
  expect(w.firingWeapon).toBe(false);
  expect(w.fire(camera)).toBe(true);
  expect(w.firingWeapon).toBe(id>=22&&id<=42);
  w.firingWeapon=false;
  expect(w.fire(camera)).toBe(false);
  expect(w.firingWeapon).toBe(false);
 }finally{f.dispose();}
});
test('a grenade reports shooting on release from the hand, never while charging',()=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.select(16);w.fireHeld=true;
  expect(w.fire(camera)).toBe(true);f.tick(.35);
  expect(w.firingWeapon).toBe(false);
  w.fireHeld=false;f.tick(.6);
  expect(w.firingWeapon).toBe(true);expect(w.projectiles).toHaveLength(1);
 }finally{f.dispose();}
});
test('player ped instant-hit and sniper impacts notify the world independently of loaded FX; misses do not',()=>{
 const f=setup(),impact=vi.fn();try{
  f.weapons.installNative(nativeData);f.weapons.onPlayerBulletImpact=impact;f.weapons.inventory.select(22);f.weapons.aiming=true;
  expect(f.weapons.fire(camera)).toBe(true);expect(impact).toHaveBeenCalledWith(f.target.handle);
  impact.mockClear();f.tick(1);expect(f.weapons.fire({...camera,direction:{x:0,y:1,z:0}})).toBe(true);expect(impact).not.toHaveBeenCalled();
  f.tick(1);f.weapons.inventory.select(34);f.weapons.firstPerson='sniper';expect(f.weapons.fire(camera)).toBe(true);expect(impact).not.toHaveBeenCalled();f.tick(.1);expect(impact).toHaveBeenCalledWith(f.target.handle);
 }finally{f.dispose();}
});
test('native WEAPON.DAT skill levels select clips, fire loops, twin pistols and automatic reloads',()=>{
 const inv=new WeaponInventory();inv.installNative(nativeData);inv.refill();inv.select(22);
 expect(inv.snapshot()).toMatchObject({skill:'poor',magazine:17,clip:17,twin:false,animGroup:'colt45'});expect(inv.interval).toBeCloseTo(.354,4);
 for(let i=0;i<16;i++){expect(inv.fire()).toBe(true);inv.tick(inv.interval);}
 expect(inv.fire()).toBe(true);expect(inv.ammo.get(22)!.clip).toBe(0);expect(inv.reloading).toBe(1);expect(inv.fire()).toBe(false);inv.tick(1.01);expect(inv.ammo.get(22)!.clip).toBe(17);
 inv.practice.set(22,500);expect(inv.snapshot().skill).toBe('standard');expect(inv.interval).toBeCloseTo(.294,4);
 inv.practice.set(22,999);expect(inv.snapshot()).toMatchObject({skill:'hitman',magazine:34,twin:true,animGroup:'colt45pro'});expect(inv.reloadDuration).toBe(2);
 inv.practice.set(28,999);inv.select(32);expect(inv.snapshot()).toMatchObject({skill:'hitman',twin:true,magazine:100});
 // An emptied clip reloads for exactly GetWeaponReloadTime, max(400, aim offsets + 100) for the shotgun; the fire anim's
 // loop (over a second) still gates the next shot.
 inv.select(25);expect(inv.magazine()).toBe(1);inv.fire();expect(inv.reloading).toBeCloseTo(nativeWeaponReloadMs(nativeData,nativeWeaponInfo(nativeData,25,0)!)/1000,5);expect(inv.reloading).toBeLessThan(inv.interval);expect(inv.interval).toBeGreaterThan(1);expect(inv.cooldown).toBeCloseTo(inv.interval,5);
 inv.select(37);expect(inv.interval).toBeCloseTo(1/30,6);inv.select(33);expect(inv.reloadDuration).toBe(1);
});
test('native instant hits apply WEAPON.DAT damage, point-blank shots and accumulated shotgun pellets',()=>{
 const f=setup();try{f.weapons.installNative(nativeData);f.weapons.inventory.practice.set(30,500);f.weapons.inventory.select(30);f.weapons.aiming=true;
  expect(f.weapons.fire(camera)).toBe(true);expect(f.damage()).toBe(30);
  f.tick(1);f.weapons.inventory.select(25);f.weapons.inventory.practice.set(25,500);const before=f.damage();
  // Keep the whole pattern on the capsule to test damage without a random miss.
  const random=vi.spyOn(Math,'random').mockReturnValue(.25);
  try{f.weapons.fire(camera);}finally{random.mockRestore();}
  expect(f.damage()-before).toBe(15*10);
  f.tick(2);f.sim.playerBody.setTranslation({x:0,y:1,z:-9.3},true);f.sim.player.position={x:0,y:.1,z:-9.3};f.sim.world.step();f.weapons.inventory.select(24);const close=f.damage();
  // Turned 45° away the victim is outside RequirePistolWhip's 30° cone, so the shot goes off point-blank.
  f.sim.player.heading=Math.PI*1.25;f.weapons.fire({origin:{x:0,y:1.3,z:-8.2},direction:{x:0,y:0,z:-1}});expect(f.damage()-close).toBe(150);
 }finally{f.dispose();}
});
test('twin pistols fire both hands on a press, right then left, and native reload sounds follow aim offset timings',()=>{
 const f=setup();try{f.weapons.installNative(nativeData);const sounds:string[]=[];f.weapons.onSound=event=>sounds.push(event);f.weapons.inventory.practice.set(22,999);f.weapons.inventory.select(22);
  const w=f.weapons,a=w.inventory.ammo.get(22)!;a.clip=34;a.reserve=100;
  const shots:[number,string,number][]=[];
  w.fireHeld=true;
  expect(w.fire(camera)).toBe(true);
  for(let i=1;i<=84;i++){
   const before=w.inventory.shots;w.tick(1/60);
   if(w.inventory.shots!==before)shots.push([i,w.lastHand,a.clip]);
  }
  expect(shots).toEqual([[13,'right',33],[25,'left',32],[37,'right',31],[49,'left',30],[61,'right',29],[73,'left',28]]);
  expect(sounds).toEqual(Array(6).fill('fire'));
  // One round left on the next loop. Reload starts on the right marker.
  w.fireHeld=false;a.clip=1;w.effects.length=0;w.tick(1/60);
  expect(w.effects.filter(e=>e.kind==='tracer')).toHaveLength(1);
  expect(w.lastHand).toBe('right');expect(w.inventory.reloading).toBe(2);
  expect(w.gunFlash.right).toBe(0);sounds.length=0;
  f.tick(.2);expect(sounds).toEqual([]);f.tick(.1);expect(sounds).toEqual(['reloadA']);f.tick(.4);expect(sounds).toEqual(['reloadA','reloadB']);
 }finally{f.dispose();}
});
// Cold start, resumed aim, repeated FIRE commands at 60 Hz. A pump
// shotgun reloads its one-shell clip during the longer recoil animation.
test.each([
 [22,false,13,1,18],[25,false,15,3,64],[25,true,15,3,67],
 [27,false,15,3,19],[29,false,15,3,6],[29,true,13,1,6],[31,false,15,3,7],
] as const)('player trigger for %i, crouched %s, uses the stance clip from hip and ready aim',(id,crouched,cold,ready,period)=>{
 for(const aiming of [false,true]){
  const f=setup(),w=f.weapons;
  try{
   w.installNative(nativeData);w.inventory.practice.set(id,500);w.inventory.select(id);
   f.sim.player.crouched=crouched;w.aiming=aiming;
   expect(w.inventory.snapshot().skill).toBe('standard');
   if(aiming)f.tick(.4);
   const press=()=>w.fire(camera,0,undefined,'trigger');
   const first=aiming?ready:cold,frames:number[]=[];
   w.fireHeld=true;
   expect(press()).toBe(true);expect(w.inventory.shots).toBe(0);
   for(let i=1;i<=first+period;i++){
    const n=w.inventory.shots;w.tick(1/60,camera);press();
    if(w.inventory.shots!==n)frames.push(i);
   }
   expect(frames).toEqual([first,first+period]);
  }finally{f.dispose();}
 }
});
test.each([[22,13],[27,3],[31,3]])('weapon %i resumes the correct clip time after emptying a magazine',(id,delay)=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.practice.set(id,500);w.inventory.select(id);w.aiming=true;w.fireHeld=true;
  w.inventory.ammo.set(id,{clip:1,reserve:10});
  f.tick(.4);
  const press=()=>w.fire(camera,0,undefined,'trigger');
  expect(press()).toBe(true);w.tick(.1);
  expect(w.inventory.reloading).toBeGreaterThan(0);
  while(w.inventory.reloading>0)w.tick(1/60);
  expect(press()).toBe(true);
  for(let i=1;i<delay;i++)w.tick(1/60);
  expect(w.inventory.shots).toBe(1);w.tick(1/60);
  expect(w.inventory.shots).toBe(2);
 }finally{f.dispose();}
});
test('an extinguisher shot reaches a world fire in the Android-only outer 5 cm',()=>{
 const f=setup();try{
  const bytes=readFileSync('public/play/world/files/data/weapon.dat');
  f.weapons.installNative(readWorldWeaponData(new TextDecoder('windows-1252').decode(bytes),createHash('sha256').update(bytes).digest('hex')));
  const fire=f.weapons.fires.startFire({x:.525,y:5,z:1},7000,0,{nowMs:0,random:()=>0})!;
  f.weapons.pedAreaShot(42,{x:0,y:1,z:-5},{x:0,y:1,z:-10},f.target.handle);
  f.tick(1/60);
  expect(fire.strength).toBeCloseTo(1-2/60,6);
 }finally{f.dispose();}
});
test('CShotInfo flames ignite targets for native burn damage and the extinguisher puts them out',()=>{
 // Keep the stream centred and prevent a nearby ground fire's random merge
 // from absorbing the ped fire before the extinguisher can reach it.
 const f=setup(),rng=vi.spyOn(Math,'random').mockReturnValue(.5);
 try{f.weapons.installNative(nativeData);f.weapons.inventory.select(37);
  for(let i=0;i<10;i++){f.weapons.fire({origin:{x:0,y:1.3,z:-4},direction:{x:0,y:-.05,z:-1}});f.tick(1/15);}
  f.sim.playerBody.setTranslation({x:0,y:1,z:-6},true);f.sim.player.position={x:0,y:.1,z:-6};f.sim.world.step();
  for(let i=0;i<20;i++){f.weapons.fire({origin:{x:0,y:1.3,z:-6},direction:{x:0,y:0,z:-1}});f.tick(1/30);}
  expect(f.weapons.burning.size).toBe(1);const burning=f.damage();f.tick(1);expect(f.damage()-burning).toBeCloseTo(25,0);
  expect(f.weapons.burning.size).toBe(1);
  f.weapons.inventory.select(42);for(let i=0;i<30&&f.weapons.burning.size;i++){f.weapons.fire({origin:{x:0,y:1.3,z:-6},direction:{x:0,y:0,z:-1}});f.tick(1/30);}expect(f.weapons.burning.size).toBe(0);
 }finally{rng.mockRestore();f.dispose();}
});
test('first-person weapons fire only in their camera mode; FireSniper sends a 400 m/s CBulletInfo bullet for a second',()=>{
 const gunShot=vi.fn(),f=setup(gunShot);try{f.weapons.installNative(nativeData);f.weapons.aiming=true;
  // A wall between the camera and the target: CBulletInfo::Update flies on through what it hits.
  f.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(3,3,.1).setTranslation(0,1,-4));f.sim.world.step();
  f.weapons.inventory.select(34);
  expect(f.weapons.fire(camera)).toBe(false);expect(f.weapons.inventory.ammo.get(34)!.clip).toBe(1);
  f.weapons.firstPerson='sniper';
  expect(f.weapons.fire(camera)).toBe(true);expect(f.damage()).toBe(0);expect(f.weapons.snapshot().bullets).toBe(1);
  expect(gunShot).toHaveBeenCalledExactlyOnceWith(camera.origin,false,undefined,{x:0,y:1.3,z:-37});
  // 6.7 a frame at 60 fps: the second frame's stretch meets the wall first, the third the target.
  f.weapons.tick(1/60);f.sim.world.step();expect(f.damage()).toBe(0);
  f.weapons.tick(1/60);f.sim.world.step();expect(f.damage()).toBe(0);
  f.weapons.tick(1/60);f.sim.world.step();expect(f.damage()).toBe(125);
  // The ped it hit is not hit again, and the bullet is gone after its second.
  f.tick(.5);expect(f.damage()).toBe(125);expect(f.weapons.snapshot().bullets).toBe(1);
  f.tick(.6);expect(f.weapons.snapshot().bullets).toBe(0);
  f.weapons.firstPerson=undefined;f.weapons.inventory.select(35);
  expect(f.weapons.fire(camera)).toBe(false);expect(f.weapons.projectiles).toHaveLength(0);
  // CWeapon::FireProjectile starts the rocket one unit along the camera's front.
  f.weapons.firstPerson='rocket';expect(f.weapons.fire(camera)).toBe(true);
  const rocket=f.weapons.projectiles[0],p=f.sim.player.position;
  expect(rocket.position.z).toBeCloseTo(p.z-1,6);expect(rocket.velocity.z).toBeLessThan(0);expect(Math.abs(rocket.velocity.x)).toBeLessThan(1e-9);
  const onPhotograph=vi.fn();f.weapons.onPhotograph=onPhotograph;
  f.weapons.firstPerson=undefined;f.weapons.inventory.select(43);
  expect(f.weapons.fire(camera)).toBe(false);expect(f.weapons.photoRequested).toBe(false);
  expect(onPhotograph).not.toHaveBeenCalled();
  f.weapons.firstPerson='camera';expect(f.weapons.fire(camera)).toBe(true);expect(f.weapons.photoRequested).toBe(true);
  expect(f.weapons.fire(camera)).toBe(false); // shutter cooldown
  expect(onPhotograph).toHaveBeenCalledTimes(1);
 }finally{f.dispose();}
});
test('the knife offers a stealth kill only below move blend 1.9, not sprinting and between attacks, aimed through the crosshair',()=>{
 const sim=new Simulation();const calls:unknown[]=[];
 const weapons=new WeaponSystem(sim,()=>({damageCollider:()=>false,targets:()=>[],frighten:()=>{},stealthTarget:(_origin,aim)=>{calls.push(aim);return {id:1,officer:false,handle:0,position:{x:0,y:0,z:1},heading:0};}}),()=>undefined);
 try{
  weapons.installNative(nativeData);weapons.inventory.select(4);sim.player.grounded=true;
  let move={blendRatio:1,sprinting:false};weapons.playerMove=()=>move;
  expect(weapons.stealthTarget()).toBeUndefined();
  weapons.aiming=true;weapons.tick(1/60,{origin:{x:0,y:2,z:-2},direction:{x:0,y:0,z:1}});
  expect(weapons.stealthTarget()?.id).toBe(1);expect(calls.at(-1)).toEqual({origin:{x:0,y:2,z:-2},direction:{x:0,y:0,z:1}});
  move={blendRatio:1.9,sprinting:false};expect(weapons.stealthTarget()).toBeUndefined();
  move={blendRatio:1,sprinting:true};expect(weapons.stealthTarget()).toBeUndefined();
  move={blendRatio:1,sprinting:false};weapons.inventory.cooldown=.2;expect(weapons.stealthTarget()).toBeUndefined();
  weapons.inventory.cooldown=0;weapons.inventory.select(5);expect(weapons.stealthTarget()).toBeUndefined();
 }finally{weapons.dispose();sim.dispose();}
});
test('a grenade press winds up 0.2 s, throws at anim loop 2 fire and counts the held button into m_fAttackButtonCounter',()=>{
 const f=setup();try{
  f.weapons.inventory.select(16);f.weapons.fireHeld=true;
  expect(f.weapons.fire(camera)).toBe(true);expect(f.weapons.fire(camera)).toBe(false);expect(f.weapons.throwing?.clip).toBe('weapon_start_throw');
  expect(f.weapons.inventory.ammo.get(16)!.clip).toBe(f.weapons.inventory.magazine()||f.weapons.inventory.ammo.get(16)!.clip);
  f.tick(.15);expect(f.weapons.throwing?.clip).toBe('weapon_start_throw');expect(f.weapons.projectiles).toHaveLength(0);
  expect(f.weapons.throwRecoveryWeapon).toBeUndefined();
  f.tick(.1);expect(f.weapons.throwing?.clip).toBe('weapon_throw');expect(f.weapons.throwing?.fired).toBe(false);
  // Anim loop 2 fire is frame 8 (0.2667 s) into WEAPON_throw.
  let fired=-1;for(let i=0;i<40&&fired<0;i++){f.tick(1/60);if(f.weapons.throwing?.fired)fired=i;}
  expect(fired).toBeGreaterThanOrEqual(0);expect(f.weapons.projectiles).toHaveLength(1);
  expect(f.weapons.throwRecoveryWeapon).toBe(16);
  const held=f.weapons.throwing!.heldMs;expect(held).toBeGreaterThan(400);expect(held).toBeLessThan(533);
  expect(f.weapons.attackButtonCounter).toBeCloseTo(held/20,1);expect(f.weapons.lastThrowForce).toBeCloseTo(held/20*.0375,3);
  // The task ends with WEAPON_throw (0.87 s) and the counter clears; a tap counts nothing.
  f.tick(1);expect(f.weapons.throwing).toBeNull();expect(f.weapons.attackButtonCounter).toBe(0);
  expect(f.weapons.throwRecoveryWeapon).toBeUndefined();
  f.weapons.fireHeld=false;f.weapons.inventory.cooldown=0;expect(f.weapons.fire(camera)).toBe(true);
  // Twelve windup ticks and twelve underarm ticks reach the marker exactly.
  for(let i=0;i<24;i++)f.tick(1/60);
  expect(f.weapons.throwing).toMatchObject({clip:'weapon_throwu',fired:false});
  f.tick(1/60);expect(f.weapons.throwing?.fired).toBe(true);f.tick(.15);
  expect(f.weapons.projectiles.length).toBeGreaterThanOrEqual(1);expect(f.weapons.throwing?.heldMs).toBe(0);expect(f.weapons.lastThrowForce).toBe(0);
  const dropped=f.weapons.projectiles.at(-1)!;
  expect(Math.hypot(dropped.velocity.x,dropped.velocity.z)).toBe(0);
  expect(dropped.velocity.y).toBeLessThan(0);
 }finally{f.dispose();}
});

test('a throw ends with nothing thrown once the weapon is switched away or CJ is knocked down (CTaskSimpleThrowProjectile)',()=>{
 const f=setup();try{
  f.weapons.inventory.select(16);const grenades=f.weapons.inventory.ammo.get(16)!.clip;
  expect(f.weapons.fire(camera)).toBe(true);f.tick(.1);f.weapons.inventory.select(0);f.tick(1);
  expect(f.weapons.throwing).toBeNull();expect(f.weapons.projectiles).toHaveLength(0);expect(f.weapons.inventory.ammo.get(16)!.clip).toBe(grenades);
  f.weapons.inventory.select(16);f.weapons.inventory.cooldown=0;expect(f.weapons.fire(camera)).toBe(true);f.tick(.1);f.sim.knockdown=1;f.tick(.5);
  expect(f.weapons.throwing).toBeNull();expect(f.weapons.projectiles).toHaveLength(0);expect(f.weapons.inventory.ammo.get(16)!.clip).toBe(grenades);
 }finally{f.dispose();}
});
test.each([
 {name:'a slot opens during the windup',before:32,roomAtRelease:true},
 {name:'another launcher fills the last slot during the windup',before:31,roomAtRelease:false},
])('a throwable checks the 32 projectile slots at release when $name',({before,roomAtRelease})=>{
 const f=setup();try{
  const w=f.weapons,origin={x:100,y:100,z:100},up={x:0,y:1,z:0};
  w.inventory.select(16);const ammo=w.inventory.ammo.get(16)!,grenades=ammo.clip+ammo.reserve;
  for(let i=0;i<before;i++)expect(w.launchHeatSeeker(origin,up,undefined)).toBe(true);
  expect(w.fire(camera)).toBe(true);f.tick(.15);
  if(roomAtRelease)w.projectiles[0].fuse=0;
  else expect(w.launchHeatSeeker(origin,up,undefined)).toBe(true);
  f.tick(.45);
  expect(w.projectiles).toHaveLength(32);
  expect(w.projectiles.filter(p=>p.weapon===16)).toHaveLength(roomAtRelease?1:0);
  expect(ammo.clip+ammo.reserve).toBe(grenades-1);
  expect(w.throwRecoveryWeapon).toBe(16);
 }finally{f.dispose();}
});
test.each([
 {name:'grenade drops behind CJ',weapon:16,pedBehind:false,speed:0},
 {name:'grenade bursts if someone is in the way behind CJ',weapon:16,pedBehind:true,blast:EXPLOSION.grenade},
 {name:'satchel drops behind CJ',weapon:39,pedBehind:false,speed:0},
 {name:'satchel bursts if someone is in the way behind CJ',weapon:39,pedBehind:true,blast:EXPLOSION.grenade},
 {name:'Molotov bursts at the release point',weapon:18,pedBehind:false,blast:EXPLOSION.molotov},
 {name:'tear gas is spent without a blast',weapon:17,pedBehind:false},
])('with a wall blocking the release, $name',({weapon,pedBehind,speed,blast})=>{
 const f=setup();try{
  const {sim,weapons}=f,feet=sim.player.position;
  sim.player.heading=0;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,2,.05).setTranslation(feet.x,feet.y+1,feet.z+.45));
  if(pedBehind){
   const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x,feet.y+.9,feet.z-1));
   sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setSolverGroups(PED_SOLVER_GROUPS),body);
  }
  sim.world.step();
  weapons.installNative(nativeData);weapons.inventory.select(weapon);weapons.fireHeld=true;
  weapons.throwOrigin=()=>({x:feet.x,y:feet.y+2,z:feet.z+.3});
  const ammo=weapons.inventory.ammo.get(weapon)!,before=ammo.clip+ammo.reserve;
  expect(weapons.fire(camera)).toBe(true);f.tick(.57);
  expect(weapons.lastThrowForce).toBeGreaterThan(.65);
  expect(ammo.clip+ammo.reserve).toBe(before-1);
  expect(weapons.throwRecoveryWeapon).toBe(weapon);
  expect(weapons.projectiles).toHaveLength(speed===undefined?0:1);
  if(speed!==undefined){
   expect(weapons.projectiles[0].position.z-feet.z).toBeCloseTo(-1,5);
   expect(weapons.projectiles[0].velocity.z).toBeCloseTo(speed,2);
  }
  expect(weapons.explosions).toBe(blast===undefined?0:1);
  if(blast!==undefined)expect(weapons.explosionSlots.inArea(blast,
   {x:feet.x-.05,y:-feet.z-.35,z:feet.y+1.95},{x:feet.x+.05,y:-feet.z-.25,z:feet.y+2.05})).toBe(true);
 }finally{f.dispose();}
});
test.each([false,true])('Molotov wall impact uses CJ’s ped origin and the bottle position (armed=%s)',armed=>{
 const f=setup();try{
  const {sim,weapons}=f,feet=sim.player.position;
  // At +1.5 height the near bottle is outside the safety radius measured
  // from the feet but well inside it measured from the ped origin.
  const position={x:feet.x+(armed?2:.5),y:feet.y+1.5,z:feet.z};
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.05).setTranslation(position.x,position.y,position.z+.2));
  sim.world.step();
  const bottle={id:1,weapon:18,position,velocity:{x:0,y:0,z:10},fuse:2,stuck:false,byPlayer:true};
  weapons.projectiles.push(bottle);
  weapons.tick(.02);
  if(armed){
   expect(weapons.projectiles).toHaveLength(0);
   const {x,y,z}=bottle.position,at={x,y:-z,z:y};
   expect(weapons.explosionSlots.inArea(EXPLOSION.molotov,at,at)).toBe(true);
  }else{
   expect(weapons.explosions).toBe(0);
   expect(weapons.projectiles).toHaveLength(1);
   expect(bottle.velocity.z).toBeLessThan(0);
  }
 }finally{f.dispose();}
});
test('a resting grenade detonates at the projectile position',()=>{
 const f=setup();try{
  const {weapons}=f;
  weapons.projectiles.push({id:1,weapon:16,position:{x:20,y:.07,z:10},velocity:{x:0,y:0,z:0},fuse:.001,stuck:true,byPlayer:true});
  weapons.tick(.02);
  const at={x:20,y:-10,z:.07};
  expect(weapons.explosionSlots.inArea(EXPLOSION.grenade,at,at)).toBe(true);
 }finally{f.dispose();}
});
test('a thrown satchel gives the detonator one charge, the last one hands it over, and the detonator spends it (CWeapon::Fire)',()=>{
 const f=setup();try{
  const inv=f.weapons.inventory;inv.ammo.set(39,{clip:1,reserve:0});inv.ammo.set(40,{clip:0,reserve:0});
 inv.select(39);f.weapons.fire(camera);
 for(let frame=0;frame<40&&inv.selected===39;frame++)f.tick(1/60);
  expect(f.weapons.projectiles).toHaveLength(1);
  // The last satchel is gone, so the hand is on the detonator with its charge.
  expect(inv.selected).toBe(40);expect(inv.ammo.get(40)!.clip).toBe(1);
 expect(f.weapons.throwRecoveryWeapon).toBe(39);
  f.weapons.fire(camera);expect(f.weapons.explosions).toBeGreaterThan(0);
  expect(inv.ammo.get(40)!.clip).toBe(0);
  f.tick(1);expect(f.weapons.fire(camera)).toBe(false);
 }finally{f.dispose();}
});

test('a wrecked aircraft keeps throwing rockets at itself for its 3000 ms (CExplosion::Update)',()=>{
 const f=setup();const spy=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  f.weapons.vehicleExplosion({x:0,y:5,z:-20},'aircraft',()=>({x:0,y:5,z:-20}));
  expect(f.weapons.explosions).toBe(1);
  f.tick(1);const afterSecond=f.weapons.explosions;expect(afterSecond).toBeGreaterThan(20);
  f.tick(3);const done=f.weapons.explosions;f.tick(1);expect(f.weapons.explosions).toBe(done);
  // A boat's EXPLOSION_BOAT has no follow-ups.
  f.weapons.vehicleExplosion({x:0,y:5,z:-20},'boat');f.tick(1);expect(f.weapons.explosions).toBe(done+1);
 }finally{spy.mockRestore();f.dispose();}
});

test('CEventDamage::ReportCriminalEvent queues a crime by the weapon that did the damage',()=>{
 expect(criminalEventCrime(0,false)).toBe(CRIME.damagedPed);expect(criminalEventCrime(9,true)).toBe(CRIME.damagedCop);
 // The dildos, vibrators, flowers and cane count as damage to a car, as the guns do.
 expect(criminalEventCrime(10,false)).toBe(CRIME.damageCar);expect(criminalEventCrime(15,true)).toBe(CRIME.damageCopCar);
 expect(criminalEventCrime(22,false)).toBe(CRIME.damageCar);expect(criminalEventCrime(41,false)).toBe(CRIME.damageCar);
 // The extinguisher and the parachute queue nothing.
 expect(criminalEventCrime(42,false)).toBe(CRIME.none);expect(criminalEventCrime(46,false)).toBe(CRIME.none);
});
test('a weapon given mid-reload is loaded and ready at once (CPed::GiveWeapon)',()=>{
 const inv=new WeaponInventory();inv.give(22,40);inv.select(22);inv.ammo.set(22,{clip:0,reserve:20});expect(inv.reload()).toBe(true);expect(inv.reloading).toBeGreaterThan(0);
 inv.give(22,17);expect(inv.reloading).toBe(0);expect(inv.fire()).toBe(true);
});
test('switching to a weapon loads its clip from the total (CPlayerPed::MakeChangesForNewWeapon)',()=>{
 const inv=new WeaponInventory();inv.give(30,90);inv.ammo.set(30,{clip:10,reserve:50});
 inv.loadClipForNewWeapon(30);const size=inv.magazine(30);expect(inv.ammo.get(30)).toEqual({clip:Math.min(size,60),reserve:60-Math.min(size,60)});
 inv.ammo.set(30,{clip:3,reserve:2});inv.loadClipForNewWeapon(30);expect(inv.ammo.get(30)).toEqual({clip:5,reserve:0});
});
test.each([25,26,27])('shotgun %i keeps one central pellet even at minimum random spread',id=>{
 const f=setup(),random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  f.weapons.installNative(nativeData);
  f.weapons.inventory.select(id);
  // A thin strip at ten metres. Even at minimum radius the lateral pellets
  // at -pi land outside it. Only the centre line passes through the strip.
  f.target.setShape(new RAPIER.Cuboid(.04,1,.1));
  f.sim.world.step();
  expect(f.weapons.fire(camera)).toBe(true);
  expect(f.damage()).toBe(nativeWeaponInfo(nativeData,id,0)!.damage);
 }finally{random.mockRestore();f.dispose();}
});

test('FireInstantHit fires 15 pellets from a shotgun and 8 from the SPAS-12 (iOS 0x100654480)',()=>{
 const f=setup();try{f.weapons.installNative(nativeData);
  // Catch the whole pattern. Tracers cap at eight while damage counts every impact.
  f.target.setShape(new RAPIER.Cuboid(3,3,.1));f.sim.world.step();
  f.weapons.inventory.select(25);const s0=f.damage();f.weapons.fire(camera);const shotgun=f.weapons.effects.filter(e=>e.kind==='tracer').length,shotgunHits=(f.damage()-s0)/nativeWeaponInfo(nativeData,25,0)!.damage;
  f.tick(2);f.weapons.effects.length=0;f.weapons.inventory.select(27);const p0=f.damage();f.weapons.fire(camera);const spas=f.weapons.effects.filter(e=>e.kind==='tracer').length,spasHits=(f.damage()-p0)/nativeWeaponInfo(nativeData,27,0)!.damage;
  expect(shotgun).toBe(8);expect(spas).toBe(8);
  expect(shotgunHits).toBe(15);expect(spasHits).toBe(8);
 }finally{f.dispose();}
});

// FirePlaneGuns and FireUnguidedMissile (CVehicle, 0x6D4D30 and 0x6D5110) for the player's aircraft.
function aircraft(sim:Simulation,modelId:number){
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,30,0).setLinvel(0,0,-20));sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2,1,4),body);
 const plane:any={body,modelId,occupied:true,health:1000,assets:{collision:{bounds:{radius:6}}},
  get armed(){return [425,447,476,520].includes(modelId);},get rocketsArmed(){return modelId===425||modelId===520;},ordnancePosition:()=>modelId===425?[2.17,1,-.8]:[3.7,.98,-1.02]};
 return plane;
}
function aircraftSetup(modelId:number){
 const sim=new Simulation(),plane=aircraft(sim,modelId);sim.world.step();sim.player.health=100;
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],planes:new Set([plane])}) as any);
 // Live aircraft become controllable after the initial native gun timer has elapsed.
 weapons.tick(1);
 return {sim,plane,weapons,dispose:()=>{weapons.dispose();sim.dispose();}};
}
test('an aircraft\'s guns never run dry and a rocket press launches a rocket from each pod',()=>{
 const f=aircraftSetup(520);
 try{
  for(let i=0;i<2500;i++){expect(f.weapons.fireAircraft(f.plane)).toBe(true);f.weapons.tick(.02);}
  expect(f.weapons.fireAircraft(f.plane,true)).toBe(true);
  const rockets=f.weapons.projectiles.filter(p=>p.weapon===35);expect(rockets).toHaveLength(2);
  // FireUnguidedMissile applies the frame's travel (0.4) to each pod,
  // then FireProjectile advances one metre along the aircraft's forward axis.
  const p=f.plane.body.translation();
  for(const [i,r] of rockets.entries()){expect(r.position.x-p.x).toBeCloseTo(i===0?3.7:-3.7,5);expect(r.position.y-p.y).toBeCloseTo(-1.02,5);expect(r.position.z-p.z).toBeCloseTo(-.98-.4-1,5);}
  // GetPlaneOrdnanceRateOfFire holds the next press for 500 ms.
  expect(f.weapons.fireAircraft(f.plane,true)).toBe(false);
  for(let i=0;i<30;i++)f.weapons.tick(.02);
  expect(f.weapons.fireAircraft(f.plane,true)).toBe(true);
 }finally{f.dispose();}
});
test('a Hydra must keep the same unobscured target for over 1500 ms, including the firing frame',()=>{
 const sim=new Simulation(),plane=aircraft(sim,520);
 const makeBoat=(z:number)=>{
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,30,z));
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(2,2,2),body);
  return {body,health:500,wrecked:false,hsTargetable:true};
 };
 const boat=makeBoat(-100),other=makeBoat(-130);
 const fleet={cars:[],boats:[boat,other],planes:[plane]};
 const testWeapons=new WeaponSystem(sim,()=>undefined,()=>fleet as any);
 const aim=(dt:number)=>{testWeapons.tick(dt);testWeapons.updateAircraftLock(plane);return testWeapons.aircraftLock;};
 try{
  sim.world.step();
  expect(aim(2)).toMatchObject({target:boat.body.handle,locked:false});
  expect(aim(1.5)?.locked).toBe(false);
  expect(aim(.001)?.locked).toBe(true);
  const wall=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(6,5,1).setTranslation(0,30,-50));
  sim.world.step();
  expect(aim(.02)).toBeUndefined();
  expect(testWeapons.fireAircraft(plane,true)).toBe(true);
  expect(testWeapons.projectiles.map(p=>p.weapon)).toEqual([35,35]);
  testWeapons.projectiles.length=0;
  sim.world.removeCollider(wall,true);sim.world.step();
  expect(aim(.02)?.locked).toBe(false);
  // A vehicle excluded by the script can still block the target behind it.
  boat.hsTargetable=false;
  expect(aim(2)).toBeUndefined();
  boat.body.setTranslation({x:100,y:30,z:100},true);sim.world.step();
  expect(aim(.02)).toMatchObject({target:other.body.handle,locked:false});
  expect(aim(1.51)?.locked).toBe(true);
  testWeapons.updateAircraftLock();
  expect(testWeapons.aircraftLock).toBeUndefined();
  expect(aim(.02)?.locked).toBe(false);
  other.health=0;expect(aim(.02)).toBeUndefined();
 }finally{testWeapons.dispose();sim.dispose();}
});
test('Hydra aim starts at the first sight test and rocket input uses only a preceding red mark',()=>{
 const sim=new Simulation(),plane=aircraft(sim,520);
 const boat={body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,30,-100)),health:500};
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],planes:[plane],boats:[boat]}) as any);
 const step=(dt:number,aim=true,rocket=false)=>{
  weapons.tick(dt);weapons.updateAircraftLock(plane,aim,rocket);
  return weapons.aircraftLock;
 };
 try{
  sim.world.step();
  expect(step(1.001)).toBeUndefined();
  expect(step(.001)).toMatchObject({target:boat.body.handle,since:1002,locked:false});
  expect(step(1.5)?.locked).toBe(false);
  expect(step(.001,true,true)?.locked).toBe(false);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles.map(p=>p.weapon)).toEqual([35,35]);
  weapons.removeAllProjectiles();
  expect(step(.001)?.locked).toBe(true);
  expect(step(.001,false,true)?.locked).toBe(true);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles.map(p=>[p.weapon,p.target])).toEqual([[36,boat.body.handle]]);
  expect(step(.02,false)).toBeUndefined();
  expect(step(2,true,true)).toBeUndefined();
  expect(step(.02)?.locked).toBe(false);
 }finally{weapons.dispose();sim.dispose();}
});
test('Hydra rechecks an obstruction or a different target at launch without transferring a red lock',()=>{
 for(const obstruction of [true,false]){
  const sim=new Simulation(),plane=aircraft(sim,520);
  const boat=(z:number)=>({body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,30,z)),health:500,hsTargetable:true});
  const first=boat(-100),second=boat(-150);
  const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],planes:[plane],boats:[first,second]}) as any);
  try{
   sim.world.step();
   weapons.tick(2);weapons.updateAircraftLock(plane);
   weapons.tick(1.501);weapons.updateAircraftLock(plane);
   expect(weapons.aircraftLock).toMatchObject({target:first.body.handle,locked:true});
   if(obstruction)sim.world.createCollider(RAPIER.ColliderDesc.cuboid(6,5,1).setTranslation(0,30,-50));
   else first.hsTargetable=false;
   sim.world.step();
   expect(weapons.fireAircraft(plane,true)).toBe(true);
   expect(weapons.projectiles.map(p=>p.weapon)).toEqual([35,35]);
   if(obstruction)expect(weapons.aircraftLock).toBeUndefined();
   else{
    expect(weapons.aircraftLock).toMatchObject({target:second.body.handle,locked:false});
    weapons.tick(.02);weapons.updateAircraftLock(plane);
    expect(weapons.aircraftLock).toMatchObject({target:second.body.handle,since:3521,locked:false});
   }
  }finally{weapons.dispose();sim.dispose();}
 }
});
test('Hydra guidance alternates single pods and keeps independent firing times for each plane and firing mode',()=>{
 const sim=new Simulation(),plane=aircraft(sim,520),other=aircraft(sim,520);
 other.body.setTranslation({x:100,y:30,z:0},true);
 const boat={body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,30,-100)),health:500,wrecked:false};
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],boats:[boat],planes:[plane,other]}) as any);
 const aim=(dt:number)=>{weapons.tick(dt);weapons.updateAircraftLock(plane);};
 try{
  sim.world.step();aim(1.002);aim(1.5);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles.map(p=>p.weapon)).toEqual([35,35]);
  expect(weapons.missileBlips(30)).toEqual([]);
  expect(weapons.fireAircraft(other,true)).toBe(true);
  weapons.projectiles.length=0;aim(.02);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles).toHaveLength(1);
  const first=weapons.projectiles[0];
  expect(first).toMatchObject({target:boat.body.handle,owner:plane.body.handle,byPlayer:true,weapon:36});
  expect(first.position.x).toBeCloseTo(3.7);
  expect(first.velocity.z).toBeCloseTo(-30);
  expect(weapons.missileBlips(30)).toEqual([{x:first.position.x,z:first.position.z,dz:first.position.y-30,size:1,colour:'#fff'}]);
  weapons.removeAllProjectiles();
  expect(weapons.missileBlips(30)).toEqual([]);
  aim(1);
  expect(weapons.fireAircraft(plane,true)).toBe(false);
  aim(.02);expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles).toHaveLength(1);
  expect(weapons.projectiles[0].position.x).toBeCloseTo(-3.7);
  weapons.updateAircraftLock(other);expect(weapons.aircraftLock?.locked).not.toBe(true);
 }finally{weapons.dispose();sim.dispose();}
});
test('the Seasparrow fires its gun; only the Hunter and the Hydra launch rockets',()=>{
 const sparrow=aircraftSetup(447);
 try{expect(sparrow.weapons.fireAircraft(sparrow.plane)).toBe(true);expect(sparrow.weapons.fireAircraft(sparrow.plane,true)).toBe(false);}finally{sparrow.dispose();}
 const rustler=aircraftSetup(476);
 try{expect(rustler.weapons.fireAircraft(rustler.plane)).toBe(true);expect(rustler.weapons.fireAircraft(rustler.plane,true)).toBe(false);}finally{rustler.dispose();}
 const hunter=aircraftSetup(425);
 try{expect(hunter.weapons.fireAircraft(hunter.plane,true)).toBe(true);expect(hunter.weapons.projectiles.filter(p=>p.weapon===35)).toHaveLength(2);}finally{hunter.dispose();}
 const maverick=aircraftSetup(487);
 try{expect(maverick.weapons.fireAircraft(maverick.plane)).toBe(false);}finally{maverick.dispose();}
});

test('Hydra flares share the gun clock, use a projectile slot and expire without an explosion',()=>{
 const f=aircraftSetup(520),{weapons,plane,sim}=f;
 try{
  const hunter=aircraft(sim,425);
  weapons.tick(1.1);
  expect(weapons.fireAircraftFlare(hunter)).toBe(false);
  expect(weapons.fireAircraft(plane)).toBe(true);
  weapons.tick(2);expect(weapons.fireAircraftFlare(plane)).toBe(false);
  weapons.tick(.02);expect(weapons.fireAircraftFlare(plane)).toBe(true);
  expect(weapons.fireAircraftFlare(plane)).toBe(false);
  const flare=weapons.projectiles[0],at=plane.body.translation();
  expect(flare).toMatchObject({weapon:58,fuse:10,owner:plane.body.handle,velocity:{...plane.body.linvel()}});
  expect(flare.position.z-at.z).toBeCloseTo(2.5);
  expect(flare.position.y-at.y).toBeCloseTo(-1);
  expect(weapons.projectilesInBox({x:-10,y:-10,z:0},{x:10,y:10,z:100},true)).toBe(false);
  weapons.tick(.02);
  expect(flare.position.y).toBeLessThan(at.y-1);
  expect(weapons.projectiles).toHaveLength(1);
  weapons.tick(9.99);
  expect(weapons.projectiles).toHaveLength(0);
  expect(weapons.explosions).toBe(0);
 }finally{f.dispose();}
});

test('incoming guided fire can follow a flare temporarily without forgetting the Hydra',()=>{
 const sim=new Simulation(),plane=aircraft(sim,520);
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],boats:[],planes:[plane]}) as any);
 try{
  sim.world.step();plane.body.setLinvel({x:0,y:0,z:0},true);weapons.tick(2.1);
  const at=plane.body.translation();
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  expect(weapons.launchHeatSeeker({x:at.x,y:at.y,z:60},{x:0,y:0,z:-1},plane.body.handle)).toBe(true);
  const [flare,missile]=weapons.projectiles;
  weapons.tick(.02);
  const towardFlare=missile.velocity.y;
  expect(towardFlare).toBeLessThan(0);
  flare.position={x:0,y:at.y,z:80};
  weapons.tick(.02);
  expect(missile.target).toBe(plane.body.handle);
  expect(missile.velocity.y).toBeGreaterThan(towardFlare);
  weapons.removeAllProjectiles();expect(weapons.projectiles).toHaveLength(0);
 }finally{weapons.dispose();sim.dispose();}
});

test('explosion cleanup stops molotov reignition and aircraft rockets at their original positions',()=>{
 const f=setup(),rng=vi.spyOn(Math,'random').mockReturnValue(.5);
 try{
  const {weapons:w}=f;
  // The 0.1 m world contact sphere must touch the floor to re-ignite it after the first burst.
  const p={x:20,y:.05,z:-8},center={x:20,y:8,z:.05};
  w.debugExplosion(p,EXPLOSION.molotov);f.tick(.1);
  expect(w.fires.numFiresInRange(center,3)).toBeGreaterThan(0);
  w.fires.extinguishPoint(center,10);f.tick(.1);
  expect(w.fires.numFiresInRange(center,3)).toBeGreaterThan(0);
  w.vehicleExplosion(p,'aircraft',()=>({x:40,y:10,z:-8}));
  w.explosionSlots.removeInArea(center,5);w.fires.extinguishPoint(center,10);
  const before=w.explosions;
  rng.mockReturnValue(0);f.tick(1);
  expect(w.explosions).toBe(before);expect(w.fires.numFiresInRange(center,3)).toBe(0);
 }finally{rng.mockRestore();f.dispose();}
});

test('full explosion pools cannot start aircraft follow-ups',()=>{
 const f=setup(),rng=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  const {weapons:w}=f,p={x:10,y:5,z:-20};
  for(let i=0;i<16;i++)w.explosionSlots.add(EXPLOSION.grenade,p,0);
  w.vehicleExplosion(p,'aircraft',()=>p);
  f.tick(1);expect(w.explosionSlots.count).toBe(0);expect(w.explosions).toBe(0);
 }finally{rng.mockRestore();f.dispose();}
});

test('wreck fires sample the live vehicle position and stop when the vehicle leaves the pool',()=>{
 const f=setup(),rng=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  const {weapons:w}=f;
  let p:{x:number;y:number;z:number}|undefined={x:23,y:1,z:-25};
  w.vehicleExplosion({x:40,y:1,z:-25},'boat',()=>p);
  f.tick(.05);
  expect(w.fires.active).toHaveLength(1);
  const fire=w.fires.active[0];
  expect(fire).toMatchObject({firstGeneration:false,script:false,generations:0});
  expect(Math.hypot(fire.position.x-23,fire.position.y-25)).toBeCloseTo(1);
  expect(fire.position.z).toBeCloseTo(0);
  p=undefined;w.fires.clear();f.tick(.2);expect(w.fires.active).toHaveLength(0);
 }finally{rng.mockRestore();f.dispose();}
});

test('ground fire reaches the player by distance to the ped origin, not the feet',()=>{
 // Isolate ignition from the later fire merge roll, which can move the
 // displayed flame 30% towards a ground fire for one frame.
 const f=setup(),rng=vi.spyOn(Math,'random').mockReturnValue(.5);
 try{
  const {sim,weapons:w}=f;
  sim.player.position={x:0,y:.025,z:0};sim.player.grounded=true;
  const ignite=(x:number)=>w.fires.startFire({x,y:0,z:0},20000,0,{nowMs:0,random:()=>0});
  const before=sim.player.health;
  ignite(.75);f.tick(.1);
  expect(w.fires.fireOn('player')).toBeUndefined();expect(sim.player.health).toBe(before);
  ignite(.1);f.tick(.1);
  expect(w.fires.fireOn('player')?.position.z).toBeCloseTo(1.025,5);
  expect(sim.player.health).toBeLessThan(before);
 }finally{rng.mockRestore();f.dispose();}
});

test('starting to swim extinguishes CJ before the next 30 Hz fire update',()=>{
 const f=setup();
 try{
  const {sim,weapons:w}=f;
  const ignite=()=>w.fires.startFireOn({kind:'player',key:'player'},{x:0,y:0,z:1},7000,2,{nowMs:0,random:()=>.5},'player');
  ignite();
  f.tick(1/30);
  const before=sim.player.health;
  expect(w.fires.fireOn('player')).toBeTruthy();
  sim.player.swimming=true;
  f.tick(1/60);
  expect(sim.player.health).toBe(before);
  expect(w.fires.fireOn('player')).toBeUndefined();
 }finally{f.dispose();}
});

test('a mounted pistol fires over low cover on the sightline, with no third-person muzzle correction',()=>{
 const f=setup(),muzzle=vi.fn(()=>({x:0,y:1.1,z:0}));
 try{
  const {weapons,sim}=f;
  weapons.installNative(nativeData);weapons.inventory.select(22);weapons.aiming=true;
  weapons.muzzle=muzzle;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.8,.1).setTranslation(0,.8,-1));
  sim.world.step();
  const sight={origin:{x:0,y:1.75,z:0},direction:{x:0,y:0,z:-1}};
  expect(weapons.fire(sight)).toBe(true);
  expect(f.damage()).toBe(0);
  muzzle.mockClear();f.tick(1);weapons.firstPerson='heliCannon';
  expect(weapons.fire(sight)).toBe(true);
  expect(f.damage()).toBe(25);
  expect(muzzle).not.toHaveBeenCalled();
  f.tick(1);
  expect(weapons.fire({...sight,origin:{...sight.origin,y:1.4}})).toBe(true);
  expect(f.damage()).toBe(25);
 }finally{f.dispose();}
});

function podSetup(){
 const sim=new Simulation(),plane=aircraft(sim,520);
 plane.body.setLinvel({x:0,y:0,z:0},true);
 plane.damage=vi.fn(()=>false);
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,30,-100));
 const boat={body,health:500,wrecked:false};
 const hearing=vi.fn(),shake=vi.fn(),blast=vi.fn(),crime=vi.fn();
 const crowd={gunShot:hearing,targets:()=>[],frighten(){},damageCollider:()=>false};
 const weapons=new WeaponSystem(sim,()=>crowd,()=>({cars:[],planes:[plane],boats:[boat]}) as any);
 weapons.onPadShakeDirect=shake;weapons.onExplosion=blast;weapons.onCrime=crime;
 const step=(dt:number)=>{weapons.tick(dt);weapons.updateAircraftLock(plane);};
 const fill=()=>{
  while(weapons.projectiles.length<32)
   expect(weapons.launchHeatSeeker({x:500,y:100,z:0},{x:0,y:0,z:-1},undefined)).toBe(true);
 };
 weapons.tick(2);
 return {sim,plane,weapons,boat,hearing,shake,blast,crime,fill,step,dispose:()=>{weapons.dispose();sim.dispose();}};
}

for(const model of [425,520])test(`aircraft ${model} starts with a zero rocket clock and uses a wrapped unsigned deadline`,()=>{
 const sim=new Simulation(),plane=aircraft(sim,model),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 try{
  weapons.tick(.5);
  expect(weapons.fireAircraft(plane,true)).toBe(false);
  expect(weapons.projectiles).toHaveLength(0);
  weapons.tick(.001);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles).toHaveLength(2);
  weapons.removeAllProjectiles();
  // 0x6e7730 wraps the sum before comparison. At 2^32 − 100 the
  // 500ms deadline wraps to 400, and a pre-wrap press still exceeds it.
  const press=(ms:number)=>{(weapons as any).nowMs=ms;return weapons.fireAircraft(plane,true);};
  expect(press(2**32-100)).toBe(true);
  expect(press(2**32-99)).toBe(true);
  expect(press(2**32+401)).toBe(false);
  expect(press(2**32+402)).toBe(true);
 }finally{weapons.dispose();sim.dispose();}
});

test('a failed Hydra launch scan hides the reticle but another rocket edge can recheck the saved red target',()=>{
 const f=podSetup(),{weapons,plane,boat,step}=f;
 const press=()=>{
  weapons.tick(.02);weapons.updateAircraftLock(plane,true,true);
  return weapons.fireAircraft(plane,true);
 };
 try{
  f.sim.world.step();step(.02);step(1.501);
  expect(weapons.aircraftLock).toMatchObject({target:boat.body.handle,locked:true});
  const wall=f.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(6,5,1).setTranslation(0,30,-50));
  f.sim.world.step();
  expect(press()).toBe(true);
  expect(weapons.aircraftLock).toBeUndefined();
  expect(weapons.projectiles.map(p=>p.weapon)).toEqual([35,35]);
  // The next UseRocket frame can still read +0x24 from IsLockedOn.
  // No intervening GetTarget has reset the old target and timer.
  f.sim.world.removeCollider(wall,true);f.sim.world.step();
  expect(press()).toBe(true);
  expect(weapons.projectiles.map(p=>p.weapon)).toEqual([35,35,36]);
  expect(weapons.projectiles[2].target).toBe(boat.body.handle);
  expect(weapons.aircraftLock).toMatchObject({target:boat.body.handle,locked:true});
 }finally{f.dispose();}
});

test('both Hydra pods report a full-pool launch, then the only free slot goes to the positive-X pod',()=>{
 const f=podSetup(),{weapons,plane,hearing,shake}=f;
 try{
  f.fill();
  const ids=weapons.projectiles.map(p=>p.id);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles.map(p=>p.id)).toEqual(ids);
  expect(shake).toHaveBeenCalledExactlyOnceWith(240,160);
  expect(hearing.mock.calls).toEqual([[{x:3.7,y:28.98,z:-1.98},false],[{x:-3.7,y:28.98,z:-1.98},false]]);
  expect(f.crime.mock.calls).toEqual([[CRIME.fireWeapon,'player'],[CRIME.fireWeapon,'player']]);
  weapons.projectiles.splice(12,1);
  weapons.tick(.5);
  expect(weapons.fireAircraft(plane,true)).toBe(false);
  expect(hearing).toHaveBeenCalledTimes(2);
  weapons.tick(.001);
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(hearing).toHaveBeenCalledTimes(4);
  expect(weapons.projectiles).toHaveLength(32);
  expect(weapons.projectiles[12]).toMatchObject({slot:12,kind:'rocket',position:{x:3.7,y:28.98,z:-1.98}});
  expect(weapons.projectiles[13].id).toBe(ids[13]);
 }finally{f.dispose();}
});

test('the right pod bursts one metre forward against cover even at capacity, leaving the left pod free to fire',()=>{
 for(const full of [false,true]){
  const f=podSetup(),{weapons,plane,hearing,blast}=f;
  try{
   f.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.25,.125).setTranslation(3.7,28.98,-1.5));
   f.sim.world.step();
   if(full)f.fill();
   const p=plane.body.translation();
   expect(weapons.fireAircraft(plane,true)).toBe(true);
   expect(blast).toHaveBeenCalledExactlyOnceWith({x:p.x+3.7,y:p.y-1.02,z:p.z-1.98},expect.anything(),true);
   expect(hearing).toHaveBeenCalledTimes(2);
   expect(weapons.projectiles).toHaveLength(full?32:1);
   if(!full)expect(weapons.projectiles[0]).toMatchObject({weapon:35,slot:0,position:{x:p.x-3.7,y:p.y-1.02,z:p.z-1.98}});
  }finally{f.dispose();}
 }
});

test('guided Hydra launch at capacity still alternates pods and spends its full one-second timer',()=>{
 const f=podSetup(),{weapons,plane,step,hearing,shake,boat}=f;
 try{
  step(.02);step(1.501);
  expect(weapons.aircraftLock).toMatchObject({locked:true,target:boat.body.handle});
  f.fill();
  expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(shake).toHaveBeenCalledExactlyOnceWith(240,160);
  expect(weapons.projectiles).toHaveLength(32);
  weapons.removeAllProjectiles();
  step(1);expect(weapons.fireAircraft(plane,true)).toBe(false);
  step(.001);expect(weapons.fireAircraft(plane,true)).toBe(true);
  expect(weapons.projectiles).toHaveLength(1);
  // 0x6e75bc calls AddProjectile directly, without the one-metre shift or hearing event.
  expect(weapons.projectiles[0]).toMatchObject({kind:'guided',target:boat.body.handle,position:{x:-3.7,y:28.98,z:-.98}});
  expect(hearing).not.toHaveBeenCalled();
  expect(f.crime).not.toHaveBeenCalled();
 }finally{f.dispose();}
});

test('passenger bullets leave the hand, alert from the vehicle face and hit on the crosshair',()=>{
 const hear=vi.fn(),trace=vi.fn(),f=setup(hear);
 try{
  const w=f.weapons;w.installNative(nativeData);w.inventory.select(31);
  w.onTrace=trace;w.attackButtonCounter=25;
  const body=f.sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  f.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1.8,3),body);
  const car={playerPassengerSeat:1,assets:{},car:{body},nativeBody:{boundsMin:{x:-1,y:-2,z:0},boundsMax:{x:1,y:2,z:2}}} as any;
  const row=w.inventory.info()!,[x,y,z]=row.fireOffset;
  // A muzzle one unit right of the crosshair would miss the narrow
  // capsule if the shot followed the hand or the car's side.
  w.passengerFirePose=()=>({face:'front',matrix:new Matrix4().makeTranslation(1-x,1.3-y,-z)});
  f.sim.world.step();
  expect(w.firePassengerDriveby(car,camera)).toBe(true);
  expect(f.damage()).toBe(row.damage);
  expect(w.attackButtonCounter).toBe(0);
  expect(trace).toHaveBeenCalledTimes(1);
  const [muzzle,impact,source]=trace.mock.calls[0];
  expect(source).toBe('player');
  expect([muzzle.x,muzzle.y,muzzle.z]).toEqual([1,1.3,0]);
  expect(impact.x).toBeCloseTo(0);expect(impact.z).toBeCloseTo(-9.6);
  expect(hear).toHaveBeenCalledTimes(1);
  const [origin,silent,,end]=hear.mock.calls[0];
  expect(silent).toBe(false);
  expect(origin.x).toBeCloseTo(1-2.2/20);expect(origin.z).toBeCloseTo(-2.2);
  expect(end.x).toBeCloseTo(0);expect(end.z).toBeCloseTo(-2.2-3*row.weaponRange);
 }finally{f.dispose();}
});

test('the passenger action marker respects reload and the current weapon, health and occupied seat',()=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);
  const body=f.sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const car={car:{body},assets:{},playerPassengerSeat:1} as any;
  const shoot=()=>w.firePassengerDriveby(car,camera);
  for(const id of [0,16,35,37,43]){w.inventory.select(id);expect(shoot()).toBe(false);}
  w.inventory.select(22);
  w.inventory.ammo.set(22,{clip:1,reserve:3});
  f.sim.player.health=.5;expect(shoot()).toBe(false);f.sim.player.health=100;
  car.playerPassengerSeat=-1;expect(shoot()).toBe(false);
  car.playerPassengerSeat=1;car.wrecked=true;expect(shoot()).toBe(false);
  car.wrecked=false;car.disposed=true;expect(shoot()).toBe(false);
  car.disposed=false;w.inventory.cooldown=2;
  expect(w.inventory.shots).toBe(0);
  expect(shoot()).toBe(true);
  expect(w.inventory.reloading).toBeGreaterThan(0);
  expect(shoot()).toBe(false);
  expect(w.inventory.shots).toBe(1);
  f.tick(w.inventory.reloading+.02);
  expect(shoot()).toBe(true);
  expect(w.inventory.ammo.get(22)).toEqual({clip:2,reserve:0});
 }finally{f.dispose();}
});

test('bullet damage uses a mission ped’s entity origin while ordinary targeting keeps the capsule centre',()=>{
 const position={x:5,y:2,z:-8},centre={...position,y:2.3};
 const ped={id:3,health:60,down:1,pedType:'CIVMALE',mission:true,neverTargeted:true,actor:{player:{position}},body:{translation:()=>centre},collider:{handle:17}};
 const crowd:WorldPedestrians=Object.assign(Object.create(WorldPedestrians.prototype),{people:[ped]});
 expect(crowd.targets(true,'origin')[0].position).toEqual({...position,y:3});
 expect(crowd.targets(true)[0].position).toEqual(centre);
 expect(crowd.targets(true,'gas')).toEqual([]);
 expect(crowd.targets()).toEqual([]);
 expect(position.y).toBe(2);
});

test.each([
 [.799,true],[.8,false],[.801,false],
] as const)('passenger point-blank damage measures from the hand offset at x=%f', (offset,close)=>{
 const f=setup(),w=f.weapons;
 try{
  w.installNative(nativeData);w.inventory.select(28);
  const body=f.sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const car={playerPassengerSeat:1,assets:{},car:{body},nativeBody:{boundsMin:{x:-1,y:-1,z:-1},boundsMax:{x:1,y:1,z:1}}} as any;
  // Move the victim to the origin in depth so the 0.6 m gap rounds
  // directly to float32. A 0.8 m lateral muzzle offset gives exactly 1 m.
  f.target.parent()!.setTranslation({x:0,y:1,z:0},true);f.sim.world.step();
  const row=w.inventory.info()!,[x,y,z]=row.fireOffset;
  w.passengerFirePose=()=>({face:'right',matrix:new Matrix4().makeTranslation(offset-x,1-y,.6-z)});
  expect(w.firePassengerDriveby(car,camera)).toBe(true);
  expect(f.damage()).toBe(close?150:row.damage);
 }finally{f.dispose();}
});

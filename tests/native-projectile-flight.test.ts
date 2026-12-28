import {beforeAll,expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {stepRocketVelocity} from '../src/weapons/nativeProjectile';
import {readWeaponData} from '../src/weapons/weaponData';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});
const origin={x:0,y:100,z:0},forward={x:0,y:0,z:-1};
function setup(){
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setTranslation(0,101,-2.5));
 const plane={modelId:520,occupied:true,health:1000,body} as WorldPlane;
 sim.world.step();
 weapons.tick(2.1);
 return {sim,weapons,plane,dispose(){weapons.dispose();sim.dispose();}};
}

function fireRocket(weapons:WeaponSystem){
 weapons.sim.player.position={...origin};
 weapons.inventory.give(35,3);
 weapons.inventory.select(35);
 expect(weapons.fire({origin,direction:forward})).toBe(true);
 expect(weapons.projectiles[0].kind).toBe('rocket');
}

test('rockets and flares share 32 slots and fill the first holes in order',()=>{
 // AddProjectile scans 0x38-byte slots at 0x6f78a8–78f4. Update visits
 // those same slots in ascending order at 0x6f8198–81b4.
 const f=setup(),{weapons,plane}=f;
 try{
  for(let x=0;x<32;x++)expect(weapons.launchHeatSeeker({...origin,x},forward,undefined)).toBe(true);
  expect(weapons.launchHeatSeeker(origin,forward,undefined)).toBe(false);
  expect(weapons.fireAircraftFlare(plane)).toBe(false);
  const last=weapons.projectiles[31];
  expect(weapons.projectilesInBox({x:6.5,y:-1,z:99},{x:8.5,y:1,z:101},true)).toBe(true);
  expect(weapons.projectiles).toHaveLength(30);
  // The failed launch still spent the Hydra's shared gun cooldown.
  expect(weapons.fireAircraftFlare(plane)).toBe(false);
  weapons.tick(2);
  expect(weapons.fireAircraftFlare(plane)).toBe(false);
  weapons.tick(.001);
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  expect(weapons.launchHeatSeeker({...origin,x:42},forward,undefined)).toBe(true);
  expect(weapons.projectiles[7]).toMatchObject({weapon:58,slot:7});
  expect(weapons.projectiles[8]).toMatchObject({position:{x:42},slot:8});
  expect(weapons.projectiles[31]).toBe(last);
  expect(weapons.projectiles.map(p=>p.slot)).toEqual(Array.from({length:32},(_,i)=>i));
 }finally{f.dispose();}
});

// Android 2.11.311 CProjectileInfo::Update (0x6f8508–8524) skips removal
// at equality. A later update removes before steering or advancing again.
for(const kind of ['rocket','guided','flare'] as const)test(`${kind} survives its deadline and expires one millisecond later`,()=>{
 const f=setup(),{weapons,sim,plane}=f,blast=vi.fn();
 try{
  weapons.onExplosion=blast;
  if(kind==='flare')expect(weapons.fireAircraftFlare(plane)).toBe(true);
  else if(kind==='rocket')fireRocket(weapons);
  else expect(weapons.launchHeatSeeker(origin,forward,sim.playerBody.handle)).toBe(true);
  const deadline=kind==='rocket'?3:10;
  expect(weapons.projectiles[0].fuse).toBe(deadline);
  weapons.tick(deadline);
  expect(weapons.projectiles).toHaveLength(1);
  expect(blast).not.toHaveBeenCalled();
  const at={...weapons.projectiles[0].position};
  weapons.tick(.001);
  expect(weapons.projectiles).toHaveLength(0);
  if(kind==='flare')expect(blast).not.toHaveBeenCalled();
  else expect(blast.mock.calls[0][0]).toEqual(at);
 }finally{f.dispose();}
});

// RemoveProjectile (0x6f7e94–7ea0, 0x6f7f44–7fe0) checks the projectile
// type and whether its creator is FindPlayerPed(-1), distinct from kill credit.
for(const source of ['SAM','Hydra','shoulder','unguided'] as const)test(`${source} blast has the native force and projectile coordinates`,()=>{
 const f=setup(),{weapons,sim,plane}=f,blast=vi.fn();
 try{
  weapons.onExplosion=blast;
  if(source==='unguided')fireRocket(weapons);
  else expect(weapons.launchHeatSeeker(origin,forward,sim.playerBody.handle)).toBe(true);
  const p=weapons.projectiles[0];
  const at={...p.position};
  if(source==='Hydra'||source==='shoulder'){
   p.byPlayer=true;
   p.owner=source==='Hydra'?plane.body.handle:undefined;
  }
  const weak=source==='SAM'||source==='Hydra';
  p.stuck=true;
  weapons.tick(p.fuse+.02);
  expect(blast).toHaveBeenCalledWith(at,expect.objectContaining({
   force:weak?200:300,damagePercentage:weak?.2:1
  }),p.byPlayer);
 }finally{f.dispose();}
});

test('a SAM launches along forward plus up and losing the target gives no extra thrust',()=>{
 const f=setup(),{weapons,sim}=f;
 try{
  const direction={x:0,y:1,z:-1};
  // ProcessSamSiteBehaviour 0x53ae8c–aedc passes the sum straight to
  // AddProjectile. Its matrix multiplication at 0x6f7770 keeps both axes.
  expect(weapons.launchHeatSeeker(origin,direction,sim.playerBody.handle)).toBe(true);
  const missile=weapons.projectiles[0];
  expect(missile).toMatchObject({kind:'guided',forward:direction,velocity:{x:0,y:10,z:-10},fuse:10});
  // A cleaned entity reference jumps directly to the collision test at 0x6f85b0.
  missile.target=undefined;
  weapons.tick(.02);
  expect(missile.kind).toBe('guided');
  expect(missile.velocity.y).toBeCloseTo(10*.99999,6);
  expect(missile.velocity.z).toBeCloseTo(-10*.99999,6);
  expect(weapons.launchHeatSeeker(origin,direction,undefined)).toBe(true);
  expect(weapons.projectiles[1]).toMatchObject({kind:'guided',velocity:{x:0,y:10,z:-10},fuse:10});
 }finally{f.dispose();}
});

// RegisterReference (0x6f7b18–28) keeps the target through a wreck.
// Update (0x6f85ac–b0) only branches to unguided motion for a null reference.
for(const pool of ['cars','boats','bikes','planes','trains'] as const)
 test(`a launched missile follows a retained target in ${pool} until disposal`,()=>{
  const sim=new Simulation();
  const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(15,100,-80));
  const target={body,car:{body},health:500,hsTargetable:true,wrecked:false,disposed:false};
  const fleet={cars:[],boats:[],[pool]:[target]};
  const weapons=new WeaponSystem(sim,()=>undefined,()=>fleet as any);
  try{
   expect(weapons.launchHeatSeeker(origin,forward,body.handle)).toBe(true);
   const missile=weapons.projectiles[0];
   const expectTurn=()=>{
    const before=missile.velocity.x;
    weapons.tick(.02);
    expect(missile.target).toBe(body.handle);
    expect(missile.velocity.x).toBeGreaterThan(before);
   };
   expectTurn();
   target.hsTargetable=false;
   expectTurn();
   target.health=0;
   expectTurn();
   target.wrecked=true;
   expectTurn();
   sim.vehicleInArea=()=>false;
   const outside=missile.velocity.x;
   weapons.tick(.02);
   expect(missile.target).toBe(body.handle);
   expect(missile.velocity.x).toBeCloseTo(outside*.99999,7);
   sim.vehicleInArea=()=>true;
   expectTurn();
   target.disposed=true;
   const before=missile.velocity.x;
   weapons.tick(.02);
   expect(missile.velocity.x).toBeCloseTo(before*.99999,7);
   sim.world.removeRigidBody(body);
   weapons.tick(.02);
   expect(missile.target).toBeUndefined();
  }finally{weapons.dispose();sim.dispose();}
 });

test('an incoming missile coasts past a replacement in the removed target’s Rapier slot',()=>{
 const sim=new Simulation();
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(15,100,-80));
 const boats=[{body,health:500}];
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],boats}) as any);
 try{
  expect(weapons.launchHeatSeeker(origin,forward,body.handle)).toBe(true);
  const missile=weapons.projectiles[0];
  sim.world.removeRigidBody(body);
  const replacement=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(-15,100,-80));
  // Rapier reuses the index and advances the generation. Its JS lookup
  // by the expired handle already returns the new occupant.
  expect(sim.world.getRigidBody(body.handle)).toBe(replacement);
  expect(replacement.handle).not.toBe(body.handle);
  expect(body.isValid()).toBe(false);
  // Leave the old record in the host collection until after this tick.
  boats.push({body:replacement,health:500});
  weapons.tick(.02);
  expect(missile.target).toBeUndefined();
  expect(missile.velocity.x).toBe(0);
  expect(missile.velocity.z).toBeCloseTo(-10*.99999,6);
  boats.shift();
  weapons.tick(.02);
  expect(missile.velocity.x).toBe(0);
 }finally{weapons.dispose();sim.dispose();}
});

test('a shoulder launcher fires an ordinary rocket if the launch facing picks a different target',()=>{
 const sim=new Simulation();
 const boat=(x:number,z:number)=>({body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,101,z)),health:500,wrecked:false});
 const marked=boat(20,0),other=boat(0,20);
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:[],boats:[marked,other]}) as any);
 try{
  sim.player.position={...origin};
  weapons.installNative(readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat'))));
  weapons.inventory.give(36,3);
  weapons.firstPerson='rocketHs';
  const camera={origin:{x:0,y:101,z:0},direction:{x:1,y:0,z:0}};
  for(let i=0;i<180;i++)weapons.tick(1/60,camera);
  expect(weapons.snapshot().heatSeek).toEqual({target:marked.body.handle,locked:true});
  // 0x6fc904–96c requires the new pick to equal the stored lock.
  expect(weapons.fire(camera,0)).toBe(true);
  expect(weapons.projectiles[0]).toMatchObject({kind:'rocket',fuse:3});
  expect(weapons.projectiles[0].target).toBeUndefined();
 }finally{weapons.dispose();sim.dispose();}
});

test('a flare inherits the Hydra velocity, then applies gravity before its own air resistance',()=>{
 const f=setup(),{weapons,plane}=f;
 try{
  // AddProjectile 0x6f742c–7430, 0x6f7ad0–7ad4 copies linear velocity.
  const velocity={x:8,y:4,z:-20};
  plane.body.setLinvel(velocity,true);
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  const flare=weapons.projectiles[0];
  expect(flare.velocity).toMatchObject(velocity);
  plane.body.setLinvel({x:0,y:0,z:0},true);
  // 0x6f7a40–7a48 sets resistance to 0.9. ProcessControl applies gravity
  // first at 0x4a2b4c, then ApplyAirResistance scales by powf(0.9, step).
  weapons.tick(.04);
  const drag=.9**2;
  expect(flare.velocity.x).toBeCloseTo(8*drag,5);
  expect(flare.velocity.y).toBeCloseTo((4-20*.04)*drag,5);
  expect(flare.velocity.z).toBeCloseTo(-20*drag,5);
  expect(flare.position.z).toBeCloseTo(-20*drag*.04,5);
 }finally{f.dispose();}
});

test('a flare resumes falling after its blocker moves away',()=>{
 const f=setup(),{weapons,sim,plane}=f;
 try{
  const blocker=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,99.9,0));
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,.05,1),blocker);
  sim.world.step();
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  const flare=weapons.projectiles[0];
  weapons.tick(.1);
  // 0x6f8754–8788 rewinds to the previous position and clears velocity.
  expect(flare.position).toMatchObject(origin);
  expect(flare.velocity).toEqual({x:0,y:0,z:0});
  blocker.setNextKinematicTranslation({x:10,y:99.9,z:0});
  sim.world.step();
  weapons.tick(.1);
  expect(flare.velocity.y).toBeLessThan(0);
  expect(flare.position.y).toBeLessThan(origin.y);
  expect(weapons.explosions).toBe(0);
 }finally{f.dispose();}
});

test('a turning missile compares the flare against its matrix forward for this frame',()=>{
 const f=setup(),{weapons,sim,plane}=f;
 try{
  sim.playerBody.setTranslation({x:.5,y:100.75,z:-50},true);
  expect(weapons.launchHeatSeeker(origin,forward,sim.playerBody.handle)).toBe(true);
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  const [missile,flare]=weapons.projectiles;
  // Along the matrix forward the lower flare has a higher rating. Along
  // the new velocity the higher player does (0x6f85f8–864c, 0x6f8cb8–8cd8).
  flare.position={x:2.5,y:99.25,z:-50};
  missile.velocity={x:.5,y:0,z:-10};
  weapons.tick(.02);
  expect(missile.velocity.y).toBeLessThan(0);
  expect(missile.target).toBe(sim.playerBody.handle);
 }finally{f.dispose();}
});

// 0x6f8660–86d8 scans slots in ascending order and replaces on equal
// flare rating. 0x6f8968–74 keeps the original target on an exact tie.
for(const tied of [false,true])test(`the higher slot wins equal flare ratings unless the original target ties (tie=${tied})`,()=>{
 const f=setup(),{weapons,sim,plane}=f;
 try{
  sim.playerBody.setTranslation({x:tied?-4:0,y:100,z:-80},true);
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  weapons.tick(2.1);
  expect(weapons.fireAircraftFlare(plane)).toBe(true);
  weapons.projectiles[0].position={x:-4,y:100,z:-80};
  weapons.projectiles[1].position={x:4,y:100,z:-80};
  expect(weapons.launchHeatSeeker(origin,forward,sim.playerBody.handle)).toBe(true);
  const missile=weapons.projectiles[2];
  weapons.tick(.02);
  expect(Math.sign(missile.velocity.x)).toBe(tied?-1:1);
  expect(missile.target).toBe(sim.playerBody.handle);
 }finally{f.dispose();}
});

test('a target directly behind a missile gives the native positive X steering fallback',()=>{
 // The projection removes the whole desired vector, then CVector::Normalise
 // (0x52faf4–52fb30, called at 0x6f8b88) normalises zero to (1,0,0).
 const missile={position:origin,velocity:{x:0,y:0,z:-10}};
 stepRocketVelocity(missile,'guided',.02,{position:{...origin,z:100},velocity:{x:0,y:0,z:0},plane:false},false);
 expect(missile.velocity.x).toBeCloseTo(.009*50*.99999,6);
 expect(missile.velocity.z).toBeCloseTo(-10*.99999,6);
});

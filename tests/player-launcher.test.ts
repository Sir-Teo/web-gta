import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {PED_SOLVER_GROUPS} from '../src/simulation/solverGroups';
import {CRIME} from '../src/simulation/nativeWanted';
import {readWeaponData} from '../src/weapons/weaponData';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const origin={x:2,y:100,z:0},front={x:0,y:0,z:-1};
const camera={origin:{x:0,y:101,z:0},direction:front};
let sim:Simulation,w:WeaponSystem;
beforeAll(async()=>{await RAPIER.init();});
afterEach(()=>{w.dispose();sim.dispose();});
function setup(id:number){
 sim=new Simulation();
 sim.player.position={x:0,y:99,z:0};
 const gunShot=vi.fn(),blast=vi.fn(),crime=vi.fn(),hand=vi.fn(()=>({...origin}));
 w=new WeaponSystem(sim,()=>({gunShot,targets:()=>[],frighten:()=>{},damageCollider:()=>false}),()=>undefined);
 w.installNative(data);
 w.inventory.give(id,3);w.inventory.select(id);
 w.onCrime=crime;w.onExplosion=blast;w.handFireOffset=hand;
 w.firstPerson=id===35?'rocket':'rocketHs';w.aiming=true;
 const press=()=>w.fire(camera,0,undefined,'trigger');
 const step=(count:number,view=camera)=>{for(let i=0;i<count;i++)w.tick(1/60,view);};
 return {gunShot,blast,crime,hand,press,step};
}
const wall=(z:number)=>RAPIER.ColliderDesc.cuboid(.125,.125,.125).setTranslation(origin.x,origin.y,z);
for(const id of [35,36]){
 test('launcher '+id+' checks the muzzle at the marker and bursts at the shifted endpoint',()=>{
  const {gunShot,blast,crime,hand,press,step}=setup(id);
  expect(press()).toBe(true);
  step(24);
  expect(w.inventory.shots).toBe(0);
  expect(hand).not.toHaveBeenCalled();
  // Enter the path after pressing. The face at exactly one metre counts.
  sim.world.createCollider(wall(-1.125));sim.world.step();
  step(1);
  expect(hand).toHaveBeenCalledExactlyOnceWith(w.inventory.info()!.fireOffset);
  expect(w.inventory.shots).toBe(1);
  expect(w.inventory.reloading).toBe(1);
  expect(w.projectiles).toHaveLength(0);
  const endpoint={...origin,z:-1};
  expect(blast).toHaveBeenCalledExactlyOnceWith(endpoint,expect.anything(),true);
  expect(gunShot).toHaveBeenCalledExactlyOnceWith(endpoint,false);
  expect(crime).toHaveBeenCalledWith(CRIME.explosion,'player');
 });
 test('launcher '+id+' skips pedestrians, sensors and faces past one metre, using current camera front',()=>{
  const {gunShot,blast,press,step}=setup(id);
  sim.world.createCollider(wall(-.25).setSolverGroups(PED_SOLVER_GROUPS));
  sim.world.createCollider(wall(-.55).setSensor(true));
  sim.world.createCollider(wall(-1.127));sim.world.step();
  step(30);
  expect(w.fire({...camera,direction:{x:1,y:0,z:0}},0,undefined,'trigger')).toBe(true);
  step(2);
  expect(w.inventory.shots).toBe(0);
  step(1);
  expect(blast).not.toHaveBeenCalled();
  expect(w.projectiles).toHaveLength(1);
  expect(w.projectiles[0]).toMatchObject({weapon:id,position:{...origin,z:-1},forward:front,byPlayer:true});
  expect(gunShot).toHaveBeenCalledExactlyOnceWith({...origin,z:-1},false);
  expect(press()).toBe(false);
 });
 test('launcher '+id+' spends a round and reports the shot even with all 32 slots occupied',()=>{
  const {gunShot,blast,press,step}=setup(id);
  step(30);
  for(let x=0;x<32;x++)expect(w.launchHeatSeeker({x,y:200,z:0},front,undefined)).toBe(true);
  const slots=w.projectiles.map(p=>p.id);
  expect(press()).toBe(true);step(3);
  expect(w.inventory.shots).toBe(1);
  expect(w.inventory.ammo.get(id)).toEqual({clip:0,reserve:2});
  expect(w.firingWeapon).toBe(true);
  expect(w.projectiles.map(p=>p.id)).toEqual(slots);
  expect(blast).not.toHaveBeenCalled();
  expect(gunShot).toHaveBeenCalledExactlyOnceWith({...origin,z:-1},false);
 });
}

test('a moving object breaks a live lock through glass while the target body and pedestrians do not',()=>{
 sim=new Simulation();
 sim.player.position={x:0,y:99,z:0};
 const boat={body:sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,100,-20)),health:500,wrecked:false};
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,2),boat.body);
 const screen=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.1).setTranslation(0,100,-4));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.1).setTranslation(0,100,-6).setSolverGroups(PED_SOLVER_GROUPS));
 const cover=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(3,100,-10));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.1,.1),cover);sim.world.step();
 w=new WeaponSystem(sim,()=>undefined,()=>({cars:[],boats:[boat]}) as any);
 w.installNative(data);w.inventory.give(36,3);w.inventory.select(36);
 w.firstPerson='rocketHs';w.aiming=true;
 w.fx={ready:true,isSeeThrough:hit=>hit.collider===screen,explosion:vi.fn(),gunshot:vi.fn(),bulletHit:vi.fn(),areaEffect:vi.fn()};
 const advance=(n:number)=>{for(let i=0;i<n;i++)w.tick(1/60,camera);};
 advance(180);
 expect(w.snapshot().heatSeek).toEqual({target:boat.body.handle,locked:true});
 // The camera clears this low object. The player's root-to-target line hits it.
 cover.setNextKinematicTranslation({x:0,y:100,z:-10});sim.world.step();advance(1);
 expect(w.snapshot().heatSeek).toEqual({target:null,locked:false});
 cover.setNextKinematicTranslation({x:3,y:100,z:-10});sim.world.step();advance(1);
 expect(w.snapshot().heatSeek).toEqual({target:boat.body.handle,locked:false});
 advance(91);
 expect(w.snapshot().heatSeek.locked).toBe(true);
 // A new obstruction during the 3-tick windup turns the launch into a plain rocket.
 sim.player.heading=Math.PI;
 expect(w.fire(camera,Math.PI,undefined,'trigger')).toBe(true);
 cover.setNextKinematicTranslation({x:0,y:100,z:-10});sim.world.step();advance(3);
 expect(w.projectiles[0]).toMatchObject({weapon:36,kind:'rocket',fuse:3});
 expect(w.projectiles[0].target).toBeUndefined();
});

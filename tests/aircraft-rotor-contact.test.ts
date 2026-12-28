import RAPIER from '@dimforge/rapier3d-compat';
import {Mesh,Quaternion,Vector3,type Material} from 'three';
import {expect,test} from 'vitest';
import {updateAttachedMotion} from '../src/simulation/nativeFrozenVehicle';
import {rotorContacts,type RotorContact} from '../src/simulation/nativeRotorContacts';
import {AircraftImpactFrame} from '../src/simulation/AircraftImpactFrame';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {aircraft} from './worldPlaneFixture';

test.each(['pilot','passenger'])('boarding as %s syncs the pose without spending a physics tick',async seat=>{
 const plane=await aircraft(476),sim=plane['sim'];
 plane.grounded=false;plane.body.setLinvel({x:0,y:-2,z:0},true);
 plane.bombTimerMs=13;plane.bombDetonatedByPlayer=true;
 if(seat==='pilot')plane.finishEnter();
 else plane.setPlayerInAsPassenger(1);
 expect(plane.bombTimerMs).toBe(13);
 expect(sim.player.position).toMatchObject({x:40,y:25,z:11});
 expect(sim.playerBody.translation().y).toBeCloseTo(25.9);
 expect(plane.wrecked).toBe(false);
 expect(plane.afterStep()).toBe(seat==='pilot');
 expect(plane.bombTimerMs).toBe(0);
 expect(plane.crashing).toBe(seat==='passenger');
 expect(plane.wrecked).toBe(seat==='pilot');
 expect(plane.explosionByPlayer).toBe(true);
 expect(plane.afterStep()).toBe(false);
});

function stepWithHullContacts(plane:WorldPlane){
 const frame=new AircraftImpactFrame(),world=plane['sim'].world;
 const fleet={planes:new Set([plane]),cars:new Set<never>(),bikes:new Set<never>(),boats:new Set<never>(),trains:new Set<never>()};
 let tick=0;
 return ()=>{
  plane.beforeStep(1/60,idle,undefined,tick++%2===0);
  frame.capture(fleet);
  world.step();frame.collect();
  return plane.afterStep();
 };
}

test.each([false,true])('a Rustler nose against scenery uses one deferred hull record, proofed %s',async proof=>{
 const plane=await aircraft(476),world=plane['sim'].world;
 plane.occupied=true;plane.proofs={collision:proof,bullet:false,fire:false,explosion:false,melee:false};
 const p=plane.body.translation(),step=stepWithHullContacts(plane);
 // The forward COL sphere reaches 4.225 m ahead. Strike the wall at
 // less than the old 12 m/s velocity-change threshold.
 const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(8,8,1).setTranslation(p.x,p.y,p.z-5.205));
 plane.body.setLinvel({x:0,y:0,z:-8},true);
 expect(step()).toBe(false);
 expect(plane.health).toBe(1000);
 const record=plane.rotorDamageRecord!;
 expect(record.other).toBe(wall);
 expect(record.intensity).toBeGreaterThan(100);
 expect(record.normal.z).toBeCloseTo(1);
 step();expect(plane.health).toBe(1000);
 step();
 expect(plane.health).toBeCloseTo(proof?1000:1000-record.intensity*.15,3);
});

test('a second direct water impact finishes a fixed-wing crash at zero health',async()=>{
 const plane=await aircraft(476);
 expect(plane.damage(1000)).toBe(false);
 plane.body.setLinvel({x:0,y:-55,z:0},true);
 plane.waterLevel=()=>26;
 plane['floatOnWater'](1/60);
 expect(plane.inWater).toBe(true);
 expect(plane.afterStep()).toBe(true);
 expect(plane.wrecked).toBe(true);
 expect(plane.afterStep()).toBe(false);
});

test('a gear-up Dodo settles on its belly, stops taking damage and wakes when moved',async()=>{
 const plane=await aircraft(593),world=plane['sim'].world,p=plane.body.translation();
 plane.setGear(true);
 const step=stepWithHullContacts(plane);
 world.createCollider(RAPIER.ColliderDesc.cuboid(30,1,30).setTranslation(p.x,p.y+plane.collisionBounds.min[2]-1,p.z));
 world.step();
 for(let i=0;i<180;i++)step();
 const settled=plane.health;
 expect(plane.body.isSleeping()).toBe(true);
 for(let i=0;i<180;i++)step();
 expect(plane.health).toBe(settled);
 plane.body.setTranslation({...p,y:p.y+5},true);
 for(let i=0;i<12;i++)step();
 expect(plane.body.isSleeping()).toBe(false);
 expect(plane.body.linvel().y).toBeLessThan(-1);
});

test('the player Maverick uses the strict blade threshold before enough rotor speed for flight',async()=>{
 const h=await aircraft(487);
 h.occupied=true;
 // 0x6c8cec loads 0x3c75c290. Its low bit differs from the nearest float to .015.
 h.rotorSpeed=new Float32Array(new Uint32Array([0x3c75c290]).buffer)[0];
 expect(h.activeRotorDisk()).toBeUndefined();
 h.rotorSpeed=new Float32Array(new Uint32Array([0x3c75c291]).buffer)[0];
 const disk=h.activeRotorDisk()!;
 expect(disk.radius).toBeCloseTo(5.717542,5);
 expect(disk.center).toMatchObject({x:40,z:11});
 expect(disk.center.y).toBeCloseTo(27.54979,5);
 expect(disk.normal).toMatchObject({x:0,y:1,z:0});
});

test.each([[487,15,150],[465,6,50]])('model %i starts contact and flight on the APK control frames',async(id,contact,flight)=>{
 const h=await aircraft(id);
 h.frozen=true;h.occupied=true;h.rotorSpeed=0;
 const idle={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
 // Spawn on the second physics tick of a game frame. The global frame signal
 // must take precedence over elapsed time since this particular aircraft spawned.
 for(let frame=1;frame<=flight;frame++){
  h.beforeStep(1/60,idle,undefined,true);
  expect(!!h.activeRotorDisk()).toBe(frame>=contact);
  expect(h.rotorSpeed>Math.fround(.15)).toBe(frame>=flight);
  const speed=h.rotorSpeed;
  h.beforeStep(1/60,idle,undefined,false);
  expect(h.rotorSpeed).toBe(speed);
 }
});

test('standalone physics ticks do not count the same spin-up frame twice',async()=>{
 const h=await aircraft(487);
 h.frozen=true;h.occupied=true;h.rotorSpeed=0;
 const idle={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
 for(let tick=1;tick<=30;tick++){
  h.beforeStep(1/60,idle);
  expect(!!h.activeRotorDisk()).toBe(tick===30);
 }
});

test('attachment holds a controlled helicopter in place while its blades accelerate even across a freeze',async()=>{
 const h=await aircraft(501),world=h['sim'].world;
 h.remoteControlled=true;h.rotorSpeed=0;
 const carrier=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 h.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased,true);
 updateAttachedMotion(h.body,carrier);
 const at=h.body.translation(),input={throttle:1,pitch:1,roll:0,rudder:0,brake:false};
 for(let frame=1;frame<=6;frame++){
  h.frozen=frame===3||frame===4;
  h.beforeStep(1/30,input);
  world.step();
  expect(h.body.bodyType()).toBe(RAPIER.RigidBodyType.KinematicPositionBased);
  expect(h.body.translation()).toEqual(at);
  expect(h.rotorSpeed).toBeCloseTo(frame*.003,7);
  expect(!!h.activeRotorDisk()).toBe(frame===6);
 }
});

test('a tilted POLMAV uses the new physics pose before the next rendered frame',async()=>{
 const h=await aircraft(497);
 h.occupied=true;
 h.body.setTranslation({x:-10,y:40,z:27},true);
 h.body.setRotation(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2),true);
 const disk=h.activeRotorDisk()!;
 expect(disk.center.x).toBeCloseTo(-12.54979,5);
 expect(disk.center.y).toBeCloseTo(40,5);
 expect(disk.center.z).toBeCloseTo(27,5);
 expect(disk.normal.x).toBeCloseTo(-1,5);
 expect(disk.normal.y).toBeCloseTo(0,5);
 expect(disk.normal.z).toBeCloseTo(0,5);
 expect(disk.radius).toBeCloseTo(5.717542,5);
});

test('pursuit, passenger and abandoned rotors do not strike pedestrians',async()=>{
 const h=await aircraft(497);
 h.policeHeli=true;h.setResponseHeliMission(40,()=>[0,0,0]);
 expect(h.activeRotorDisk()).toBeUndefined();
 h.setPlayerInAsPassenger(1);
 expect(h.activeRotorDisk()).toBeUndefined();
 h.exitAir();
 h.finishEnter();
 expect(h.activeRotorDisk()).toBeDefined();
 h.exitAir();
 expect(h.rotorSpeed).toBe(.22);
 expect(h.activeRotorDisk()).toBeUndefined();
});

test.each([465,501])('remote model %i keeps blade contact until disabled, released or wrecked',async id=>{
 const h=await aircraft(id);
 h.remoteControlled=true;
 expect(h.activeRotorDisk()?.radius).toBeCloseTo(.8304274,5);
 h.body.setEnabled(false);
 expect(h.activeRotorDisk()).toBeUndefined();
 h.body.setEnabled(true);
 h.remoteControlled=false;
 expect(h.activeRotorDisk()).toBeUndefined();
 h.remoteControlled=true;
 expect(h.damage(h.health)).toBe(true);
 expect(h.activeRotorDisk()).toBeUndefined();
});

test('a fixed-wing aircraft never supplies a helicopter disk',async()=>{
 const plane=await aircraft(476);
 plane.occupied=true;
 expect(plane.activeRotorDisk()).toBeUndefined();
});

const idle={throttle:0,pitch:0,roll:0,rudder:0,brake:false};

// Wall on the +X side of a level, upright rotor. The aircraft carries the
// published handling, COM, collision model and inertia for each model.
function bladeWall(h:WorldPlane,distance=4){
 const world=h['sim'].world,disk=h.activeRotorDisk()!,c=disk.center;
 const target=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c.x+distance+.25,c.y,c.z));
 const collider=world.createCollider(RAPIER.ColliderDesc.cuboid(.25,1,1),target);
 const point={x:c.x+distance,y:c.y,z:c.z};
 const hit:RotorContact={collider,point,projected:point,depth:disk.radius-distance,normal:{x:-1,y:0,z:0},tangent:{x:0,y:0,z:.2*distance}};
 return {disk,target,hit,world};
}

test('a real Maverick blade contact uses point velocity, depth cap and separate hub torque, once per rotor sweep',async()=>{
 const h=await aircraft(487);
 h.occupied=true;
 const {disk,hit,world}=bladeWall(h);
 world.step();
 const contacts=rotorContacts(world,disk,h.body,collider=>collider===hit.collider);
 expect(contacts).toHaveLength(1);
 expect(contacts[0].depth).toBeGreaterThan(.5);
 const incoming={x:36,y:0,z:0};
 h.body.setLinvel(incoming,true);
 h.body.setAngvel({x:0,y:0,z:1},true);
 h['impactVelocity'].copy(incoming);
 const before:number[]=[];
 const second=bladeWall(h,5).hit;
 h.hitRotorSolids(disk,[...contacts,second],(_,v)=>before.push(v.x));
 // The impact arm reaches from the COM (0.1 below the origin) to the
 // original point. The tangential force uses the hub-relative radius.
 const height=contacts[0].point.y-h.body.worldCom().y;
 const mass=5000,turnMass=Math.fround(29270.8);
 const impulse=(.016*(50/30)*.5+.95*(incoming.x-height)/50)/(1/mass+height**2/turnMass);
 expect(h.body.linvel().x).toBeCloseTo(36-50*impulse/mass,4);
 expect(h.body.angvel().z).toBeCloseTo(1+50*impulse*height/turnMass,4);
 expect(h.body.angvel().y).toBeCloseTo(.08,5);
 expect(h.body.angvel().x).toBeCloseTo(-.002,5);
 expect(before).toEqual([36,h.body.linvel().x]);
 expect(h['impactVelocity'].x).toBe(h.body.linvel().x);
 expect(h.rotorSpeed).toBe(Math.fround(.15));
 expect(h.rotorDamageRecord?.other).toBe(hit.collider);
 expect(h.rotorDamageRecord?.intensity).toBeCloseTo(impulse,3);
 expect(h.health).toBe(1000);
});

test('a separating contact still applies blade torque and leaves a single record for the next control frame',async()=>{
 const h=await aircraft(487);
 h.occupied=true;
 const {disk,hit}=bladeWall(h);
 h.body.setLinvel({x:-6,y:0,z:0},true);
 h.hitRotorSolids(disk,[hit,bladeWall(h,5).hit]);
 expect(h.body.linvel().x).toBe(-6);
 expect(h.body.angvel().y).toBeCloseTo(.08,5);
 expect(h.rotorDamageRecord?.other).toBe(hit.collider);
 expect(h.rotorDamageRecord?.intensity).toBeCloseTo(5000/30,4);
 h.frozen=true;
 h.beforeStep(1/60,idle,undefined,false);
 expect(h.health).toBe(1000);
 expect(h.rotorDamageRecord).toBeDefined();
 h.beforeStep(1/60,idle,undefined,true);
 // (.95 * 5000/30 - 25 * 5000/1500) * (.75 * 2000/5000) * .6 / 2
 expect(h.health).toBeCloseTo(993.25,4);
 expect(h.rotorDamageRecord).toBeUndefined();
 h.beforeStep(1/30,idle);
 expect(h.health).toBeCloseTo(993.25,4);
});

test.each([[.15,.15],[.075,.075],[.074,-.074],[.02,-.02]])('at speed %f a hit has no physical impulse and reverses only below .075',async(speed,result)=>{
 const h=await aircraft(487);
 h.occupied=true;h.rotorSpeed=speed;
 const {disk,hit}=bladeWall(h);
 h.body.setLinvel({x:10,y:0,z:0},true);
 let effects=0;
 h.hitRotorSolids(disk,[hit,bladeWall(h,5).hit],()=>effects++);
 expect(effects).toBe(2);
 expect(h.body.linvel().x).toBe(10);
 expect(h.body.angvel()).toMatchObject({x:0,y:0,z:0});
 expect(h.rotorSpeed).toBe(Math.fround(result));
 expect(!!h.activeRotorDisk()).toBe(result>0);
 expect(h.rotorDamageRecord?.intensity).toBeCloseTo(5000/30,4);
});

test.each([[425,10000,.5],[447,3000,.8],[469,2500,.8],[465,100,.9],[501,100,.9]])(
 'model %i scales its minimum hit record and respects collision proof',async(id,mass,scale)=>{
 const h=await aircraft(id);
 h.remoteControlled=id===465||id===501;h.occupied=!h.remoteControlled;
 h.frozen=true;h.proofs={collision:true,bullet:false,fire:false,explosion:false,melee:false};
 const {disk,hit}=bladeWall(h,h.remoteControlled ? .6 : 4);
 h.hitRotorSolids(disk,[hit]);
 expect(h.rotorDamageRecord?.intensity).toBeCloseTo(mass/30*scale,4);
 expect(h.rotorSpeed).toBe(Math.fround(.15));
 h.beforeStep(1/30,idle);
 expect(h.rotorDamageRecord).toBeUndefined();
 expect(h.health).toBe(1000);
});

test('a stationary Rhino multiplies loss and a lethal blade collision starts a burn without instant destruction',async()=>{
 const h=await aircraft(487);
 h.occupied=true;h.frozen=true;h.health=90;
 const {disk,hit}=bladeWall(h);
 h.rotorTarget=c=>({building:false,vehicleModel:c===hit.collider?432:undefined});
 h.hitRotorSolids(disk,[hit]);
 h.beforeStep(1/30,idle);
 expect(h.health).toBe(1);
 expect(h.wrecked).toBe(false);
 expect(h.burning).toBe(true);
});

test('removing the target releases its identity before damage but preserves the recorded hit',async()=>{
 const h=await aircraft(487);
 h.occupied=true;h.frozen=true;
 const {disk,hit,world,target}=bladeWall(h);
 h.rotorTarget=()=>{throw new Error('looked up a disposed contact');};
 h.hitRotorSolids(disk,[hit]);
 world.removeRigidBody(target);
 h.beforeStep(1/30,idle);
 expect(h.health).toBeCloseTo(993.25,4);
 expect(h.rotorDamageRecord).toBeUndefined();
});

test('upward contact only suppresses damage for buildings, even when a script prop is fixed',async()=>{
 const h=await aircraft(487);
 h.occupied=true;h.frozen=true;
 const {disk,hit}=bladeWall(h);
 const upward={...hit,normal:{x:0,y:1,z:0}};
 for(const building of [true,false]){
  h.rotorTarget=()=>({building});
  h.hitRotorSolids(disk,[upward]);
  h.beforeStep(1/30,idle);
  expect(h.health).toBeCloseTo(building?1000:993.25,4);
 }
});

test('an RC Raider held by a script takes the RC collision multiplier without moving either body',async()=>{
 const h=await aircraft(465);
 h.remoteControlled=true;h.frozen=true;
 h.beforeStep(1/30,idle);
 const {disk,hit,target}=bladeWall(h,.6),at=h.body.translation();
 target.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 target.setLinvel({x:-20,y:0,z:0},true);
 h.hitRotorSolids(disk,[hit]);
 expect(h.body.translation()).toEqual(at);
 expect(h.body.angvel()).toMatchObject({x:0,y:0,z:0});
 expect(target.linvel().x).toBe(-20);
 expect(h.rotorSpeed).toBe(Math.fround(.15));
 h.beforeStep(1/30,idle);
 // Raider's 30x, no player-driver reduction, other vehicle divisor of 4.
 expect(h.health).toBeCloseTo(1000-(3-100/60)*2*.6*30/4,4);
});

test.each([.25,20])('a %f m/s landing and a blade strike share a single damage record',async speed=>{
 const h=await aircraft(487);
 h.occupied=true;
 const {disk,hit,world}=bladeWall(h);
 const p=h.body.translation();
 const pad=world.createCollider(RAPIER.ColliderDesc.cuboid(20,1,20).setTranslation(p.x,p.y+h.collisionBounds.min[2]-.96,p.z));
 h.rotorTarget=c=>({building:c===pad});
 h.body.setLinvel({x:0,y:-speed,z:0},true);
 h['impactVelocity'].copy(h.body.linvel());
 h.hitRotorSolids(disk,[hit]);
 world.step();
 expect(h.body.linvel().y).toBeGreaterThan(-speed);
 expect(h.afterStep()).toBe(false);
 expect(h.health).toBe(1000);
 const record=h.rotorDamageRecord!;
 if(speed>1){
  expect(record.other).toBe(pad);
  expect(record.normal.y).toBeCloseTo(1,4);
  expect(record.intensity).toBeGreaterThan(5000/30);
 }else expect(record.other).toBe(hit.collider);
 // A stronger upward building hit wins first and is then filtered by
 // VehicleDamage. It cannot turn the weaker blade hit into a second loss.
 h.beforeStep(1/60,idle,undefined,true);
 expect(h.health).toBeCloseTo(speed>1?1000:993.25,4);
 expect(h.rotorDamageRecord).toBeUndefined();
});

test('an upward blade hit on a burning helicopter reaches the explosion handoff once on the next game frame',async()=>{
 const h=await aircraft(487);
 h.occupied=true;h.grounded=false;h.health=200;h.fireCounter=2;h.frozen=true;
 h.beforeStep(1/60,idle,undefined,true);
 const {disk,hit,world}=bladeWall(h);
 h.hitRotorSolids(disk,[{...hit,normal:{x:0,y:1,z:0}}]);
 world.step();
 expect(h.afterStep()).toBe(false);
 h.beforeStep(1/60,idle,undefined,false);
 world.step();
 expect(h.afterStep()).toBe(false);
 h.beforeStep(1/60,idle,undefined,true);
 world.step();
 expect(h.afterStep()).toBe(true);
 expect(h.wrecked).toBe(true);
 expect(h['sim'].player.health).toBe(0);
 expect(h.afterStep()).toBe(false);
});

test.each([
 [417,1,2],[425,1,2.3],[447,1.66,2.3],[465,1,0],[469,1.66,2.3],[487,1.66,2.3],
 [488,1.66,2.3],[497,1.66,2.3],[501,1,0],[548,1,2.3],[563,1,2.3],
])('model %i spins the static blades on their native axes and keeps the moving meshes hidden',async(id,main,tail)=>{
 const h=await aircraft(id),frame=(name:string)=>h.root.getObjectByName(name);
 const rotor=frame('static_rotor')!,rear=frame('static_rotor2');
 expect(!!rear).toBe(!!tail);
 const pivot=new Vector3().setFromMatrixPosition(rotor.matrix);
 // A single 20 ms native step at rest, at full speed and after reversal.
 for(const speed of [0,.22,-.22]){
  h.rotorSpeed=speed;h['advancePropeller'](.02);h.update(1);h.root.updateMatrixWorld(true);
  expect(h.rotorSpeed).toBe(speed);
  const angle=speed>0?-.22:0;
  const blade=new Vector3(1,0,0).transformDirection(rotor.matrixWorld);
  expect(blade.distanceTo(new Vector3(Math.cos(angle*main),0,-Math.sin(angle*main)))).toBeLessThan(1e-6);
  expect(new Vector3().setFromMatrixPosition(rotor.matrix)).toEqual(pivot);
  if(rear){
   const tip=new Vector3(0,1,0).transformDirection(rear.matrixWorld);
   expect(tip.distanceTo(new Vector3(0,Math.sin(angle*tail),-Math.cos(angle*tail)))).toBeLessThan(1e-6);
  }
  for(const suffix of tail?['','2']:['']){
   const blades=frame('static_rotor'+suffix)!;
   expect(blades.visible&&blades.children.some(c=>c instanceof Mesh)).toBe(true);
   expect(frame('moving_rotor'+suffix)!.children.some(c=>c instanceof Mesh)).toBe(false);
  }
 }
});

test.each([[447,'sparrow92tail64',247],[469,'sparrow92tail64',247],[548,'cargobob92body256',242]] as const)(
 'model %i forces static blade material alpha to 255 without changing the texture or shared model',async(id,name,alpha)=>{
 const texture={name,filter:1,addressU:1,addressV:1,hasAlpha:true,mips:[{width:1,height:1,data:new Uint8ClampedArray([255,255,255,127])}]};
 const h=await aircraft(id,[texture]),model=h.assets.model;
 for(const frame of id===548?['static_rotor','static_rotor2']:['static_rotor']){
  const atomic=model.atomics.find(a=>model.frames[a.frame].name===frame)!;
  expect(model.geometries[atomic.geometry].materials.find(m=>m.texture===name)?.color[3]).toBe(alpha);
  const mesh=h.root.getObjectByName(frame)!.children.find(o=>o instanceof Mesh)!;
  const materials=mesh.material as Material[];
  expect(materials.every(m=>m.opacity===1)).toBe(true);
  expect(materials.some(m=>m.userData.nativeTextureAlpha&&m.transparent&&!m.depthWrite)).toBe(true);
 }
});

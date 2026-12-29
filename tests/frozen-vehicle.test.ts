import {afterEach,beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {recordingVehicle,usesRecordingMotion} from '../src/simulation/recordingBody';
import {carriedByRecording,detachVehicleMotion,syncFrozenVehicle,updateAttachedMotion,vehicleLinearVelocity,vehicleAngularVelocity,frozenVehicleLinearVelocity,setScriptVehicleLinearVelocity,clearVehicleTeleportMotion} from '../src/simulation/nativeFrozenVehicle';
let world:RAPIER.World|undefined;beforeAll(async()=>{await RAPIER.init();});afterEach(()=>{world?.free();world=undefined;});
function setup(type=RAPIER.RigidBodyType.Dynamic){world=new RAPIER.World({x:0,y:-9.81,z:0});const body=world.createRigidBody(new RAPIER.RigidBodyDesc(type).setTranslation(0,2,0)),collider=world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1),body);return {world,body,collider};}

test('a frozen vehicle retains solid collision and its pose under gravity, then resumes dynamic movement',()=>{
 const {world,body,collider}=setup();body.setLinvel({x:10,y:0,z:0},true);body.setAngvel({x:0,y:3,z:0},true);syncFrozenVehicle(body,true);const pose={...body.translation()},rotation={...body.rotation()};
 for(let i=0;i<120;i++)world.step();expect(body.translation()).toEqual(pose);expect(body.rotation()).toEqual(rotation);expect(body.isEnabled()).toBe(true);
 expect(world.castRay(new RAPIER.Ray({x:0,y:10,z:0},{x:0,y:-1,z:0}),20,true)?.collider.handle).toBe(collider.handle);
 syncFrozenVehicle(body,false);expect(body.bodyType()).toBe(RAPIER.RigidBodyType.Dynamic);body.setLinvel({x:2,y:0,z:0},true);for(let i=0;i<30;i++)world.step();expect(body.translation().x).toBeGreaterThan(.5);expect(body.translation().y).toBeLessThan(pose.y);
});

test('a moving physical body collides with the held vehicle instead of passing through it',()=>{
 const {world,body}=setup();world.gravity={x:0,y:0,z:0};syncFrozenVehicle(body,true);const other=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-4,2,0).setLinvel(8,0,0));world.createCollider(RAPIER.ColliderDesc.ball(.3).setRestitution(0),other);
 for(let i=0;i<60;i++)world.step();expect(other.translation().x).toBeLessThan(-1.25);expect(body.translation()).toEqual({x:0,y:2,z:0});
});

test('repeated freezes restore the prior mode and preserve a later playback or attachment owner',()=>{
 const {body}=setup();syncFrozenVehicle(body,true);syncFrozenVehicle(body,true);syncFrozenVehicle(body,false);expect(body.bodyType()).toBe(RAPIER.RigidBodyType.Dynamic);
 syncFrozenVehicle(body,true);body.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased,true);syncFrozenVehicle(body,true);syncFrozenVehicle(body,false);expect(body.bodyType()).toBe(RAPIER.RigidBodyType.KinematicVelocityBased);
 body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);syncFrozenVehicle(body,true);syncFrozenVehicle(body,false,true);syncFrozenVehicle(body,false);expect(body.bodyType()).toBe(RAPIER.RigidBodyType.KinematicPositionBased);
});

test('freezing leaves independent body/collider disabling intact and restores an originally fixed body',()=>{
 const {body,collider}=setup(RAPIER.RigidBodyType.Fixed);collider.setEnabled(false);body.setEnabled(false);syncFrozenVehicle(body,true);expect(body.isEnabled()).toBe(false);expect(collider.isEnabled()).toBe(false);syncFrozenVehicle(body,false);expect(body.bodyType()).toBe(RAPIER.RigidBodyType.Fixed);expect(body.isEnabled()).toBe(false);expect(collider.isEnabled()).toBe(false);
});

test('a freeze cancels queued movement but permits explicit script teleports while held',()=>{
 const {world,body}=setup(RAPIER.RigidBodyType.KinematicPositionBased);body.setNextKinematicTranslation({x:50,y:2,z:0});syncFrozenVehicle(body,true);world.step();expect(body.translation()).toEqual({x:0,y:2,z:0});body.setTranslation({x:3,y:4,z:5},true);syncFrozenVehicle(body,true);world.step();expect(body.translation()).toEqual({x:3,y:4,z:5});syncFrozenVehicle(body,false);expect(body.bodyType()).toBe(RAPIER.RigidBodyType.KinematicPositionBased);
});

test.each([true,false])('teleporting a sleeping body respects the requested wake flag %s',wake=>{
 const {body}=setup();
 body.sleep();
 body.setLinvel({x:1,y:0,z:0},false);body.setAngvel({x:0,y:2,z:0},false);
 expect(body.isSleeping()).toBe(true);
 clearVehicleTeleportMotion(body,wake);
 expect(body.isSleeping()).toBe(!wake);
 expect(body.linvel()).toMatchObject({x:0,y:0,z:0});
 expect(body.angvel()).toMatchObject({x:0,y:0,z:0});
});

test('attachment motion updates with the carrier and disappears on release',()=>{
 const {world,body:parent}=setup();
 const child=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(2,2,0));
 parent.setLinvel({x:1,y:0,z:-12},true);
 parent.setAngvel({x:0,y:1,z:0},true);
 updateAttachedMotion(child,parent);
 expect(vehicleLinearVelocity(child)).toEqual({x:1,y:0,z:-14});
 expect(vehicleAngularVelocity(child)).toEqual({x:0,y:1,z:0});
 syncFrozenVehicle(child,true);
 setScriptVehicleLinearVelocity(child,{x:0,y:2,z:0});
 expect(frozenVehicleLinearVelocity(child)).toEqual({x:0,y:2,z:0});
 parent.setAngvel({x:0,y:-1,z:0},true);
 syncFrozenVehicle(child,true);
 updateAttachedMotion(child,parent);
 expect(frozenVehicleLinearVelocity(child)).toEqual({x:1,y:0,z:-10});
 expect(vehicleAngularVelocity(child).y).toBe(-1);
 updateAttachedMotion(child);
 expect(frozenVehicleLinearVelocity(child)).toEqual({x:0,y:0,z:0});
 expect(vehicleLinearVelocity(child)).toEqual(child.linvel());
 expect(vehicleAngularVelocity(child)).toEqual(child.angvel());
});

test('0574 preserves the deck velocity on a turning carrier until its physics pass',()=>{
 const {body:parent,world}=setup();
 const child=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(2,2,0));
 parent.setLinvel({x:1,y:0,z:-12},true);
 parent.setAngvel({x:0,y:1,z:0},true);
 const expected=parent.velocityAtPoint(child.translation());
 syncFrozenVehicle(parent,true,false,true);
 updateAttachedMotion(child,parent);
 expect(vehicleLinearVelocity(child)).toEqual(expected);
 expect(vehicleAngularVelocity(child).y).toBe(1);
 syncFrozenVehicle(parent,true);
 updateAttachedMotion(child,parent);
 expect(vehicleLinearVelocity(child)).toEqual({x:0,y:0,z:0});
 expect(vehicleAngularVelocity(child).y).toBe(0);
});

test.each(['thaw','detach'])('a load keeps its direct recording across both holds with %s first',first=>{
 const {body:parent,world}=setup();
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(2,2,0));
 const load={body,recordingSlot:-1,frozen:true,fixedPedCollision:true};
 const vehicle=recordingVehicle(load);
 parent.setLinvel({x:0,y:0,z:-8},true);
 updateAttachedMotion(body,parent);
 syncFrozenVehicle(body,true,true);
 vehicle.setDisableCollisionForce?.(true);
 vehicle.setCollidable?.(false);
 vehicle.setRecordingId?.(1);
 expect(load.fixedPedCollision).toBe(false);
 updateAttachedMotion(body,parent);
 expect(usesRecordingMotion(body,load.recordingSlot)).toBe(true);
 expect(vehicleLinearVelocity(body).z).toBe(-8);
 const thaw=()=>{load.frozen=false;syncFrozenVehicle(body,false,first==='thaw');};
 if(first==='thaw')thaw();
 expect(body.bodyType()).toBe(RAPIER.RigidBodyType.KinematicPositionBased);
 expect(detachVehicleMotion(body)).toBe(true);
 if(first==='detach')thaw();
 expect(body.bodyType()).toBe(RAPIER.RigidBodyType.KinematicVelocityBased);
 expect(body.linvel()).toEqual({x:0,y:0,z:0});
 vehicle.setMoveSpeed([.25,0,0]);
 expect(body.linvel().x).toBe(12.5);
 vehicle.setRecordingId?.(-1);
 vehicle.setDisableCollisionForce?.(false);
 expect(body.isDynamic()).toBe(true);
 expect(body.linvel().x).toBe(12.5);
});

test('a distant load borrows direct playback range only while its parent is recorded',()=>{
 const {body,world}=setup();
 const child=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const carrier=recordingVehicle({body,recordingSlot:-1});
 updateAttachedMotion(child,body);
 expect(carriedByRecording(child)).toBe(false);
 carrier.setDisableCollisionForce?.(true);
 expect(carriedByRecording(child)).toBe(true);
 syncFrozenVehicle(body,true);
 expect(carriedByRecording(child)).toBe(true);
 carrier.setDisableCollisionForce?.(false);
 expect(carriedByRecording(child)).toBe(false);
 syncFrozenVehicle(body,false);
 expect(body.isDynamic()).toBe(true);
});

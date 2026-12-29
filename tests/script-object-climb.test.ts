import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {CLIMB_CLIPS,type ClimbClip} from '../src/ped/nativeClimb';
import {rapierClimbWorld} from '../src/simulation/climbProbe';
import {Simulation} from '../src/simulation/Simulation';

beforeAll(async()=>{await RAPIER.init();});

function ledge(dummy=false){
 const sim=new Simulation(),objects=new ScmObjects();
 onTestFinished(()=>sim.dispose());
 const o=objects.create('KMB_CONTAINER_RED',{x:0,y:0,z:0},{external:false,missionCleanup:false});
 objects.setMass(o.handle,5000);
 const body=sim.world.createRigidBody(dummy?RAPIER.RigidBodyDesc.fixed():RAPIER.RigidBodyDesc.kinematicPositionBased());
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1.5,1.45,3),body);
 sim.respawn={x:2.15,y:-1.05,z:0};sim.resetPlayer();sim.player.heading=1.5*Math.PI;sim.player.grounded=true;
 sim.world.step();
 const climbable=new Map([[58,true]]),owners=new Map(dummy?[]:[[body,o.handle] as const]);
 sim.climbWorld=rapierClimbWorld(sim.world,{
  scriptObject:c=>{const h=owners.get(c.parent()!);return h!==undefined&&objects.exists(h)?objects.at(h):undefined;},
  kind:c=>dummy&&c.parent()===body&&body.isFixed()?'object':undefined,
  source:()=>({kind:'box',index:0,surface:{material:58,flags:0,light:0,brightness:0}}),climbable:()=>climbable,
 });
 sim.climbDurations=Object.fromEntries(CLIMB_CLIPS.map(clip=>[clip,.6])) as Record<ClimbClip,number>;
 const step=(jump=false)=>sim.step(1/60,{x:0,y:0,cameraYaw:0,sprint:false,jump,jumpHeld:true});
 return {sim,objects,o,h:o.handle,body,step,climbable,owners};
}

test('a static script ledge checks its collision and surface even while hidden',()=>{
 const {sim,objects,o,h,climbable}=ledge();
 o.visible=false;
 expect(sim.testClimb(true)).toMatchObject({entity:{kind:'object'},hold:{surface:58}});
 climbable.set(58,false);expect(sim.testClimb(true)).toBeUndefined();
 climbable.set(58,true);objects.setUsesCollision(h,false);expect(sim.testClimb(true)).toBeUndefined();
 objects.setUsesCollision(h,true);o.hanging=true;expect(sim.testClimb(true)).toBeUndefined();
 o.hanging=false;o.targetable=true;
 const zero={x:0,y:0,z:0};
 objects.attach(h,'vehicle',3,zero,zero);
 expect(sim.testClimb(true)).toBeUndefined();
});

test('a static overhead prop blocks the stand-up scan until the crane lifts it',()=>{
 const {sim,objects,owners}=ledge();
 const roof=objects.create('KMB_CONTAINER_RED',{x:1.3,y:0,z:3.4},{external:false,missionCleanup:false});
 objects.setMass(roof.handle,5000);
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(1.3,3.4,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.05,.2),body);
 owners.set(body,roof.handle);sim.world.step();
 expect(sim.testClimb(true)).toBe('invalid');
 objects.setDynamic(roof.handle,true);
 expect(sim.testClimb(true)).toMatchObject({entity:{kind:'object'}});
});

test('a frozen moving platform carries the hold through translation and rotation until 0550 releases it',()=>{
 const {sim,objects,h,body,step}=ledge();
 objects.setDynamic(h,true);
 expect(sim.testClimb(true)).toBeUndefined();
 objects.freezePosition(h,true);step(true);expect(sim.climbing).toBe(true);
 const {heading,position:{x,y,z}}=sim.climb!.hold;
 const angle=.05;
 body.setTranslation({x:.03,y:.01,z:0},true);
 body.setRotation({x:0,y:Math.sin(angle/2),z:0,w:Math.cos(angle/2)},true);
 step();
 const moved=sim.climb!.hold;
 expect(moved.position.x).toBeCloseTo(x*Math.cos(angle)-y*Math.sin(angle)+.03,5);
 expect(moved.position.y).toBeCloseTo(y*Math.cos(angle)+x*Math.sin(angle),5);
 expect(moved.position.z).toBeCloseTo(z+.01,5);
 expect(moved.heading).toBeCloseTo(heading+angle,5);
 objects.freezePosition(h,false);step();
 expect(sim.climbing).toBe(false);expect(sim.climbsFinished).toBe(0);
});

test.each(['crane pickup','deletion','stream out','uprooted dummy'])('%s ends a live grip without a completion',reason=>{
 const {sim,objects,h,o,body,step}=ledge(reason==='uprooted dummy');
 step(true);expect(sim.climbing).toBe(true);
 if(reason==='crane pickup'){objects.setDynamic(h,true);o.carriedByRope=true;o.attachedToEntity=true;}
 if(reason==='deletion')objects.remove(h);
 if(reason==='stream out')sim.world.removeRigidBody(body);
 if(reason==='uprooted dummy')body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 step();
 expect(sim.climbing).toBe(false);expect(sim.climbsFinished).toBe(0);
});

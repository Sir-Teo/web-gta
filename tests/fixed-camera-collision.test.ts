import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import {fixedCameraPosition} from '../src/simulation/fixedCameraCollision';
import {Simulation} from '../src/simulation/Simulation';

let sim:Simulation;
beforeAll(()=>RAPIER.init());
beforeEach(()=>{sim=new Simulation();});
afterEach(()=>sim.dispose());

const target={x:0,y:0,z:0},source={x:0,y:0,z:-10};
const cast=()=>fixedCameraPosition(sim,source,target);
const wall=(distance:number)=>RAPIER.ColliderDesc.cuboid(3,3,.25).setTranslation(0,0,-distance-.25);

test('a clear or zero-length fixed shot keeps the requested source',()=>{
  const query=vi.spyOn(sim.world,'castShape');
  expect(fixedCameraPosition(sim,source,{...source})).toBe(source);
  expect(query).not.toHaveBeenCalled();
  expect(cast()).toBe(source);
  expect(query).toHaveBeenCalledOnce();
});

// A plane perpendicular to this shot is reached at 10m + 2m times
// the fraction. The last midpoint can end up either side of the plane.
test.each([[4,-3.3291015625],[8,-6.6689453125],[11,-9.1650390625],[0,-1.0087890625]])(
  'wall at %d m returns the last tested fraction after ten refinements',(distance,expected)=>{
    const wallCollider=sim.world.createCollider(wall(distance));
    sim.world.step();
    const query=vi.spyOn(sim.world,'castShape');
    expect(cast()).toEqual({x:0,y:0,z:expected});
    expect(query).toHaveBeenCalledTimes(11);
    sim.world.removeCollider(wallCollider,true);
    sim.world.step();
    expect(cast()).toEqual({x:0,y:0,z:-10});
  });

test('an off-axis obstruction shrinks the radius on an oblique shot with a displaced focus',()=>{
  // The ball is 1.25 m to the side of the line, 2 m along the shot.
  // Once the moving radius reaches 1 m it touches, at a fraction of .5.
  sim.world.createCollider(RAPIER.ColliderDesc.ball(.25).setTranslation(4.2,5.6,6.25));
  sim.world.step();
  const p=fixedCameraPosition(sim,{x:9,y:12,z:5},{x:3,y:4,z:5});
  expect(p.x).toBeCloseTo(6,2);
  expect(p.y).toBeCloseTo(8,2);
  expect(p.z).toBe(5);
});

test('the camera ignores the occupied vehicle, CJ, sensors and the host exclusions',()=>{
  const w=sim.world;
  const own=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  w.createCollider(wall(1),own);
  sim.playerVehicleBody=()=>own;
  sim.playerBody.setTranslation({x:0,y:0,z:-1},true);
  const ped=w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  w.createCollider(wall(3),ped);
  w.createCollider(wall(4).setSensor(true));
  const object=w.createCollider(wall(5));
  w.createCollider(wall(8));
  w.step();
  const filters=vi.fn(()=>({body:(b:RAPIER.RigidBody)=>b.handle===ped.handle,
    fixed:(c:RAPIER.Collider)=>c.handle===object.handle}));
  sim.cameraCollisionFilter=filters;
  expect(cast().z).toBe(-6.6689453125);
  expect(filters).toHaveBeenCalledOnce();
  sim.cameraCollisionFilter=undefined;
  expect(cast().z).toBeCloseTo(-2.503,3);
});

test('a teleported actor can supersede indexed scenery before the next physics step',()=>{
  const w=sim.world;
  w.createCollider(wall(8));
  const actor=w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(50,0,0).setGravityScale(0));
  w.createCollider(wall(4),actor);
  w.createCollider(wall(1).setSensor(true),actor);
  w.step();
  expect(cast().z).toBe(-6.6689453125);
  actor.setTranslation(target,true);
  w.propagateModifiedBodyPositionsToColliders();
  expect(cast().z).toBe(-3.3291015625);
  actor.setEnabled(false);
  expect(cast().z).toBe(-6.6689453125);
});

import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';

beforeAll(async()=>{await RAPIER.init();});

function scene(){
 const sim=new Simulation(),{world}=sim;
 onTestFinished(()=>sim.dispose());
 // Grove recruitment, frame 168. The almost axis-aligned eye ray can
 // miss the capsule even though its endpoint is inside CJ's chest.
 sim.placePlayerFeet(2500.786865234375,12.504033660888672,1623.2364501953125);
 const feet=sim.player.position;
 const position={x:feet.x+.633056640625,y:feet.y+.01981639862060547,z:feet.z+.0013427734375};
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x,position.y+.9,position.z));
 const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body);
 const cop={body,collider,actor:{player:{position}}} as Pedestrian;
 const crowd:WorldPedestrians=Object.assign(Object.create(WorldPedestrians.prototype),{sim,bodyHandles:new Set([body.handle])});
 world.step();
 return {sim,feet,sight:()=>crowd['spotTarget'](cop,feet,[])};
}

test('a cop at nightstick range sees the player when the target point lies inside the live capsule',()=>{
 const {sim,sight}=scene();
 const {aim,visible}=sight();
 expect(sim.playerCollider.containsPoint(aim)).toBe(true);
 expect(visible).toBe(true);
});

test('a wall between the officer and the player still blocks the attack',()=>{
 const {sim,feet,sight}=scene();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.005,1,1).setTranslation(feet.x+.316,feet.y+1,feet.z));
 sim.world.step();
 expect(sight().visible).toBe(false);
});

test('a player capsule disabled on entering a vehicle cannot give a foot target',()=>{
 const {sim,sight}=scene();
 sim.playerCollider.setEnabled(false);
 sim.world.step();
 expect(sight().visible).toBe(false);
});

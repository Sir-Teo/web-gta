import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {PedHarness} from '../src/simulation/pedHarness';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';

beforeAll(async()=>{await RAPIER.init();});

function fixture(){
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(12,4.9,-35));
 const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body);
 const actor={player:{heading:Math.PI,position:{x:12,y:4,z:-35},previous:{x:12,y:4,z:-35}}};
 const ped={actor,body,collider,down:0,pedType:'CIVFEMALE',health:100,order:{kind:'standStill'},modelRef:'BFYPRO',
  scriptVelocity:{x:5,y:15,z:-10}} as unknown as Pedestrian;
 const crowd={modelIdOf:()=>245,velocityOf:WorldPedestrians.prototype.velocityOf,setScriptVelocity:WorldPedestrians.prototype.setScriptVelocity};
 const harness=new PedHarness(()=>({x:.4,y:0,yaw:2}));
 return {world,harness,ped,crowd,origin:{x:12,y:35,z:5}};
}

test('harness reads the actor origin, not the capsule, and excludes completed death rather than the dying clip',()=>{
 const {world,ped,crowd,harness,origin}=fixture();
 const sample=()=>harness.candidate(ped,crowd,origin,.05);
 expect(sample()).toMatchObject({position:origin,model:245,pedType:5,top:Math.fround(.95),kind:'ped'});
 expect(sample()!.entity).toBe(ped);
 expect(sample()!.matrix.forward.y).toBeCloseTo(1);
 ped.actor.player.heading+=Math.PI/2;
 expect(sample()!.matrix.forward.x).toBeCloseTo(-1);
 ped.health=0;ped.deathState='dying';expect(sample()).toBeDefined();
 ped.deathState='dead';expect(sample()).toBeUndefined();
 world.removeRigidBody(ped.body);
 expect(harness.body(ped,crowd)).toBeUndefined();
});

test.each([0,2])('the harness corrects the live kinematic pedestrian and returns control of the pose on release, down=%d',down=>{
 const {world,ped,crowd,harness}=fixture();
 const order=ped.order,state=ped.actor.player;
 ped.down=down;
 const original=state.tilt={x:.3,y:.1};
 harness.carry(ped,true);
 const body=harness.body(ped,crowd)!;
 expect(body.velocity).toEqual({x:.1,y:.2,z:.3});
 expect(body.mass).toBe(70);
 body.setPosition({x:20,y:30,z:11});
 body.setVelocity({x:.2,y:.3,z:.4});
 const matrix={right:{x:1,y:0,z:0},forward:{x:0,y:.8,z:-.6},up:{x:0,y:.6,z:.8}};
 body.setMatrix(matrix);
 expect(harness.body(ped,crowd)!.matrix).toEqual(matrix);
 expect(state.tilt).not.toBe(original);
 expect(state.position).toEqual({x:20,y:10,z:-30});
 expect(crowd.velocityOf(ped)).toEqual({x:10,y:20,z:-15});
 world.step();
 expect(ped.body.translation().y).toBeCloseTo(down?10.3:10.9);
 expect(ped.collider.translation().z).toBeCloseTo(-30);
 harness.carry(ped,false);
 expect(state.tilt).toBe(original);
 expect(ped.order).toBe(order);
 expect(ped.health).toBe(100);
 expect(ped.collider.isEnabled()).toBe(true);
 expect(ped.air?.vz).toBe(20);
});

test('release preserves a newer scripted rotation while carried',()=>{
 const {ped,crowd,harness}=fixture();
 harness.carry(ped,true);
 const body=harness.body(ped,crowd)!;
 body.setMatrix(body.matrix);
 const replacement=ped.actor.player.tilt={x:.1,y:-.3};
 harness.carry(ped,false);
 expect(ped.actor.player.tilt).toBe(replacement);
});

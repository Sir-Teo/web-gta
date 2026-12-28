import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import {MaskedImpactSounds} from '../src/ped/nativeImpactSound';
import {registerSwingDoor} from '../src/simulation/doorHinge';
import {offerPlayerImpact} from '../src/simulation/playerImpactSounds';

const zero={x:0,y:0,z:0},run={x:3,y:0,z:0};
const prop={kind:'object',mass:7,turnMass:7,elasticity:.05} as const;
let world:RAPIER.World;
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{world=new RAPIER.World(zero);});
afterEach(()=>world.free());

function sweep(dynamic=false,z=0){
 const walker=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setTranslation(0,0,z));
 const desc=dynamic?RAPIER.RigidBodyDesc.dynamic():RAPIER.RigidBodyDesc.fixed();
 const body=world.createRigidBody(desc.setTranslation(.8,0,0));
 const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(.2,1,2),body);
 world.step();
 const controller=world.createCharacterController(.025);
 controller.computeColliderMovement(walker,{x:.4,y:0,z:0});
 const hit=controller.computedCollision(0)!;
 expect(hit.collider).toBe(wall);
 return {hit,body,wall};
}

test('a masked wall impact uses incoming normal speed, excluding sensors and walkable support from selection',()=>{
 const {hit,wall}=sweep(),sounds=new MaskedImpactSounds(),building={kind:'building'} as const;
 offerPlayerImpact(sounds,hit,{x:.25,y:0,z:4},building);
 expect(sounds.consume(3000,true)).toBe(0);
 offerPlayerImpact(sounds,hit,{x:1,y:0,z:0},building);
 offerPlayerImpact(sounds,{...hit,normal1:{x:0,y:1,z:0}},{x:0,y:-10,z:0});
 wall.setSensor(true);
 offerPlayerImpact(sounds,hit,run);
 expect(sounds.consume(3000,true)).toBe(30);
 wall.setSensor(false);
 offerPlayerImpact(sounds,hit,run,building);
 expect(sounds.consume(5000,true)).toBe(40);
});

test('a stronger unclassified hit occupies the record but cannot emit a masked impact',()=>{
 const {hit}=sweep(),sounds=new MaskedImpactSounds();
 offerPlayerImpact(sounds,hit,{x:1,y:0,z:0},{kind:'building'});
 offerPlayerImpact(sounds,hit,run);
 expect(sounds.consume(3000,true)).toBe(0);
});

test('static props use full intensity until uprooted, then the free prop mass for the same contact',()=>{
 const {hit,body}=sweep(),sounds=new MaskedImpactSounds();
 offerPlayerImpact(sounds,hit,run,{...prop,uprootLimit:5});
 expect(sounds.consume(3000,true)).toBe(40);
 offerPlayerImpact(sounds,hit,run,{...prop,uprootLimit:0,immovable:true});
 expect(sounds.consume(5000,true)).toBe(40);
 offerPlayerImpact(sounds,hit,run,{...prop,uprootLimit:4});
 expect(sounds.consume(7000,true)).toBe(30);
 expect(body.isFixed()).toBe(true);
});

test('a moving object uses the velocity at the witness, including its angular motion',()=>{
 const {hit,body}=sweep(true,1),sounds=new MaskedImpactSounds();
 body.setLinvel({x:1,y:0,z:0},true);
 body.setAngvel({x:0,y:3,z:0},true);
 expect(body.velocityAtPoint(hit.witness1).x).toBeGreaterThan(run.x);
 offerPlayerImpact(sounds,hit,run,prop);
 expect(sounds.consume(3000,true)).toBe(0);
 body.setAngvel({x:0,y:-3,z:0},true);
 offerPlayerImpact(sounds,hit,run,prop);
 expect(sounds.consume(3000,true)).toBe(30);
});

test('a registered map door uses spin after the push and tolerates removal before the next scan',()=>{
 const {hit,body}=sweep(true,1),sounds=new MaskedImpactSounds();
 registerSwingDoor(body);
 offerPlayerImpact(sounds,hit,{x:.1,y:0,z:0});
 body.setAngvel({x:0,y:2.5,z:0},true);
 expect(sounds.consume(3000,true)).toBe(40);
 body.setAngvel(zero,true);
 offerPlayerImpact(sounds,hit,run);
 body.setAngvel({x:0,y:3,z:0},true);
 world.removeRigidBody(body);
 expect(sounds.consume(6000,true)).toBe(0);
});

test('a scripted hinge never falls back to a building bump when shut',()=>{
 const {hit,body}=sweep(true),sounds=new MaskedImpactSounds();
 offerPlayerImpact(sounds,hit,run,{...prop,hinge:true});
 expect(sounds.consume(3000,true)).toBe(0);
 offerPlayerImpact(sounds,hit,run,{...prop,hinge:true});
 body.setAngvel({x:0,y:-3,z:0},true);
 expect(sounds.consume(3000,true)).toBe(40);
});

import {beforeAll,expect,test} from 'vitest';
import {Vector3} from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {MISSION_HELI_CRASH_AND_BURN} from '../src/simulation/nativeHeliAI';

beforeAll(async()=>{await RAPIER.init();});

// Drop a helicopter onto a fixed pad. Use the actual contacts and the
// before/after velocity change read by WorldPlane.afterStep.
function impact(flags:{collision?:boolean;onlyPlayer?:boolean;occupied?:boolean;crashing?:boolean}){
 const world=new RAPIER.World({x:0,y:0,z:0});
 try{
  world.createCollider(RAPIER.ColliderDesc.cuboid(20,1,20).setTranslation(0,-1,0));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,1,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(2,1,3),body);
  const impactVelocity=new Vector3(0,-20,0);
  body.setLinvel(impactVelocity,true);
  const heli=Object.assign(Object.create(WorldPlane.prototype),{
   sim:{world,player:{position:{}},playerBody:{setTranslation(){},setNextKinematicTranslation(){}}},
   body,impactVelocity,modelId:417,assets:{vehicle:{type:'heli'}},health:flags.crashing?100:1000,occupied:!!flags.occupied,
   proofs:{collision:!!flags.collision},onlyDamagedByPlayer:!!flags.onlyPlayer,
   stepDt:1/60,canBeDamaged:true,bombTimerMs:0,burnTimer:0,grounded:true,random:()=>1,
   heliPilot:{mission:flags.crashing?MISSION_HELI_CRASH_AND_BURN:20},
  }) as WorldPlane;
  world.step();
  expect(body.linvel().y).toBeGreaterThanOrEqual(-.001);
  heli.afterStep();
  return {hp:heli.health,wrecked:heli.wrecked};
 }finally{world.free();}
}

test('an ordinary helicopter takes damage from a hard landing',()=>{
 const {hp,wrecked}=impact({});
 expect(hp).toBeGreaterThan(0);expect(hp).toBeLessThan(1000);expect(wrecked).toBe(false);
});

test.each([{collision:true},{occupied:true,collision:true},{onlyPlayer:true}])('a protected aircraft rejects fixed terrain damage %j',flags=>{
 expect(impact(flags)).toEqual({hp:1000,wrecked:false});
});

test('only-player damage does not protect an aircraft piloted by CJ',()=>{
 expect(impact({onlyPlayer:true,occupied:true})).toEqual(impact({occupied:true}));
});

test('DES3 can still crash a burning, collision-proof helicopter on landing',()=>{
 expect(impact({crashing:true,onlyPlayer:true,collision:true})).toEqual({hp:0,wrecked:true});
});

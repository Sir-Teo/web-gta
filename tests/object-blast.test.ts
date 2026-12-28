import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {objectExplosionKick} from '../src/combat/nativeExplosion';
import {blastObject} from '../src/simulation/objectBlast';
import {ScmObjects} from '../src/engine/ScmObjects';

beforeAll(async()=>{await RAPIER.init();});

const blast={origin:{x:-1,y:0,z:0},force:300,falloff:.5};
function fixture(){
 const world=new RAPIER.World({x:0,y:-20,z:0});
 onTestFinished(()=>world.free());
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
 body.setAdditionalMassProperties(100,{x:0,y:0,z:0},{x:20,y:20,z:20},{x:0,y:0,z:0,w:1},true);
 body.recomputeMassPropertiesFromColliders();
 const target={model:'cr_guncrate' as number|string,isStatic:true,collisionForceDisabled:false,
  mass:100,turnMass:20,uprootLimit:300,boundRadius:1,wake:vi.fn(()=>body),damage:vi.fn()};
 return {body,target};
}

test('a static prop needs force strictly above the limit, while a moving prop still takes the impulse',()=>{
 const {body,target}=fixture();
 blastObject(blast,target);
 expect(target.wake).not.toHaveBeenCalled();
 expect(target.damage).toHaveBeenCalledWith(150);
 target.isStatic=false;
 blastObject(blast,target);
 expect(target.wake).toHaveBeenCalledOnce();
 expect(body.linvel().x).toBeCloseTo(150*50/1400);
 expect(body.angvel().z).toBeCloseTo(-150*25/1400);
 expect(target.damage).toHaveBeenCalledTimes(2);
});

test('both fence models bypass uproot limits but still respect the collision-force bit',()=>{
 const {target}=fixture();
 for(const model of [990,993,'BAR_BARRIER10','bar_barrier12']){
  target.model=model;
  blastObject(blast,target);
  blastObject(blast,{...target,collisionForceDisabled:true});
 }
 expect(target.wake).toHaveBeenCalledTimes(4);
 expect(target.damage).toHaveBeenCalledTimes(8);
});

test('pool balls take damage without a blast impulse and objects outside the radius take neither',()=>{
 const {target}=fixture();
 blastObject(blast,{...target,isStatic:false,response:9});
 blastObject({...blast,falloff:0},{...target,isStatic:false});
 expect(target.wake).not.toHaveBeenCalled();
 expect(target.damage).toHaveBeenCalledExactlyOnceWith(150);
});

test('a hanging prop uses base turn mass for blast torque and keeps its pivot',()=>{
 const {target,body}=fixture();
 body.lockTranslations(true,true);
 body.setAdditionalMassProperties(100,{x:0,y:0,z:0},{x:70,y:70,z:70},{x:0,y:0,z:0,w:1},true);
 body.recomputeMassPropertiesFromColliders();
 body.setAngvel({x:0,y:1,z:0},true);
 blastObject({...blast,origin:{x:0,y:0,z:1}},{...target,uprootLimit:0,response:8});
 expect(body.linvel()).toEqual({x:0,y:0,z:0});
 expect(body.angvel().x).toBeCloseTo(-150*25/1400);
 expect(body.angvel().y).toBeCloseTo(1);
});

test('a barrel can trigger once across blast contact, callback re-entry and destruction',()=>{
 const objects=new ScmObjects();
 objects.objectInfo=model=>({mass:100,colDamageEffect:20,colDamageMultiplier:10,smashMultiplier:1,causesExplosion:model==='barrel4'?1:0});
 const create=(model:string)=>objects.create(model,{x:1,y:2,z:3},{external:false,missionCleanup:true});
 const first=create('barrel4'),second=create('barrel4'),control=create('box');
 const detonations:number[]=[];
 objects.onExplosion=o=>{detonations.push(o.handle);expect(objects.tryToExplode(o)).toBe(false);};
 expect(objects.tryToExplode(first)).toBe(true);
 for(const o of [first,second,control])objects.damage(o.handle,50,22,'player');
 expect(detonations).toEqual([first.handle,second.handle]);
 expect(second.usesCollision).toBe(false);
});

test('explosive props jump once even when proofed, while frozen and breakable props stay put',()=>{
 const draws=[0,255/256];
 expect(objectExplosionKick(()=>draws.shift()!)).toEqual({x:-1.28,y:1.27,z:25});
 const objects=new ScmObjects();
 objects.objectInfo=model=>({mass:100,colDamageEffect:model==='breakable'?200:20,colDamageMultiplier:1,smashMultiplier:1,causesExplosion:1});
 const create=(model:string)=>objects.create(model,{x:1,y:2,z:3},{external:false,missionCleanup:true});
 const proof=create('barrel4'),frozen=create('barrel4'),breakable=create('breakable');
 proof.proofs.explosion=true;
 objects.setVelocity(proof.handle,{x:0,y:0,z:3});
 objects.freezePosition(frozen.handle,true);
 for(const o of [proof,frozen,breakable]){
  expect(objects.tryToExplode(o)).toBe(true);
  expect(objects.tryToExplode(o)).toBe(false);
 }
 expect(objects.getVelocity(proof.handle).z).toBeCloseTo(28);
 expect(proof.isStatic).toBe(false);
 expect(frozen.isStatic).toBe(true);
 expect(objects.getVelocity(frozen.handle).z).toBe(0);
 expect(breakable.broken).toBe(true);
 expect(breakable.usesCollision).toBe(false);
 expect(breakable.lastWeaponDamage).toBe(51);
});

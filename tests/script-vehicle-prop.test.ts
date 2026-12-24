import {expect,test} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {scriptVehicleProp} from '../src/simulation/scriptVehicleProp';
import {vehicleHitsObject,vehicleObjectDamage} from '../src/simulation/nativeObjectDamage';

function fixture(effect=0,mass=50){
 const pool=new ScmObjects();
 pool.objectInfo=()=>({mass,colDamageEffect:effect,colDamageMultiplier:1,smashMultiplier:1});
 const object=pool.create('prop',{x:0,y:0,z:0},{external:false,missionCleanup:false});
 const lookup=(source:'vehicle'|'playerVehicle'|'fork'='vehicle')=>
  scriptVehicleProp(pool,object.handle,{turnMass:100,elasticity:.05,uprootLimit:100},source);
 return {pool,object,lookup};
}
const zero={x:0,y:0,z:0};
test('a script prop comes loose only above the limit and starts once with native velocity and spin',()=>{
 const {object,lookup}=fixture(),prop=lookup()!;
 const hit=(speed:number)=>vehicleHitsObject({mass:10000,turnMass:100000,offset:zero,normal:{x:0,y:0,z:1},
  moveSpeed:{x:0,y:0,z:-speed/50},turnSpeed:zero},prop.state,prop);
 expect(hit(.25).uprooted).toBe(false);
 expect(hit(8).uprooted).toBe(true);
 expect(prop.uproot({x:1,y:3,z:-8},{x:4,y:6,z:-5})).toBe(true);
 expect(prop.uproot(zero,zero)).toBe(false);
 expect(object.velocity).toEqual({x:.02,y:.16,z:.06});
 expect(object.turnSpeed).toEqual({x:.08,y:.1,z:.12});
 expect(lookup()).toBeUndefined();
 expect(lookup('fork')?.mass).toBe(50);
});

test('a frozen, disconnected or attached prop cannot be pushed or lifted',()=>{
 const {pool,object,lookup}=fixture();
 pool.freezePosition(object.handle,true);
 expect(lookup()).toBeUndefined();expect(lookup('fork')).toBeUndefined();
 pool.freezePosition(object.handle,false);
 expect(lookup()).toBeDefined();
 object.usesCollision=false;expect(lookup()).toBeUndefined();
 object.usesCollision=true;object.attachedToEntity=true;
 expect(lookup()).toBeUndefined();expect(lookup('fork')).toBeUndefined();
});

test('cabin damage honors collision proofs, player attribution and the shared break queue',()=>{
 const {pool,object,lookup}=fixture(200,99999);
 expect(lookup('fork')).toBeUndefined();
 const hit=(player:boolean)=>{
  const prop=lookup(player?'playerVehicle':'vehicle')!;
  expect(prop.uproot(zero,zero)).toBe(false);
  const result=vehicleObjectDamage(prop.state,200,prop);
  prop.damaged({result,damage:200,point:zero,normal:zero});
  expect(prop.state.health).toBe(object.health);
  return result;
 };
 object.proofs.collision=true;
 expect(hit(true).removed).toBe(false);expect(object.health).toBe(1000);
 object.proofs.collision=false;object.onlyDamagedByPlayer=true;
 expect(hit(false).removed).toBe(false);expect(object.health).toBe(800);
 expect(object.lastWeaponDamage).toBe(-1);
 expect(hit(true).removed).toBe(true);expect(object.lastWeaponDamage).toBe(50);
 expect(pool.broken).toEqual([{handle:object.handle,justFaces:true}]);
 expect(lookup()).toBeUndefined();
});

test('a forklift contact drains health without breaking cargo or writing a weapon hit',()=>{
 const {pool,object}=fixture(200);
 const prop=scriptVehicleProp(pool,object.handle,{},'playerVehicle',undefined,530)!;
 const result=vehicleObjectDamage(prop.state,1200,prop);
 prop.damaged({result,damage:1200,point:zero,normal:zero});
 expect(prop.state).toMatchObject({health:0,destroyed:false});
 expect(object).toMatchObject({visible:true,usesCollision:true,broken:false,lastWeaponDamage:-1});
 expect(pool.broken).toEqual([]);
 expect(pool.damage(object.handle,50,22,'player',530).removed).toBe(true);
});

test.each([3059,'IMY_SHASH_WALL'])('the palace wall %s requires a SWAT van after health is gone',model=>{
 const pool=new ScmObjects();
 pool.objectInfo=()=>({mass:600,colDamageEffect:200,colDamageMultiplier:1,smashMultiplier:100});
 const o=pool.create(model,zero,{external:false,missionCleanup:true});
 pool.setHealth(o.handle,100);
 pool.damage(o.handle,500,22,'player');
 pool.damage(o.handle,500,51,undefined);
 pool.damage(o.handle,500,50,'vehicle',427);
 expect(o).toMatchObject({health:0,visible:true,broken:false,lastWeaponDamage:-1,usesCollision:true});
 expect(pool.broken).toEqual([]);
 expect(pool.damage(o.handle,50,22,'player',601).removed).toBe(true);
 expect(pool.broken).toEqual([{handle:o.handle,justFaces:false}]);
});

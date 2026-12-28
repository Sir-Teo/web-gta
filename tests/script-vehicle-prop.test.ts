import {expect,test} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {scriptVehicleProp} from '../src/simulation/scriptVehicleProp';
import {vehicleHitsObject,vehicleObjectDamage} from '../src/simulation/nativeObjectDamage';

function fixture(effect=0,mass=50,model:number|string='prop'){
 const pool=new ScmObjects();
 pool.objectInfo=()=>({mass,colDamageEffect:effect,colDamageMultiplier:1,smashMultiplier:1});
 const object=pool.create(model,{x:0,y:0,z:0},{external:false,missionCleanup:false});
 const lookup=(source:'vehicle'|'playerVehicle'|'load'='vehicle')=>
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
 expect(lookup('load')?.mass).toBe(50);
});

test('a frozen, disconnected or attached prop cannot be pushed or lifted',()=>{
 const {pool,object,lookup}=fixture();
 pool.freezePosition(object.handle,true);
 expect(lookup()).toBeUndefined();expect(lookup('load')).toBeUndefined();
 pool.freezePosition(object.handle,false);
 expect(lookup()).toBeDefined();
 object.usesCollision=false;expect(lookup()).toBeUndefined();
 object.usesCollision=true;object.attachedToEntity=true;
 expect(lookup()).toBeUndefined();expect(lookup('load')).toBeUndefined();
});

test.each([3053,'INDUS_MAGNET',3054,'dyn_wreking_ball',3056,'mini_magnet','CJ_PLAYER_HARNESS'])(
 'the rope tool %s remains a vehicle contact but cannot become cargo even when loose',model=>{
  const {lookup}=fixture(0,50,model);
  expect(lookup('vehicle')).toBeDefined();
  expect(lookup('playerVehicle')).toBeDefined();
  expect(lookup('load')).toBeUndefined();
 });

test.each([1301,'heli_magnet',3055,'kmb_shutter'])('the rope tool exceptions leave %s eligible as cargo',model=>{
 expect(fixture(0,50,model).lookup('load')).toBeDefined();
});

test('surface 65 compares the raw float intensity strictly above five and scales the damage only once',()=>{
 const {object,lookup}=fixture(20,1000,1558);
 object.colDamageMultiplier=2;
 const load=lookup('load')!;
 expect(load.damageLoad(5,406,true)).toBe(true);
 expect(load.damageLoad(5+1e-8,406,true)).toBe(true);
 expect(object).toMatchObject({health:1000,lastWeaponDamage:-1});
 expect(load.damageLoad(6,406,true)).toBe(true);
 expect(object).toMatchObject({health:988,lastWeaponDamage:49});
 expect(load.state.health).toBe(988);
 const plain=fixture();
 expect(plain.lookup('load')!.damageLoad(200,406,true)).toBe(true);
 expect(plain.object.health).toBe(1000);
});

test('a surviving vehicle impact and its later load check are independent damage events',()=>{
 const {object,lookup}=fixture(20,1000,1558);
 const prop=lookup()!;
 const result=vehicleObjectDamage(prop.state,25,prop);
 prop.damaged({result,damage:25,point:zero,normal:zero});
 expect(object).toMatchObject({health:975,lastWeaponDamage:50});
 expect(lookup('load')!.damageLoad(25,406,false)).toBe(true);
 expect(object).toMatchObject({health:950,lastWeaponDamage:49});
});

test('forklift load contact drains health even at zero without breaking the crate or writing a weapon hit',()=>{
 const {object,lookup}=fixture(20,1000,1558);
 expect(lookup('load')!.damageLoad(1200,530,true)).toBe(true);
 expect(object).toMatchObject({health:0,usesCollision:true,visible:true,lastWeaponDamage:-1});
});

test('dumper load contacts respect proofs and player attribution, and reject a broken load before attachment',()=>{
 const {pool,object,lookup}=fixture(200);
 const load=lookup('load')!;
 object.proofs.collision=true;
 expect(load.damageLoad(200,406,true)).toBe(true);
 expect(object.health).toBe(1000);
 object.proofs.collision=false;object.onlyDamagedByPlayer=true;
 expect(load.damageLoad(200,406,false)).toBe(true);
 expect(object).toMatchObject({health:800,lastWeaponDamage:-1});
 expect(load.damageLoad(200,406,true)).toBe(false);
 expect(load.state).toMatchObject({destroyed:true,health:0});
 expect(object).toMatchObject({broken:true,usesCollision:false,lastWeaponDamage:49});
 expect(pool.broken).toEqual([{handle:object.handle,justFaces:true}]);
 expect(lookup('load')).toBeUndefined();
});

test('cabin damage honors collision proofs, player attribution and the shared break queue',()=>{
 const {pool,object,lookup}=fixture(200,99999);
 expect(lookup('load')).toBeUndefined();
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

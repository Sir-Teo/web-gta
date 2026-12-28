import {readFileSync} from 'node:fs';
import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {indexObjectData,readObjectData} from '../src/assets/objectData';
import {ScmObjects} from '../src/engine/ScmObjects';
import {bulletHitsObject,newObjectState,objectBulletImpacts,objectDamage} from '../src/simulation/nativeObjectDamage';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
const definitions=indexObjectData(readObjectData(readFileSync('public/play/world/files/object.dat','utf8')));
const weapons=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
function definition(model:string){
 const v=definitions.get(model)!.values;
 return {effect:v.collisionDamageEffect!,colDamageMultiplier:v.collisionDamageMultiplier!,uprootLimit:v.uprootLimit!,mass:v.mass!,gunBreakMode:v.gunBreakMode,smashMultiplier:v.smashMultiplier};
}

test.each([
 ['sm_bevhiltreepv',1,.5,1],['portakabin',200,.01,0],['parkingmeter',0,1,0],['cardboardbox',20,2.5,1],
] as const)('%s uses its live effect and inclusive .5 multiplier gate',(model,effect,multiplier,expected)=>{
 const info=definition(model),state=newObjectState();
 expect(info).toMatchObject({effect,colDamageMultiplier:multiplier});
 const impact=vi.fn(()=>objectDamage(state,50,info.effect,info.colDamageMultiplier));
 expect(objectBulletImpacts(state,info,undefined,impact)).toBe(expected);
 expect(impact).toHaveBeenCalledExactlyOnceWith(false);
 expect(state.health).toBe(1000-50*multiplier);
});

test('each pellet checks health before damage and a discarded prop has no final impact',()=>{
 const state=newObjectState(),info=definition('cardboardbox');
 const impact=vi.fn(()=>objectDamage(state,50,info.effect,info.colDamageMultiplier));
 expect(objectBulletImpacts(state,info,15,impact)).toBe(8);
 expect(state).toMatchObject({destroyed:true,health:0});
 expect(impact).toHaveBeenCalledTimes(8);
 expect(objectBulletImpacts(state,info,undefined,impact)).toBe(0);
 expect(impact).toHaveBeenCalledTimes(8);
 const standing={health:0};
 expect(objectBulletImpacts(standing,info,undefined,()=>{})).toBe(0);
});

test.each([[22,1],[25,16],[27,9]])('weapon %i awards training once per ATM impact including the ordinary centre hit',(id,count)=>{
 const sim=new Simulation(),gun=new WeaponSystem(sim,()=>undefined,()=>undefined),objects=new ScmObjects();
 const info=definition('kmb_atm3');
 objects.objectInfo=()=>({colDamageEffect:info.effect,colDamageMultiplier:info.colDamageMultiplier,mass:info.mass,smashMultiplier:1});
 const o=objects.create('kmb_atm3',{x:0,y:5,z:1},{external:false,missionCleanup:false});
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,-5));
 const box=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.4),body);sim.world.step();
 const practice=vi.fn(),impacts:boolean[]=[];
 try{
  gun.installNative(weapons);gun.inventory.refill();gun.inventory.select(id);gun.aiming=true;gun.onHit=practice;
  gun.onObjectShot=(hit,_point,_incremental,_sniper,weapon,_byPlayer,pellets)=>{
   expect(hit.collider.handle).toBe(box.handle);
   if(weapon===25||weapon===27){
    expect(pellets).toHaveLength(count-1);
    for(const impact of pellets!){
     expect(impact.point.z).toBeCloseTo(-4.6,4);
     expect(impact.normal.z).toBeCloseTo(1,4);
     expect(impact.collider).toBe(box.handle);
    }
   }else expect(pellets).toBeUndefined();
   return objectBulletImpacts(o,info,pellets?.length,pellet=>{
    impacts.push(pellet);
    objects.damage(o.handle,bulletHitsObject(info,true,pellet).damage??50,weapon,'player');
   });
  };
  expect(gun.fire({origin:{x:0,y:1.4,z:0},direction:{x:0,y:0,z:-1}})).toBe(true);
  expect(impacts).toEqual([...Array(count-1).fill(true),false]);
  expect(o.health).toBe(1000-50*count);
  expect(o.lastWeaponDamage).toBe(id);expect(o.usesCollision).toBe(true);
  expect(practice).toHaveBeenCalledTimes(count);
  // A second shooter hits the same prop but cannot advance CJ's skill.
  const finish=gun.prepareNpcBulletImpact({collider:box,timeOfImpact:4.6,normal:{x:0,y:0,z:1},featureType:RAPIER.FeatureType.Face,featureId:0},
   {x:0,y:1.4,z:-4.6},22,{x:0,y:0,z:-1});
  finish?.(false);
  expect(o.health).toBe(1000-50*(count+1));expect(practice).toHaveBeenCalledTimes(count);
 }finally{gun.dispose();sim.dispose();}
});

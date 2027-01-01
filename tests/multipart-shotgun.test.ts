import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Matrix4,Vector3} from 'three';
import {beforeAll,expect,test,vi} from 'vitest';
import {readHandling} from '../src/assets/handling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {installNativeVehicleBody} from '../src/simulation/nativeVehicleBody';
import {readCol} from '../src/assets/col';
import {indexObjectData,readObjectData} from '../src/assets/objectData';
import {ScmObjects} from '../src/engine/ScmObjects';
import {installNativeCollisionMatrix} from '../src/simulation/nativeCollision';
import {bulletHitsObject,objectBulletImpacts} from '../src/simulation/nativeObjectDamage';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>RAPIER.init());
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const v=indexObjectData(readObjectData(readFileSync('public/play/world/files/object.dat','utf8'))).get('cardboardbox')!.values;

test.each(['player','NPC'])('%s shotgun pellets striking different shapes of cardboardbox 1230 destroy the same prop',async shooter=>{
 const col=readCol(await publishedArchiveEntry('dynamic.col')).find(c=>c.name.toLowerCase()==='cardboardbox')!;
 const sim=new Simulation(),gun=new WeaponSystem(sim,()=>undefined,()=>undefined),objects=new ScmObjects();
 const prop=installNativeCollisionMatrix(sim.world,col,new Matrix4().makeRotationX(-Math.PI/2));
 sim.isObjectCollider=handle=>prop.sources.has(handle);
 const info={effect:v.collisionDamageEffect!,colDamageMultiplier:v.collisionDamageMultiplier!,uprootLimit:v.uprootLimit!,mass:v.mass!};
 objects.objectInfo=()=>({colDamageEffect:info.effect,colDamageMultiplier:info.colDamageMultiplier,mass:info.mass,smashMultiplier:1});
 const box=objects.create(1230,{x:0,y:0,z:0},{external:false,missionCleanup:false});
 // Look down +Y in model space. The centre sphere protrudes through the box face.
 const origin=new Vector3(.0026,-.0768,4),direction=new Vector3(0,0,-1);
 const feet={x:origin.x,y:origin.y-1.3,z:origin.z};
 sim.placePlayerFeet(shooter==='player'?feet.x:10,feet.y,feet.z);
 sim.world.step();
 const practice=vi.fn(),health:number[]=[];
 const bulletHit=vi.fn();
 gun.fx={ready:true,gunshot:vi.fn(),bulletHit,areaEffect:vi.fn(),explosion:vi.fn()};
 let contacts=0;
 gun.onHit=practice;
 gun.onObjectShot=(hit,point,_incremental,_sniper,weapon,byPlayer,pellets)=>{
  expect(prop.sources.get(hit.collider.handle)).toMatchObject({kind:'sphere',index:8});
  expect(byPlayer).toBe(shooter==='player');
  contacts=pellets!.length;
  const [centre,...outer]=pellets!;
  expect(centre.point.x).toBeCloseTo(point.x,5);
  expect(centre.point.y).toBeCloseTo(point.y,5);
  const accuracy=(byPlayer?gun.inventory.info(weapon):nativeWeaponInfo(data,weapon,1))!.accuracy;
  const depth=origin.distanceTo(new Vector3().copy(point))*.065/accuracy;
  // The local pellet lines are parallel. The farther box face must not widen
  // the ring, and each hit carries the face normal rather than the sphere's.
  for(const side of outer){
   expect(prop.sources.get(side.collider)).toMatchObject({kind:'box',index:0});
   expect(side.point.z).toBeCloseTo(-col.boxes[0].min[1],5);
   expect(side.normal.z).toBeCloseTo(1,5);
   expect(side.normal).not.toEqual(hit.normal);
   expect(Math.hypot(side.point.x-centre.point.x,side.point.y-centre.point.y)).toBeCloseTo(.84*depth,5);
  }
  return objectBulletImpacts(box,info,contacts,pellet=>{
   objects.damage(box.handle,bulletHitsObject(info,true,pellet).damage??50,weapon,byPlayer?'player':'other');
   health.push(box.health);
  });
 };
 // At this spread all 14 outer rays hit sibling shapes instead of sphere 8.
 const rng=vi.spyOn(Math,'random').mockReturnValue(.8);
 try{
  if(shooter==='player'){
   gun.installNative(data);gun.inventory.refill();gun.inventory.select(25);gun.aiming=true;
   expect(gun.fire({origin,direction})).toBe(true);
  }else{
   const weapon={info:nativeWeaponInfo(data,25,1)!,reloadSeconds:1};
   const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x,feet.y+.9,feet.z));
   const collider=sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body);
   sim.world.step();
   const ped={id:7,health:100,body,collider,actor:{player:{position:feet,heading:Math.PI,crouched:false}},
    weapon,totalAmmo:1,shootingRate:100,gunState:{time:0,active:false,reload:0,rounds:1},
    view:{hand:()=>undefined,playReaction:vi.fn(),update:vi.fn(),hasReaction:()=>false}};
   const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{sim,clock:1,people:[],playerView:()=>undefined,
    gunShot:vi.fn(),prepareBulletImpact:gun.prepareNpcBulletImpact.bind(gun)});
   for(let i=0;i<60&&ped.totalAmmo;i++)crowd.stepPedGun(ped,weapon,origin,new Vector3(origin.x,origin.y,0),[],1/30,true,undefined,false,'point');
   expect(ped.totalAmmo).toBe(0);
  }
  expect(box).toMatchObject({health:0,usesCollision:false,lastWeaponDamage:25});
  expect(contacts).toBe(15);
  expect(bulletHit.mock.calls.map(([,amount])=>amount)).toEqual([...Array(15).fill(2),8]);
  expect(bulletHit.mock.calls.map(([hit])=>prop.sources.get(hit.collider)?.kind)).toEqual(['sphere',...Array(14).fill('box'),'sphere']);
  expect(health).toEqual([875,750,625,500,375,250,125,0]);
  expect(practice).toHaveBeenCalledTimes(shooter==='player'?8:0);
 }finally{rng.mockRestore();prop.dispose();gun.dispose();sim.dispose();}
});

test('one player shell damages each struck panel separately and stops training after the target dies',()=>{
 const sim=new Simulation(),source=readCol(new Uint8Array(readFileSync('tests/fixtures/dragonff-collision-v3.col')))[0];
 const handling=prepareHandling(readHandling('TEST 1000 2000 0 0 0 0 75 .8 .9 .5 5 180 24 10 R P 8 .6 0 35 1.2 .15 .02 .25 -.25 .5 0 .25 .7 12345 0 0 1 2 3').records[0],0);
 const surface=source.spheres[0].surface;
 source.mesh.indices=new Uint32Array();
 source.spheres=[{center:[0,-.06,0],radius:.04,surface}];
 source.boxes=[{min:[-1,-.05,-1],max:[1,.05,1],surface}];
 const installed=installNativeVehicleBody(sim.world,source,handling,{position:{x:0,y:1.7,z:-4},rotation:{x:0,y:0,z:0,w:1}},{friction:.4,restitution:0});
 const hits:string[]=[],vehicle={car:{body:installed.body},body:installed.body,nativeBody:handling.values,
  tyresDontBurst:true,shootWindscreen:()=>false,wrecked:false,health:25,canBeDamaged:true,damage(amount:number,handle:number){
   expect(amount).toBe(10);hits.push(installed.sources.get(handle)!.kind);
   this.health=Math.max(0,this.health-amount);
   return false;
  }};
 const gun=new WeaponSystem(sim,()=>undefined,()=>({cars:[vehicle],boats:[],bikes:[],planes:[]}) as any);
 const origin={x:0,y:1.7,z:0},direction={x:0,y:0,z:-1},practice=vi.fn(),rng=vi.spyOn(Math,'random').mockReturnValue(.8);
 try{
  sim.world.step();
  gun.installNative(data);gun.inventory.refill();gun.inventory.select(25);gun.aiming=true;
  gun.muzzle=()=>origin;gun.onHit=practice;
  expect(gun.fire({origin,direction})).toBe(true);
  expect(hits).toEqual(['sphere',...Array(14).fill('box')]);
  expect(practice).toHaveBeenCalledTimes(3);
  expect(installed.body.linvel().z).toBeCloseTo(-3,4);
 }finally{rng.mockRestore();gun.dispose();sim.dispose();}
});

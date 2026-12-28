import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Vector3} from 'three';
import {beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {objectBulletImpacts} from '../src/simulation/nativeObjectDamage';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {nativeWeaponInfo,nativeWeaponReloadMs,readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>{await RAPIER.init();});
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const hand=new Vector3(10.25,3.2,30),flash=new Vector3(10,3,29.5);
const at={x:10,y:2,z:30};

// Drive the real fire marker. The flash, hand bone and ped origin are deliberately distinct.
function shooter(type:number,skill:1|2=1){
 const info=nativeWeaponInfo(data,type,skill)!;
 const weapon={info,reloadSeconds:nativeWeaponReloadMs(data,info)/1000};
 const view={hand:()=>hand,nodePosition:(node:Vector3)=>node.clone(),hasReaction:()=>false,playReaction:vi.fn(),update:vi.fn()};
 const ped={id:7,health:100,view,weapon,body:{handle:123,isValid:()=>true},collider:{handle:456},gun:{root:{getObjectByName:()=>flash}},
  actor:{player:{position:at,heading:Math.PI/2,crouched:false}},totalAmmo:99,firingWeapon:false,shootingRate:100,
  gunAccuracy:90,gunState:{time:0,active:false,reload:0,rounds:info.clip}};
 const gunShot=vi.fn(),onShot=vi.fn(),onCameraFlash=vi.fn(),onAreaShot=vi.fn(),onProjectileShot=vi.fn();
 const bulletLine=vi.fn(()=>({timeOfImpact:2,collider:{handle:77,parent:()=>null}}));
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{clock:1,catalog:{weaponInfo:(id:number)=>nativeWeaponInfo(data,id,1)},sim:{playerCollider:{handle:0},playerBody:{handle:55}},
  gunShot,onShot,onCameraFlash,onAreaShot,onProjectileShot,bulletLine,damageOtherVehicle:()=>true});
 function shoot(distance=12,target:'ped'|'point'|'player'='ped',handle?:number){
  const eye={...at,y:at.y+1},aim={...eye,z:eye.z-distance};
  for(let i=0;i<60&&!view.update.mock.calls.length;i++)host.stepPedGun(ped,weapon,eye,aim,[],1/30,true,undefined,false,target,handle);
  expect(view.update).toHaveBeenCalledOnce();
 }
 return {host,ped,info,shoot,gunShot,onShot,onCameraFlash,onAreaShot,onProjectileShot,bulletLine};
}

test.each([
 [1,5,false,4],[2,40,false,16],[2,1,true,0],
] as const)('a resupplied skill %i pistol loads at its first marker with %i in reserve', (skill,total,command,remaining)=>{
 const {host,ped,onShot}=shooter(22,skill);
 const burst=command?{shotsLeft:3}:undefined;
 const tick=()=>host.stepPedGun(ped,ped.weapon,at,{...at,z:12},[],1/60,true,burst,command,'point');
 // SetAmmo(0) followed by GrantAmmo updates total without touching the clip.
 ped.gunState.rounds=ped.totalAmmo=0;
 tick();
 ped.totalAmmo=total;
 for(let i=0;i<12;i++)tick();
 expect(ped.gunState).toMatchObject({rounds:0,reload:0});
 expect(onShot).not.toHaveBeenCalled();
 tick();
 expect(onShot).toHaveBeenCalledOnce();
 expect(ped).toMatchObject({totalAmmo:total-1,flash:10000,gunState:{rounds:remaining,reload:0,fireFlags:1}});
});

test.each([[22,1],[23,1],[25,15],[26,15],[27,8]])('NPC %i reports one full hand-to-target event before its %i impact rays',(type,rays)=>{
 const {ped,info,shoot,gunShot,onShot,bulletLine}=shooter(type);
 const random=vi.spyOn(Math,'random').mockReturnValue(.75);
 try{shoot();}finally{random.mockRestore();}
 // FireGun 0x616da0 and FireInstantHit 0x6faad8. Shotgun dispersion applies only to the pellets.
 const spread=rays===1?Math.fround((100-ped.gunAccuracy)/info.accuracy):0;
 const start={x:hand.x,y:hand.y+info.fireOffset[2]+.15,z:hand.z};
 const end={x:expect.closeTo(flash.x+.1*spread),y:expect.closeTo(flash.y+.05*spread),z:expect.closeTo(flash.z-info.weaponRange-.1*spread)};
 expect(gunShot).toHaveBeenCalledExactlyOnceWith(start,type===23,ped.id,end);
 expect(gunShot.mock.invocationCallOrder[0]).toBeLessThan(bulletLine.mock.invocationCallOrder[0]);
 expect(bulletLine).toHaveBeenCalledTimes(rays);
 expect(onShot).toHaveBeenCalledExactlyOnceWith(flash,expect.any(Vector3),type,true,{
  id:'ped:7',position:expect.any(Function),pose:{parent:expect.any(Function),origin:{x:10,y:3,z:30},right:{x:expect.closeTo(0,6),y:0,z:1},start,aim:{x:10,y:3,z:18}},
 });
 // The sound follows the shooter, but the pose stays at the firing marker.
 ped.actor.player.position={...at,x:11};
 expect(onShot.mock.calls[0][4].position()).toEqual({x:11,y:3,z:30});
 expect(onShot.mock.calls[0][4].pose.origin.x).toBe(10);
 expect(onShot.mock.calls[0][4].pose.parent()).toEqual({origin:{x:11,y:3,z:30},heading:Math.PI/2});
 expect(onShot.mock.calls[0][1].distanceTo(flash)).toBeCloseTo(2);
});

test.each([[22,1],[25,15],[26,15],[27,8]])('NPC %i sends only same-object pellets, then the centre hit, without training CJ', (type,rays)=>{
 const {host,shoot,bulletLine,gunShot}=shooter(type);
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const practice=vi.fn(),impacts:boolean[]=[];
 weapons.onHit=practice;
 host.prepareBulletImpact=weapons.prepareNpcBulletImpact.bind(weapons);
 // One spread ray hits a different collider. Only the original target is processed.
 if(rays>1)bulletLine.mockImplementationOnce(()=>({timeOfImpact:2,collider:{handle:77,parent:()=>null}}))
  .mockImplementationOnce(()=>({timeOfImpact:1,collider:{handle:88,parent:()=>null}}));
 weapons.onObjectShot=(hit,centre,_incremental,_sniper,id,player,points)=>{
  expect(hit.collider.handle).toBe(77);expect(id).toBe(type);expect(player).toBe(false);
  if(rays===1)expect(points).toBeUndefined();
  else{
   expect(points).toHaveLength(rays-1);
   expect(points![0].point).toEqual(centre);
   expect(points![1].point).not.toEqual(centre);
  }
  return objectBulletImpacts({health:1000},{effect:1,colDamageMultiplier:1},points?.length,pellet=>impacts.push(pellet));
 };
 try{
  shoot();
  expect(gunShot).toHaveBeenCalledOnce();expect(bulletLine).toHaveBeenCalledTimes(rays);
  expect(impacts).toEqual([...Array(rays-1).fill(true),false]);
  expect(practice).not.toHaveBeenCalled();
 }finally{weapons.dispose();sim.dispose();}
});

test('a short flamethrower loop can return to the same animation time on successive shots',()=>{
 const {shoot,ped,info,onAreaShot}=shooter(37);
 for(let i=0;i<3;i++){
  ped.view.update.mockClear();
  shoot();
  expect(ped.gunState.time).toBe(info.loop.start);
  // The 14 ms data loop still wraps at its native end, while the view
  // stays bound across the intermediate 60 Hz presentation step.
  expect(info.loop.end-info.loop.start).toBeLessThan(1/60);
  expect(ped.view.playReaction).toHaveBeenLastCalledWith('police_fire',info.loop.start+1/30,false,info.loop.start);
 }
 expect(onAreaShot).toHaveBeenCalledTimes(3);
 expect(ped.view.playReaction).toHaveBeenCalledTimes(4);
});

test.each([37,41,42,43])('NPC %i plays its area or photo effect without a gunshot event',type=>{
 const {shoot,ped,gunShot,onShot,onAreaShot,onCameraFlash,bulletLine}=shooter(type);
 shoot();
 if(type===43)expect(onCameraFlash).toHaveBeenCalledExactlyOnceWith(flash);
 else expect(onAreaShot).toHaveBeenCalledExactlyOnceWith(type,{x:10,y:3,z:29.5},{x:10,y:3,z:18},ped.collider.handle);
 expect(ped.totalAmmo).toBe(type===43?99:98);
 expect(ped.firingWeapon).toBe(type!==43);
 expect(bulletLine).not.toHaveBeenCalled();
 expect(onShot).not.toHaveBeenCalled();
 expect(gunShot).not.toHaveBeenCalled();
});

test.each([35,36])('NPC %i rejects a target eight metres from the ped before probing scenery',type=>{
 const {shoot,ped,info,onProjectileShot,gunShot}=shooter(type);
 shoot(8);
 expect(onProjectileShot).not.toHaveBeenCalled();
 expect(gunShot).not.toHaveBeenCalled();
 expect(ped.firingWeapon).toBe(false);
 expect(ped.totalAmmo).toBe(99);
 expect(ped.gunState).toMatchObject({rounds:info.clip,reload:0});
});

test.each(['ped','player','point'] as const)('a guided NPC shot forwards the shooter origin and the assigned %s target',target=>{
 const {shoot,onProjectileShot}=shooter(36);
 onProjectileShot.mockReturnValue(true);
 // A point can have a player raycast behind it. Only an entity order carries a lock.
 shoot(12,target,88);
 expect(onProjectileShot).toHaveBeenCalledOnce();
 expect(onProjectileShot.mock.calls[0][5]).toStrictEqual({origin:{x:10,y:3,z:30},
  target:target==='point'?undefined:target==='player'?55:88});
});

test.each([35,36].flatMap(type=>[false,true].map(blocked=>({type,blocked}))))('NPC $type emits hearing only for a successful launch (blocked=$blocked)',({type,blocked})=>{
 const {shoot,ped,info,onProjectileShot,gunShot,bulletLine}=shooter(type);
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 try{
  const owner=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x,at.y,at.z));
  ped.body=owner;
  if(blocked)sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,.25).setTranslation(flash.x,flash.y,flash.z-5));
  sim.world.step();
  onProjectileShot.mockImplementation((id,from,direction,body,heading,guided)=>weapons.pedProjectileShot(id,from,direction,body,heading,()=>true,guided));
  // Aim along -Z while facing +X. The 1 m launch offset follows the ped's heading.
  shoot(8.01,'point');
  expect(onProjectileShot).toHaveBeenCalledOnce();
  expect(bulletLine).not.toHaveBeenCalled();
  expect(ped.totalAmmo).toBe(blocked?99:98);
  expect(ped.firingWeapon).toBe(!blocked);
  if(blocked){
   expect(weapons.projectiles).toHaveLength(0);
   expect(gunShot).not.toHaveBeenCalled();
   expect(ped.gunState).toMatchObject({rounds:info.clip,reload:0});
   return;
  }
  const muzzle={x:11,y:3,z:29.5};
  const flight=type===36?{kind:'guided',position:{x:10,y:3,z:30},forward:{x:1,y:0,z:expect.closeTo(0)}}:
   {kind:'rocket',position:muzzle,forward:{x:0,y:0,z:-1}};
  expect(weapons.projectiles).toMatchObject([{weapon:type,owner:owner.handle,byPlayer:false,...flight}]);
  expect(gunShot).toHaveBeenCalledExactlyOnceWith(muzzle,false,ped.id);
 }finally{weapons.dispose();sim.dispose();}
});

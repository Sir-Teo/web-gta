import {expect,test,vi} from 'vitest';
import {ANIM_ID} from '../src/combat/nativeDamageAnim';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import type {RotorDisk} from '../src/simulation/nativeRotorDisk';

const disk:RotorDisk={center:{x:1,y:1.7,z:-2},normal:{x:0,y:1,z:0},radius:3};
function fixture(){
 const pose={x:3,y:0,z:-2},spheres=[
  {center:{...pose,y:1.7},radius:.15,piece:9},
  {center:{...pose,y:1.5},radius:.2,piece:3},
 ];
 const view={update:vi.fn(),hasHitSpheres:true,hitSpheres:vi.fn(()=>spheres),
  reactionDuration:()=>1,playReaction:vi.fn(),playHitReaction:vi.fn()};
 const actor={player:{position:pose,speed:0,heading:0}};
 const ped={id:3,actor,view,pedType:'CIVMALE',health:100,armour:0,defendMult:1,down:0,impulse:{x:0,z:0},
  body:{isEnabled:()=>true,setTranslation:vi.fn(),setNextKinematicTranslation:vi.fn()},
  collider:{isEnabled:()=>true,setShape:vi.fn(),setTranslation:vi.fn()}};
 // The aircraft origin and rotor center are on different sides of the actor.
 const aircraft={occupied:true,body:{translation:()=>({x:3,y:5,z:1})}};
 const law={registerCrime:vi.fn()},onKill=vi.fn(),blood=vi.fn(),onScreen=vi.fn(()=>true);
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[ped],law,onKill,onScreen,onRotorBlood:blood,frighten:vi.fn(),hits:0,
 });
 return {actor,ped,view,spheres,aircraft,law,onKill,blood,onScreen,strike:()=>crowd.rotorStrike(disk,aircraft)};
}

test('multiple skinned contacts produce one torso event and one vehicle kill with force away from the aircraft',()=>{
 const f=fixture();
 Object.assign(f.ped,{armour:50,onlyDamagedByPlayer:true,bulletProofVest:true,proofs:{bullet:true},follow:true});
 expect(f.strike()).toBe(1);
 expect(f.view.update).toHaveBeenCalledWith(f.actor,1);
 expect(f.ped).toMatchObject({health:0,armour:0,lastDamagedBy:{car:f.aircraft},lastWeaponDamage:50,
  damageAnimId:ANIM_ID.koSkidBack,air:{vz:250/70,h:{x:0,z:-250/70}}});
 expect(f.onKill).toHaveBeenCalledWith(expect.objectContaining({byPlayer:false,byPlayerVehicle:true,recruit:true}),f.ped);
 expect(f.law.registerCrime).toHaveBeenCalledWith(10,'ped:3',false);
 expect(f.blood).toHaveBeenCalledWith({x:3,y:1.65,z:1.6},{x:0,y:-.01,z:.01},16);
 // BladeColSectorList still pushes a corpse, but AffectsPed rejects a second kill.
 expect(f.strike()).toBe(1);
 expect(f.onKill).toHaveBeenCalledTimes(1);
 expect(f.ped).toMatchObject({air:{vz:500/70,h:{z:-500/70}}});
});

test('the 1000 factor is scaled by defence before armour and a cop contact reports crime 11',()=>{
 const f=fixture();
 Object.assign(f.ped,{pedType:'COP',armour:26,defendMult:.125});
 expect(f.strike()).toBe(1);
 expect(f.ped).toMatchObject({health:1,armour:0,lastWeaponDamage:50});
 expect(f.law.registerCrime).toHaveBeenCalledWith(11,'ped:3',false);
 expect(f.onKill).not.toHaveBeenCalled();
});

test('collision proof preserves health and prior damage attribution but does not stop the physical push',()=>{
 const f=fixture();
 Object.assign(f.ped,{proofs:{collision:true},lastWeaponDamage:22,lastDamagedBy:{player:true}});
 f.onScreen.mockReturnValue(false);
 expect(f.strike()).toBe(1);
 expect(f.ped).toMatchObject({health:100,lastWeaponDamage:22,lastDamagedBy:{player:true},air:{vz:250/70}});
 expect(f.onKill).not.toHaveBeenCalled();
 expect(f.blood).not.toHaveBeenCalled();
});

test('frozen actors take damage without accumulating launch velocity for the next unfrozen frame',()=>{
 const f=fixture();
 const ped=Object.assign(f.ped,{frozen:true,health:4000});
 expect(f.strike()).toBe(1);
 expect(f.strike()).toBe(1);
 expect(ped).toMatchObject({health:2000,impulse:{x:0,z:0},air:undefined});
 expect(f.blood).toHaveBeenCalledTimes(2);
 ped.frozen=false;
 expect(f.strike()).toBe(1);
 expect(ped).toMatchObject({health:1000,air:{vz:250/70,h:{x:0,z:-250/70}}});
});

test('a remote-controlled aircraft has no player driver for invulnerability or crime checks',()=>{
 const f=fixture();f.aircraft.occupied=false;
 Object.assign(f.ped,{onlyDamagedByPlayer:true});
 expect(f.strike()).toBe(1);
 expect(f.ped.health).toBe(100);
 Object.assign(f.ped,{onlyDamagedByPlayer:false});
 expect(f.strike()).toBe(1);
 expect(f.onKill).toHaveBeenCalledWith(expect.objectContaining({byPlayer:false,byPlayerVehicle:false}),f.ped);
 expect(f.law.registerCrime).not.toHaveBeenCalled();
});

test('no capsule fallback, and collision-disabled or unloaded peds are not sampled',()=>{
 const f=fixture();
 f.ped.collider.isEnabled=()=>false;
 expect(f.strike()).toBe(0);
 f.ped.collider.isEnabled=()=>true;f.ped.body.isEnabled=()=>false;
 expect(f.strike()).toBe(0);
 expect(f.view.update).not.toHaveBeenCalled();
 f.ped.body.isEnabled=()=>true;f.view.hasHitSpheres=false;
 expect(f.strike()).toBe(0);
 f.view.hasHitSpheres=true;
 for(const sphere of f.spheres)sphere.center.y=1;
 expect(f.strike()).toBe(0);
 expect(f.onKill).not.toHaveBeenCalled();
 expect(f.blood).not.toHaveBeenCalled();
});

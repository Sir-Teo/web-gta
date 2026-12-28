import {expect,test} from 'vitest';
import {carDamageHost} from '../src/simulation/carDamageHost';
import {WorldBike} from '../src/simulation/WorldBike';

// CQuadBike is a CAutomobile: CAutomobile::VehicleDamage takes a crash out of its health (a quarter of the loss empty,
// half of it with the player aboard), and the hit that would empty it leaves 1.
const crash=(o:{type:string;health?:number;strong?:boolean;onlyPlayer?:boolean;damager?:number;collisionProof?:boolean;damageable?:boolean;occupied?:boolean;change:number})=>{
  const bike=Object.assign(Object.create(WorldBike.prototype),{assets:{vehicle:{type:o.type},handling:{values:{mass:300,collisionDamageMultiplier:1}}},
    modelId:471,wrecked:false,takeLessDamage:o.strong,onlyDamagedByPlayer:o.onlyPlayer,canBeDamaged:o.damageable??true,proofs:{collision:!!o.collisionProof},health:o.health??1000,occupied:!!o.occupied,stepVelocity:{x:o.change,y:0,z:0},
    body:{isEnabled:()=>true,linvel:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})},
    strongestCollision:()=>({intensity:300*o.change/50,normal:{x:-1,y:0,z:0},other:{parent:()=>o.damager===undefined?null:{handle:o.damager,isFixed:()=>false}}})});
  (WorldBike.prototype as any).collisionKnockOff.call(bike);
  return bike.health;
};
test('a quad uses the automobile threshold, a motorcycle uses the fixed bike threshold',()=>{
  // Intensity 300 × 10 / 50 = 60 against the 300 / 1500 × 25 = 5 floor: (60 − 5) × 0.6 = 33, a quarter of it empty.
  expect(crash({type:'quad',change:10})).toBeCloseTo(1000-33/4,6);
  expect(crash({type:'bike',change:10})).toBe(1000-35/4);
});
test('the crash that would empty the quad leaves it at 1',()=>{
  expect(crash({type:'quad',change:10,health:5})).toBe(1);
});

test('a collision-proof or undamageable quad keeps its health in a crash',()=>{
  expect(crash({type:'quad',change:10,collisionProof:true})).toBe(1000);
  expect(crash({type:'quad',change:10,damageable:false})).toBe(1000);
});

test('a protected quad still takes a hit by the player vehicle, including body handle zero',()=>{
  const saved=carDamageHost.playerVehicleBody;
  try{
    const target={type:'quad',change:10,onlyPlayer:true};
    carDamageHost.playerVehicleBody=()=>0;
    expect(crash(target)).toBe(1000);
    expect(crash({...target,damager:3})).toBe(1000);
    expect(crash({...target,damager:0})).toBeCloseTo(1000-33/1.5);
    expect(crash({...target,damager:0,strong:true})).toBeCloseTo(1000-33/12);
    expect(crash({...target,damager:0,collisionProof:true})).toBe(1000);
  }finally{carDamageHost.playerVehicleBody=saved;}
});

import {expect,test,vi} from 'vitest';
import {aiTyreBurstChance,WorldCar} from '../src/simulation/WorldCar';
import {WorldBike} from '../src/simulation/WorldBike';
import {scriptVehicleAttackTarget} from '../src/simulation/scriptVehicleAttackTarget';

// CVehicle::InflictDamage (iOS 0x1004781b4): an AI ped's round on a car's body bursts a tyre with this chance out of 128.
test('the AI tyre-burst chance by weapon, and at most 1 from a shooter on a motorbike',()=>{
 for(const pistolClass of [22,23,25,28,29,32,52])expect(aiTyreBurstChance(pistolClass)).toBe(5);
 expect(aiTyreBurstChance(30)).toBe(10);expect(aiTyreBurstChance(31)).toBe(10);
 expect(aiTyreBurstChance(24)).toBe(64);
 // The sawn-off, the SPAS 12, the rifles and everything else never do.
 for(const none of [0,26,27,33,34,38,51])expect(aiTyreBurstChance(none)).toBe(0);
 expect(aiTyreBurstChance(24,true)).toBe(1);expect(aiTyreBurstChance(26,true)).toBe(0);
});

const impact={x:2,y:55,z:-3},ped={},source={weapon:28,point:impact,byPlayer:false,by:{ped}};
const state=()=>({health:1000,canBeDamaged:true,occupied:false,modelId:400,burstTyreAt:vi.fn()});
test.each([[4,false,true],[5,false,false],[0,true,true],[1,true,false]] as const)(
 'an AI body shot rolls %i out of 128, bike shooter %s', (roll,shooterOnBike,burst)=>{
 const car=state(),rng=vi.spyOn(Math,'random').mockReturnValue(roll/128);
 try{
  WorldCar.prototype.damage.call(car as any,20,undefined,false,undefined,{...source,shooterOnBike});
  expect(car.health).toBe(980);
  expect(rng).toHaveBeenCalledTimes(1);
  expect(car.burstTyreAt).toHaveBeenCalledTimes(Number(burst));
  if(burst)expect(car.burstTyreAt).toHaveBeenCalledWith(impact);
 }finally{rng.mockRestore();}
});
test('damage gates, protected wheels and non-ped hits never take a tyre roll',()=>{
 const rng=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  for(const [flags,change] of [[{proofs:{bullet:true}},{}],[{onlyDamagedByPlayer:true},{}],
   [{occupied:true,health:249},{}],[{tyresDontBurst:true},{}],[{},{byPlayer:true,by:{player:true}}],
   [{},{by:{car:{}}}],[{},{weapon:34}]] as const){
   const car={...state(),...flags};
   WorldCar.prototype.damage.call(car as any,10,undefined,false,undefined,{...source,...change});
   expect(car.burstTyreAt).not.toHaveBeenCalled();
  }
  expect(rng).not.toHaveBeenCalled();
 }finally{rng.mockRestore();}
});
test.each([[false,-3,0,false],[false,0,1,false],[true,-3,2,true],[true,0,3,true]] as const)(
 'body hit forwarded to quad=%s at z=%i picks the native wheel and impulse', (quad,z,wheel,kick)=>{
 const bike=Object.assign(Object.create(WorldBike.prototype),{health:1000,occupied:false,canBeDamaged:true,
  assets:{vehicle:{type:quad?'quad':'bike'}},modelId:quad?471:461,burstTyre:vi.fn(),body:{translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})}});
 const rng=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  scriptVehicleAttackTarget(bike).damage(20,undefined,false,undefined,{...source,point:{...impact,z}});
  expect(bike.burstTyre).toHaveBeenCalledExactlyOnceWith(wheel,kick);
  expect(bike.health).toBe(980);
 }finally{rng.mockRestore();}
});

test('a mounted officer protects the patrol bike except against a motorcycle shooter',()=>{
 const bike=Object.assign(Object.create(WorldBike.prototype),{health:1000,occupied:false,canBeDamaged:true,
  modelId:523,assets:{vehicle:{type:'bike'}},ambientRider:true,burstTyre:vi.fn(),
  body:{translation:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})}});
 const rng=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  bike.damage(20,undefined,false,undefined,source);
  expect(bike.burstTyre).not.toHaveBeenCalled();
  expect(rng).not.toHaveBeenCalled();
  bike.damage(20,undefined,false,undefined,{...source,shooterOnBike:true});
  expect(bike.burstTyre).toHaveBeenCalledExactlyOnceWith(0,false);
  bike.ambientRider=false;
  bike.damage(20,undefined,false,undefined,source);
  expect(bike.burstTyre).toHaveBeenCalledTimes(2);
  expect(bike.health).toBe(940);
 }finally{rng.mockRestore();}
});

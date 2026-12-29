import {expect,test,vi} from 'vitest';
import {WorldCar} from '../src/simulation/WorldCar';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {Simulation} from '../src/simulation/Simulation';

// CAutomobile::ProcessBuoyancy (Android 0x6a73cc–0x6a7530) checks the
// passenger array after the driver, including CJ riding with an NPC.
for(const [kind,prototype] of [['car',WorldCar.prototype],['plane',WorldPlane.prototype],['heli',WorldPlane.prototype]] as const){
 test(kind+' passengers lose breath and drown once per tick just like drivers',()=>{
  const zero=()=>({x:0,y:0,z:0}),body={translation:zero,rotation:()=>({...zero(),w:1}),linvel:zero,angvel:zero,setLinvel(){},setAngvel(){}};
  const handling={buoyancy:16,values:{mass:1500,turnMass:3000,centerOfMassX:0,centerOfMassY:0,centerOfMassZ:0}};
  const player={health:125,breath:5},damagePlayer=vi.fn();
  const sim={player,playerDrownsInWater:true,playerLungCapacity:()=>100,handlePlayerBreath:Simulation.prototype.handlePlayerBreath,damagePlayer};
  const ride=Object.assign(Object.create(prototype),{
   sim,assets:{vehicle:{type:kind},handling,collision:{bounds:{min:[-2,-4,-1],max:[2,4,1]}}},
   ...(kind==='car'?{car:{body},input:{suspension:{}},wheelGround:[false,false,false,false]}:{body,handling,rotorSpeed:0}),
   modelId:kind==='car'?400:kind==='plane'?511:487,water:{touching:true,buoyancy:16},waterLevel:()=>2,
   occupied:false,playerPassengerSeat:0,splashClock:0,splashes:[],
  });
  const step=()=>{ride.floatOnWater(1/50);return [ride.drowning,player.breath];};
  expect(step()).toEqual([true,5]);
  ride.occupied=true;
  expect(step()).toEqual([true,4]);
  ride.occupied=false;ride.playerPassengerSeat=1;
  expect(step()).toEqual([true,3]);
  ride.waterLevel=()=>undefined;
  expect(step()).toEqual([false,3]);
  ride.waterLevel=()=>2;player.breath=0;
  step();
  expect(damagePlayer).toHaveBeenCalledExactlyOnceWith(5,true,{weapon:53},{player:true});
  player.health=0;player.breath=5;
  expect(step()).toEqual([true,5]);
 });
}

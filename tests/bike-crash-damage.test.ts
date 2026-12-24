import {afterEach,expect,test} from 'vitest';
import {carDamageHost} from '../src/simulation/carDamageHost';
import {WorldBike} from '../src/simulation/WorldBike';

const host={...carDamageHost},originalLookup=WorldBike.vehicleByBody;
afterEach(()=>{Object.assign(carDamageHost,host);WorldBike.vehicleByBody=originalLookup;});

// CBike::VehicleDamage, PC 0x6B8EC0 and Android arm64 0x6B5F5C.
function crash(intensity:number,options:{
 player?:boolean;strong?:boolean;health?:number;proof?:boolean;disabled?:boolean;wrecked?:boolean;
 body?:number;up?:number;object?:boolean;onlyPlayer?:boolean;multiplier?:number;
}={}){
 const {body,up=0}=options;
 const bike=Object.assign(Object.create(WorldBike.prototype),{
  assets:{vehicle:{type:'bike'},handling:{values:{mass:500,collisionDamageMultiplier:options.multiplier??1}}},
  modelId:461,health:options.health??1000,onSideStand:true,wrecked:!!options.wrecked,occupied:!!options.player,
  onlyDamagedByPlayer:!!options.onlyPlayer,takeLessDamage:!!options.strong,canBeDamaged:!options.disabled,
  proofs:{collision:!!options.proof},stepVelocity:{x:0,y:0,z:-30},
  body:{isEnabled:()=>true,linvel:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})},
  propFor:()=>options.object?{}:undefined,
  strongestCollision:()=>({intensity,normal:{x:0,y:up,z:Math.sqrt(1-up*up)},
   other:{parent:()=>body===undefined?null:{handle:body,isFixed:()=>false}}}),
  knockOff(){},
 });
 const thrown=bike.collisionKnockOff();
 return {health:bike.health,stand:bike.onSideStand,thrown:!!thrown,weapon:bike.lastWeaponDamage,by:bike.lastDamagedBy};
}

test('bike threshold precedes handling and the first lethal collision leaves one health',()=>{
 expect(crash(25).health).toBe(1000);
 expect(crash(29,{multiplier:2}).health).toBe(998);
 expect(crash(60,{health:5}).health).toBe(1);
 expect(crash(60,{wrecked:true}).health).toBe(1000);
 expect(crash(60,{strong:true}).health).toBeCloseTo(1000-35/12);
});

test('Android reduces player impact before the threshold, independently of rider ejection',()=>{
 expect(crash(300,{player:true})).toEqual({thrown:true,stand:false,health:870});
 expect(crash(300,{player:true,strong:true}).health).toBeCloseTo(1000-260/6);
 carDamageHost.fullCompletion=()=>true;
 expect(crash(300,{player:true}).health).toBeCloseTo(1000-(126-25)/2);
});

test('collision proof keeps health, disabling damage also prevents stand release and ejection',()=>{
 expect(crash(300,{player:true,proof:true})).toEqual({health:1000,thrown:true,stand:false});
 expect(crash(300,{player:true,disabled:true})).toEqual({health:1000,thrown:false,stand:true});
});

test('the upward normal filter applies only to buildings',()=>{
 expect(crash(65,{up:.6}).health).toBe(990);
 expect(crash(65,{up:.61}).health).toBe(1000);
 expect(crash(65,{up:1,object:true}).health).toBe(990);
 expect(crash(65,{up:1,body:5}).health).toBe(990);
});

test('bike contact damage uses the actual rammer even for a player-only weapon target',()=>{
 carDamageHost.playerVehicleBody=()=>0;
 expect(crash(85,{onlyPlayer:true}).health).toBe(985);
 expect(crash(85,{body:0}).health).toBe(960);
 expect(crash(85,{body:0,strong:true}).health).toBe(995);
});

test('a collision-proof bike still records a vehicle impact before rejecting the loss',()=>{
 const car={modelId:400};
 WorldBike.vehicleByBody=handle=>handle===0?car:undefined;
 expect(crash(85,{body:0,proof:true})).toMatchObject({health:1000,weapon:49,by:{car}});
 expect(crash(85,{body:0,disabled:true}).by).toBeUndefined();
});

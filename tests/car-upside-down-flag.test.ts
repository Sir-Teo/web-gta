import {expect,test} from 'vitest';
import {collisionEngineDamage,stepPlayerRollover} from '../src/simulation/nativeCarDamage';
import {WorldCar} from '../src/simulation/WorldCar';

// A car on its roof: a half turn about the forward axis.
const flipped=(extra:object={})=>({wrecked:false,canBeDamaged:true,occupied:false,health:600,
 car:{body:{isEnabled:()=>true,rotation:()=>({x:0,y:0,z:1,w:0}),linvel:()=>({x:0,y:0,z:0})}},...extra} as any);
const step=(car:any,seconds:number)=>(WorldCar.prototype as any).upsideDownDamage.call(car,seconds);

test('a flipped car loses 4 health a frame unless SET_UPSIDEDOWN_CAR_NOT_DAMAGED set bDoesNotGetDamagedUpsideDown',()=>{
 const plain=flipped();step(plain,1);expect(plain.health).toBe(400);
 const kept=flipped({noUpsideDownDamage:true});step(kept,1);expect(kept.health).toBe(600);
});

// FindPlayerVehicle includes a passenger seat: VehicleDamage's flipped-car drain skips the car CJ rides in, and only
// the player's counter (CPlayerInfo::Process) caps its health at 249 once it has sat on its roof a while.
test('a flipped car carrying CJ as a passenger is not drained like an empty one',()=>{
 const ride=Object.assign(Object.create(WorldCar.prototype),flipped({playerPassengerSeat:1,engineStatus:0}));
 step(ride,1);expect(ride.health).toBe(600);
 let count=0;
 for(let frame=1;frame<=127;frame++)count=stepPlayerRollover(count,frame,ride);
 expect(count).toBe(6);expect(ride.health).toBe(600);
 expect(stepPlayerRollover(count,128,ride)).toBe(8);expect(ride.health).toBe(249);expect(ride.engineStatus).toBe(225);
});

// Both the continuous drain and the recorded contact are in the
// zero-explicit-impulse branch of CAutomobile::VehicleDamage.
function contact(extra:object,upright=false){
 const car=Object.assign(Object.create(WorldCar.prototype),flipped(extra));
 car.mass=1500;car.collisionDamageMultiplier=1;car.boundsMaxX=1;
 car.car.body.translation=()=>({x:0,y:0,z:0});
 if(upright)car.car.body.rotation=()=>({x:0,y:0,z:0,w:1});
 car.pedestrianImpact={intensity:180,point:{x:1,y:0,z:0},normal:{x:-1,y:0,z:0},piece:0,pedestrian:{normalShift:0}};
 car.collisionDamage(undefined);
 expect(car.damageIntensity).toBe(180);
 expect(car.pedestrianImpact).toBeUndefined();
 return car.health;
}

test.each(['remoteControlled','drowning','noUpsideDownDamage'])('flipped %s cars skip the drain and contact damage only while inverted',flag=>{
 const extra={[flag]:true},car=flipped(extra);
 step(car,1);
 expect(car.health).toBe(600);
 expect(contact(extra)).toBe(600);
 expect(contact(extra,true)).toBeLessThan(600);
});

test('the inverted-car exemption excludes the vehicle carrying CJ, including a passenger seat',()=>{
 expect(contact({})).toBeLessThan(600);
 const passenger={playerPassengerSeat:1};
 expect(contact({...passenger,noUpsideDownDamage:true})).toBe(contact(passenger));
 expect(contact({...passenger,drowning:true})).toBeLessThan(600);
});

test('a wet wheel alone does not suppress damage or reset the player counter',()=>{
 const wet={inWater:true,drowning:false},car=flipped(wet);
 step(car,1);expect(car.health).toBe(400);
 expect(contact(wet)).toBeLessThan(600);
 const ride={...car,body:car.car.body};
 expect(stepPlayerRollover(4,32,ride)).toBe(6);
 expect(stepPlayerRollover(4,32,{...ride,drowning:true})).toBe(0);
 expect(stepPlayerRollover(4,32,{...ride,submergedInWater:true})).toBe(0);
});

test('only a sampling frame can clear the player count or cap vehicle health',()=>{
 const ride={body:flipped().car.body,health:600,canBeDamaged:false};
 expect(stepPlayerRollover(6,31)).toBe(6);
 expect(stepPlayerRollover(6,32)).toBe(0);
 expect(stepPlayerRollover(6,32,ride)).toBe(8);
 expect(ride.health).toBe(600);
 ride.canBeDamaged=true;ride.health=117;
 expect(stepPlayerRollover(8,64,ride)).toBe(10);
 expect(ride.health).toBe(117);
});

test('player rollover uses strict roof and 3D speed thresholds',()=>{
 const ride={body:flipped().car.body,health:600,canBeDamaged:true};
 ride.body.linvel=()=>({x:0,y:2.5,z:0});
 expect(stepPlayerRollover(4,32,ride)).toBe(0);
 ride.body.linvel=()=>({x:0,y:2.499,z:0});
 expect(stepPlayerRollover(4,32,ride)).toBe(6);
 ride.body.rotation=()=>({x:0,z:Math.sqrt(.75)});
 expect(stepPlayerRollover(4,32,ride)).toBe(5);
 ride.body.rotation=()=>({x:0,z:0});
 expect(stepPlayerRollover(4,32,ride)).toBe(0);
});

test('the player cap clears aircraft fire credit and leaves boat engines alone',()=>{
 let byPlayer=true;
 const plane={health:224,engineStatus:225,canBeDamaged:true,body:flipped().car.body,clearFireCreator(){byPlayer=false;}};
 stepPlayerRollover(6,32,plane);
 expect(byPlayer).toBe(false);expect(plane.health).toBe(224);
 const boat={health:400,canBeDamaged:true,body:plane.body};
 stepPlayerRollover(6,32,boat);
 expect(boat.health).toBe(249);expect(boat).not.toHaveProperty('engineStatus');
});

test('collision engine status uses the BF Injection smoke bands and resets the timer only on ignition',()=>{
 const car={modelId:424,health:600,engineStatus:0,burnTimer:1};
 const hit=(health:number)=>{car.health=health;collisionEngineDamage(car);return car.engineStatus;};
 expect([600,599,400,399,250].map(hit)).toEqual([0,100,100,200,200]);
 expect(car.burnTimer).toBe(1);expect(hit(249)).toBe(225);
 expect(car.burnTimer).toBe(0);car.burnTimer=3;
 expect(hit(240)).toBe(225);expect(car.burnTimer).toBe(3);
 car.modelId=492;car.engineStatus=0;expect(hit(399)).toBe(0);
});

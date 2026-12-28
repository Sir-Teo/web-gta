import {expect,test,vi} from 'vitest';
import {EVENT} from '../src/ped/nativeDecisionMaker';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {WorldTraffic} from '../src/simulation/WorldTraffic';
import type {VehicleMeleeHit} from '../src/simulation/WorldCar';

function trafficFixture(){
 const velocity={x:0,y:0,z:0};
 const car:any={autopilot:{},car:{body:{linvel:()=>velocity,angvel:()=>({x:0,y:0,z:0}),rotation:()=>({x:0,y:0,z:0,w:1})}}};
 const driver:any={car,health:90,armour:16};
 const traffic:any=Object.assign(Object.create(WorldTraffic.prototype),{
  drivers:[driver],motorcycleDrivers:[],elapsed:0,fleet:{},driverDecisionMaker:()=>3,random:()=>.9,
  onDriverVehicleEvent:vi.fn(),onRoadRage:vi.fn(),onLeaveCarAndFight:vi.fn(),onLeaveCarAndFlee:vi.fn(),
 });
 traffic.connectDriver(driver);
 return {traffic,driver,car,velocity};
}

test.each([0,1,5,15,46])('a tough driver brakes and exits to fight the melee attacker (weapon %i)',weapon=>{
 const {traffic,driver,car,velocity}=trafficFixture(),source={ped:{health:100}};
 velocity.x=.501;
 car.onWeaponDamage('ped',{weapon,source});
 expect(traffic.onDriverVehicleEvent).toHaveBeenCalledExactlyOnceWith(car,EVENT.vehicleDamageWeapon);
 traffic.beforeStep(1/60);
 expect(car.autopilot).toMatchObject({brake:1,throttle:0});
 expect(traffic.onLeaveCarAndFight).not.toHaveBeenCalled();
 expect(driver.fleeScene).toBeFalsy();
 velocity.x=.5;
 traffic.beforeStep(1/60);
 expect(traffic.onLeaveCarAndFight).toHaveBeenCalledExactlyOnceWith(car,source);
 expect(driver.fightWait).toBeUndefined();
 expect(traffic.onRoadRage).not.toHaveBeenCalled();
});

test.each(['tyre','bullet','gun butt'] as const)('a %s still triggers flight instead of an unarmed fight',kind=>{
 const {traffic,car,driver}=trafficFixture();
 if(kind==='tyre')car.onTyreShot('player');
 else car.onWeaponDamage('player',kind==='gun butt'?{weapon:22,source:{player:true}}:undefined);
 expect(driver.fleeScene).toBe(true);
 expect(driver.fightWait).toBeUndefined();
 expect(traffic.onLeaveCarAndFight).not.toHaveBeenCalled();
});

test('the weak driver can still flee on foot and the rammed driver can still start road rage',()=>{
 const {traffic,car}=trafficFixture();
 traffic.driverDecisionMaker=()=>4;
 car.onWeaponDamage('player',{weapon:0,source:{player:true}});
 expect(traffic.onLeaveCarAndFlee).toHaveBeenCalledExactlyOnceWith(car);
 const other=trafficFixture();
 other.traffic.driverDecisionMaker=()=>2;
 other.traffic.random=()=>.7;
 other.car.onCollisionDamage(20,true);
 other.traffic.beforeStep(1/60);
 expect(other.traffic.onRoadRage).toHaveBeenCalledExactlyOnceWith(other.car);
 expect(other.traffic.onLeaveCarAndFight).not.toHaveBeenCalled();
});

test.each(['target gone','driver replaced','script controls driver'])('no handoff while slowing if %s',kind=>{
 const {traffic,driver,car,velocity}=trafficFixture();
 velocity.x=3;
 car.onWeaponDamage('player',{weapon:0,source:{player:true}});
 traffic.beforeStep(1/60);
 expect(driver.fightWait).toEqual({player:true});
 if(kind==='target gone')traffic.fightTargetActive=()=>false;
 if(kind==='driver replaced')car.occupied=true;
 if(kind==='script controls driver')driver.occupantDriving=()=>true;
 velocity.x=0;
 car.holdForEntry=true;
 traffic.beforeStep(1/60);
 expect(driver.fightWait).toBeUndefined();
 expect(traffic.onLeaveCarAndFight).not.toHaveBeenCalled();
});

test.each(['CJ','NPC','removed NPC','dead NPC','dead CJ'])('the exit keeps the intended target through delayed model loading (%s)',kind=>{
 const attacker={health:100},player={health:100},driver:any={pedType:'CIVMALE',health:90,retaliate:0,loiter:true};
 const source:VehicleMeleeHit['source']=kind.includes('CJ')?{player:true}:{ped:attacker};
 let loaded!:(p:typeof driver)=>void;
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player},people:[attacker],giveWeapon:vi.fn(),
  spawnFromCar:vi.fn((_model,_at,_heading,_gang,_flee,after)=>{loaded=after;return true;}),
 });
 const at={x:10,y:2,z:20},vitals={health:90,armour:16},settled=vi.fn();
 expect(world.spawnFightingDriver('MALE01',at,1,source,vitals,settled)).toBe(true);
 expect(world.spawnFromCar).toHaveBeenCalledWith('MALE01',at,1,undefined,0,expect.any(Function),vitals,settled);
 if(kind==='removed NPC')world.people.length=0;
 if(kind==='dead NPC')attacker.health=0;
 if(kind==='dead CJ')player.health=0;
 loaded(driver);
 expect(world.giveWeapon).not.toHaveBeenCalled();
 expect(driver.loiter).toBe(false);
 if(kind==='CJ'||kind==='NPC'){
  expect(driver.retaliate).toBeGreaterThan(0);
  expect(driver.foe).toBe(kind==='CJ'?undefined:attacker);
  expect(driver.killResponse).toEqual({owner:{type:EVENT.vehicleDamageWeapon,source:driver.foe},target:driver.foe});
 }else{
  expect(driver.retaliate).toBe(0);
  expect(driver.killResponse).toBeUndefined();
 }
});

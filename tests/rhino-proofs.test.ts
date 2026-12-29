import {expect,test} from 'vitest';
import {parkedCarEntry} from './carEntryFixture';
import {storeVehicle} from '../src/simulation/storedVehicles';
import {STORED_CAR} from '../src/engine/ScmGarages';

test('a new Rhino starts bullet and explosion proof but fire and script overrides still apply',async()=>{
 const {car}=await parkedCarEntry(432,1);
 const health=car.health;
 car.damage(75,undefined,false,undefined,{weapon:31});
 car.damage(600,undefined,true);
 expect(car.health).toBe(health);
 expect(car.proofs).toEqual({bullet:true,fire:false,explosion:true,collision:false,melee:false});
 expect(storeVehicle(car).flags&31).toBe(STORED_CAR.bulletProof|STORED_CAR.explosionProof);
 car.damage(20,undefined,false,undefined,{kind:'fire',weapon:37});
 expect(car.health).toBe(health-20);
 car.proofs={bullet:false,fire:false,explosion:false,collision:false,melee:false};
 car.damage(75,undefined,false,undefined,{weapon:31});
 car.damage(50,undefined,true);
 expect(car.health).toBe(health-145);
});

test('an ordinary police car remains vulnerable to bullets and explosions',async()=>{
 const {car}=await parkedCarEntry(596,1);
 const health=car.health;
 car.damage(75,undefined,false,undefined,{weapon:31});
 car.damage(50,undefined,true);
 expect(car.health).toBe(health-125);
});

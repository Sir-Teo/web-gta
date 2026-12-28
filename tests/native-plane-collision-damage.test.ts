import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {indexFlyingHandling} from '../src/assets/flyingHandling';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {nativePlaneCollisionDamage} from '../src/simulation/nativePlaneCollisionDamage';

const handling=readHandling(readFileSync('public/play/world/files/vehicles/handling.cfg','utf8'));
const flying=indexFlyingHandling(handling.supplements);

function plane(model:string){
 const record=handlingForWorldVehicle(handling.records.find(h=>h.name===model)!);
 const {mass,collisionDamageMultiplier}=prepareHandling(record,flying.get(model)!.handlingId).values;
 return {mass,collisionDamageMultiplier,health:1000,playerVehicle:false,hitByPlayerVehicle:false};
}

test('a player Rustler loses health below both car and plane component damage thresholds',()=>{
 const self={...plane('RUSTLER'),playerVehicle:true};
 expect(nativePlaneCollisionDamage({...self,intensity:0})).toEqual({health:1000,blowUp:false});
 // Prepared handling is .75 * 2000 / 5000, halved for the player.
 expect(nativePlaneCollisionDamage({...self,intensity:20})).toEqual({health:997,blowUp:false});
});

test.each([
 {playerVehicle:true,hitByPlayerVehicle:false,takeLessDamage:false,loss:45},
 {playerVehicle:true,hitByPlayerVehicle:false,takeLessDamage:true,loss:15},
 {playerVehicle:false,hitByPlayerVehicle:true,takeLessDamage:false,loss:60},
 {playerVehicle:false,hitByPlayerVehicle:true,takeLessDamage:true,loss:7.5},
 {playerVehicle:false,hitByPlayerVehicle:false,takeLessDamage:false,loss:22.5},
])('the vehicle share of 90 raw collision damage is $loss',({loss,...flags})=>{
 const input={...plane('RUSTLER'),...flags,intensity:300};
 expect(nativePlaneCollisionDamage(input)).toEqual({health:1000-loss,blowUp:false});
});

test.each([['RCBARON',50],['RUSTLER',2500],['HYDRA',4500],['SHAMAL',7500]] as const)(
 'the %s requests destruction strictly above %i even with ample health',(name,threshold)=>{
 const input=plane(name);
 const exact=nativePlaneCollisionDamage({...input,intensity:threshold});
 expect(exact.blowUp).toBe(false);
 expect(exact.health).toBeGreaterThan(1);
 const next=new Uint32Array(new Float32Array([threshold]).buffer);
 next[0]++;
 const above=nativePlaneCollisionDamage({...input,intensity:new Float32Array(next.buffer)[0]});
 expect(above.blowUp).toBe(true);
 expect(above.health).toBeGreaterThan(1);
});

test('positive health reaching one calls BlowUpCar, with a one-health floor only on depletion',()=>{
 // An exactly representable three-point loss isolates the <= 1 comparison.
 const input={...plane('RUSTLER'),playerVehicle:true,intensity:24,collisionDamageMultiplier:.25};
 expect(nativePlaneCollisionDamage({...input,health:4.25})).toEqual({health:1.25,blowUp:false});
 expect(nativePlaneCollisionDamage({...input,health:4})).toEqual({health:1,blowUp:true});
 expect(nativePlaneCollisionDamage({...input,health:3.75})).toEqual({health:.75,blowUp:true});
 expect(nativePlaneCollisionDamage({...input,health:2})).toEqual({health:1,blowUp:true});
});

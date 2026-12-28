import {expect,onTestFinished,test,vi} from 'vitest';
import {NATIVE_MELEE_COMBOS} from '../src/simulation/nativeMelee';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {parkedCarEntry} from './carEntryFixture';

async function fixture(){
 const {sim,car}=await parkedCarEntry(492,5);
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set([car]),boats:new Set()}));
 onTestFinished(()=>weapons.dispose());
 const crime=vi.fn(),event=vi.fn(),noise=vi.fn();
 weapons.onCrime=crime;weapons.onMeleeNoise=noise;car.onWeaponDamage=event;
 Object.assign(sim.player.position,{x:-1.62,y:4.35,z:-.25});
 sim.player.heading=Math.PI/2;
 sim.world.step();
 const strike=(combo='UNARMED',weapon=0,target?:number)=>{
  const stage=NATIVE_MELEE_COMBOS[combo].stages[0];
  weapons['resolveStrike']({remaining:0,weapon,damage:stage.damage,move:0,stage,combo,target});
 };
 return {car,sim,weapons,crime,event,noise,strike};
}

test('the cached car list controls contact even when the world query still sees the vehicle',async()=>{
 const {car,weapons,crime,event,noise,strike}=await fixture();
 weapons.meleeVehicles=()=>[undefined];
 strike();
 expect(car.health).toBe(1000);
 expect(crime).not.toHaveBeenCalled();
 expect(event).not.toHaveBeenCalled();
 weapons.meleeVehicles=()=>[undefined,car];
 strike('UNARMED',0,123);
 expect(car.health).toBe(997.6061401367188);
 expect(crime.mock.calls).toEqual([[21,`car:${car.body.handle}`]]);
 expect(event.mock.calls).toEqual([['player',{weapon:0,source:{player:true}}]]);
 expect(noise.mock.calls.map(call=>call[0])).toEqual([40,40]);
});

test('the attached player cannot wound the car but still generates the hit event and crime',async()=>{
 const {car,weapons,crime,event,strike}=await fixture();
 const impact=vi.fn();weapons.onMeleeCarImpact=impact;
 weapons.meleeAttachedTo=vehicle=>vehicle===car;
 strike();
 expect(car.health).toBe(1000);
 expect(car.lastWeaponDamage).toBe(-1);
 expect(car.damageState.doors[2]).toBe(0);
 expect(impact).toHaveBeenCalledOnce();
 expect(impact.mock.calls[0][1].x).toBeLessThan(0);
 expect(crime.mock.calls).toEqual([[21,`car:${car.body.handle}`]]);
 expect(event.mock.calls).toEqual([['player',{weapon:0,source:{player:true,attached:true}}]]);
});

test('the player strike keeps fractional strength through vehicle contact and samples adrenaline again on the next swing',async()=>{
 const {car,sim,weapons,strike}=await fixture();
 weapons.playerBuild=()=>({fat:0,muscle:0});
 const contact=vi.spyOn(car,'fightHit');
 strike('BBALLBAT',5);
 sim.player.adrenaline=1;
 strike('BBALLBAT',5);
 expect(contact.mock.calls.map(row=>row[3])).toEqual([14.802632331848145,50]);
});

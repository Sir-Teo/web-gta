import {expect,test,vi} from 'vitest';
import {scriptRiderShot,type ScriptRiderDamageState} from '../src/vehicle/scriptRiderShot';
import {CarEntry} from '../src/simulation/CarEntry';

function fixture(role:string,health:number,armour:number){
 const killed=vi.fn(),state:ScriptRiderDamageState={health,armour,defendMult:1.1,invulnerable:false};
 if(role==='script')return {state:()=>state,kill:killed,hit:(friendly=false,force=false,damage=25,attacker?:object,weapon=22)=>scriptRiderShot(state,damage,weapon,friendly,killed,{friendlyFire:friendly,forceDeath:force,source:attacker&&{ped:attacker}})};
 const car={disposed:false,wrecked:false,modelFlags:0,maximumPassengers:3,animGroup:{},assets:{handling:{values:{seatOffset:.3}}},car:{body:{handle:10,translation:()=>({x:0,y:2,z:0}),linvel:()=>({x:0,y:0,z:5})},nativeFramePosition:(name:string)=>({x:.5,y:name==='ped_backseat'?-1:1,z:.2})},seat:()=>({x:.5,y:1,z:.2}),worldPoint:(p:any)=>({x:p.x,y:p.z,z:-p.y}),heading:()=>0,canStepOut:()=>false,speed2D:()=>0};
 const entry=new CarEntry({world:{castRay:()=>null},playerCollider:{}} as any,{slot:()=>undefined} as any),rider={modelRef:'MALE01',seat:2 as const,follow:true,keep:state};entry.crowd={followers:()=>[],boardPassenger:()=>undefined,spawnPassenger:()=>true};entry.onPassengerKilled=killed;entry.car=car as any;entry.phase='seated';entry.passengers.push(rider);entry.stepPassengers(0);
 return {state:()=>rider.keep,kill:killed,hit:(friendly=false,force=false,damage=25,attacker?:object,weapon=22)=>entry.passengerShot(car as any,2,damage,friendly,force,{weapon,piece:force?9:3,creator:friendly?'ped':'remote',attacker})};
}
for(const role of ['script','recruit']){
 test(`${role} records an armour-only hit, then preserves its attacker on a source-less hit`,()=>{
  const f=fixture(role,100,40),attacker={};
  expect(f.hit(false,false,25,attacker)).toBe('hit');
  expect(f.state()).toMatchObject({health:100,armour:12.5,lastWeaponDamage:22});
  expect(f.state().lastDamagedBy?.ped).toBe(attacker);
  expect(f.hit(false,false,25,undefined,31)).toBe('hit');
  expect(f.state()).toMatchObject({health:85,armour:0,lastWeaponDamage:31});
  expect(f.state().lastDamagedBy?.ped).toBe(attacker);
 });
 test(`${role} accepts a zero response without replacing either tracking field`,()=>{
  const f=fixture(role,100,40),prior={ped:{}};
  Object.assign(f.state(),{lastDamagedBy:prior,lastWeaponDamage:31});
  expect(f.hit(false,false,0,{})).toBe('hit');
  expect(f.state().lastDamagedBy).toBe(prior);
  expect(f.hit(true,false,0)).toBe('hit');
  expect(f.state()).toMatchObject({health:100,armour:40,lastWeaponDamage:31});
  expect(f.state().lastDamagedBy).toBe(prior);
  expect(f.kill).not.toHaveBeenCalled();
 });
 test(`${role} records a positive factor even when health rounds back to its previous value`,()=>{
  const f=fixture(role,100,0);
  expect(f.hit(true,false,1e-6)).toBe('hit');
  expect(f.state()).toMatchObject({health:100,lastWeaponDamage:22,lastDamagedBy:{player:true}});
 });
 for(const force of [false,true])test(`${role} records the remaining health on a zero-factor ${force?'forced':'sub-one HP'} death`,()=>{
  const f=fixture(role,force?100:.5,40),attacker={};
  expect(f.hit(false,force,0,attacker)).toBe('killed');
  expect(f.state()).toMatchObject({health:0,armour:40,lastWeaponDamage:22});
  expect(f.state().lastDamagedBy?.ped).toBe(attacker);
  expect(f.kill).toHaveBeenCalledOnce();
 });
 test(`${role} retains exactly one HP after native weakness`,()=>{const f=fixture(role,28.5,0);expect(f.hit()).toBe('hit');expect(f.state().health).toBe(1);expect(f.kill).not.toHaveBeenCalled();});
 test(`${role} armour retains its native float remainder`,()=>{const f=fixture(role,100,40);expect(f.hit()).toBe('hit');expect(f.state().health).toBe(100);expect(f.state().armour).toBe(12.5);});
 test(`${role} partial armour crosses to exactly one HP`,()=>{const f=fixture(role,1.5,27);expect(f.hit()).toBe('hit');expect(f.state().health).toBe(1);expect(f.state().armour).toBe(0);});
 test(`${role} native player friendly scaling retains one HP`,()=>{const f=fixture(role,3.75,0);expect(f.hit(true)).toBe('hit');expect(f.state().health).toBe(1);expect(f.kill).not.toHaveBeenCalled();});
 test(`${role} below-one damage still kills once`,()=>{const f=fixture(role,28,0);expect(f.hit()).toBe('killed');expect(f.state().health).toBe(0);f.hit();expect(f.kill).toHaveBeenCalledOnce();});
 test(`${role} forced head death retains native armour spending`,()=>{const f=fixture(role,5000,40);expect(f.hit(false,true)).toBe('killed');expect(f.state().health).toBe(0);expect(f.state().armour).toBe(12.5);expect(f.kill).toHaveBeenCalledOnce();});
 test(`${role} proof rejection precedes native arithmetic`,()=>{const f=fixture(role,28.5,40);f.state().proofs={bullet:true,fire:false,explosion:false,collision:false,melee:false};expect(f.hit()).toBeUndefined();expect(f.state().health).toBe(28.5);expect(f.state().armour).toBe(40);expect(f.kill).not.toHaveBeenCalled();});
}

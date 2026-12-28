import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {Progression} from '../src/simulation/Progression';
import {WeaponSystem,type SeatedTarget} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
function shot(weapon:number,mode:'foot'|'rider'|'occupant'|'miss'|'tyre'|'bikes'|'boats'|'planes',random:number,crew=false,flags:{proofs?:{bullet:boolean};health?:number;canBeDamaged?:boolean;wrecked?:boolean}={}){
 const sim=new Simulation(),origin={x:0,y:1.7,z:0},direction={x:0,y:0,z:-1};
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,mode==='rider'||mode==='miss'?5:-5));
 const collider=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.6,1,.4),body);sim.world.step();
 const ped={collider,health:100,follow:crew,...flags},people={people:[ped]} as unknown as WorldPedestrians;
 const damage=vi.fn((handle:number,amount:number)=>{
  if(ped.proofs)return WorldPedestrians.prototype.damageCollider.call(people,handle,amount,direction);
  ped.health=0;return true;
 });
 const crowd={targets:()=>[],frighten(){},trainsSkill:WorldPedestrians.prototype.trainsSkill.bind(people),damageCollider:damage};
 const vehicle={car:{body},body,damage:vi.fn(()=>false),health:1000,canBeDamaged:true,wrecked:false,tyresDontBurst:true,...flags};
 const fleet=['bikes','boats','planes'].includes(mode)?{cars:[],boats:[],[mode]:[vehicle]}:undefined;
 const weapons=new WeaponSystem(sim,()=>fleet?undefined:crowd,()=>fleet as any),progression=new Progression(weapons.inventory,sim);
 const seated=vi.fn((_target:unknown,_damage:number)=>ped.proofs?undefined:'killed' as const),burstTyre=vi.fn(()=>true);
 const practice=vi.fn((id:number)=>progression.hit(id)),rng=vi.spyOn(Math,'random').mockReturnValue(random);
 try{
  weapons.installNative(data);weapons.inventory.refill();weapons.inventory.select(weapon);weapons.aiming=true;
  (weapons as any).aimSpread=(v:unknown)=>v;weapons.muzzle=()=>origin;weapons.onHit=practice;
  if(mode==='rider'||mode==='occupant'){
   const target:SeatedTarget<any>={car:{car:{body}},seat:0,kind:'script',local:{x:0,y:0,z:0},crew,noCriticalHits:true,rider:ped,
    head:{x:0,y:1.6,z:-5},bike:mode==='rider',hitSpheres:mode==='rider'?()=>[{center:{...origin,z:-5},radius:.2,piece:3}]:undefined};
   weapons.seatedPeds=()=>[target];weapons.onSeatedShot=seated;
  }
  if(mode==='tyre')(weapons as any).tyreHit=()=>({t:3,wheel:0,car:{...vehicle,burstTyre}});
  const base=weapons.inventory.info()!.damage;
  expect(weapons.fire({origin,direction})).toBe(true);
  return {damage,seated,burstTyre,practice,base,vehicle,ped,skill:weapons.inventory.practice.get(weapon)};
 }finally{rng.mockRestore();weapons.dispose();sim.dispose();}
}

test.each([[25,15,.6],[26,15,.45],[27,8,.6]])('shotgun %i trains every contact on a living target even on a lethal shell', (weapon,count,rate)=>{
 const s=shot(weapon,'foot',.1);
 expect(s.damage).toHaveBeenCalledOnce();expect(s.damage.mock.calls[0][1]).toBe(count*s.base);
 expect(s.practice).toHaveBeenCalledTimes(count);expect(s.skill).toBeCloseTo(count*rate);
});
test.each(['rider','occupant'] as const)('%s training uses only intersecting pellets and preserves single damage dispatch',mode=>{
 // On the centre line the head is 5 m away, radius .2 m. The two spreads either fit or clear that sphere.
 for(const [random,count] of [[.1,15],[.99,1]]){
  const s=shot(25,mode,random);
  expect(s.damage).not.toHaveBeenCalled();expect(s.seated).toHaveBeenCalledOnce();
  expect(s.seated.mock.calls[0][1]).toBe(s.base*(mode==='rider'?count:1));
  expect(s.practice).toHaveBeenCalledTimes(count);
 }
});
test('a shotgun miss or group member earns no skill and a burst tyre trains once',()=>{
 expect(shot(25,'miss',.1).practice).not.toHaveBeenCalled();
 for(const mode of ['rider','occupant','foot'] as const)expect(shot(25,mode,.1,true).practice).not.toHaveBeenCalled();
 const s=shot(25,'tyre',.1);expect(s.burstTyre).toHaveBeenCalledOnce();expect(s.practice).toHaveBeenCalledExactlyOnceWith(25);
 const proof=shot(25,'tyre',.1,false,{proofs:{bullet:true}});
 expect(proof.burstTyre).toHaveBeenCalledOnce();expect(proof.practice).not.toHaveBeenCalled();
});
test.each(['bikes','boats','planes'] as const)('%s use the same pre-damage health and proof gates as cars',mode=>{
 const ordinary=shot(27,mode,.1);
 expect(ordinary.vehicle.damage).toHaveBeenCalledOnce();
 expect(ordinary.practice).toHaveBeenCalledTimes(8);
 for(const flags of [{proofs:{bullet:true}},{canBeDamaged:false},{health:0},{wrecked:true}]){
  expect(shot(27,mode,.1,false,flags).practice).not.toHaveBeenCalled();
 }
});
test.each([22,25])('weapon %i checks living ped eligibility before bullet proofing rejects damage',weapon=>{
 for(const mode of ['foot','rider','occupant'] as const){
  const s=shot(weapon,mode,.1,false,{proofs:{bullet:true}});
  if(mode==='foot')expect(s.damage).toHaveReturnedWith(false);
  else expect(s.seated).toHaveReturnedWith(undefined);
  expect(s.ped.health).toBe(100);expect(s.practice).toHaveBeenCalledTimes(weapon===25?15:1);
  expect(shot(weapon,mode,.1,false,{health:0}).practice).not.toHaveBeenCalled();
 }
});

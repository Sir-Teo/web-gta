import {expect,test} from 'vitest';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

// CWorld::SetPedsChoking: a WEAPON_TEARGAS damage event on a ped inside a box 2r across and 10 high, with no falloff;
// a fire-proof or burning ped is passed over, and no vehicle is touched.
const choke=(extra:{proofs?:object;burning?:boolean;inVehicle?:boolean;collision?:boolean;at?:{x:number;y:number;z:number}}={})=>{
  const hurt:[number,unknown][]=[],carHits:number[]=[];
  const self=Object.assign(Object.create(WeaponSystem.prototype),{
    playerInVehicle:()=>!!extra.inVehicle,fires:{fireOn:()=>extra.burning?{}:undefined},damage:(handle:number)=>{carHits.push(handle);},
    sim:{playerBody:{isEnabled:()=>true,translation:()=>({x:0,y:1,z:0})},playerCollider:{isEnabled:()=>extra.collision!==false},playerProofs:extra.proofs,
      player:{health:100,position:extra.at??{x:5.9,y:0,z:5.9}},damagePlayer:(amount:number,_a:boolean,event:unknown)=>{hurt.push([amount,event]);},
      world:{castRay:()=>null}},
    pedestrians:()=>({targets:()=>[]}),fleet:()=>({cars:[{wrecked:false,car:{body:{collider:()=>({handle:8}),translation:()=>({x:1,y:0,z:0})}}}],boats:[]})});
  (WeaponSystem.prototype as any).setPedsChoking.call(self,{x:0,y:1,z:0},true);
  return {hurt,carHits};
};
test('tear gas chokes CJ anywhere in its box at full strength, as WEAPON_TEARGAS',()=>{
  const {hurt,carHits}=choke();
  expect(hurt).toEqual([[1,{weapon:17,piece:3,from:{x:0,z:0}}]]);
  expect(carHits).toEqual([]);
  expect(choke({at:{x:6,y:0,z:0}}).hurt).toEqual([]);
});
test('a fire-proof or burning CJ is passed over',()=>{
  expect(choke({proofs:{fire:true}}).hurt).toEqual([]);
  expect(choke({burning:true}).hurt).toEqual([]);
});
test('a seat protects CJ against tear gas while disabling his collision alone does not',()=>{
  expect(choke({inVehicle:true}).hurt).toEqual([]);
  expect(choke({collision:false}).hurt).toHaveLength(1);
});

import {expect,test} from 'vitest';
import {EVENT} from '../src/ped/nativeDecisionMaker';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';

const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{clock:10}) as WorldPedestrians;
function actor(extra:object={}){
 return {actor:{player:{position:{x:0,y:0,z:0}}},view:{},pedType:'CIVMALE',
  health:100,down:0,flee:0,retaliate:0,stagger:0,scratch:0,...extra} as Pedestrian;
}

test('only living local ambient male civilians and gang types 7 through 16 enter the helicopter search',()=>{
 for(let scriptPedType=0;scriptPedType<32;scriptPedType++){
  expect(crowd.helicopterTargetEligible(actor({scriptPedType}))).toBe(scriptPedType===4||scriptPedType>=7&&scriptPedType<=16);
 }
 for(const skip of [{mission:true},{outsideArea:true},{health:0}])expect(crowd.helicopterTargetEligible(actor(skip))).toBe(false);
});

test('the search excludes Wander and the close pass only accelerates a newly active Wander task',()=>{
 const p=actor({target:{},order:{kind:'standStill'}});
 expect(crowd.helicopterTargetEligible(p)).toBe(true);
 crowd.helicopterApproach(p);
 expect(p.evacuating).toBeUndefined();
 p.order=undefined;
 expect(crowd.helicopterTargetEligible(p)).toBe(false);
 crowd.helicopterApproach(p);
 expect(p.evacuating).toBe(true);
 expect(p.flee).toBe(0);
 expect(crowd.helicopterTargetEligible(actor({target:{},crossing:{}}))).toBe(false);
 expect(crowd.helicopterTargetEligible(actor({target:{},scratch:1}))).toBe(false);
 expect(crowd.helicopterTargetEligible(actor({target:{},stealBack:{}}))).toBe(true);
});

test('the selected individual gets SmartFleeEntity at exactly 200 planar metres regardless of ordinary gang decisions',()=>{
 const p=actor({pedType:'GANG3',decisionMaker:0,target:{},loiter:true});
 let source={x:120,y:800,z:160};
 const at=()=>source;
 crowd.helicopterDanger(p,at);
 expect(p.event).toEqual({type:EVENT.danger,vehicleSource:at});
 expect(p.highestEvent?.type).toBe(EVENT.danger);
 expect(p.flee).toBe(1000);
 expect(p.fleePlayer).toMatchObject({safe:100000,check:1,scream:true,tracked:{origin:source,position:at}});
 source={x:100,y:700,z:140};
 expect(p.fleePlayer?.tracked?.position?.()).toEqual(source);
 p.loiter=false;
 crowd.helicopterApproach(p);
 expect(p.evacuating).toBeUndefined();
});

test('a driverless helicopter cannot send individual danger through a group, absent source or out-of-range event',()=>{
 for(const group of [{party:{}},{follow:true}]){
  const p=actor(group);
  expect(crowd.helicopterTargetEligible(p)).toBe(true);
  crowd.helicopterDanger(p,()=>({x:0,y:25,z:1}));
  expect(p.event).toBeUndefined();
 }
 const p=actor();
 crowd.helicopterDanger(p,()=>undefined);
 crowd.helicopterDanger(p,()=>({x:120,y:0,z:160.001}));
 expect(p.event).toBeUndefined();
 expect(p.highestEvent).toBeUndefined();
});

test('the selected response preserves a higher priority gun threat',()=>{
 const p=actor({event:{type:EVENT.gunAimedAt},gunReact:{phase:'aim'}});
 crowd.helicopterDanger(p,()=>({x:5,y:40,z:0}));
 expect(p.highestEvent?.type).toBe(EVENT.danger);
 expect(p.event?.type).toBe(EVENT.gunAimedAt);
 expect(p.flee).toBe(0);
});

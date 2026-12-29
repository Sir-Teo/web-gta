import {expect,test} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {NativeAcquaintance,ACQUAINTANCE_HATE} from '../src/ped/nativeAcquaintance';
import {missionDecisionTemplate} from '../src/ped/missionDecisions';
import {EVENT} from '../src/ped/nativeDecisionMaker';

// MUSIC5: Sweet's ally l63 (Android l71) has a TEC-9 and m_tough. The rival
// l47 (Android l55) is still in the Tahoma as the screen fades back in.
function setup(){
 const acquaintance=new NativeAcquaintance();
 acquaintance.set(ACQUAINTANCE_HATE,1<<24);
 const ally:any={actor:{player:{position:{x:2467.4,y:12.2,z:1657.7},heading:107*Math.PI/180}},
  weapon:{info:{fire:'instant',type:32}},gunState:{},acquaintance,mission:true,scriptPedType:26,
  pedScanner:{entities:[undefined,'player']},health:100,onFire:0,retaliate:0,flee:0,down:0};
 const walker={actor:{player:{position:{x:2454,y:12.2,z:1663}}},health:100,scriptPedType:24};
 const seat={kind:'seat',ped:{},pedType:24,origin:{x:2453.5,y:-1663,z:13.2},body:{handle:81}};
 let target:unknown=seat;
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player:{health:100},world:{castRay:()=>null}},people:[ally,walker],clock:1,
  scriptDecisionMaker:()=>missionDecisionTemplate('m_tough.ped'),damageRandom:{next:()=>0},
  scannedRider:(_:unknown,index:number)=>index===0?()=>target:undefined,
 });
 const scan=()=>crowd.scanMissionEnemies(ally,.1);
 const aim=()=>crowd.resolveRiderThreat(ally);
 return {ally,crowd,walker,seat,scan,aim,change:(next:unknown)=>{target=next;}};
}

test('the target keeps its identity across seat changes and the streamed dismount',()=>{
 const {ally,crowd,walker,seat,scan,aim,change}=setup();
 scan();
 expect(crowd.isRespondingToEvent(ally,EVENT.acquaintancePedHate)).toBe(true);
 expect(aim()).toBe(seat);
 const moved={...seat,body:{handle:82}};
 change(moved);expect(aim()).toBe(moved);
 change({kind:'pending'});expect(aim()).toBeUndefined();
 expect(ally.retaliate).toBe(0);
 change({kind:'walk',ped:walker});expect(aim()).toBeUndefined();
 expect(ally.foe).toBe(walker);expect(ally.killResponse.target).toBe(walker);
 expect(ally.retaliate).toBeGreaterThan(0);
});
test.each(['gone','new order','own group','expired','dead walker'])('a seated response never retargets CJ on %s',reason=>{
 const {ally,crowd,walker,scan,aim,change}=setup();
 scan();
 expect(aim()).toBeDefined();
 if(reason==='gone')change(undefined);
 if(reason==='new order')ally.order={kind:'standStill',remaining:3};
 if(reason==='own group')crowd.sameScriptGroup=()=>true;
 if(reason==='expired')crowd.clock+=11;
 if(reason==='dead walker'){walker.health=0;change({kind:'walk',ped:walker});}
 expect(aim()).toBeUndefined();
 expect(ally.retaliate).toBe(0);
 expect(ally.event).toBeUndefined();
 expect(ally.foe).toBeUndefined();
});
test('a wall, a group exclusion or an explicit task prevents a fresh seat attack',()=>{
 const {ally,crowd,scan}=setup();
 crowd.sim.world.castRay=()=>({});scan();expect(ally.event).toBeUndefined();
 crowd.sim.world.castRay=()=>null;crowd.sameScriptGroup=()=>true;ally.acquaintanceScan=0;scan();
 expect(ally.event).toBeUndefined();
 crowd.sameScriptGroup=()=>false;ally.order={kind:'standStill',remaining:1};ally.acquaintanceScan=0;scan();
 expect(ally.event).toBeUndefined();
});

test('clearing tasks cancels the seated attack even if the default task is not busy',()=>{
 const {ally,crowd,scan}=setup();
 ally.view={};scan();ally.gunState.active=true;
 crowd.clearTasks(ally);
 expect(ally.event).toBeUndefined();
 expect(ally.gunState.active).toBe(false);
});

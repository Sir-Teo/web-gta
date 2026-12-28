import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';

function fixture(){
 const crowd=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const ped={actor:{player:{speed:0}},walkSpeed:1,runSpeed:4,sprintSpeed:6} as Pedestrian;
 const ready=()=>crowd.readyForConversation(ped);
 return {ped,crowd,ready};
}

test('the direct CJ contact expires at 6000 ms, even if the weapon record is cleared',()=>{
 const {ped,crowd,ready}=fixture();
 let time=19599;crowd.lightClock=()=>time;
 ped.lastDamagedBy={player:true,playerHitMs:13600};
 expect(ready()).toBe(false);
 time=19600;expect(ready()).toBe(true);
 ped.lastDamagedBy={player:true,playerHitMs:time};
 expect(ready()).toBe(false);
 ped.lastDamagedBy=undefined;expect(ready()).toBe(true);
 // A vehicle credited to CJ is not FindPlayerPed.
 ped.lastDamagedBy={player:true};expect(ready()).toBe(true);
 ped.lastDamagedBy={ped:{}};expect(ready()).toBe(true);
});

test('only mission peds can be in a partner chat, and neither kind may be fighting or running',()=>{
 const {ped,ready}=fixture();
 ped.order={kind:'chat'} as Pedestrian['order'];
 expect(ready()).toBe(false);
 ped.mission=true;expect(ready()).toBe(true);
 for(const mission of [false,true]){
  ped.mission=mission;ped.order=undefined;
  ped.actor.player.speed=1;expect(ready()).toBe(true);
  ped.fight={} as Pedestrian['fight'];expect(ready()).toBe(false);
  ped.fight=undefined;
  for(const speed of [4,6]){ped.actor.player.speed=speed;expect(ready()).toBe(false);}
 }
});

test('089B includes the perpendicular, four-metre and 0.5 m/s boundaries',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const me={position:{x:0,y:0,z:0},heading:0,groundSpeed:.5,moveSpeed:2};
 const position={x:0,y:0,z:4};
 let heading=90;
 const host={playerPed:()=>me,scriptPedPosition:()=>position,scriptPedHeading:()=>heading,
  scriptPedAlive:()=>true,scriptPedHealth:()=>100};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const h=m.peds.adopt({},4,7,position,heading),ready=()=>m.runtime.world!.isPlayerInPositionForConversation!(h);
 expect(ready()).toBe(true);
 heading=89;expect(ready()).toBe(false);
 heading=271;expect(ready()).toBe(false);
 heading=270;expect(ready()).toBe(true);
 me.groundSpeed=.501;expect(ready()).toBe(false);
 me.groundSpeed=0;position.z=4.001;expect(ready()).toBe(false);
});

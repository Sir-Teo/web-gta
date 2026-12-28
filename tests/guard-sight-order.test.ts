import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

function encounter(){
 const feet={x:0,y:0,z:0},target={x:0,y:0,z:-10};
 const ped={mission:true,flags:{kindaStayInSamePlace:true},health:100,view:{},actor:{player:{position:feet,crouched:false}}};
 // Clear from the initial post. At the ducked destination a solid wall
 // blocks the target. The movement ray takes a different, clear path.
 const sight=vi.fn((ray:{origin:typeof feet})=>ray.origin.x<1?null:{timeOfImpact:1});
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[ped],sim:{player:{position:target},world:{castRayAndGetNormal:sight,castRay:()=>null}},
  guardCover:{points:[{x:2,y:0,z:0,dir:0,type:1,key:'wall'}]},playerView:()=>undefined,
  playerHasNonMeleeWeapon:()=>true,armedMoveRandom:()=>1/65536,
 });
 const attack:Parameters<WorldPedestrians['stepGuardAttack']>[2]={};
 const tick=(ms:number)=>{
  world.clock=ms/1000;
  const spot=world.spotTarget(ped,target,[],undefined,undefined,attack);
  return world.stepGuardAttack(ped,undefined,attack,ms,100+feet.x*feet.x,40,spot);
 };
 return {feet,sight,tick,attack};
}

test('the first guard sight probe is made from cover when the go-to succeeds',()=>{
 const {feet,sight,tick,attack}=encounter();
 // CreateFirstSubTask 0x61cb50 returns before 0x61cb88 on successful cover.
 expect(tick(10000)).toBe(false);
 expect(attack.cover?.travel?.x).toBe(2);
 feet.x=1;
 expect(tick(10500)).toBe(false);
 feet.x=2;
 // CreateNextSubTask 0x61d7f8 now checks the destination and pauses.
 expect(tick(11000)).toBe(false);
 expect(attack.waitUntilMs).toBe(11100);
 expect(sight).toHaveBeenCalledTimes(1);
 expect(sight.mock.calls[0][0].origin.x).toBe(2);
});

test('a waiting guard cannot refresh the line of sight until the pause ends',()=>{
 const {feet,sight,tick,attack}=encounter();
 attack.waitUntilMs=10100;
 expect(tick(10099)).toBe(false);
 expect(sight).not.toHaveBeenCalled();
 feet.x=2;
 expect(tick(10100)).toBe(false);
 expect(attack.waitUntilMs).toBe(10200);
 expect(sight).toHaveBeenCalledTimes(1);
});

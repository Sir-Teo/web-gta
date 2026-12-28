import {expect,test,vi} from 'vitest';
import type {Vec3} from '../src/core/math';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import type {ArmedFootAttack} from '../src/simulation/npcAttack';
import type {ArmedSeekStep} from '../src/simulation/armedSeek';

function setup(distance=30){
 const player={position:{x:0,y:2,z:distance},health:100,swimming:false};
 const actor={player:{position:{x:0,y:2,z:0},heading:0,crouched:false}};
 const view={reactionName:'',hasReaction:()=>true,
  playReaction:vi.fn((clip:string)=>{view.reactionName=clip;}),
  clearReaction:vi.fn(()=>{view.reactionName='';})};
 const ped={actor,view,mission:true,officer:false,health:100,gait:0,headingChange:8,retaliate:0,
  pedType:'COP',scriptPedType:25,modelRef:'army',seekRoute:undefined,walkRound:undefined};
 const sight=vi.fn(()=>null as {timeOfImpact:number}|null);
 const castRay=vi.fn(),say=vi.fn((_context:number,_speaker?:{ped:typeof ped},_delay?:number)=>true);
 const velocity={x:0,y:0,z:0};
 const planNodeRoute=vi.fn((_p:unknown,to:Vec3)=>({points:[{x:1,y:3,z:3},{...to}],nodes:[],lastIsTarget:true,resumeAt:0}));
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[ped],stepDt:1/50,frameDue:true,pursuers:new Set(),resolveScriptPed:()=>'player',
  sim:{player,playerVelocity:()=>velocity,world:{castRayAndGetNormal:sight,castRay}},
  playerView:()=>undefined,onGroupSpeech:say,armedMoveRandom:()=>0,planNodeRoute,
 });
 world.giveOrder(ped,{kind:'killPed',target:1,seconds:Infinity});
 const attack:ArmedFootAttack&{motion?:ArmedSeekStep;gunBlocked?:boolean;didFire?:boolean}={};
 world.people[0].order.postAttack=attack;
 const tick=(now:number,blocked?:()=>boolean)=>{
  world.clock=now/1000;
  const target=player.position,at=actor.player.position;
  const distanceSq=(at.x-target.x)**2+(at.y-target.y)**2+(at.z-target.z)**2;
  const spot=world.spotTarget(ped,target,[],undefined,undefined,attack);
  return world.stepGuardAttack(ped,undefined,attack,now,distanceSq,45,spot,world.stepDt,blocked);
 };
 return {world,ped,view,player,attack,tick,sight,castRay,say,velocity,planNodeRoute};
}

test('a guard refreshes a moving target after a second, then drops the route before firing',()=>{
 const {world,ped,player,attack,tick,sight,planNodeRoute}=setup();
 const steer=()=>{
  const motion=attack.motion!;
  return world.seekStep(ped,{...motion.destination,y:motion.destination.y+1},world.stepDt,
   {keepWaypointDistance:true,keepUnchangedRoute:true,armedSeek:true,forceReplan:motion.replan});
 };
 expect(tick(8000)).toBe(false);
 expect(steer()).toEqual({dx:1,dz:3});
 expect(ped.seekRoute).toMatchObject({target:{x:0,y:3,z:30},radius:.5});
 player.position.x=5;
 tick(8999);steer();
 expect(planNodeRoute).toHaveBeenCalledOnce();
 tick(9000);steer();
 expect(planNodeRoute).toHaveBeenCalledTimes(2);
 expect(ped.seekRoute).toMatchObject({target:{x:5,y:3,z:30}});
 expect(sight).not.toHaveBeenCalled();
 player.position.z=12;
 Object.assign(ped,{walkRound:{phase:'follow'}});
 expect(tick(9020)).toBe(true);
 expect(sight).toHaveBeenCalledOnce();
 expect(attack.seek).toBeUndefined();
 expect(attack.motion).toBeUndefined();
 expect(ped.seekRoute).toBeUndefined();
 expect(ped.walkRound).toBeUndefined();
});

test('a nearby hidden target starts a half-speed turn, then a visible approach interrupts the seek',()=>{
 const {ped,tick,sight,attack,player}=setup(5);
 ped.actor.player.heading=Math.PI/2;
 sight.mockReturnValue({timeOfImpact:1});
 expect(tick(7000)).toBe(false);
 expect(attack.motion?.heading).toBeCloseTo(Math.PI/2-4*Math.PI/180);
 expect(attack.motion?.moveState).toBe(1);
 sight.mockReturnValue(null);
 expect(tick(7020)).toBe(false);
 expect(sight).toHaveBeenCalledOnce();
 player.position.x=2.1;
 expect(tick(7040)).toBe(true);
 expect(sight).toHaveBeenCalledTimes(2);
 expect(attack.motion).toBeUndefined();
});

test('approach uses the shooter heading and the velocity of the occupied vehicle',()=>{
 const {world,ped,tick,velocity,attack,player}=setup();
 expect(tick(800)).toBe(false);
 player.position.z=12;
 ped.actor.player.heading=Math.PI/2;
 velocity.x=1;
 expect(tick(820)).toBe(false);
 world.playerRide=()=>({body:{linvel:()=>({x:-1,y:0,z:0})}});
 expect(tick(840)).toBe(true);
 expect(attack.seek).toBeUndefined();
});

test('an unfired obstructed guard holds command 6 without shooting until a two-metre recovery becomes possible',()=>{
 const {tick,attack,say}=setup(9);
 const blocked=vi.fn(()=>true);
 expect(tick(8000,blocked)).toBe(true);
 // The physical UseGun step has rejected the shot and recorded its obstruction.
 attack.gunBlocked=true;
 expect(attack.attackUntilMs).toBe(12000);
 expect(blocked).not.toHaveBeenCalled();
 for(const now of [12001,12034,12067]){
  expect(tick(now,blocked)).toBe(false);
  expect(attack).toMatchObject({startedMs:8000,finishing:true,gunBlocked:true});
  expect(attack.seek).toBeUndefined();
 }
 expect(blocked).toHaveBeenCalledTimes(3);
 expect(say).not.toHaveBeenCalled();
 blocked.mockReturnValue(false);
 expect(tick(12100,blocked)).toBe(false);
 expect(attack.seek).toMatchObject({radius:2,startedMs:12100});
 expect(attack.finishing).toBeUndefined();
 expect(attack.gunBlocked).toBeUndefined();
 expect(say.mock.calls.map(([context])=>context)).toEqual([144]);
});

test('a prior shot lets the blocked control finish immediately, and neither flag leaks to its successor',()=>{
 const {tick,attack}=setup(9);
 const blocked=vi.fn(()=>true);
 tick(8000);
 attack.didFire=attack.gunBlocked=true;
 expect(tick(12001,blocked)).toBe(false);
 expect(blocked).not.toHaveBeenCalled();
 expect(attack.seek?.radius).toBe(2);
 expect(attack.didFire).toBeUndefined();
 expect(attack.gunBlocked).toBeUndefined();
 expect(tick(12034)).toBe(true); // Returning to gun control after a clear sight check.
 expect(attack.seek).toBeUndefined();
 expect(tick(16035)).toBe(true);
 expect(attack.startedMs).toBe(16035);
 expect(attack.seek).toBeUndefined();
});

test('a clear frame preserves an earlier contact until the current gun control ends',()=>{
 const {tick,attack}=setup(9);
 const clear=vi.fn(()=>false);
 tick(8000);
 attack.gunBlocked=true;
 expect(tick(12000,clear)).toBe(true);
 expect(attack.gunBlocked).toBe(true);
 expect(tick(12001,clear)).toBe(false);
 expect(clear).toHaveBeenCalledOnce();
 expect(attack.seek?.radius).toBe(2);
 expect(attack.gunBlocked).toBeUndefined();
});

test.each(['clear','visible','choking'])('a timed-out pursuit releases only its own tired reaction on %s',mode=>{
 const {world,ped,tick,view,player,attack}=setup();
 tick(8000);
 expect(tick(57999)).toBe(false);
 expect(view.playReaction).not.toHaveBeenCalled();
 expect(tick(58000)).toBe(false);
 expect(attack.motion?.tired).toBe(true);
 expect(view.playReaction).toHaveBeenCalledExactlyOnceWith('idle_tired',1);
 if(mode==='visible'){
  player.position.z=10;
  expect(tick(58100)).toBe(true);
 }else{
  if(mode==='choking')Object.assign(ped,{choking:{phase:'idle_tired'}});
  world.clearTasks(ped);
 }
 expect(view.clearReaction).toHaveBeenCalledTimes(mode==='choking'?0:1);
});

test('the fifty-second timeout cannot overwrite a gas reaction and end choking early',()=>{
 const {world,ped,view,attack,tick}=setup();
 tick(8000);
 view.reactionName='gas_cwr';
 const choking={phase:'gas_cwr',startedMs:57900,remainingMs:1500};
 Object.assign(ped,{choking,stagger:1.5});
 expect(tick(58000)).toBe(false);
 expect(attack.motion?.tired).toBe(true);
 world.stepStagger(ped,world.stepDt);
 expect(ped).toMatchObject({choking:{remainingMs:1467},stagger:1.467});
 expect(view.reactionName).toBe('gas_cwr');
});

test('the timeout leaves a live hit reaction in control of the pose',()=>{
 const {world,ped,view,attack,tick}=setup();
 tick(8000);
 Object.assign(view,{reactionName:'hit_front',gettingHit:true});
 expect(tick(58000)).toBe(false);
 expect(attack.motion?.tired).toBe(true);
 world.clearTasks(ped);
 expect(view.playReaction).not.toHaveBeenCalled();
 expect(view.clearReaction).not.toHaveBeenCalled();
 expect(view.reactionName).toBe('hit_front');
});

test('blocked pursuit probes both sides horizontally at the target origin, ignoring script objects',()=>{
 const {world,attack,tick,castRay}=setup(8);
 const obstacle=world.armedMoveObstacle=vi.fn(()=>true),dummy={};
 attack.waitUntilMs=9100;
 attack.blockedSinceMs=100;
 castRay.mockImplementationOnce((_ray,_distance,_solid,_flags,_groups,_self,_body,include)=>include(dummy)?{}:null);
 expect(tick(9100)).toBe(false);
 expect(obstacle).toHaveBeenCalledExactlyOnceWith(dummy,false,true);
 expect(castRay).toHaveBeenCalledTimes(2);
 for(const [index,[ray,length]] of castRay.mock.calls.entries()){
  expect(ray.origin).toMatchObject({x:0,y:3,z:8});
  expect(ray.dir).toMatchObject({x:index===0?1:-1,y:0});
  expect(length).toBe(1.5);
 }
 expect(attack.seek).toMatchObject({point:{x:-1.5,y:2,z:8},radius:.5});
});

test('scripted group speech follows seek and gun phases, with repeat requests only on a due game frame',()=>{
 const {world,ped,tick,player,say}=setup();
 world.scriptGroupFollowers=()=>0;
 world.frameDue=false;
 tick(8000);tick(8016);
 world.frameDue=true;
 tick(8033);
 player.position.z=12;
 world.frameDue=false;
 tick(8050);tick(8066);
 world.frameDue=true;
 tick(8083);
 expect(say.mock.calls.map(([context])=>context)).toEqual([43,65,207,207]);
 expect(say.mock.calls.every(([,speaker])=>speaker?.ped===ped)).toBe(true);
});

test.each([[1,true,199],[2,false,43]] as const)('a type-6 mission actor uses the pursuit roster (%i) and accepted cop lines allow a reply',(count,accepted,context)=>{
 const {world,ped,tick,say}=setup();
 // The GUNS1 driver and passenger are script type 6 even though they use
 // ordinary mission orders, outside the population police controller.
 Object.assign(ped,{scriptPedType:6,pedType:'CIVMALE',modelRef:'lapd1'});
 world.pursuers=new Set(Array.from({length:count},()=>({})));
 say.mockReturnValue(accepted);
 tick(8000);
 expect(say).toHaveBeenCalledWith(context,expect.objectContaining({ped}),undefined);
 expect(say).toHaveBeenCalledTimes(accepted?2:1);
 if(accepted)expect(say).toHaveBeenLastCalledWith(44,undefined,3500);
});

test.each(['cover','fixed detour'])('a near-miss duck suspends building avoidance on the way to %s',mode=>{
 const {world,ped,attack}=setup();
 const point={x:0,y:2,z:8};
 world.clock=8;
 if(mode==='cover')Object.assign(attack,{cover:{travel:{x:0,y:-8,z:3}}});
 else{
  attack.seek={startedMs:8000,radius:.5,point};
  attack.motion={destination:point,moveState:6,finished:false};
 }
 Object.assign(ped,{retaliate:1,down:0,runSpeed:4,walkRound:{
  phase:'follow',moveState:6,at:0,route:{route:[{x:1,y:-2,z:3}]},still:{x:0,z:0,seconds:0},
 }});
 expect(world.stepWalkRound(ped,world.stepDt)).toEqual({dx:1,dz:2,speed:4});
 world.startEventDuck(ped,undefined,49,{durationMs:3000,whizzMs:1000});
 expect(ped.actor.player.crouched).toBe(true);
 // The walk-round speed would otherwise override the event's zero movement.
 expect(world.stepWalkRound(ped,world.stepDt)).toBeUndefined();
 expect(ped.walkRound).toBeUndefined();
});

test('changing a stay flag leaves a live throw intact until its parent consumes completion',()=>{
 const {world,ped,attack,view}=setup(12);
 const task={clip:'weapon_throw',elapsed:.32,fired:true,finished:false};
 Object.assign(ped,{throwTask:task});
 Object.assign(attack,{startedMs:1000,throwing:true});
 view.playReaction(task.clip);
 world.setFlag(ped,'stayInSamePlace',true);
 expect(world.people[0].throwTask).toBe(task);
 expect(world.people[0].order.postAttack).toBe(attack);
 task.finished=true;
 world.setFlag(ped,'stayInSamePlace',false);
 expect(world.people[0].throwTask).toBe(task);
 expect(view.clearReaction).not.toHaveBeenCalled();
 world.clearTasks(ped);
 expect(world.people[0].throwTask).toBeUndefined();
 expect(view.clearReaction).toHaveBeenCalledOnce();
});

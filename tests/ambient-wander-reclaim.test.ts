import {expect,test,vi} from 'vitest';
import {Scene} from 'three';
import {PED_ATTRACTOR} from '../src/assets/twoDEffect';
import {EVENT} from '../src/ped/nativeDecisionMaker';
import type {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

vi.mock('../src/assets/worldPedestrians',()=>({openWorldPedestrians:async()=>({decisionMakers:[]})}));

function walker(z:number,heading=0){
 return {
  actor:{player:{position:{x:0,y:0,z},heading,grounded:true}},pedType:'CIVMALE',
  collider:{isEnabled:()=>true},health:58,down:0,retaliate:0,stagger:0,flee:0,scratch:0,seed:0,
  target:{position:[0,0,0],width:0},standardScanAt:0,view:{hasReaction:()=>true},
 };
}

// Run the ordinary on-foot update up to the handoff to the driver's entry task.
// A retained node at the door used to advance the wander route and register at
// a nearby ATM, making canApproachFleeVehicle reject the same entry.
for(const phase of ['approach','pullout'] as const){
 test(`the previous wander route and nearby ATM stay idle during driver reclaim ${phase}`,()=>{
  const sim={player:{position:{x:20,y:0,z:0},health:100}} as Simulation;
  const crowd=new WorldPedestrians(sim,new Scene(),'',()=>undefined);
  const entry={vehicle:{},remaining:5};
  const driver=Object.assign(walker(0),{
   id:1,alpha:255,impulse:{x:0,z:0},body:{isEnabled:()=>true,translation:()=>({x:0,y:.9,z:0})},onFire:0,
   attractScan:0,allNodesBlocked:phase==='pullout',view:{setHeadLook:vi.fn(),hasReaction:()=>true,
    playReaction:vi.fn(),reactionDuration:()=>1},
   stealBack:{phase:'go',entry},escapeBoarding:phase==='pullout'?{phase,entry}:undefined,
  });
  const dir=[0,1,0] as const;
  const chooseTarget=vi.fn(),stepDriverEntry=vi.fn(()=>'boarded');
  Object.assign(crowd,{
   people:[driver],chooseTarget,remove:vi.fn(),stepDriverEntry,
   attractorsNear:()=>[{key:'atm',type:PED_ATTRACTOR.atm,probability:100,position:[1,0,0],
    queueDir:dir,useDir:dir,forwardDir:dir}],
  });
  const ped=crowd['people'][0]!;
  crowd.beforeStep(1/60,[]);
  expect(stepDriverEntry).toHaveBeenCalledOnce();
  expect({retargets:chooseTarget.mock.calls.length,scratch:driver.scratch,queues:crowd['attractorQueues'].size,
   eligible:crowd['canApproachFleeVehicle'](ped)}).toEqual({retargets:0,scratch:0,queues:0,eligible:true});
 });
}

test('a blocked wander node cannot replace a live porch seat loop with XPRESSscratch',()=>{
 const sim={player:{position:{x:20,y:0,z:0},health:100}} as Simulation;
 const crowd=new WorldPedestrians(sim,new Scene(),'',()=>undefined);
 const playReaction=vi.fn();
 const sitter=Object.assign(walker(0),{
  id:1,alpha:255,onFire:0,gait:0,walkSpeed:1,impulse:{x:0,z:0},allNodesBlocked:true,
  stuck:{x:0,z:0,seconds:2},body:{isEnabled:()=>true,translation:()=>({x:0,y:.9,z:0}),setNextKinematicTranslation:vi.fn()},
  controller:{computeColliderMovement:vi.fn(),computedMovement:()=>({x:0,y:0,z:0}),computedGrounded:()=>true,numComputedCollisions:()=>0},
  view:{setHeadLook:vi.fn(),hasReaction:()=>true,playReaction,reactionDuration:()=>1,
   meleeForwardStep:vi.fn(),step:vi.fn(),footstep:vi.fn()},
 });
 Object.assign(crowd,{people:[sitter]});
 const p=crowd['people'][0]!;
 crowd['beginAttractor'](p,'porch',PED_ATTRACTOR.step,0);
 crowd['idleInSeat'](p);
 crowd.beforeStep(1/60,[]);
 expect(p.attract).toMatchObject({phase:'idle',time:1/60});
 expect(p.actor.player.speed).toBe(0);
 expect(playReaction.mock.calls.map(([clip])=>clip)).toEqual(['stepsit_loop']);
 expect(p.stuck).toBeUndefined();
 // The same blocked node does trigger the normal scratch once use of the seat ends.
 p.attract=undefined;
 crowd.beforeStep(1/60,[]);
 expect(playReaction).toHaveBeenLastCalledWith('xpressscratch');
});

for(const task of ['stealBack','escapeBoarding'] as const){
 test(`a driver busy with ${task} leaves the scripted attractor to the next eligible walker`,()=>{
  const driver=walker(-2),other=walker(-6);
  const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
   people:[other,driver],wanderPathClear:()=>true,
  });
  const effect={x:0,y:0,z:1,queueX:0,queueY:1,pedTypes:[4]};
  Object.assign(driver,{[task]:{phase:task==='stealBack'?'go':'pullout'}});
  const scan=()=>({
   driverDistance:crowd.scriptAttractorScanDistance(driver,effect,Infinity),
   nominee:crowd.nominateScriptAttractorPed(other,effect,36)?.position,
  });
  expect(scan()).toEqual({driverDistance:undefined,nominee:{x:0,y:6,z:1}});
  Reflect.deleteProperty(driver,task);
  expect(scan()).toEqual({driverDistance:4,nominee:undefined});
 });

 test(`a retained wander node cannot start group avoidance during ${task}`,()=>{
  const driver=walker(-3),group=walker(-2);
  const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
   people:[driver,group],elapsed:1,clock:1,scriptGroupFollowers:(ped:object)=>ped===group?1:undefined,
  });
  Object.assign(driver,{pedScanner:{entities:[group]},[task]:{phase:task==='stealBack'?'go':'pullout'}});
  // beforeStep gates the standard scan on activeWanderer before stepping the driver's entry.
  const scan=()=>{if(crowd.activeWanderer(driver))crowd.scanStandardWander(driver);};
  scan();
  expect(driver.flee).toBe(0);
  expect(driver).not.toHaveProperty('event');
  Reflect.deleteProperty(driver,task);
  scan();
  expect(driver).toMatchObject({event:{type:EVENT.acquaintancePedDislike,source:group},fleePlayer:{safe:60}});
 });

 test(`a passing walker cannot recruit the driver for a chat during ${task}`,()=>{
  const observer=walker(-3),driver=walker(-1,Math.PI);
  const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
   people:[observer,driver],elapsed:1,clock:1,sim:{world:{castRay:()=>null}},
   onPavement:()=>true,populationStreamingBusy:()=>false,
  });
  Object.assign(observer,{pedScanner:{entities:[driver]}});
  Object.assign(driver,{[task]:{phase:task==='stealBack'?'pause':'open'}});
  expect(crowd.noticeChatPartner(observer)).toBe(false);
  expect(driver).not.toHaveProperty('order');
  Reflect.deleteProperty(driver,task);
  expect(crowd.noticeChatPartner(observer)).toBe(true);
  expect(driver).toMatchObject({order:{kind:'chat',ambient:true}});
 });
}

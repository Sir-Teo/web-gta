import {expect,test,vi} from 'vitest';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';
import {scriptedPedOrder} from '../src/simulation/nativeScriptedPedTasks';
import {WEAPON_FLAG} from '../src/weapons/weaponData';

const person=(x:number,z:number)=>({health:100,mission:true,flee:0,actor:{player:{position:{x,y:0,z}}}} as Pedestrian);

const flight={kind:'fleePedAnyMeans',threat:3,radius:200,time:9999999,shootWhileFleeing:true,shootTime:3000,shootRecoverTime:1000,stealCarDistance:10} as const;
const world={self:()=>({x:8,y:0,z:0}),ped:()=>({x:0,y:0,z:0})};

test.each([1000,5000])('armed flight follows the script burst and %i ms recovery while moving',recovery=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(8,0),threat=person(0,0);
 people.resolveScriptPed=h=>h===3?threat:undefined;
 Object.assign(runner,{weapon:{info:{flags:WEAPON_FLAG.aimWithArm}},gunState:{reload:0},totalAmmo:30});
 const order=scriptedPedOrder({...flight,shootRecoverTime:recovery},world)!;
 people.giveOrder(runner,order);
 const gun=runner.fleePlayer?.shooting;
 expect(gun?.source).toBe(threat);
 const step=(dt:number)=>{people['stepFleeShooting'](runner,gun!,dt);return gun!.phase;};
 expect(step(.01)).toBe('burst');
 expect(step(2.9)).toBe('burst');
 expect(step(.11)).toBe('recover');
 expect(step(recovery/1000-.1)).toBe('recover');
 expect(step(.11)).toBe('burst');
 expect(runner.order?.kind).toBe('smartFlee');
});

test('the firing flag and an arm-aimable weapon are both required for a burst',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(8,0),threat=person(0,0);
 people.resolveScriptPed=h=>h===3?threat:undefined;
 Object.assign(runner,{weapon:{info:{flags:WEAPON_FLAG.canAim}},gunState:{reload:0},totalAmmo:30});
 people.giveOrder(runner,scriptedPedOrder(flight,world)!);
 const gun=runner.fleePlayer!.shooting!;
 people['stepFleeShooting'](runner,gun,.1);
 expect(gun.phase).toBe('ready');
 people.giveOrder(runner,scriptedPedOrder({...flight,shootWhileFleeing:false,shootTime:0,shootRecoverTime:0},world)!);
 expect(runner.fleePlayer?.shooting).toBeUndefined();
 expect(runner.flee).toBeGreaterThan(0);
});

test.each([10,50])('only warns occupants beyond the scripted %i metre threshold',distance=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(8,0),threat=person(0,0);
 people.resolveScriptPed=h=>h===3?threat:undefined;
 runner.actor.player.heading=0;
 const vehicle={car:{body:{translation:()=>({x:distance,y:0,z:3})}}};
 Object.assign(runner,{vehicleScanner:{entities:[vehicle]}});
 people.giveOrder(runner,scriptedPedOrder({...flight,stealCarDistance:distance},world)!);
 const gun=runner.fleePlayer!.shooting!;
 runner.actor.player.position.x=distance;
 people['warnFleeVehicleOccupants'](runner,gun);
 expect(gun.warnedVehicle).toBeUndefined();
 runner.actor.player.position.x+=.01;
 people['warnFleeVehicleOccupants'](runner,gun);
 expect(gun.warnedVehicle).toBe(vehicle);
});

test('a queued flight starts from the current threat, tracks it and ends at the scripted radius',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(55,0),threat=person(20,0);
 people.resolveScriptPed=h=>h===3?threat:undefined;
 const flight=scriptedPedOrder({kind:'fleePed',threat:3,radius:50,time:-1},{
  self:()=>({x:55,y:0,z:0}),ped:()=>({x:0,y:0,z:0})
 })!;
 people.giveSequence(runner,[flight,{kind:'standStill',seconds:5}],false);
 expect(people.sequenceProgress(runner)).toBe(0);
 expect(runner.fleePlayer?.shooting).toBeUndefined();
 expect(runner.fleeFrom).toEqual({x:20,z:0});
 threat.actor.player.position.x=30;
 runner.actor.player.position.x=71;
 people['stepPlanarFlee'](runner,1);
 expect(runner.fleeFrom).toEqual({x:30,z:0});
 expect(runner.flee).toBeGreaterThan(0);
 runner.actor.player.position.x=80;
 people['stepPlanarFlee'](runner,.1);
 expect(runner.flee).toBe(0);
});

test('a fixed point remains in renderer coordinates and respects the time limit',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(12,-5);
 runner.flee=100;
 people.giveOrder(runner,{kind:'smartFlee',from:{x:2,y:5},seconds:8,safe:11});
 expect(runner.flee).toBe(8);
 people['stepPlanarFlee'](runner,2);
 expect(runner.fleeFrom).toEqual({x:2,z:-5});
 expect(runner.flee).toBe(8);
 runner.actor.player.position.x++;
 people['stepPlanarFlee'](runner,.1);
 expect(runner.flee).toBe(0);
});

test('ambient panic after explosions and impacts leaves idle mission actors available for their next task',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const waiting=person(10,0),crowd=person(10,0);
 crowd.mission=false;
 Object.assign(people,{people:[waiting,crowd]});
 people.frighten({x:0,z:0},45,'explosion');
 expect(waiting.flee).toBe(0);
 expect(crowd.flee).toBe(8);
 const victim=person(1,0);
 Object.assign(people,{people:[waiting,crowd,victim]});
 crowd.flee=0;
 people.frighten({x:0,z:0},12,victim);
 expect(waiting.flee).toBe(0);
 expect(victim.flee).toBe(8);
 expect(crowd.flee).toBe(8);
 people.frighten({x:0,z:0},12);
 expect(waiting.flee).toBe(8);
});

test('the armed approach keeps the original vehicle radius even after the car rolls forward',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(12,0),threat=person(0,0);
 people.resolveScriptPed=h=>h===3?threat:undefined;
 Object.assign(runner,{view:{},stagger:0,down:0,onFire:0,gait:0});
 people.giveOrder(runner,scriptedPedOrder(flight,world)!);
 const gun=runner.fleePlayer!.shooting!;
 const vehicle={car:{body:{translation:()=>({x:16,y:1,z:0})}},assets:{collision:{bounds:{radius:2}}}};
 Object.assign(gun,{approach:{vehicle,point:{x:15,y:1,z:0},remaining:8,command:{shotsLeft:0}}});
 const step=()=>people['stepFleeVehicleApproach'](runner,gun,1/30);
 const target=()=>people.scriptFleeVehicle(runner,10,true,()=>{throw Error('The approach already has a target');});
 runner.actor.player.position.x=12.64;step();
 expect(target()).toBeUndefined();
 runner.actor.player.position.x=12.66;step();
 expect(target()).toBe(vehicle);
});


test.each([0,1,2,3,4,5,6,7])('non-shooting flight starts along direction %i regardless of the threat bearing',dir=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(0,0),threat=person(10,0);
 people.resolveScriptPed=h=>h===3?threat:undefined;
 // The centre node connects to one node in each native eighth of a turn.
 const nodes=Array.from({length:9},(_,i)=>{
  const angle=(i-1)*Math.PI/4;
  return {kind:'pedestrian',address:{area:0,node:i},position:i?[8*Math.sin(angle),8*Math.cos(angle),1]:[0,0,1],
   baseLink:i?8:0,linkCount:i?1:8,width:0};
 });
 const links=nodes.slice(1).map(n=>n.address).concat(nodes[0].address);
 Object.assign(people,{catalog:{areas:new Map([[0,{nodes,links}]])}});
 const random=vi.spyOn(Math,'random').mockReturnValue((dir+.5)/8);
 try{
  people.giveOrder(runner,scriptedPedOrder({...flight,shootWhileFleeing:false,time:1,radius:1},world)!);
 }finally{random.mockRestore();}
 expect(runner.previousNode).toBe(nodes[0]);
 expect(runner.target).toBe(nodes[dir+1]);
 expect(runner.wanderDir).toBe(dir);
 threat.actor.player.position.x=-10;
 people['stepPlanarFlee'](runner,2);
 expect(runner.target).toBe(nodes[dir+1]);
 expect(runner.flee).toBeGreaterThan(2);
 expect(runner.fleePlayer?.shooting).toBeUndefined();
});

test('an armed runner must clear both the threat and the starting position in 3D',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(8,0),threat=person(0,0);
 Object.assign(people,{clock:0,people:[runner,threat],pendingPanic:new Set()});
 people.resolveScriptPed=h=>h===3?threat:undefined;
 people.giveOrder(runner,scriptedPedOrder({...flight,radius:5,time:8000},world)!);
 const step=()=>{
  const f=runner.fleePlayer!;
  people['stepTrackedFlee'](runner,f,f.tracked!,.1);
  return runner.flee;
 };
 expect(step()).toBe(8); // Already outside the threat radius when ordered to flee.
 runner.actor.player.position.x=13;
 expect(step()).toBe(8);
 runner.actor.player.position.x=5;
 runner.actor.player.position.z=4;
 expect(step()).toBe(8);
 runner.actor.player.position.x=4;
 runner.actor.player.position.z=3;
 expect(step()).toBe(8);
 runner.actor.player.position.x=3;
 runner.actor.player.position.z=4;
 expect(step()).toBe(8); // Outside the starting radius, exactly 5 from the threat.
 runner.actor.player.position.y=.1;
 expect(step()).toBe(0);
});

test('an armed escape only restarts its timer when the threat moves more than a metre',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const runner=person(8,0),threat=person(0,0);
 Object.assign(people,{clock:0,people:[runner,threat],pendingPanic:new Set()});
 people.resolveScriptPed=h=>h===3?threat:undefined;
 people.giveOrder(runner,scriptedPedOrder({...flight,time:8000},world)!);
 const f=runner.fleePlayer!;
 runner.flee=2;
 threat.actor.player.position.x=1;
 people['stepTrackedFlee'](runner,f,f.tracked!,1);
 expect(runner.flee).toBe(2);
 threat.actor.player.position.x=1.01;
 people['stepTrackedFlee'](runner,f,f.tracked!,.01);
 expect(runner.flee).toBe(8);
 expect(runner.fleeFrom).toEqual({x:1.01,z:0});
});

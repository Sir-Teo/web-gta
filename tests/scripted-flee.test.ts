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
 expect(runner.fleePlayer?.scream).toBe(false);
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
 expect(runner.fleePlayer?.scream).toBe(false);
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

test('scripted panic rolls on native frames before expiry, including the last active frame',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians,runner=person(8,0);
 people.onFlee=vi.fn();people.onPain=vi.fn();
 people.giveOrder(runner,{kind:'smartFlee',from:{x:2,y:5},seconds:8,safe:60});
 expect(people.onFlee).not.toHaveBeenCalled();
 expect(people.onPain).not.toHaveBeenCalled();
 const draw=vi.spyOn(Math,'random').mockReturnValue(.099);
 try{
  people['frameDue']=false;
  people['stepPlanarFlee'](runner,1/60);
  expect(draw).not.toHaveBeenCalled();
  people['frameDue']=true;
  draw.mockReturnValueOnce(.1).mockReturnValueOnce(.0999999999);
  for(let i=0;i<2;i++)people['stepPlanarFlee'](runner,1/30);
  expect(people.onPain).not.toHaveBeenCalled(); // both values round to 0.1f
  runner.flee=0;
  people['stepPlanarFlee'](runner,1/30,true);
  expect(people.onPain).toHaveBeenCalledExactlyOnceWith(runner,runner.actor.player.position,'panic');
  people['stepPlanarFlee'](runner,1/30);
  expect(draw).toHaveBeenCalledTimes(3);
 }finally{draw.mockRestore();}
});

test('direct flee rolls during both running hops and stays quiet while looking around or tired',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians,runner=person(8,0);
 const source=()=>({x:0,y:0,z:0});
 people.onPain=vi.fn();people['frameDue']=true;
 Object.assign(runner,{look:{},view:{reactionDuration:()=>2,playReaction:vi.fn()}});
 people['startDirectFlee'](runner,45,source(),source,true);
 const flee=runner.fleePlayer!,direct=flee.direct!;
 const draw=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  for(const phase of ['hop','finalHop','lookAround','tired'] as const){
   direct.phase=phase;direct.remaining=2;
   people['stepDirectFlee'](runner,flee,direct,1/30,false);
  }
  expect(draw).toHaveBeenCalledTimes(2);
  expect(people.onPain).toHaveBeenCalledTimes(2);
  direct.phase='hop';flee.scream=false;
  people['stepDirectFlee'](runner,flee,direct,1/30,false);
  expect(draw).toHaveBeenCalledTimes(2);
 }finally{draw.mockRestore();}
});

test('tracked panic is silent for a removed source or a higher-priority physical reaction',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians,runner=person(8,0);
 let source:{x:number;y:number;z:number}|undefined={x:0,y:0,z:0};
 people.onPain=vi.fn();people['frameDue']=true;
 Object.assign(runner,{look:{}});
 people['startTrackedFlee'](runner,45,source,()=>source,60,undefined,true);
 const flee=runner.fleePlayer!;
 const tick=()=>people['stepTrackedFlee'](runner,flee,flee.tracked!,1/30);
 const draw=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  runner.stagger=1;tick();
  runner.stagger=0;tick();
  source=undefined;tick();
  expect(runner.flee).toBe(0);
  expect(draw).toHaveBeenCalledOnce();
  expect(people.onPain).toHaveBeenCalledExactlyOnceWith(runner,runner.actor.player.position,'panic');
 }finally{draw.mockRestore();}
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

test('05CF keeps both 3D origins, uses the exit heading and never requests a panic line',()=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians,runner=person(101,-5);
 people.onPain=vi.fn();people['frameDue']=true;
 const order=scriptedPedOrder({kind:'leaveCarAndFlee',vehicle:7,x:1,y:5,z:1},world)!;
 people.giveOrder(runner,order);
 const flee=runner.fleePlayer!,tracked=flee.tracked!,position=runner.actor.player.position;
 expect(flee.scream).toBe(false);
 expect(tracked).toMatchObject({start:{x:101,y:1,z:-5},origin:{x:1,y:1,z:-5},direction:2,duration:1000});
 const step=()=>people['stepTrackedFlee'](runner,flee,tracked,1/30);
 const draw=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  step();expect(runner.flee).toBe(1000); // Already far from the threat on dismount.
  position.x=161;step();expect(runner.flee).toBe(1000);
  position.x=-59;step();expect(runner.flee).toBe(1000);
  position.y=1;step();expect(runner.flee).toBe(0);
  expect(people.onPain).not.toHaveBeenCalled();
 }finally{draw.mockRestore();}
});

test.each(['ordinary','immediate','replace'] as const)('05CF discards the tracked escape on %s',mode=>{
 const people=Object.create(WorldPedestrians.prototype) as WorldPedestrians,runner=person(1,-5);
 Object.assign(runner,{view:{}});
 people.giveOrder(runner,scriptedPedOrder({kind:'leaveCarAndFlee',vehicle:7,x:1,y:5,z:1},world)!);
 expect(runner.fleePlayer?.tracked?.direction).toBe(4);
 if(mode==='replace')people.giveOrder(runner,{kind:'achieveHeading',degrees:90});
 else people.clearTasks(runner,mode);
 expect(runner.flee).toBe(0);
 expect(runner.fleeFrom).toBeUndefined();
 expect(runner.fleePlayer).toBeUndefined();
});

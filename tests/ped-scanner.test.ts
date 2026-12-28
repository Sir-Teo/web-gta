import {expect,test} from 'vitest';
import {NativeEntityScanner,NativePedScanner,PedScanView,pedCanTargetPoint,pedSightPoint} from '../src/ped/nativePedScanner';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
type Entry={position:{x:number;y:number;z:number};dead:boolean};
const entry=(x:number,dead=false,y=0,z=0):Entry=>({position:{x,y,z},dead});

test('sector iteration uses one native float origin and range only when the scan refreshes',()=>{
 const scanner=new NativeEntityScanner<Entry>(),p=entry(20);
 let origins=0,iterations=0;
 const tick=()=>scanner.scan(()=>{origins++;return {x:20.1,y:.2,z:-.3};},15.1,(from,range)=>{
  iterations++;
  expect(from).toEqual({x:Math.fround(20.1),y:Math.fround(.2),z:Math.fround(-.3)});
  expect(range).toBe(Math.fround(15.1));
  return [p];
 },e=>e.position);
 expect(tick()).toBe(true);
 for(let i=0;i<16;i++)expect(tick()).toBe(false);
 expect(origins).toBe(1);
 expect(iterations).toBe(1);
 expect(tick()).toBe(true);
 expect(origins).toBe(2);
 expect(iterations).toBe(2);
});

test('ped sector scans use the observer at refresh and preserve the old tie order in between',()=>{
 const observer=entry(.1,false,-2.2,3.3),a=entry(2),b=entry(2),dead=entry(.25,true);
 const scan=new NativePedScanner<Entry>(),calls:{from:Entry['position'];range:number}[]=[];
 const tick=(alive=true,range=15.1)=>scan.tick(observer,alive,false,range,(from,radius)=>{
  calls.push({from,range:radius});
  return from.x<1?[observer,dead,b,a]:[observer,dead,a,b];
 },p=>p);
 expect(tick(false)).toBe(false);
 expect(calls).toHaveLength(0);
 expect(tick()).toBe(true);
 expect(calls).toEqual([{from:{x:Math.fround(.1),y:Math.fround(-2.2),z:Math.fround(3.3)},range:Math.fround(15.1)}]);
 expect(scan.entities).toHaveLength(2);
 expect(scan.entities[0]).toBe(b);
 observer.position.x=24;
 for(let i=0;i<16;i++)expect(tick(true,30)).toBe(false);
 expect(calls).toHaveLength(1);
 expect(scan.entities[0]).toBe(b);
 expect(tick(true,30)).toBe(true);
 expect(calls).toHaveLength(2);
 expect(calls[1].from.x).toBe(24);
 expect(calls[1].range).toBe(30);
 expect(scan.entities[0]).toBe(a);
 expect(scan.entities[1]).toBe(b);
});

test('equal distances retain first-seen references at the sixteen-vehicle cutoff',()=>{
 const scanner=new NativeEntityScanner<Entry>(),tied=Array.from({length:18},()=>entry(5)),near=entry(1);
 scanner.scan(()=>entry(0).position,15,()=>[...tied,near],v=>v.position);
 expect(scanner.entities).toHaveLength(16);
 expect(scanner.entities[0]).toBe(near);
 for(let i=0;i<15;i++)expect(scanner.entities[i+1]).toBe(tied[i]);
});

test('Android scans and live car comparisons accumulate Y², then fused X² and Z² in native axes',()=>{
 // The two float32 sums land one ulp apart at 15 m. Separately rounding all squares reverses them.
 const origin=entry(0).position,inside=entry(.01,false,8.3,12.494394302368164),edge=entry(.27,false,4.6,14.274701118469238);
 const scan=(radius:number)=>{
  const scanner=new NativeEntityScanner<Entry>();
  scanner.scan(()=>origin,radius,()=>[edge,inside],p=>p.position);
  return scanner;
 };
 expect(scan(15).entities).toEqual([inside]);
 const both=scan(30);
 expect(both.entities).toEqual([inside,edge]);
 [inside.position,edge.position]=[edge.position,inside.position];
 expect(both.closest(origin,p=>p.position)).toBe(edge);
});

test('closest uses live positions, ignores unavailable or deleted entries and preserves scan order',()=>{
 const observer=entry(0),a=entry(1),b=entry(2),scanner=new NativePedScanner<Entry>();
 scanner.tick(observer,true,false,15,[a,b],p=>p);
 const closest=()=>scanner.closest(observer.position,p=>p.dead?undefined:p.position);
 expect(closest()).toBe(a);
 a.position.z=3;
 expect(closest()).toBe(b);
 expect(scanner.entities).toEqual([a,b]);
 b.dead=true;
 expect(closest()).toBe(a);
 scanner.forget(a);
 expect(closest()).toBeUndefined();
});

test('a scan retains sixteen nearest references, stable ties and a strict spherical sense boundary',()=>{
 const observer=entry(0),scanner=new NativePedScanner<Entry>(),peds=Array.from({length:25},(_,i)=>entry(25-i)),first=entry(1),second=entry(1),edge=entry(40),high=entry(0,false,0,41);
 scanner.tick(observer,true,false,40,[observer,first,second,...peds,edge,high],p=>p);expect(scanner.entities).toHaveLength(16);expect(scanner.entities.slice(0,3)).toEqual([first,second,peds[24]]);expect(scanner.entities).not.toContain(edge);expect(scanner.entities).not.toContain(high);expect(scanner.entities).not.toContain(observer);
});

test('queries retain candidates that die or move away until the seventeenth AI call refreshes',()=>{
 const observer=entry(0),ped=entry(2),scanner=new NativePedScanner<Entry>(),tick=()=>scanner.tick(observer,true,false,15,[observer,ped],p=>p);
 expect(tick()).toBe(true);ped.dead=true;ped.position.x=50;for(let i=0;i<16;i++)expect(tick()).toBe(false);expect(scanner.entities).toEqual([ped]);expect(tick()).toBe(true);expect(scanner.entities).toEqual([]);
});

test('NPC scans exclude fully dead bodies while player scans keep them and dead observers stop ticking',()=>{
 const observer=entry(0),dead=entry(2,true),dying=entry(3),npc=new NativePedScanner<Entry>(),player=new NativePedScanner<Entry>();
 npc.tick(observer,true,false,15,[dead,dying],p=>p);player.tick(observer,true,true,15,[dead,dying],p=>p);expect(npc.entities).toEqual([dying]);expect(player.entities).toEqual([dead,dying]);
 for(let i=0;i<30;i++)expect(npc.tick(observer,false,false,15,[],p=>p)).toBe(false);expect(npc.entities).toEqual([dying]);for(let i=0;i<16;i++)npc.tick(observer,true,false,15,[],p=>p);expect(npc.entities).toEqual([dying]);npc.tick(observer,true,false,15,[],p=>p);expect(npc.entities).toEqual([]);
});

test('deleting a referenced ped clears its slot without pulling another unscanned ped into the cache',()=>{
 const observer=entry(0),a=entry(1),b=entry(2),scanner=new NativePedScanner<Entry>();scanner.tick(observer,true,false,15,[a,b],p=>p);scanner.forget(a);expect(scanner.entities).toEqual([undefined,b]);
});

test('a seated ped counts toward the 16-place walker cutoff and a body change keeps its slot until deletion',()=>{
 const actor=(x:number)=>({state:entry(x),body:entry(x) as Entry|undefined});
 const self=actor(0),candidates=Array.from({length:17},(_,i)=>actor(i+1));
 const [seated,boarding]=candidates;
 seated.body=undefined;
 const view=new PedScanView(self,{peds:()=>[self,...candidates],ped:ref=>ref.state},ref=>ref.body);
 const tick=()=>view.tick(self.body!,true,false,30);
 expect(tick()).toBe(true);
 const slots=view.entities;
 expect(slots).toEqual(candidates.slice(0,16).map(ref=>ref.body));
 expect(slots[0]).toBeUndefined();
 expect(slots[15]).toBe(candidates[15].body);
 expect(slots).not.toContain(candidates[16].body);

 const old=boarding.body!;
 view.forget(old);
 boarding.body=undefined;
 view.rebind(boarding);
 expect(slots[1]).toBeUndefined();
 boarding.body=entry(25);
 boarding.state=boarding.body;
 view.rebind(boarding);
 view.forget(old);
 expect(slots[1]).toBe(boarding.body);
 expect(slots[2]).toBe(candidates[2].body);

 view.forgetRef(boarding);
 view.rebind(boarding);
 candidates.splice(1,1);
 for(let i=0;i<16;i++)expect(tick()).toBe(false);
 expect(view.entities).toBe(slots);
 expect(slots[1]).toBeUndefined();
 expect(slots[15]).toBe(candidates[14].body);
 expect(tick()).toBe(true);
 expect(view.entities).toEqual(candidates.map(ref=>ref.body));
 expect(view.entities[15]).toBe(candidates[15].body);
});

test('targeting uses the raised target point, inclusive 3D distance and a nonnegative forward dot',()=>{
 const from={x:0,y:0,z:0},forward={x:0,y:1,z:0};expect(pedCanTargetPoint(from,forward,{x:40,y:0,z:0})).toBe(true);expect(pedCanTargetPoint(from,forward,{x:40,y:0,z:.75})).toBe(false);expect(pedCanTargetPoint(from,forward,{x:0,y:-.001,z:0})).toBe(false);expect(pedCanTargetPoint(from,{x:0,y:0,z:1},{x:0,y:0,z:-.25})).toBe(false);
});

test('ARM64 sight uses the fused direction and distance comparisons at their boundaries',()=>{
 const from={x:0,y:0,z:0},forward={x:0,y:1,z:0};
 // Rounding the X product first would give an exactly perpendicular direction.
 expect(pedCanTargetPoint(from,{x:.8,y:-.6,z:0},{x:3,y:4,z:0})).toBe(false);
 expect(pedCanTargetPoint(from,forward,{x:1.559,y:39.969608306884766,z:0})).toBe(false);
 expect(pedCanTargetPoint(from,forward,{x:33.018,y:22.579008102416992,z:0})).toBe(true);
 expect(pedCanTargetPoint(from,{x:0,y:.8,z:-.6},{x:0,y:2,z:3})).toBe(false);
});

test('a ducking target drops a metre after the rounded eye raise',()=>{
 const at={x:1,y:2,z:7.2502};
 expect(pedSightPoint(at)).toEqual({x:1,y:2,z:8.000200271606445});
 expect(pedSightPoint(at,true)).toEqual({x:1,y:2,z:7.000200271606445});
});

test('the world scan latches a finished death independently of removal age and corpse-hit animation restarts',()=>{
 const p=(x:number)=>({health:100,pedType:'CIVMALE',actor:{player:{position:{x,y:0,z:0},crouched:false}},view:{reactionPlayedOut:false}} as any),observer=p(0),target=p(2),player={health:100,position:{x:100,y:0,z:0}},world={people:[observer,target],sim:{player},playerPedScanner:new NativePedScanner()} as any;
 world.playerSenseRange=30;
 const step=()=> (WorldPedestrians.prototype as any).stepPedScanners.call(world,[]),query=()=>WorldPedestrians.prototype.deadPedCandidates.call(world,observer);
 step();target.health=0;target.deadTime=100;step();expect(target.deathState).toBe('dying');expect(query()).toEqual([{position:{x:2,y:-0,z:1},ducking:false}]);
 target.view.reactionPlayedOut=true;step();expect(target.deathState).toBe('dead');target.view.reactionPlayedOut=false;target.deadTime=0;step();expect(target.deathState).toBe('dead');expect(query()).toHaveLength(1);
 for(let i=0;i<14;i++)step();expect(query()).toEqual([]);target.health=100;step();expect(target.deathState).toBeUndefined();expect(query()).toEqual([]);
});

test('the world vehicle scan uses the ped origin and includes non-car vehicles before the bus',()=>{
 const observer={health:100,pedType:'CIVMALE',actor:{player:{position:{x:0,y:0,z:0}}}} as any;
 const vehicle=(x:number,y:number)=>({car:{body:{translation:()=>({x,y,z:0})}}});
 const blockers=Array.from({length:16},(_,i)=>vehicle(i/2,1)),bus=vehicle(8,1),edge=vehicle(0,16);
 let pool=[bus,...blockers,edge];
 const world={people:[observer],sim:{player:{health:100,position:{x:100,y:0,z:0}}},
  playerPedScanner:new NativePedScanner(),playerSenseRange:30,scanVehicles:(origin:Entry['position'],radius:number)=>{
   expect(origin).toEqual({x:0,y:-0,z:1});
   expect(radius).toBe(15);
   return pool;
  }};
 const step=()=> (WorldPedestrians.prototype as any).stepPedScanners.call(world,[]);
 step();
 expect(observer.vehicleScanner.entities).toEqual(blockers);
 pool=[bus,edge];
 for(let i=0;i<16;i++)step();
 expect(observer.vehicleScanner.entities).toEqual(blockers);
 step();
 expect(observer.vehicleScanner.entities).toEqual([bus]);
});

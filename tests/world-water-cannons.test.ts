import {expect,test,vi} from 'vitest';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {WorldWaterCannons,fireTruckEmission} from '../src/simulation/WorldWaterCannons';
import {WorldFx} from '../src/simulation/fx/WorldFx';
import type {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import type {WorldCar} from '../src/simulation/WorldCar';
import type {WaterCannon} from '../src/simulation/nativeWaterCannon';

const jet=(x:number)=>({start:{x,y:0,z:2},end:{x:0,y:.5,z:0}});
const noAction=()=>{};
const render={cameraForward:{x:1,y:0,z:0},random:()=>.5,lineOfSight:()=>undefined};

test('three trucks share the ring pool and a new driver keeps the existing stream and its phase',()=>{
 const pool=new WorldWaterCannons(),one={},two={},three={},four={};
 const a=pool.input(one,0,jet(1)),b=pool.input(two,0,jet(2)),c=pool.input(three,0,jet(3),true);
 expect(pool.slots).toEqual([a,b,c]);
 expect(pool.input(four,10,jet(4))).toBeUndefined();
 expect(pool.snapshot().slots.map(s=>s.points[0][0])).toEqual([1,2,3]);
 expect(pool.snapshot().id).toBe(c!.id);
 expect(pool.input(two,200,jet(2),true)).toBe(b);
 expect(pool.snapshot().id).toBe(b!.id);
 expect(b!.creationTime).toBe(0);
 for(let i=1;i<=32;i++){
  pool.input(two,200+i*34,jet(2),true);
  pool.update(200+i*34,i,undefined,noAction,noAction);
 }
 expect(pool.slots.map(s=>!!s.id)).toEqual([false,true,false]);
 expect(pool.input(two,1500,jet(2),true)).toBe(b);
 expect(pool.input(four,1500,jet(4))).toBe(a);
 expect(a!.creationTime).toBe(1500);
 expect(b!.sections().length).toBeGreaterThan(20);
});

test('service reads the nozzle before motion, every fourth frame pushes the matching slot and idle slots still service audio',()=>{
 const pool=new WorldWaterCannons();
 pool.input({},5,jet(11));pool.input({},5,jet(12));
 const order:string[]=[];
 const audio={service:(i:number,c:WaterCannon)=>order.push('voice '+i+' '+(c.used[c.sectionsCount]?c.points[c.sectionsCount].y:'idle')),render:noAction};
 pool.update(201,3,audio,p=>order.push('spray '+p.x+' '+p.y.toFixed(3)),sections=>order.push('push '+sections[0].point.x));
 expect(order).toEqual(['voice 0 0','spray 11 0.833','voice 1 0','spray 12 0.833','push 12','voice 2 idle']);
});

test('only the obstructed stream reports impact, then a clear ray and the final drain clear the splash and mesh',()=>{
 const pool=new WorldWaterCannons(),actors=[{},{}],point={x:2,y:1,z:2};
 for(let i=0;i<4;i++){
  actors.forEach((actor,j)=>pool.input(actor,200*i,jet(j+1)));
  pool.update(200*i,i,undefined,noAction,noAction);
 }
 const audio={service:noAction,render:vi.fn()};
 const view={...render,lineOfSight:(a:typeof point)=>a.x===2?{point,normal:{x:0,y:-1,z:0}}:undefined};
 pool.render(view,audio,noAction);
 expect(audio.render.mock.calls).toEqual([[0,undefined],[1,point]]);
 expect(pool.snapshot().slots.map(s=>s.splash)).toEqual([null,point,null]);
 expect(pool.snapshot().slots[0].drawn).toBeGreaterThan(18);
 expect(pool.snapshot().slots[1].drawn).toBe(18);
 pool.render(render,audio,noAction);
 expect(pool.snapshot().slots[1].splash).toBeNull();
 for(let i=1;i<=32;i++)pool.update(600+i*34,i,undefined,noAction,noAction);
 const lengths:number[]=[];
 pool.render(render,audio,(_,g)=>lengths.push(g.positions.length));
 expect(lengths).toEqual([0,0]);
 expect(pool.snapshot().slots.every(slot=>!slot.id&&!slot.drawn)).toBe(true);
});

test('the rotating nozzle moves about the vehicle mass centre even when the frame origin is elsewhere',()=>{
 const car={modelId:407,car:{frameWorldPosition:()=>new Vector3(8,2,-2),body:{
  rotation:()=>({x:0,y:0,z:0,w:1}),translation:()=>({x:8,y:0,z:0}),worldCom:()=>({x:8,y:0,z:-.2}),
  linvel:()=>({x:0,y:10,z:0}),angvel:()=>({x:0,y:5,z:0}),
 }}} as unknown as WorldCar;
 const {start,end}=fireTruckEmission(car,{yaw:0,pitch:0},0);
 expect(start.x).toBeCloseTo(7.5,6);
 expect(start.y).toBeCloseTo(3.2,6);
 expect(start.z).toBeCloseTo(2+1/3,6);
 expect(end).toEqual({x:0,y:.5,z:.06});
});

test('the contact burst alternates water and slower mist with independent velocity jitter and integer frame time',()=>{
 const host=new WorldFx(new Scene(),null!,new PerspectiveCamera());
 const water=vi.fn(),mist=vi.fn(),draws=[0,.25,.5];
 host.effects={statics:{prt_watersplash:{addParticle:water},prt_smokeII_3_expand:{addParticle:mist}}} as unknown as NativeFxEffects;
 const p:[number,number,number]=[2,4,6];
 host.waterCannon.splash(p,[.6,0,-.8],1000/30,()=>draws.shift()!);
 expect(draws).toHaveLength(0);
 for(const [emit,factor] of [[water,1],[mist,.6]] as const){
  expect(emit.mock.calls.map(([, ,t])=>t)).toEqual([0,1/33]);
  for(const [point,v] of emit.mock.calls){
   expect(point).toEqual(p);
   expect(v[0]).toBeCloseTo(.36*factor,6);expect(v[1]).toBe(0);expect(v[2]).toBeCloseTo(-2.4*factor,6);
  }
 }
 host.effects=undefined;host.dispose();
});

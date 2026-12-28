import {expect,test,vi} from 'vitest';
import {GuardCover,findArmedCover,providesCover,type CoverSource} from '../src/simulation/npcCover';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

const ped={x:0,y:0,z:1},target={x:0,y:10,z:1};
const marker=(x:number,y=0,z=0,dir=0,key='wall')=>({x,y,z,key,dir,type:1});
const vehicle={x:0,y:2,z:1,key:'car',type:0,kind:'vehicle' as const,point:()=>({x:2,y:1,z:1})};
const choose=(points:readonly CoverSource[],taken:string[]=[],mode=false,max?:number,clear=()=>true)=>
 findArmedCover(points,new Set(taken),ped,target,mode,max,clear);

test('packed cover directions point toward a threat on the positive side of the wall',()=>{
 expect(providesCover(marker(0),target)).toBe(true);
 expect(providesCover(marker(0,10),target)).toBe(false);
 expect(providesCover(marker(0,11),target)).toBe(false);
 expect(providesCover(marker(0,12,0,128),target)).toBe(true);
 expect(providesCover(marker(3,0,0,64),target)).toBe(true);
 expect(providesCover(marker(3,0,0,192),target)).toBe(false);
 expect(providesCover(vehicle,{x:0,y:-1,z:0})).toBe(true);
});

test('nearest free point uses separate strict horizontal and height gates with stable ties',()=>{
 const tie=marker(-1,0,0,0,'other'),first=marker(1);
 expect(choose([marker(15),marker(0,0,5),marker(0,0,-3)])).toBeUndefined();
 expect(choose([marker(14.99,0,4.99)])).toBeDefined();
 expect(choose([vehicle,first,tie])?.key).toBe(first.key);
 expect(choose([vehicle,first,tie],[first.key])?.key).toBe(tie.key);
 expect(choose([vehicle,first,tie],[first.key,tie.key])?.key).toBe(vehicle.key);
 expect(choose([vehicle,first,tie],[first.key,tie.key,vehicle.key])).toBeUndefined();
});

test('an equally near car taking the first vacant slot wins over the older car in slot one',()=>{
 const pool=new GuardCover();
 const car=(key:string,x:number)=>({...vehicle,x,y:0,key});
 const first=car('removed',-5),second=car('older',2),third=car('third',6),replacement=car('replacement',-2);
 const tick=(frame:number,points:CoverSource[])=>pool.update(frame,points,()=>[],false);
 tick(26,[first,second,third]);
 tick(27,[second,third]);
 expect(choose(pool.points)?.key).toBe('older');
 // AddCoverPoint (0x60cb1c) reuses slot zero even if the incoming scan
 // sees both surviving entities before the new one.
 tick(58,[second,third,replacement]);
 expect(choose(pool.points)?.key).toBe('replacement');
 expect(choose(pool.points,['replacement'])?.key).toBe('older');
});

test('a retreat limit is checked on the source, the range gate and LOS on its resolved point',()=>{
 const clear=vi.fn(()=>true);
 expect(choose([marker(0,-4)],[],true)).toBeUndefined();
 expect(choose([marker(0,-3.99)],[],true)).toBeDefined();
 expect(choose([marker(0,-4)])).toBeDefined();
 expect(choose([marker(0,3)],[],false,7,clear)).toBeUndefined();
 expect(clear).not.toHaveBeenCalled();
 expect(choose([vehicle],[],false,9,clear)).toBeUndefined();
 expect(choose([vehicle],[],false,10,clear)?.travel).toMatchObject({x:2,y:1,z:2});
 expect(clear).toHaveBeenCalledWith(expect.objectContaining({x:2,y:1,z:2}),ped);
 const blocked=vi.fn(()=>false);
 expect(choose([marker(.5),vehicle],[],false,undefined,blocked)).toBeUndefined();
 expect(blocked).toHaveBeenCalledTimes(1);
 expect(choose([{...vehicle,point:()=>undefined},marker(4)])).toBeUndefined();
});

test('cover scans enforce the 100-point cap and suppress duplicates across the direction wrap',()=>{
 const pool=new GuardCover();
 const refresh=(entries:CoverSource[])=>pool.update(5,[],()=>entries,false);
 refresh([marker(0),marker(.79,0,0,128,'close'),marker(1.99,0,0,255,'parallel'),
  marker(1.5,0,0,32,'parallel-limit'),marker(1.5,0,0,33,'diverging'),marker(4,0,0,1,'far')]);
 expect(pool.points.map(c=>c.key)).toEqual(['wall','diverging','far']);
 refresh(Array.from({length:110},(_,i)=>marker(i*2,0,0,0,String(i))));
 expect(pool.points).toHaveLength(100);
 expect(pool.points.at(-1)?.key).toBe('99');
});

test('the three scans have independent cadence, registration while driving and live entity expiry',()=>{
 const pool=new GuardCover(),buildings=vi.fn(()=>[marker(-5)]);
 const prop={...vehicle,x:6,key:'hydrant',kind:'object' as const};
 const update=(frame:number,riding=false,dynamic:CoverSource[]=[prop,vehicle])=>{
  pool.update(frame,dynamic,buildings,riding);
  return pool.points.map(p=>p.key);
 };
 expect(update(4)).toEqual([]);
 expect(buildings).not.toHaveBeenCalled();
 expect(update(5,true)).toEqual([]);
 expect(update(13)).toEqual(['wall']);
 expect(update(21,true)).toEqual(['wall']);
 expect(update(26)).toEqual(['wall','car']);
 expect(update(28)).toEqual(['wall','car','hydrant']);
 buildings.mockReturnValue([]);
 expect(update(29,true,[prop])).toEqual(['hydrant']);
 expect(update(30,false,[])).toEqual([]);
});

test('two live kill orders reserve independently and either clearing or replacing one frees its slot',()=>{
 const attack={kind:'killPed',target:1,seconds:Infinity} as const;
 const actor=()=>({mission:true,flags:{kindaStayInSamePlace:true},health:100,view:{},actor:{player:{position:{x:0,y:0,z:0},crouched:false}},retaliate:0});
 const a=actor(),b=actor();
 const world=Object.assign(Object.create(WorldPedestrians.prototype),{
  people:[a,b],sim:{player:{position:{x:0,y:0,z:-10}}},resolveScriptPed:()=>'player',
  guardCover:{points:[marker(2),marker(3,0,0,0,'next')]},playerHasNonMeleeWeapon:()=>true,
  armedMoveRandom:()=>1/65536,coverRouteClear:()=>true,
 });
 function reserve(p:typeof a){
  world.giveOrder(p,attack);
  const task=world.people.find((q:typeof a)=>q===p).order;
  world.stepGuardAttack(p,undefined,task.postAttack={},8000,100,40,{visible:true});
  return task.postAttack.cover?.key;
 }
 expect(reserve(a)).toBe('wall');
 expect(reserve(b)).toBe('next');
 world.clearTasks(a);
 expect(a.retaliate).toBe(0);
 expect(reserve(b)).toBe('wall');
 world.giveOrder(b,{kind:'standStill',seconds:5});
 expect(b.retaliate).toBe(0);
 expect(reserve(a)).toBe('wall');
});

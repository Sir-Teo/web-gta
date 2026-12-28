import type RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {GlobalSoundEvents,type MountedGunEvent} from '../src/ped/globalSoundEvents';
import {globalSoundLevel} from '../src/ped/nativeSoundEvents';

const body={handle:1} as RAPIER.RigidBody;
const other={handle:2} as RAPIER.RigidBody;
const start={x:1,y:3,z:-2},end={x:40,y:-7,z:100};
function sweep(queue:GlobalSoundEvents){
 const events:MountedGunEvent[]=[];
 queue.drain(event=>events.push(event));
 return events;
}

test('each barrel posts 15 then 49 with one copied renderer ray and the original body',()=>{
 const queue=new GlobalSoundEvents();
 const muzzle={...start},target={...end};
 queue.postMounted(muzzle,target,body);
 muzzle.x+=2;target.z-=10;
 queue.postMounted(muzzle,target,body);
 const events=sweep(queue);
 expect(events.map(e=>e.type)).toEqual([15,49,15,49]);
 expect(events[0].start).toEqual(start);
 expect(events[0].end).toEqual(end);
 expect(events[1].start).toBe(events[0].start);
 expect(events[1].end).toBe(events[0].end);
 expect(events[2].start).toEqual(muzzle);
 expect(events[2].end).toEqual(target);
 for(const event of events)expect(event.source).toBe(body);
 expect(sweep(queue)).toEqual([]);
});

test('all vehicles share 16 event slots and a full sweep frees the entire budget',()=>{
 const queue=new GlobalSoundEvents();
 for(let i=0;i<10;i++)queue.postMounted({...start,x:i},end,i%2?other:body);
 const events=sweep(queue);
 expect(events.map(e=>[e.type,e.start.x,e.source.handle])).toEqual(
  Array.from({length:8},(_,i)=>[[15,i,i%2+1],[49,i,i%2+1]]).flat());
 for(let i=0;i<8;i++)queue.postMounted(start,end,other);
 expect(sweep(queue)).toHaveLength(16);
});

test('posting from a listener waits for the next sweep, even on recursive dispatch',()=>{
 const queue=new GlobalSoundEvents(),seen:number[]=[];
 queue.postMounted(start,end,body);
 queue.drain(event=>{
  seen.push(event.type);
  if(event.type===15){
   queue.postMounted(start,end,other);
   expect(sweep(queue)).toEqual([]);
  }
 });
 expect(seen).toEqual([15,49]);
 expect(sweep(queue).map(e=>[e.type,e.source.handle])).toEqual([[15,2],[49,2]]);
});

test('clear drops pending reports while source invalidation is left to the listener',()=>{
 const queue=new GlobalSoundEvents();
 queue.postMounted(start,end,body);
 queue.clear();
 expect(sweep(queue)).toEqual([]);
 let alive=true;
 const source={isValid:()=>alive} as RAPIER.RigidBody;
 queue.postMounted(start,end,source);
 alive=false;
 expect(sweep(queue).map(e=>[e.type,e.source.isValid()])).toEqual([[15,false],[49,false]]);
});

test('a quiet door and seven barrels leave one slot for hearing alone, then flush all sixteen',()=>{
 const queue=new GlobalSoundEvents(),heard:number[]=[];
 const door={source:'player',position:{x:10,y:0,z:0},level:60};
 queue.postQuiet(door);door.position.x=99;
 for(let i=0;i<8;i++)queue.postMounted(start,end,body);
 queue.postQuiet({...door,level:120});
 const sounds=queue.events;
 expect(sounds).toHaveLength(16);
 expect(globalSoundLevel(sounds,'player',{x:10,y:0,z:0})).toBe(Math.fround(59.99));
 const fired:number[]=[];
 queue.drain(event=>fired.push(event.type),event=>heard.push(event.level));
 expect(fired).toEqual([...Array(7).fill([15,49]).flat(),15]);
 expect(heard).toEqual([60]);
 expect(queue.events).toHaveLength(0);
 expect(queue.postPed('player',()=>start,false,true)).toBe(2);
});

test('0855 uses the live vehicle, includes both barrel posts and excludes them from a CJ-only query',()=>{
 const queue=new GlobalSoundEvents(),at={x:1,y:-3,z:2},pos={x:1,y:2,z:3};
 let valid=true;
 const car={isValid:()=>valid,translation:()=>pos} as RAPIER.RigidBody;
 const sounds=queue.events;
 queue.postMounted(start,end,car);
 expect(globalSoundLevel(sounds,undefined,at)).toBeCloseTo(163.000305,5);
 expect(globalSoundLevel(sounds,'player',at)).toBe(0);
 pos.x+=10;
 expect(globalSoundLevel(sounds,undefined,at)).toBeCloseTo(142.910294,5);
 valid=false;
 expect(globalSoundLevel(sounds,undefined,at)).toBeCloseTo(93.01030,5);
 queue.clear();
 expect(globalSoundLevel(sounds,undefined,at)).toBe(0);
});

test('0855 includes a loud single shot and a pair independently, silent shots still occupy slots',()=>{
 const queue=new GlobalSoundEvents(),npc={};
 const at={x:0,y:0,z:0},position=()=>at;
 expect(queue.postPed('player',position,true,true)).toBe(2);
 expect(queue.postPed(npc,position,false,false)).toBe(1);
 expect(globalSoundLevel(queue.events,'player',at)).toBe(0);
 expect(globalSoundLevel(queue.events,undefined,at)).toBe(Math.fround(159.99));
 for(let i=0;i<6;i++)queue.postMounted(start,end,body);
 expect(queue.postPed('player',position,false,true)).toBe(1);
 expect(queue.postPed(npc,position,false,false)).toBe(0);
 expect(globalSoundLevel(queue.events,'player',at)).toBe(Math.fround(159.99));
});

import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readScmHeader} from '../src/assets/scm';
import {GlobalSoundEvents} from '../src/ped/globalSoundEvents';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
// Keep the script metadata but end the campaign launcher before it starts any missions.
bytes.set([0x4e,0],readScmHeader(bytes).entry);
const none=[9,78,85,76,76,0,0,0,0]; // NULL animation
const drop=(second:boolean,flag=1)=>[...second?[0xa1,9]:[0x0b,7],3,0,0,4,flag]; // 09A1 / 070B, l0 = holder
const sample=(out:number)=>[0x55,8,4,1,3,2,0,3,3,0,3,4,0,3,out,0]; // 0855, CJ, l2..4

function setup(){
 const at={x:24,y:-73,z:5},npc={position:{x:10,y:20,z:3}},sounds=new GlobalSoundEvents();
 const host:Partial<ScmMissionWorld>={globalSounds:sounds,groundLevel:()=>at.z-1,
  playerPed:()=>({position:at,health:100,heading:0,dead:false,vehicle:undefined,stopped:true,areaCode:0,
   weapons:{carried:[],active:{type:0,melee:true}},shooting:false,onScreen:true,sittingInCar:false}),
  scriptPedAlive:()=>true,scriptPedHealth:()=>100,scriptPedHeading:()=>0,scriptPedPosition:()=>npc.position};
 const m=new ScmMission(bytes,{infoLabels:['TEST'],population:[]} as any,host as ScmMissionWorld);
 const run=(holder:number,code:number[],object=0)=>{
  const {thread}=m.runtime.start(0,[holder,object],{space:Uint8Array.from([...code,0x4e,0])});
  thread.run(1000,100,1);
  expect(thread.terminated).toBe(true);
  expect(m.snapshot().skipped).toEqual([]);
  expect(m.snapshot().gaveUp).toEqual([]);
  return thread.locals;
 };
 const hold=(second=false,holder=1)=>{
  const o=m.runtime.game.objects.create('cardboardbox',{x:25,y:-73,z:4},{external:false,missionCleanup:false});
  o.stealable=true;
  // 09A0 / 070A. Use l1 for the object and a zero-filled local for the offset.
  run(holder,[...second?[0xa0,9]:[0x0a,7],3,0,0,3,1,0,3,2,0,3,2,0,3,2,0,4,second?5:6,4,16,...none,...none,4,-1],o.handle);
  expect(o.heldBy?.ped).toBe(holder);
  expect(!!o.heldBy?.second).toBe(second);
  expect(o.usesCollision).toBe(false);
  return o;
 };
 return {m,at,npc,sounds,hold,run};
}

test.each([false,true])('forced drop is visible to 0855 in the same pass, once per hand (secondary released first = %s)',second=>{
 const {m,at,sounds,hold,run}=setup(),first=hold(second),other=hold(!second),origin={...at};
 const locals=run(1,[
  0xa0,0,4,1,3,2,0,3,3,0,3,4,0, // 00A0 capture native player coordinates
  ...sample(5),...drop(second,2),...sample(6),...drop(second),...sample(7),
 ]);
 expect([5,6,7].map(i=>locals.getFloat32(4*i,true))).toEqual([0,Math.fround(59.99),Math.fround(59.99)]);
 expect(first.heldBy).toBeUndefined();
 expect(first.usesCollision).toBe(true);
 expect(other.heldBy?.ped).toBe(1);
 expect(other.usesCollision).toBe(false);
 expect(sounds.events).toHaveLength(1);
 at.x+=4;
 run(1,[...drop(!second),...drop(!second)]);
 expect(other.heldBy).toBeUndefined();
 expect(other.usesCollision).toBe(true);
 expect(m.soundEvents).toMatchObject([{source:'player',position:origin,level:60},{source:'player',position:{...at},level:60}]);
 const heard:unknown[]=[];
 sounds.drain(()=>{},e=>heard.push(e));
 run(1,[...drop(false),...drop(true)]);
 sounds.drain(()=>{},e=>heard.push(e));
 expect(heard).toHaveLength(2);
 expect(m.soundEvents).toHaveLength(0);
});

test.each([false,true])('replacement, detach, non-stealable and NPC release stay silent (second = %s)',second=>{
 const {m,npc,sounds,hold,run}=setup(),old=hold(second),replacement=hold(second);
 expect(old.heldBy).toBeUndefined();
 expect(old.usesCollision).toBe(true);
 const hand={...replacement.position};
 run(1,drop(second,0));
 expect(replacement.heldBy).toBeUndefined();
 expect(replacement.position).toEqual(hand);
 expect(replacement.usesCollision).toBe(true);
 const ordinary=hold(second);
 ordinary.stealable=false;
 run(1,drop(second));
 expect(ordinary.heldBy).toBeUndefined();
 const ped=m.peds.adopt(npc,25,'MALE01',npc.position,0,100),loot=hold(second,ped);
 run(ped,drop(second));
 expect(loot.heldBy).toBeUndefined();
 expect(loot.usesCollision).toBe(true);
 expect(sounds.events).toHaveLength(0);
});

test('manual put-down releases the crate after the carry delay without posting 62',()=>{
 const {m,sounds,hold}=setup(),o=hold();
 expect(m.playerStealKey()).toBe(true);
 m.step(100,100);
 expect(o.heldBy?.ped).toBe(1);
 m.step(700,600);
 expect(o.heldBy).toBeUndefined();
 expect(o.usesCollision).toBe(true);
 expect(sounds.events).toHaveLength(0);
});

test('the last of 16 global slots admits only one drop, but both hands release',()=>{
 const {at,sounds,hold,run}=setup(),primary=hold(),secondary=hold(true);
 for(let i=0;i<15;i++)sounds.postPed(i,()=>at,false,false);
 run(1,[...drop(false),...drop(true)]);
 expect(primary.heldBy).toBeUndefined();
 expect(secondary.heldBy).toBeUndefined();
 expect(sounds.events).toHaveLength(16);
 expect(sounds.events[15]).toMatchObject({source:'player',level:60,position:at});
 const heard:unknown[]=[];
 sounds.drain(()=>{},e=>heard.push(e));
 expect(heard).toHaveLength(1);
});

test('0855 tracks a borrowed walker through the coach seat swap before the world sweep',()=>{
 const {m,npc,sounds,run}=setup(),p=npc.position;
 const holder=m.peds.adoptPopulationReference(npc,4,'male01',p,0);
 const other=m.peds.adoptPopulationReference({position:p},4,'male01',p,0);
 const float=(value:number)=>[6,...new Uint8Array(new Float32Array([value]).buffer)];
 const at=(handle:number)=>run(handle,[0x55,8,3,0,0,...float(p.x),...float(p.y),...float(p.z),3,2,0]).getFloat32(8,true);
 sounds.postQuiet({source:npc,position:p,level:120});
 expect(at(holder)).toBeCloseTo(119.99,3);
 expect(m.peds.rebindTrainBoarder(holder,npc,{position:p},9,0)).toBe(true);
 expect(at(holder)).toBeCloseTo(119.99,3);
 expect(at(-1)).toBeCloseTo(119.99,3);
 expect(at(1)).toBe(0);
 expect(at(other)).toBe(0);
 sounds.clear();
 expect(at(holder)).toBe(0);
});

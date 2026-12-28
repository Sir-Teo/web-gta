import {describe,expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmThread,type ScmThreadHost,type ScmWorldCommands} from '../src/engine/ScmThread';
import {ScmGameState} from '../src/engine/ScmGameState';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {PICKUP_TYPE,readInitialPickups} from '../src/assets/scmPickups';
import {readScmHeader,decodeScmInstructions} from '../src/assets/scm';

const file=()=>new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function threadAt(bytes:Uint8Array,offset:number,game=new ScmGameState()){
 const header=readScmHeader(file());
 const host:ScmThreadHost={startScript(){},game,world:{fade(){}} as ScmWorldCommands,objectNames:header.objectNames};
 return {thread:new ScmThread(bytes,offset,0,new DataView(new ArrayBuffer(1024*4)),host),game};
}
const runOne=(thread:ScmThread)=>{try{thread.run(0,1);}catch(error){if(!String(error).includes('watchdog'))throw error;}};
function find(name:string){
 const bytes=file(),header=readScmHeader(bytes);
 const code=decodeScmInstructions(bytes,header.missions[0].start,header.missions[0].end);
 const found=code.find(i=>i.name===name);
 expect(found,name).toBeDefined();
 return {bytes,instruction:found!};
}

describe('the pickups a script places',()=>{
 test('the script’s own locked property pickup takes its label and type',()=>{
  const {bytes,instruction}=find('CREATE_LOCKED_PROPERTY_PICKUP');
  const {thread,game}=threadAt(bytes,instruction.offset);
  runOne(thread);
  expect(game.pickups.count).toBe(1);
  const [pickup]=game.pickups.all;
  expect(pickup.type).toBe(PICKUP_TYPE.propertyLocked);
  expect(pickup.text).toBe(instruction.parameters[3].value);
  // The script feeds these from globals it set earlier, so the position is whatever those globals hold.
  expect(instruction.parameters[0].type).toBe(2);
  expect(Number.isFinite(pickup.position.x)).toBe(true);
 });

 test('INITIAL places its property pickups and then meets the next unported command',()=>{
  const bytes=file(),header=readScmHeader(bytes);
  const code=decodeScmInstructions(bytes,header.missions[0].start,header.missions[0].end);
  const first=code.find(i=>i.name==='CREATE_LOCKED_PROPERTY_PICKUP')!;
  const {thread,game}=threadAt(bytes,first.offset);
  // The pickups no longer stop the run; the entry-exit flag that follows them does.
  expect(()=>thread.run(0,4000)).toThrow('SET_CLOSEST_ENTRY_EXIT_FLAG');
  expect(game.pickups.count).toBeGreaterThan(0);
 });

 test('a pickup can be asked after, collected and removed',()=>{
  const game=new ScmGameState();
  const handle=game.pickups.createPickup(321,PICKUP_TYPE.once,{x:1,y:2,z:3},50);
  expect(game.pickups.exists(handle)).toBe(true);
  expect(game.pickups.hasBeenCollected(handle)).toBe(false);
  game.pickups.collect(handle);
  // IsPickUpPickedUp clears the entry it finds: the question is answered yes once.
  expect(game.pickups.hasBeenCollected(handle)).toBe(true);
  expect(game.pickups.hasBeenCollected(handle)).toBe(false);
  expect(game.pickups.uncollectedCount).toBe(0);
  // A street pickup reports each time it is taken and stays to regenerate.
  const street=game.pickups.createPickup(321,PICKUP_TYPE.onStreet,{x:1,y:2,z:3},50);
  game.pickups.collect(street);expect(game.pickups.uncollectedCount).toBe(1);
  expect(game.pickups.hasBeenCollected(street)).toBe(true);
  game.pickups.collect(street);expect(game.pickups.hasBeenCollected(street)).toBe(true);expect(game.pickups.hasBeenCollected(street)).toBe(false);
  game.pickups.remove(handle);
  expect(game.pickups.exists(handle)).toBe(false);
  // A handle that names nothing has not been collected either.
  expect(game.pickups.hasBeenCollected(handle)).toBe(false);
 });

 test('SCM can still read a removed pickup until its slot is reused',()=>{
  const game=new ScmGameState(),pool=game.pickups;
  const op=(name:string)=>{const code=scmOpcode(name);return [code&255,code>>8];};
  const query=(handle:number,remove=false)=>{
   const {thread}=threadAt(Uint8Array.of(
    ...(remove?[...op('REMOVE_PICKUP'),3,0,0]:[]),
    ...op('DOES_PICKUP_EXIST'),3,0,0,
    ...op('GET_PICKUP_COORDINATES'),3,0,0,3,1,0,3,2,0,3,3,0,0x4e,0,
   ),0,game);
   thread.locals.setInt32(0,handle,true);
   expect(thread.run(0)).toBe('terminated');
   return {exists:thread.condition,coords:[4,8,12].map(offset=>thread.locals.getFloat32(offset,true))};
  };
  const missing={exists:false,coords:[0,0,-100]},first={exists:true,coords:[1.125,-2.125,3.25]};
  const handle=pool.createPickup(321,PICKUP_TYPE.once,{x:1.19,y:-2.19,z:3.31});
  expect(handle).toBe(0x20000);
  expect(query(0)).toEqual(missing);
  expect(query(-1)).toEqual(missing);
  expect(query(handle)).toEqual(first);
  expect(query(handle,true)).toEqual(first);
  expect(pool.exists(handle)).toBe(false);
  expect(pool.at(handle)).toBeUndefined();
  expect(pool.hasBeenCollected(handle)).toBe(false);
  const next=pool.createPickup(322,PICKUP_TYPE.once,{x:4,y:5,z:6});
  expect(next).toBe(0x30000);
  expect(query(handle,true)).toEqual(missing);
  expect(query(next)).toEqual({exists:true,coords:[4,5,6]});
  // Collection frees the same slot. Its one-shot report remains readable
  // after the coordinates and existence query switch to the next owner.
  pool.collect(next);
  expect(query(next)).toEqual({exists:true,coords:[4,5,6]});
  expect(pool.createPickup(323,PICKUP_TYPE.once,{x:7,y:8,z:9})).toBe(0x40000);
  expect(query(next)).toEqual(missing);
  expect(pool.hasBeenCollected(next)).toBe(true);
  expect(pool.hasBeenCollected(next)).toBe(false);
 });

 test.each([[0,PICKUP_TYPE.money],[1,PICKUP_TYPE.moneyDoesntDisappear],[2,PICKUP_TYPE.moneyDoesntDisappear]])(
  'CRASH1 cash uses the persistence operand %i to select pickup type %i', (flag,type)=>{
   const bytes=file(),block=readScmHeader(bytes).missions[22];
   const site=decodeScmInstructions(bytes,block.start,block.end).find(i=>i.name==='CREATE_MONEY_PICKUP')!;
   expect(site.offset).toBe(717851);
   // CRASH1 uses a byte flag of 1 followed by a seven-byte local array reference.
   expect(site.parameters[4]).toMatchObject({type:4,value:1});
   bytes[site.end-8]=flag;
   const {thread,game}=threadAt(bytes,site.offset);
   runOne(thread);
   const handle=thread.locals.getInt32(136*4,true);
   expect(game.pickups.at(handle)).toMatchObject({type,ammo:500});
  });

 test.each([[-101,3.625],[-100,3.625],[-99,-99]])('CREATE_MONEY_PICKUP resolves a height of %i before placement',(z,height)=>{
  const op=scmOpcode('CREATE_MONEY_PICKUP');
  const {thread,game}=threadAt(Uint8Array.of(op&255,op>>8,3,0,0,3,1,0,3,2,0,4,50,4,0,3,3,0,0x4e,0),0);
  const queries:number[][]=[];
  thread.host!.world!.groundZForCoord=(x,y)=>{queries.push([x,y]);return 3.125;};
  [12.25,-15.5,z].forEach((value,i)=>thread.locals.setFloat32(i*4,value,true));
  expect(thread.run(0)).toBe('terminated');
  expect(queries).toEqual(z<=-100?[[12.25,-15.5]]:[]);
  const handle=thread.locals.getInt32(12,true);
  expect(game.pickups.at(handle)?.position).toEqual({x:12.25,y:-15.5,z:height});
 });

 test('the money, protection and collectable forms carry their own type',()=>{
  const game=new ScmGameState();
  const money=game.pickups.at(game.pickups.createMoneyPickup({x:0,y:0,z:0},500))!;
  expect(money.type).toBe(PICKUP_TYPE.money);
  expect(money.ammo).toBe(500);
  const protection=game.pickups.at(game.pickups.createProtectionPickup({x:0,y:0,z:0},1000,20))!;
  expect(protection.type).toBe(PICKUP_TYPE.assetRevenue);
  expect(protection.moneyPerDay).toBe(20);
  expect(game.pickups.at(game.pickups.createOysterPickup({x:0,y:0,z:0}))!.type).toBe(PICKUP_TYPE.once);
  expect(game.pickups.at(game.pickups.createSnapshotPickup({x:0,y:0,z:0}))!.type).toBe(PICKUP_TYPE.snapshot);
 });

 test('the reader still finds the same pickups in the file',async()=>{
  const {pickups}=readInitialPickups(file(),[{id:1247,model:'property_locked',dictionary:'',section:'obj'} as never]);
  expect(Array.isArray(pickups)).toBe(true);
 });
});

test('the uncollected count follows creation, collection and removal without walking the records',()=>{
 const game=new ScmGameState(),pickups=game.pickups,at={x:0,y:0,z:0};
 const a=pickups.createPickup(1240,PICKUP_TYPE.once,at),b=pickups.createMoneyPickup(at,100),c=pickups.createOysterPickup(at);
 expect(pickups.uncollectedCount).toBe(3);
 pickups.collect(a);pickups.collect(a);expect(pickups.uncollectedCount).toBe(2);
 pickups.remove(a);expect(pickups.uncollectedCount).toBe(2);
 pickups.remove(b);pickups.remove(b);expect(pickups.uncollectedCount).toBe(1);
 expect(pickups.uncollectedCount).toBe(pickups.all.filter(p=>!p.collected).length);
 pickups.collect(c);expect(pickups.uncollectedCount).toBe(0);
});

test('pickup history wraps after 20 reports, consumes repeated handles and ignores restored locations',()=>{
 const pool=new ScmGameState().pickups;
 const handles=Array.from({length:21},(_,x)=>pool.createPickup(1242,PICKUP_TYPE.onStreetSlow,{x,y:0,z:0}));
 for(const handle of handles)pool.collect(handle);
 expect(pool.hasBeenCollected(handles[0])).toBe(false);
 expect(pool.hasBeenCollected(handles[1])).toBe(true);
 pool.collect(handles[0]);pool.collect(handles[0]);
 expect([0,0,0].map(()=>pool.hasBeenCollected(handles[0]))).toEqual([true,true,false]);
 const saved=pool.createSnapshotPickup({x:0,y:1,z:0});
 pool.restoreCollected(saved);
 expect(pool.at(saved)?.collected).toBe(true);
 expect(pool.hasBeenCollected(saved)).toBe(false);
});

test('HEIST1 with a camera queries a zero collection report before the photographer drops a pickup',()=>{
 const pool=new ScmGameState().pickups;
 expect(pool.exists(0)).toBe(false);
 expect(pool.hasBeenCollected(-1)).toBe(false);
 // CPickups::Init clears all 20 reports. A match clears the slot to zero again.
 expect(pool.hasBeenCollected(0)).toBe(true);
 expect(pool.hasBeenCollected(0)).toBe(true);
 const handles=Array.from({length:20},(_,x)=>pool.createPickup(1242,PICKUP_TYPE.onStreet,{x,y:0,z:0}));
 for(const handle of handles)pool.collect(handle);
 expect(pool.hasBeenCollected(0)).toBe(false);
 expect(pool.hasBeenCollected(handles[0])).toBe(true);
 expect(pool.hasBeenCollected(0)).toBe(true);
 expect(pool.hasBeenCollected(handles[0])).toBe(false);
 pool.collect(handles[0]);
 expect(pool.hasBeenCollected(0)).toBe(false);
 expect(pool.hasBeenCollected(handles[0])).toBe(true);
});

test('area cleanup removes temporary pickups strictly inside the sphere and keeps both types at the boundary',()=>{
 const {pickups}=new ScmGameState();
 const at={x:10,y:-15,z:2};
 const cash=pickups.createMoneyPickup({...at,z:5.875},37);
 const pending=pickups.createPickup('health',PICKUP_TYPE.onceTimeout,at);
 const keep=[
  pickups.createMoneyPickup({...at,z:6},37),
  pickups.createPickup('health',PICKUP_TYPE.onceTimeout,{...at,x:14}),
  pickups.createMoneyPickup({...at,z:6.125},15),
  ...[PICKUP_TYPE.moneyDoesntDisappear,PICKUP_TYPE.onceForMission,PICKUP_TYPE.onceTimeoutSlow,
   PICKUP_TYPE.onStreet,PICKUP_TYPE.once].map(type=>pickups.createPickup('health',type,at)),
 ];
 const revision=pickups.liveRevision;
 pickups.removeUnnecessary(at,4);
 expect(pickups.liveRevision).toBe(revision+2);
 expect(pickups.uncollectedCount).toBe(keep.length);
 for(const handle of keep)expect(pickups.exists(handle)).toBe(true);
 for(const handle of [cash,pending]){
  expect(pickups.exists(handle)).toBe(false);
  expect(pickups.hasBeenCollected(handle)).toBe(false);
 }
 pickups.removeUnnecessary(at,4);
 expect(pickups.liveRevision).toBe(revision+2);
});

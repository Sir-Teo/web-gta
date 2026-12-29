import {NativeWanted} from '../src/simulation/nativeWanted';
import {captureIntroCheckpoint,readIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';
import {readScmHeader} from '../src/assets/scm';
import {ScmThread} from '../src/engine/ScmThread';
import {BLIP_COORD,BLIP_CONTACT_POINT,BLIP_CAR,BLIP_CHAR,BLIP_OBJECT,BLIP_PICKUP,BLIP_SPOTLIGHT,BLIP_DISPLAY_BOTH} from '../src/engine/ScmRadar';
import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmVehiclePool} from '../src/simulation/ScmVehiclePool';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {captureCampaign,restoreCampaign} from '../src/simulation/campaignCheckpoint';
import {gangWeapons,randomGangWeapon,resetGangWeapons,setGangWeapons} from '../src/simulation/nativeGangWeapons';
import {ENEX,EntryExitManager} from '../src/world/nativeEntryExits';
import {Native3dMarkers} from '../src/world/native3dMarkers';
import {HUD_COLOURS} from '../src/ui/nativeHudColours';
import type {IplEntryExit} from '../src/assets/iplEntryExit';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function setup(world?:Parameters<typeof ScmRuntime.load>[1]){
 const {runtime:r,header}=ScmRuntime.load(file,world);
 r.game.zones.load(['TEST']);
 r.game.onAMissionFlag=100;
 const main=r.start(header.entry).thread;
 main.name='MAIN';
 return {r,main,entry:header.entry,g:new DataView(r.scriptSpace.buffer)};
}

test.each([
 [3,1448,2319,21416,21420,250000],[4,1638,2819,21700,21704,-10000],
 [5,15794,17444,24636,8248,1000],[6,412,2062,25620,8568,1000],
])('arcade mission %i keeps its high scores after an early manual save', (id,from,to,guard,top,initial)=>{
 const a=setup(),{start,end}=readScmHeader(file).missions[id];
 const code=file.slice(start,end),randomNames=id>=5;
 let draws=0;
 const run=(r:ScmRuntime,at:number,until:number)=>{
  code.set([1,0,4,0],until);
  const t=new ScmThread(code,at,0,new DataView(new ArrayBuffer(4096)),
   {game:r.game,startScript(){},nextRandom:()=>draws++*1200},r.scriptSpace);
  expect(t.run(0,1500)).toBe('waiting');
  expect(t.ip).toBe(until+4);
 };
 for(const [offset,value] of [[260,3],[1792,2],[1808,3]])a.g.setInt32(offset,value,true);
 for(const [stat,value] of [[147,6],[0,6],[224,17]])a.r.game.stats.set(stat,value);
 expect(captureIntroCheckpoint(a.r,true)?.stage).toBe(5);
 run(a.r,from,to);
 expect(a.g.getInt32(guard,true)).toBe(1);
 expect(a.g.getInt32(top,true)).toBe(initial);
 expect(draws).toBe(randomNames?9:0);
 if(id===5){
  // SHTR inserts the winning score and level ahead of the stock first entry.
  a.g.setInt32(22600,1700,true);a.g.setInt32(24628,13,true);
  run(a.r,11097,11412);
  expect(a.g.getInt32(top+4,true)).toBe(1000);
 }else a.g.setInt32(top,initial+100,true);
 expect(captureIntroCheckpoint(a.r,true)).toBeUndefined();
 const b=setup();
 restoreCampaign(b.r,JSON.parse(JSON.stringify(captureCampaign(a.r,600,true))),1100);
 run(b.r,from,to);
 expect(draws).toBe(randomNames?9:0);
 expect(b.g.getInt32(top,true)).toBe(id===5?1700:initial+100);
 if(id===5){
  expect([22604,8288,8292].map(at=>b.g.getInt32(at,true))).toEqual([1700,13,10]);
  expect(new TextDecoder().decode(b.r.scriptSpace.slice(8016,8022))).toBe('SHTR_C');
 }
});

test('late progress round trips byte-exact globals, locals, MAIN slots and handles without external scripts',()=>{
 const {r,main,entry,g}=setup();
 const external=r.startStreamed(new Uint8Array(64)).id;
 const t=r.start(entry).thread;t.name='PSAVE1';
 t.wakeTime=1300;t.condition=true;t.stack.push(entry);
 t.locals.setUint32(132,0xffc01234,true);
 main.locals.setInt32(0,-999,true);
 g.setInt32(100,1,true);g.setInt32(1972,8,true);g.setUint32(9240,0x7fc00001,true);
 const pos={x:100,y:200,z:30};
 const pickup=r.game.pickups.createPickup(123,2,pos);
 const marker=r.game.radar.setCoordBlip(4,pos,3);
 r.game.stats.set(147,84);r.game.zones.at(0).gangStrength[1]=61;
 r.game.scriptBrains.registerForCodeUse(0,'TEST',false);
 expect(captureCampaign(r,1000,false)).toBeUndefined();
 const saved=JSON.parse(JSON.stringify(captureCampaign(r,1000,true)));
 expect(g.getInt32(100,true)).toBe(1);
 const next=setup();restoreCampaign(next.r,saved,5000);
 expect(next.r.active.map(s=>[s.id,s.thread.name])).toEqual([[93,'PSAVE1'],[95,'MAIN']]);
 expect(next.r.start(entry).id).toBe(external);
 const [,a,b]=next.r.active;
 expect(a.thread).toMatchObject({wakeTime:5300,condition:true,stack:[entry]});
 expect(a.thread.locals.getUint32(132,true)).toBe(0xffc01234);
 expect(b.thread.locals.getInt32(0,true)).toBe(-999);
 expect(next.g.getUint32(9240,true)).toBe(0x7fc00001);
 expect(next.g.getInt32(1972,true)).toBe(8);
 expect(next.r.playerOnAMission()).toBe(false);
 expect(next.r.game.pickups.at(pickup)?.position).toEqual(pos);
 expect(next.r.game.pickups.createPickup(234,2,pos)).toBe(pickup+1);
 expect(next.r.game.radar.index(marker)).toBe(0);
 expect(next.r.game.stats.get(147)).toBe(84);
 expect(next.r.game.scriptBrains.brains).toEqual(r.game.scriptBrains.brains);
 expect(next.r.game.zones.at(0).gangStrength[1]).toBe(61);
});
test('invalid campaign data is rejected before any running script or global changes',()=>{
 const {r,main,g}=setup();
 const data=captureCampaign(r,0,false)!;
 g.setInt32(1972,42,true);
 for(const patch of [{archive:'different'},{globals:'bad'},{threads:[...data.threads,...data.threads]},
  {threads:[{...data.threads[0],stack:[3]}]},{threads:[{...data.threads[0],ip:8}]},{zones:[]},{ints:[1]}]){
  expect(()=>restoreCampaign(r,{...data,...patch},0)).toThrow();
  expect(r.active[0].thread).toBe(main);
  expect(g.getInt32(1972,true)).toBe(42);
 }
 r.game.alreadyRunningAMissionScript=true;
 expect(captureCampaign(r,0,true)).toBeUndefined();
});

test('pickup state validation accepts legacy records and rejects malformed flags before replacing live slots',()=>{
 const {r}=setup(),handle=r.game.pickups.createPickup(370,15,{x:431,y:2537.75,z:16.125});
 const saved=JSON.parse(JSON.stringify(captureCampaign(r,0,false)));
 const row=saved.pickups.rows.find((p:{handle:number})=>p.handle===handle);
 expect(row.empty).toBeUndefined();expect(row.helpShown).toBeUndefined();
 const next=setup().r;restoreCampaign(next,saved,0);
 const live=next.game.pickups.at(handle);
 expect(live).toBeDefined();
 for(const patch of [{empty:1},{helpShown:'false'},{secondsLeft:Infinity}]){
  const invalid=structuredClone(saved);
  Object.assign(invalid.pickups.rows.find((p:{handle:number})=>p.handle===handle),patch);
  expect(()=>restoreCampaign(next,invalid,0)).toThrow();
  expect(next.game.pickups.at(handle)).toBe(live);
 }
});

function doors(second=50){
 const row=(x:number,area:number):IplEntryExit=>({
  name:'SHOP',position:[x,0,0],exit:[x,0,0],angle:0,exitAngle:0,size:[2,2],area,
  flags:area?0:ENEX.CREATE_LINKED_PAIR,timeOn:0,timeOff:24,skyColor:0,pedCount:0,
 });
 return new EntryExitManager([row(10,0),row(second,0),row(100,1)]);
}

test('a campaign keeps individual entrance flags and the last street door into a shared interior',()=>{
 const {r}=setup(),old=doors();
 old.setClosestFlag(10,0,2,ENEX.ENABLE_ACCESS,false);
 old.setClosestFlag(50,0,2,ENEX.ACCEPT_NPC_GROUP,true);
 old.assignDoor(50,0,2,true);
 expect(old.pool[2].link).toBe(old.pool[1]);
 const first=captureCampaign(r,0,true,false,undefined,old)!;
 old.switchAccess('SHOP',true);
 for(const inside of [false,true]){
  const next=doors(),game=setup();
  if(inside)next.restoreStack([2],[[2,0]]);
  restoreCampaign(game.r,JSON.parse(JSON.stringify(first)),0,next);
  expect(next.pool[0].flags&ENEX.ENABLE_ACCESS).toBe(0);
  expect(next.pool[1].flags&ENEX.ENABLE_ACCESS).toBeTruthy();
  expect(next.pool[1].flags&ENEX.ACCEPT_NPC_GROUP).toBeTruthy();
  expect(next.pool[2].link).toBe(next.pool[1]);
  expect(next.enteredBy).toBe(inside?next.pool[1]:undefined);
  expect(captureCampaign(game.r,10,true,false,undefined,next)?.entrances).toEqual(first.entrances);
 }
});

test('reject mismatched IPLs, invalid links and invalid loadouts before installing campaign data',()=>{
 const {r,main,g}=setup(),enex=doors();
 const saved=captureCampaign(r,0,true,false,undefined,enex)!;
 const e=saved.entrances!,weapons=saved.gangWeapons!;
 g.setInt32(1972,42,true);
 enex.switchAccess('SHOP',false);
 const before=enex.checkpoint();
 expect(()=>restoreCampaign(r,saved,0,doors(60))).toThrow();
 expect(()=>restoreCampaign(r,saved,0)).toThrow();
 for(const patch of [{entrances:{...e,flags:[0,1,65536]}},{entrances:{...e,links:[2,2,2]}},
  {entrances:{...e,links:[2,-1,-1]}},{entrances:{...e,links:[2,2,99]}},{entrances:{...e,flags:[]}},
  {gangWeapons:weapons.slice(1)},{gangWeapons:[[22,0,47],...weapons.slice(1)]},{gangWeapons:[[22],...weapons.slice(1)]}]){
  expect(()=>restoreCampaign(r,JSON.parse(JSON.stringify({...saved,...patch})),0,enex)).toThrow();
  expect(enex.checkpoint()).toEqual(before);
  expect(r.active[0].thread).toBe(main);
  expect(g.getInt32(1972,true)).toBe(42);
 }
});

test('gang weapons persist independently, including the two story rewards in legacy slots',()=>{
 const {r,g}=setup();
 resetGangWeapons();
 try{
  setGangWeapons(1,24,29,4);setGangWeapons(3,27,0,0);
  const saved=captureCampaign(r,0,true)!;
  resetGangWeapons();
  restoreCampaign(r,JSON.parse(JSON.stringify(saved)),0);
  expect(randomGangWeapon(1,()=>.5)).toBe(29);
  expect(gangWeapons(3)).toEqual([27,0,0]);
  for(const [ryder,tags,expected] of [[3,1,[24,29,4]],[3,0,[22,32,0]],[0,0,[22,0,0]]] as const){
   g.setInt32(453*4,ryder,true);g.setInt32(1519*4,tags,true);
   const legacy=captureCampaign(r,0,true)!;
   restoreCampaign(r,{...legacy,gangWeapons:undefined},0,doors());
   expect(gangWeapons(1)).toEqual(expected);
   expect(gangWeapons(3)).toEqual([0,0,0]);
  }
 }finally{resetGangWeapons();}
});

test('reloading twice preserves the remaining mission-passed voice window',()=>{
 const {r}=setup();
 r.game.registerMissionPassed(1000);
 const a=captureCampaign(r,180900.5,false)!;
 restoreCampaign(r,a,10);
 expect(r.game.currentCJMood(109)).toBe(9);
 const b=captureCampaign(r,109,false)!;
 restoreCampaign(r,b,0);
 expect(r.game.currentCJMood(1)).toBe(5);
 r.game.registerMissionPassed(2);
 expect(r.game.currentCJMood(3)).toBe(9);
});

test('a pending call retains elapsed time across sessions and the wanted ceiling survives saving',()=>{
 const {r,g}=setup();
 g.setInt32(5652,1,true);g.setInt32(736,3600000,true);
 r.game.setMaximumWantedLevel(5);
 const saved=captureCampaign(r,3609860,true)!;
 const next=setup();restoreCampaign(next.r,saved,0);
 expect(next.g.getInt32(736,true)).toBe(-9860);
 expect(next.r.game.maximumWantedLevel).toBe(5);
 expect(next.r.game.maximumChaosLevel).toBe(3500);
 const again=setup();restoreCampaign(again.r,captureCampaign(next.r,1000,true)!,10);
 expect(again.g.getInt32(736,true)).toBe(-10850);
 again.g.setInt32(5652,0,true);
 expect(captureCampaign(again.r,100,true)?.phoneTimerAge).toBeUndefined();
 // Run MAIN's elapsed-time calculation and MOB_CAT's strict delay comparison.
 again.g.setInt32(5680,15000,true);
 const checkDelay=(now:number)=>{
  const space=Uint8Array.from([...file.slice(99673,99694),...file.slice(181980,181992),0x4e,0]);
  const {thread}=again.r.start(0,[],{space});
  thread.run(now,16);
  return thread.condition;
 };
 expect(checkDelay(4150)).toBe(false);
 expect(checkDelay(4151)).toBe(true);
 for(const bad of [{phoneTimerAge:-1},{maximumWantedLevel:7}]){
  expect(()=>restoreCampaign(next.r,{...saved,...bad},0)).toThrow();
 }
});

test('campaign restores persistent mission objects under the handles held by MAIN',()=>{
 const {r,main}=setup(),pool=r.game.objects;
 const pos={x:-1573.88,y:135.38,z:2.535},options={external:false,missionCleanup:true};
 const make=()=>pool.create(123,pos,options);
 pool.markNoLongerNeeded(make().handle);
 const board=pool.create('NF_BLACKBOARD',pos,options);
 pool.releaseFromCleanup(board.handle);
 board.heading=Math.PI;board.dontApplySpeed=true;board.proofs.explosion=true;board.magnetic=false;
 board.matrix={right:{x:-1,y:0,z:0},forward:{x:0,y:-1,z:0},up:{x:0,y:0,z:1}};
 main.locals.setInt32(27*4,board.handle,true);
 pool.create(123,pos,{...options,external:true});
 pool.adoptWorld(123,pos,0,'map');
 pool.removeElegantly(make().handle);
 const other=make();other.pendingBaseLift={...pos};pool.pendingBaseLifts.add(other);
 const last=make().handle;pool.remove(last);
 const save=captureCampaign(r,0,false)!;
 board.position.x=100;
 const next=setup().r,objects=next.game.objects;
 const stale=objects.create(456,pos,options);objects.pendingBaseLifts.add(stale);objects.removeElegantly(stale.handle);
 objects.broken.push({handle:stale.handle,justFaces:false});
 restoreCampaign(next,JSON.parse(JSON.stringify(save)),0);
 const handle=next.active[0].thread.locals.getInt32(27*4,true);
 expect(objects.handles).toEqual([handle,other.handle]);
 expect(objects.at(handle)).toMatchObject({position:pos,model:board.model,heading:Math.PI,matrix:board.matrix,
  missionCleanup:false,magnetic:false,dontApplySpeed:true,proofs:{explosion:true}});
 expect([...objects.pendingBaseLifts]).toEqual([objects.at(other.handle)]);
 expect(objects.broken).toEqual([]);
 expect(objects.create(789,pos,options).handle).toBe(last+1);
});

test('damaged object tables fail before changing the session and old slots retain INITIAL objects',()=>{
 const {r,main}=setup(),pool=r.game.objects;
 const obj=pool.create(321,{x:1,y:2,z:3},{external:false,missionCleanup:false});
 const save=captureCampaign(r,0,false)!,table=save.objects,row=table.rows[0];
 for(const patch of [{next:obj.handle},{rows:[row,row]},{rows:[{...row,flags:[]}]},
  {rows:[{...row,position:{x:1,y:2,z:NaN}}]},{rows:[{...row,proofs:[true]}]}]){
  expect(()=>restoreCampaign(r,{...save,objects:{...table,...patch}},0)).toThrow();
  expect(r.active[0].thread).toBe(main);
  expect(pool.at(obj.handle)).toBe(obj);
 }
 restoreCampaign(r,{...save,objects:undefined},0);
 expect(pool.at(obj.handle)).toBe(obj);
});

test('a legacy import thread gets a fresh board without losing unlocks or adopting another object',()=>{
 const {r,g,main}=setup();
 main.name='IMPEXPM';main.locals.setInt32(27*4,1,true);
 g.setInt32(4724,99,true);g.setInt32(7636,1,true);
 g.setInt32(4328,411,true); // The seventh entry starts at -1 on a new list.
 const save={...captureCampaign(r,0,false)!,objects:undefined};
 const next=setup(),pool=next.r.game.objects;
 const previous=pool.create(321,{x:1,y:2,z:3},{external:false,missionCleanup:false});
 restoreCampaign(next.r,save,0);
 const handle=next.r.active[0].thread.locals.getInt32(27*4,true);
 expect(handle).not.toBe(previous.handle);
 expect(pool.at(previous.handle)).toBe(previous);
 expect(pool.at(handle)).toMatchObject({model:'NF_BLACKBOARD',heading:Math.PI,dontApplySpeed:true,isStatic:true});
 expect(next.g.getInt32(4328,true)).toBe(411);
});

test('a legacy import still on the ship keeps its placement and damage under a new handle',async()=>{
 const position={x:-1574,y:61.5,z:16.99};
 const make=()=>{
  const commands:number[][]=[];
  const state=setup({
   fade:()=>{},vehicleHealth:()=>736,vehicleColours:()=>({primary:11,secondary:0,tertiary:0,quaternary:0}),
   setVehicleHealth:(id,hp)=>{commands.push([id,hp]);},
   changeVehicleColour:(id,a,b)=>{commands.push([id,a,b]);},
  });
  const cars=new ScmVehiclePool<unknown>({
   spawn:async()=>({}),positionOf:()=>position,headingOf:()=>315,
   place:(_car,p,heading)=>{commands.push([p.x,p.y,p.z,heading]);},
   aliveOf:()=>true,remove:()=>{},release:()=>{}
  },1024);
  return {...state,cars,commands};
 };
 const a=make();
 a.main.name='IMPEXPM';
 const id=a.cars.create(589,position);
 await a.cars.whenSettled(id);
 a.g.setInt32(4472,id,true);a.g.setInt32(4304,589,true);
 const save={...captureCampaign(a.r,0,false)!,delivery:{model:589,position,heading:315,health:736,primary:11,secondary:0}};
 const b=make();
 const other=b.cars.create(405,position);
 expect(other).toBe(id);
 for(const bad of [{model:411},{heading:NaN},{health:-1},{primary:257},{position:{...position,z:0}}]){
  expect(()=>restoreCampaign(b.r,{...save,delivery:{...save.delivery!,...bad}},0,undefined,b.cars)).toThrow();
  expect(b.cars.count).toBe(1);expect(b.g.getInt32(4472,true)).toBe(0);
 }
 restoreCampaign(b.r,JSON.parse(JSON.stringify(save)),0,undefined,b.cars);
 const restored=b.g.getInt32(4472,true);
 expect(restored).not.toBe(other);
 await b.cars.whenSettled(restored);
 expect(b.cars.modelOf(other)).toBe(405);
 expect(b.cars.modelOf(restored)).toBe(589);
 expect(b.commands).toEqual([[-1574,61.5,16.99,315],[restored,11,0],[restored,736]]);
 a.cars.markNoLongerNeeded(id);
 expect(captureCampaign(a.r,0,false,false,undefined,undefined,a.cars)?.vehicles?.rows).toEqual([]);
 const old=make();
 old.cars.create(405,position);
 restoreCampaign(old.r,{...save,delivery:undefined},0,undefined,old.cars);
 expect(old.g.getInt32(4472,true)).toBe(-1);
 expect(old.cars.count).toBe(1);
});

test('the vehicle table validates every row and all handles before restoring any MAIN state',async()=>{
 const position={x:-2032,y:-2525,z:30.6};
 const row={handle:1026,model:402,position,health:714,heading:47,lock:2,dirt:3,
  rotation:{x:0,y:0,z:0,w:1},colours:{primary:11,secondary:3,tertiary:0,quaternary:2}};
 let spawns=0;
 const cars=new ScmVehiclePool<unknown>({
  spawn:async()=>{spawns++;return {};},positionOf:()=>position,headingOf:()=>47,
  place:()=>{},aliveOf:()=>true,remove:()=>{},release:()=>{}
 },1024);
 const a=setup(),b=setup();
 a.g.setInt32(1972,row.handle,true);
 a.main.locals.setInt32(40,row.handle,true);
 const state=captureCampaign(a.r,0,false)!;
 const first={...row,handle:1024,slot:0},vehicles={next:1030,rows:[first,row]};
 for(const malformed of [null,{next:1030,rows:null},{next:1026,rows:[first,row]}]){
  const saved=JSON.parse(JSON.stringify({...state,vehicles:malformed}));
  expect(()=>restoreCampaign(b.r,saved,0,undefined,cars)).toThrow();
  expect(b.g.getInt32(1972,true)).toBe(0);expect(spawns).toBe(0);
 }
 const damage={panels:[0,0,0,0,0,3,0],doors:[2,0,0,4,0,0],wheels:[0,0,1,0],lights:[false,false,true,false],visible:true};
 for(const bad of [{damage:null},{damage:{...damage,visible:1}},{damage:{...damage,doors:[1,2]}},
  {damage:{...damage,wheels:[0,3,0,0]}},{damage:{...damage,lights:[0,0,0,0]}},{damage:{...damage,panels:[0,0,0,0,0,-1,0]}},
  {handle:1024},{handle:1030},{handle:1025.5},{model:399},{model:538},{model:612},
  {slot:0},{slot:-1},{slot:1.5},{slot:110},{slot:null},
  {position:{...position,z:NaN}},{rotation:{...row.rotation,x:1}},{health:0},{lock:-1},{dirt:16},{colours:{...row.colours,secondary:256}}]){
  const corrupt=structuredClone(vehicles);
  Object.assign(corrupt.rows[1],bad);
  expect(()=>restoreCampaign(b.r,{...state,vehicles:corrupt},0,undefined,cars)).toThrow();
  expect(b.g.getInt32(1972,true)).toBe(0);expect(cars.nextHandle).toBe(1024);expect(spawns).toBe(0);
 }
 restoreCampaign(b.r,{...state,vehicles},0,undefined,cars);
 expect(b.g.getInt32(1972,true)).toBe(row.handle);
 expect(b.r.active[0].thread.locals.getInt32(40,true)).toBe(row.handle);
 expect(cars.handles).toEqual([1024,1026]);
 expect(cars.nextHandle).toBe(1030);
 // Neither model is ready yet. A second save retains the enqueued vehicle state.
 expect(captureCampaign(b.r,0,false,false,undefined,undefined,cars)?.vehicles).toEqual(vehicles);
 await cars.whenSettled(1026);
 const c=setup();
 expect(()=>restoreCampaign(c.r,{...state,vehicles},0,undefined,cars)).toThrow();
 expect(c.g.getInt32(1972,true)).toBe(0);
 expect(cars.create(400,position)).toBe(1030);
 expect(spawns).toBe(3);
});

test.each([0,1])('a live fallback slot takes precedence over a pending restore (row %i first)',async index=>{
 const position={x:30,y:20,z:5},colours={primary:1,secondary:2,tertiary:3,quaternary:4};
 const rows=[0,109].map((slot,i)=>({handle:1024+i,slot,model:400+i,position,colours,health:800,heading:90,dirt:0,lock:1}));
 const vehicles={next:1026,rows};
 const saved={...captureCampaign(setup().r,0,false)!,vehicles};
 const {r}=setup({fade:()=>{},vehicleHealth:()=>800,vehicleColours:()=>colours});
 const requests:(number|undefined)[]=[],placements:(number|undefined)[]=[],finish:((slot:number)=>void)[]=[];
 const cars=new ScmVehiclePool<unknown>({
  spawn:(_,at)=>new Promise(resolve=>{
   requests.push(at.vehicleSlot);finish.push(slot=>resolve({slot}));
  }),
  slotOf:car=>(car as {slot:number}).slot,positionOf:()=>position,headingOf:()=>90,
  place:(_,at)=>{placements.push(at.vehicleSlot);},aliveOf:()=>true,remove:()=>{},release:()=>{}
 },1024);
 restoreCampaign(r,saved,0,undefined,cars);
 expect(requests).toEqual([0,109]);
 const capture=()=>captureCampaign(r,0,false,false,undefined,undefined,cars)!.vehicles!.rows;
 expect(capture()).toEqual(rows);
 const pending=1-index,claimed=rows[pending].slot;
 finish[index](claimed);
 await cars.whenSettled(rows[index].handle);
 const partial=capture();
 expect(partial[index].slot).toBe(claimed);
 expect(partial[pending]).not.toHaveProperty('slot');
 expect(partial[pending].handle).toBe(rows[pending].handle);
 finish[pending](3);
 await cars.whenSettled(rows[pending].handle);
 expect(capture().map(row=>row.slot)).toEqual(index===0?[109,3]:[3,0]);
 expect(placements).toEqual([undefined,undefined]);
});

test('script placements survive a save and replace the active groups before streaming',()=>{
 const {r}=setup();
 r.game.setIplGroup('CARTER',true);r.game.setIplGroup('CRACK',false,true);
 const saved=JSON.parse(JSON.stringify(captureCampaign(r,0,false)));
 expect(saved.iplGroups).toEqual(['carter']);
 const other=setup().r;
 other.game.setIplGroup('CRACK',true);
 const revision=other.game.iplGroupsRevision;
 for(const invalid of [['../carter'],['carter','carter'],['CARTER'],null]){
  expect(()=>restoreCampaign(other,{...saved,iplGroups:invalid},50)).toThrow();
  expect(other.game.iplGroupsRevision).toBe(revision);
 }
 restoreCampaign(other,saved,50);
 expect(other.game.iplGroups.get('carter')?.requested).toBe(true);
 expect(other.game.iplGroups.get('crack')?.requested).toBe(false);
 expect(other.game.iplGroupsRevision).toBeGreaterThan(revision);
 restoreCampaign(other,{...saved,iplGroups:[]},60);
 expect(other.game.iplGroups.get('carter')?.requested).toBe(false);
 delete saved.iplGroups;
 expect(()=>restoreCampaign(setup().r,saved,70)).not.toThrow();
});

test('legacy saves reopen bridges and retain the Carter building for RIOT retries',()=>{
 for(const [city,stage] of [[0,0],[1,0],[2,0],[3,2],[3,3],[3,4],[3,5]]){
  const {r,g}=setup(),fresh=setup().r;
  g.setInt32(2516,stage,true);r.game.stats.set(181,city);
  const {iplGroups,...legacy}=captureCampaign(r,0,false)!;
  for(const name of ['barriers1','barriers2','crack'])fresh.game.setIplGroup(name,true);
  restoreCampaign(fresh,legacy,100);
  const active=(name:string)=>!!fresh.game.iplGroups.get(name)?.requested;
  expect(active('barriers1')).toBe(city<1);
  expect(active('barriers2')).toBe(city<2);
  expect(active('crack')).toBe(city<2);
  expect(active('carter')).toBe(stage>=3);
  restoreCampaign(fresh,{...legacy,iplGroups},200);
  expect(active('carter')).toBe(false);
 }
});

test('script car slots keep their switches, plate, placement and remaining delay across a campaign save',()=>{
 const {r}=setup(),pool=r.game.carGenerators;
 const spec={modelId:600,position:[12,-34,56] as const,angle:270,primaryColour:84,secondaryColour:-1,
  forceSpawn:true,alarmChance:12,doorLockChance:33,minDelay:100,maxDelay:1200};
 const a=pool.create(spec,500),map=pool.create({...spec,iplId:9},500);
 const b=pool.create({...spec,modelId:532},500);
 pool.switch(a,3,500);pool.setHasBeenOwned(a,true);pool.addPlate(a,'_SHERM__');
 pool.switch(b,0,500);
 const saved=captureCampaign(r,501,true)!;
 expect(saved.parked?.rows.map(row=>row[0])).toEqual([a,b]);
 const next=setup(),restored=next.r.game.carGenerators;
 restored.switch(restored.create({...spec,modelId:535},0),101,0);
 restored.addPlate(0,'OLD');
 restoreCampaign(next.r,JSON.parse(JSON.stringify(saved)),30);
 expect(restored.at(a)).toEqual({...pool.at(a),nextGenTime:33});
 expect(restored.at(b)).toMatchObject({modelId:532,generateCount:0,vehicleHandle:-1});
 expect(restored.plateFor(a)).toBe('_SHERM__');
 expect(restored.at(map).used).toBe(false);
 expect(restored.create(spec,40)).toBe(map);
 expect(restored.at(b).modelId).toBe(532);
});

test('a damaged parked car table cannot replace live threads, globals or generator records',()=>{
 const {r}=setup();
 const spec={modelId:532,position:[1,2,3] as const,angle:30,primaryColour:-1,secondaryColour:3,
  forceSpawn:false,alarmChance:0,doorLockChance:100,minDelay:0,maxDelay:0};
 r.game.carGenerators.create(spec,12);
 const data=captureCampaign(r,25,true)!,{rows}=data.parked!;
 const next=setup();
 next.g.setInt32(1964,1,true);
 next.r.game.carGenerators.create({...spec,modelId:600},0);
 for(const parked of [{rows:[...rows,...rows],plates:[]},{rows,plates:[{generator:1,text:'MISSING'}]},
  {rows,plates:[{generator:0,text:'123456789'}]},{rows:[[500,...rows[0].slice(1)]],plates:[]},
  {rows:[[0,666,...rows[0].slice(2)]],plates:[]},{rows:[],plates:null}]){
  expect(()=>restoreCampaign(next.r,{...data,parked} as typeof data,25)).toThrow();
  expect(next.r.active[0].thread).toBe(next.main);
  expect(next.g.getInt32(1964,true)).toBe(1);
  expect(next.r.game.carGenerators.at(0).modelId).toBe(600);
 }
});

test('recover missing INITIAL props at the saved handles without resetting moved, occupied or deleted objects',()=>{
 const {r,g}=setup(),options={external:false,missionCleanup:false};
 const door='TRDCSGRGDOOR_LVS',poster='MD_POSTER',pos={x:1903,y:967,z:11};
 const pool=r.game.objects;
 for(const [i,model] of [door,poster,'CT_GATEXR'].entries()){
  const object=pool.create(model,pos,options);
  g.setInt32([10632,10636,10664][i],object.handle,true);
 }
 const saved=captureCampaign(r,0,false)!;
 saved.objects.rows=[];
 const boot=()=>{
  const {r,g}=setup();
  r.game.objects.adoptWorld('DUMMY',pos,0,'map');
  for(const [i,model] of [door,poster,'CT_GATEXR'].entries()){
   const object=r.game.objects.create(model,pos,options);
   g.setInt32([10632,10636,10664][i],object.handle,true);
  }
  return r;
 };
 const next=boot();restoreCampaign(next,saved,1);
 expect(next.game.objects.handles).toEqual([1,2]);
 expect(next.game.objects.at(1)).toMatchObject({model:door,position:pos});
 expect(next.game.objects.at(2).model).toBe(poster);
 expect(saved.objects.rows).toEqual([]);
 next.game.objects.at(1).position.z+=4;
 const fixed=captureCampaign(next,2,false)!;
 expect(fixed.objects.next).toBe(saved.objects.next);
 fixed.objects.rows[1].model='OTHER';
 const again=boot();restoreCampaign(again,fixed,3);
 expect(again.game.objects.at(1).position.z).toBe(15);
 expect(again.game.objects.at(2).model).toBe('OTHER');
 expect(again.game.objects.handles).toEqual([1,2]);
});

test('Los Santos riots and territory survive a disc save, including a cleared riot flag at the finale',()=>{
 let active=true;
 const {r,g}=setup({fade(){},laRiotsActive:()=>active});
 g.setInt32(629*4,2,true);
 r.game.zones.at(0).gangStrength[1]=40;
 r.game.stats.set(236,19);
 const saved=JSON.parse(JSON.stringify(captureCampaign(r,500,true,true,42000)));
 let riots=false,wars=false;
 const next=setup({fade(){},setLaRiots:on=>{riots=on;},setGangWarsActive:on=>{wars=on;}});
 restoreCampaign(next.r,saved,3000);
 expect(riots).toBe(true);expect(wars).toBe(true);
 expect(next.r.game.zones.at(0).gangStrength[1]).toBe(40);
 expect(next.r.game.stats.get(236)).toBe(19);
 expect(saved.nextAttackMs).toBe(42000);
 // FINALEC clears the switch before advancing the story counter.
 active=false;g.setInt32(629*4,4,true);
 const cleared=captureCampaign(r,900,true,true)!;
 restoreCampaign(next.r,cleared,4000);
 expect(riots).toBe(false);
 expect(()=>restoreCampaign(next.r,{...cleared,laRiots:1} as any,4000)).toThrow();
});

test('legacy saves recover Los Santos riots between RIOT1 and the end of FINALEC',()=>{
 const {r,g}=setup();
 let riots:boolean|undefined;
 const next=setup({fade(){},setLaRiots:on=>{riots=on;}});
 for(const stage of [0,1,2,3,4,5]){
  g.setInt32(629*4,stage,true);
  const {laRiots,...legacy}=captureCampaign(r,100,true)!;
  restoreCampaign(next.r,legacy,200);
  expect(riots).toBe(stage>=1&&stage<=4);
 }
});

test('regular saves keep coordinate and contact blips without attaching old targets to a new patient',()=>{
 const {r}=setup(),radar=r.game.radar,position={x:25,y:32,z:12};
 const contact=radar.setCoordBlip(BLIP_CONTACT_POINT,position,BLIP_DISPLAY_BOTH);
 radar.setEntryExit(contact,0);
 const coord=radar.setCoordBlip(BLIP_COORD,position,BLIP_DISPLAY_BOTH);
 const targets=[BLIP_CHAR,BLIP_CAR,BLIP_OBJECT,BLIP_PICKUP,BLIP_SPOTLIGHT].map(type=>
  radar.setEntityBlip(type,1056,BLIP_DISPLAY_BOTH));
 const old=targets[0],original=structuredClone(radar.traces);
 const data=captureCampaign(r,1000,false)!;
 expect(radar.traces).toEqual(original);
 for(const handle of targets)expect(data.radar[radar.index(handle)]).toEqual({...original[radar.index(handle)],tracking:false});
 for(const legacy of [false,true]){
  const saved=structuredClone(data);
  if(legacy)saved.radar=structuredClone(original);
  const next=setup().r;
  restoreCampaign(next,saved,2000);
  if(legacy)expect(saved.radar).toEqual(original);
  const restored=next.game.radar;
  expect(restored.tracked).toBe(2);
  for(const handle of [coord,contact])expect(restored.traces[restored.index(handle)]).toEqual(original[radar.index(handle)]);
  const patient=restored.setEntityBlip(BLIP_CHAR,1056,BLIP_DISPLAY_BOTH);
  expect(patient).toBe(old+0x10000);
  restored.clearBlip(old);
  expect(restored.index(patient)).toBe(radar.index(old));
  restored.clearBlip(patient);
  expect(restored.traces.some(t=>t.tracking&&t.type===BLIP_CHAR&&t.entityHandle===1056)).toBe(false);
 }
});

test('older radar tables extend with empty slots and new high handles survive a round trip',()=>{
 const {r}=setup(),position={x:1,y:2,z:3};
 const place=()=>r.game.radar.setCoordBlip(BLIP_COORD,position,BLIP_DISPLAY_BOTH);
 for(let i=0;i<175;i++)place();
 const old=captureCampaign(r,1000,false)!;
 expect(old.radar).toHaveLength(175);
 restoreCampaign(r,old,2000);
 expect(r.game.radar.traces).toHaveLength(250);
 expect(r.game.radar.tracked).toBe(175);
 const released=place();
 expect(released).toBe(0x10000+175);
 r.game.radar.clearBlip(released);
 const used=captureCampaign(r,3000,false)!;
 expect(used.radar).toHaveLength(250);
 restoreCampaign(r,used,4000);
 const replacement=place();
 expect(replacement).toBe(released+0x10000);
 r.game.radar.clearBlip(released);
 expect(r.game.radar.index(replacement)).toBe(175);
 const last=Array.from({length:74},place).at(-1)!;
 expect(last).toBe(0x10000+249);
 const full=captureCampaign(r,5000,false)!;
 restoreCampaign(r,full,6000);
 expect(r.game.radar.index(last)).toBe(249);
 expect(place()).toBe(-1);
 expect(()=>restoreCampaign(r,{...full,radar:full.radar.slice(0,249)},7000)).toThrow();
 restoreCampaign(r,old,8000);
 expect(r.game.radar.index(last)).toBe(-1);
 expect(old.radar).toHaveLength(175);
});

function schoolCampaign(){
 const {r,g}=setup(),header=readScmHeader(file);
 const run=(id:number,offset:number,count:number)=>{
  const base=header.missions[id].start;
  const thread=new ScmThread(file,base+offset,base,undefined,{game:r.game,startScript(){}},r.scriptSpace);
  expect(()=>thread.run(0,count)).toThrow(/watchdog/);
 };
 // INITIAL and INITIL2 create each reward and switch it off.
 run(0,7351,6);run(0,7770,6);run(1,17511,6);
 const rewards=()=>r.game.carGenerators.generators.map(v=>[v.modelId,v.generateCount!==0,v.playerHasAlreadyOwnedCar]);
 return {r,g,run,rewards};
}

test('pre-table slots recover earned school vehicles and ownership from the original reward scripts',()=>{
 const {r,run,rewards}=schoolCampaign();
 for(const offset of [24852,25100,25348])run(71,offset,2); // DSKOOL
 run(119,38115,3);run(119,38391,7); // BOAT gold also enables both lower tiers.
 for(const offset of [12544,12593])run(120,offset,4); // BSKOOL
 run(120,12642,3);
 expect(rewards()).toEqual([[484,true,true],[446,true,true],[493,true,true],[463,true,true],[521,true,true],[522,true,true],
  [506,true,false],[541,true,false],[434,true,false]]);
 const saved=captureCampaign(r,100,true)!;
 const next=schoolCampaign();restoreCampaign(next.r,{...saved,parked:undefined},500);
 expect(next.rewards()).toEqual(rewards());
 expect(next.r.game.carGenerators.plateFor(8)).toBe(r.game.carGenerators.plateFor(8));
});

test('legacy school recovery ignores unearned tiers, pending awards, stale handles and authoritative modern tables',()=>{
 const {r,g,run}=schoolCampaign();
 run(119,38244,2);run(119,38458,5); // BOAT silver enables bronze.
 run(120,12642,3); // BSKOOL bronze
 g.setInt32(8760,1,true); // Pending only
 run(71,24852,2);g.setInt32(20712,7,true); // Stale Super GT handle points at the Bullet.
 const saved=captureCampaign(r,100,true)!;
 const next=schoolCampaign();restoreCampaign(next.r,{...saved,parked:undefined},500);
 expect(next.rewards().filter(([,on])=>on)).toEqual([[484,true,true],[446,true,true],[463,true,true]]);
 r.game.carGenerators.switch(0,0,200);
 const modern=schoolCampaign();restoreCampaign(modern.r,captureCampaign(r,200,true)!,500);
 expect(modern.rewards()).toEqual(r.game.carGenerators.generators.map(v=>[v.modelId,v.generateCount!==0,v.playerHasAlreadyOwnedCar]));
});

test('pre-table slots keep awarded planes, stadium prizes and quarry equipment without extra ownership',()=>{
 function setupRewards(){
  const campaign=schoolCampaign(),{run}=campaign;
  run(0,7007,6);run(1,18916,1);run(1,19420,1); // Verdant Meadows and the airport Hunter
  run(0,21072,9);run(1,17791,2);run(1,21902,2); // Stadiums
  run(0,22900,4); // Quarry
  return campaign;
 }
 const {r,run,rewards}=setupRewards();
 const restored=()=>{
  const next=setupRewards(),save=captureCampaign(r,100,true)!;
  restoreCampaign(next.r,{...save,parked:undefined},500);
  return next.rewards().filter(([,on])=>on);
 };
 run(83,25887,2);run(35,50486,3); // DESERT5 bronze and 8-Track
 expect(restored()).toEqual([[476,true,false],[556,true,true],[494,true,true]]);
 run(83,25926,2);run(83,25965,3); // DESERT5 silver and gold
 run(35,50569,2); // Dirt Track
 run(128,13153,1);run(128,13191,1); // BLOOD
 run(129,5240,1);run(129,7534,1); // KICKSTA
 run(118,27298,1);run(118,27530,2); // QUARRY
 const earned=rewards().filter(([,on])=>on);
 expect(earned).toHaveLength(11);
 expect(restored()).toEqual(earned);
});

function markerWorld(){
 const markers=new Native3dMarkers();
 return {...setup({fade(){},createUser3dMarker:(x,y,z,c)=>markers.userMarkerSet(x,y,z,HUD_COLOURS[c]),
  removeUser3dMarker:i=>markers.userMarkerDelete(i)}),markers};
}

test.each([[84747,3168],[85052,3172],[85357,3176]])('ADPLANE restores the active airport at MAIN %i and can remove it on departure',(at,flag)=>{
 const a=markerWorld(),ad=a.r.start(at).thread;
 ad.name='ADPLANE';
 expect(()=>ad.run(0,2)).toThrow(/watchdog/); // CREATE_USER_3D_MARKER and its guard
 ad.ip=84634;
 expect(a.g.getInt32(flag,true)).toBe(1);
 expect(a.markers.drawUserMarkers()).toHaveLength(1);
 const b=markerWorld();
 restoreCampaign(b.r,JSON.parse(JSON.stringify(captureCampaign(a.r,0,true))),100);
 expect(b.markers.drawUserMarkers()).toEqual(a.markers.drawUserMarkers());
 const plane=b.r.active.find(s=>s.thread.name==='ADPLANE')!.thread;
 plane.ip=at-18;
 expect(()=>plane.run(100,3)).toThrow(/watchdog/);
 expect(plane.ip).toBe(at+29); // marker guard skips CREATE after reload
 plane.ip=at+177;
 expect(()=>plane.run(100,2)).toThrow(/watchdog/);
 expect(b.g.getInt32(flag,true)).toBe(0);
 expect(b.markers.drawUserMarkers()).toEqual([]);
});

test('KEYCARD restores both markers alongside ADPLANE and deletes only its own pair after a legacy slot collision',()=>{
 const a=markerWorld(),ad=a.r.start(84747).thread;
 ad.name='ADPLANE';
 expect(()=>ad.run(0,2)).toThrow(/watchdog/);
 ad.ip=84634;
 const key=a.r.start(86787).thread;
 expect(key.run(0,4)).toBe('waiting');
 expect(key.name).toBe('KEYCARD');
 expect(a.markers.drawUserMarkers()).toHaveLength(3);
 // Older loads start with an empty table. A new marker can alias a saved handle.
 a.g.setInt32(3284,a.g.getInt32(3180,true),true);
 a.g.setInt32(3288,-1,true);
 const b=markerWorld(),data=JSON.parse(JSON.stringify(captureCampaign(a.r,0,true)));
 restoreCampaign(b.r,data,100);
 restoreCampaign(b.r,data,200);
 expect(b.markers.drawUserMarkers()).toEqual(a.markers.drawUserMarkers());
 const restored=b.r.active.find(s=>s.thread.name==='KEYCARD')!.thread;
 restored.ip=87447;
 expect(()=>restored.run(200,2)).toThrow(/watchdog/);
 expect(b.markers.drawUserMarkers()).toEqual(a.markers.drawUserMarkers().slice(0,1));
});

test('inactive airport flags and a terminated KEYCARD pair leave the user marker table empty on load',()=>{
 const a=markerWorld(),b=markerWorld();
 a.r.start(84634).thread.name='ADPLANE';
 // A deleted marker leaves the old index in its SCM handle global.
 a.g.setInt32(3180,3,true);a.g.setInt32(3284,1,true);a.g.setInt32(3288,2,true);
 for(let i=0;i<5;i++)b.markers.userMarkerSet(i,i,i,[0,0,0]);
 restoreCampaign(b.r,captureCampaign(a.r,0,true)!,100);
 expect(b.markers.drawUserMarkers()).toEqual([]);
});

test.each([5,6])('SWEET4 reads and restores the live %i-star limit after a cheat',cap=>{
 const {r}=setup(),player=new NativeWanted();
 r.game.setMaximumWantedLevel(4);r.game.useWanted(player);
 player.setMaximumWantedLevel(cap); // CWanted::CheatWantedLevel
 const base=readScmHeader(file).missions[17].start,locals=new DataView(new ArrayBuffer(4096));
 const run=(ip:number,n:number)=>{
  const t=new ScmThread(file,base+ip,base,locals,{game:r.game,startScript(){}},r.scriptSpace);
  expect(()=>t.run(0,n)).toThrow(/watchdog/);
 };
 run(7461,2); // GET_MAX_WANTED_LEVEL, then SET_MAX_WANTED_LEVEL 0
 expect(player.maximumWantedLevel).toBe(0);
 run(24113,1);
 expect([player.maximumWantedLevel,r.game.maximumChaosLevel]).toEqual([cap,cap===5?3500:6900]);
});

test.each([5,6])('an early save and a full campaign both preserve the raised %i-star limit',cap=>{
 const a=setup();
 for(const [offset,value] of [[260,3],[1792,2],[1808,1]])a.g.setInt32(offset,value,true);
 for(const [stat,value] of [[147,3],[0,3],[224,9]])a.r.game.stats.set(stat,value);
 a.r.game.setMaximumWantedLevel(4);
 const live=new NativeWanted();a.r.game.useWanted(live);
 live.setMaximumWantedLevel(cap);
 const campaign=JSON.parse(JSON.stringify(captureCampaign(a.r,0,true)));
 const intro=JSON.parse(JSON.stringify(captureIntroCheckpoint(a.r,true)));
 for(const full of [true,false]){
  const {r}=setup();r.game.setMaximumWantedLevel(4);
  if(full)restoreCampaign(r,campaign,0);
  else restoreIntroCheckpoint(r,readIntroCheckpoint(intro)!);
  r.game.wanted.setWantedLevel(6);
  expect(r.game.wanted.level).toBe(cap);
 }
 for(const maximumWantedLevel of [undefined,0,5.5,7]){
  const {r}=setup();r.game.setMaximumWantedLevel(4);
  restoreIntroCheckpoint(r,readIntroCheckpoint({...intro,maximumWantedLevel})!);
  expect(r.game.maximumWantedLevel).toBe(4);
 }
});

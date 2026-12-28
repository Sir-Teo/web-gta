import {expect,test,vi} from 'vitest';
import {loadPathNodesInArea,pathAreaLoaded,pathAreaMaps,releasePathNodes,worldPaths} from '../src/assets/worldPaths';

const areaSize=20; // Empty path area: five zero count fields.
function pathArchive(readArea:(id:number)=>Promise<Uint8Array<ArrayBuffer>>=async()=>new Uint8Array(areaSize)){
 const entries=new Map(Array.from({length:64},(_,id)=>{
  const name=`nodes${id}.dat`;
  return [name,{name,offset:id*areaSize,length:areaSize,archivedSectors:0}];
 }));
 const file=Object.assign(new File([new Uint8Array(entries.size*areaSize)],'gta3.img'),{
  readRange:(offset:number)=>readArea(offset/areaSize),
 });
 return worldPaths({file,entry:name=>entries.get(name)});
}

test('mission vehicles keep only path areas within their 300-unit rectangle',async()=>{
 const paths=pathArchive();
 try{
  await paths.loadAround(2600,-2600,[{x:-2260,z:2260}]);
  expect([...paths.areas.keys()].sort((a,b)=>a-b)).toEqual([0,1,8,9,54,55,62,63]);
  expect(paths.hasArea(-2260,2260)).toBe(true);
  await paths.loadAround(2600,-2600);
  expect([...paths.areas.keys()]).toEqual([54,55,62,63]);
  expect(paths.hasArea(-2260,2260)).toBe(false);
 }finally{pathAreaMaps.delete(paths.areas);}
});

test('overlapping path requests share reads and a late read cannot restore an abandoned region',async()=>{
 const reads:number[]=[];
 let finishFirst=()=>{};
 const firstRead=new Promise<Uint8Array<ArrayBuffer>>(resolve=>{finishFirst=()=>resolve(new Uint8Array(areaSize));});
 const paths=pathArchive(async id=>{reads.push(id);return id===0?firstRead:new Uint8Array(areaSize);});
 try{
  const earlier=paths.loadAround(-2600,2600),overlapping=paths.loadAround(-2600,2600);
  expect(reads).toEqual([0]);
  await paths.loadAround(2600,-2600);
  finishFirst();
  await Promise.all([earlier,overlapping]);
  expect(reads).toEqual([0,54,55,62,63]);
  expect([...paths.areas.keys()]).toEqual([54,55,62,63]);
 }finally{finishFirst();pathAreaMaps.delete(paths.areas);}
});

test('a road placement request shares its files without changing the streamed neighbourhood',async()=>{
 const reads:number[]=[];
 let finish=()=>{};
 const delayed=new Promise<Uint8Array<ArrayBuffer>>(resolve=>{finish=()=>resolve(new Uint8Array(areaSize));});
 const paths=pathArchive(async id=>{reads.push(id);return id===14?delayed:new Uint8Array(areaSize);});
 try{
  await paths.loadAround(410,21);
  const first=paths.readAreasNear(2074,1794,30),second=paths.readAreasNear(2074,1794,30);
  expect(paths.hasArea(410,21)).toBe(true);
  await paths.loadAround(2600,-2600);
  finish();
  expect((await first).map(a=>a.area)).toEqual([14]);
  expect((await first)[0]).toBe((await second)[0]);
  expect(reads.filter(id=>id===14)).toHaveLength(1);
  expect([...paths.areas.keys()]).toEqual([54,55,62,63]);
 }finally{finish();pathAreaMaps.delete(paths.areas);}
});

const resident=(paths:ReturnType<typeof pathArchive>)=>[...paths.areas.keys()].sort((a,b)=>a-b);
test('Highjack holds the same rectangle for existing and newly opened path loaders',async()=>{
 const traffic=pathArchive(),loaded=vi.fn();
 pathAreaLoaded.hook=loaded;
 let later:typeof traffic|undefined;
 try{
  await traffic.loadAround(2600,-2600);
  const local=traffic.areas.get(63);
  loadPathNodesInArea(-1695.1,587.6,-1771.3,-1310);
  later=pathArchive();
  await vi.waitFor(()=>expect(resident(later!)).toEqual([17,25,33]),{interval:1});
  expect(resident(traffic)).toEqual([17,25,33,54,55,62,63]);
  // Both the ordinary window and the additional vehicle focus can still own a requested file.
  await later.loadAround(2600,-2600,[{x:-1850,z:1100}]);
  const held=later.areas.get(17);
  loadPathNodesInArea(-1771.3,-1310,-1695.1,587.6);
  releasePathNodes();releasePathNodes();
  expect(resident(traffic)).toEqual([54,55,62,63]);
  expect(traffic.areas.get(63)).toBe(local);
  expect(resident(later)).toEqual([17,54,55,62,63]);
  expect(later.areas.get(17)).toBe(held);
  expect(loaded.mock.calls.filter(([,id])=>id===17)).toHaveLength(2);
  await later.loadAround(2600,-2600);
  expect(later.areas.has(17)).toBe(false);
 }finally{
  releasePathNodes();pathAreaLoaded.hook=undefined;
  pathAreaMaps.delete(traffic.areas);if(later)pathAreaMaps.delete(later.areas);
 }
});

test('a new rectangle replaces the old one, including at clamped map edges and a shared grid boundary',async()=>{
 const paths=pathArchive();
 try{
  loadPathNodesInArea(-9000,9000,-3000,3000);
  await vi.waitFor(()=>expect(resident(paths)).toEqual([56]),{interval:1});
  loadPathNodesInArea(-1,-1,0,0);
  await vi.waitFor(()=>expect(resident(paths)).toEqual([27,28,35,36]),{interval:1});
  loadPathNodesInArea(-0.0001,-0.0001,-0.0001,-0.0001);
  // float32(-.0001 + 3000) rounds to 3000 in the native conversion.
  expect(resident(paths)).toEqual([36]);
  releasePathNodes();
  expect(resident(paths)).toEqual([]);
 }finally{releasePathNodes();pathAreaMaps.delete(paths.areas);}
});

test('a pending script read cannot block local traffic or undo a release',async()=>{
 const reads:number[]=[];
 let finish=()=>{};
 const delayed=new Promise<Uint8Array<ArrayBuffer>>(resolve=>{finish=()=>resolve(new Uint8Array(areaSize));});
 const paths=pathArchive(async id=>{reads.push(id);return id===17?delayed:new Uint8Array(areaSize);});
 try{
  loadPathNodesInArea(-1700,-1200,-1700,-1200);
  expect(reads).toEqual([17]);
  const query=paths.readAreasNear(-1700,1200,1);
  await paths.loadAround(2600,-2600);
  expect(resident(paths)).toEqual([54,55,62,63]);
  releasePathNodes();
  finish();
  expect((await query).map(area=>area.area)).toEqual([17]);
  expect(reads.filter(id=>id===17)).toHaveLength(1);
  expect(resident(paths)).toEqual([54,55,62,63]);
 }finally{finish();releasePathNodes();pathAreaMaps.delete(paths.areas);}
});

test('detaching a loader stops an in-flight local refresh before a new session can receive its nodes',async()=>{
 const loaded=vi.fn(),reads:number[]=[];
 let finish=()=>{};
 const first=new Promise<Uint8Array<ArrayBuffer>>(resolve=>{finish=()=>resolve(new Uint8Array(areaSize));});
 const paths=pathArchive(async id=>{reads.push(id);return first;});
 try{
  const refresh=paths.loadAround(2600,-2600);
  expect(reads).toEqual([54]);
  pathAreaMaps.delete(paths.areas);
  pathAreaLoaded.hook=loaded;
  finish();await refresh;
  await paths.loadAround(-2600,2600);
  expect(reads).toEqual([54]);
  expect(resident(paths)).toEqual([]);
  expect(loaded).not.toHaveBeenCalled();
 }finally{finish();pathAreaMaps.delete(paths.areas);pathAreaLoaded.hook=undefined;}
});

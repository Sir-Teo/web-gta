import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {setDriverFreebie,removeDriverFreebie,type FreebieVehicle} from '../src/vehicle/nativeFreebies';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmVehiclePool,type ScmVehiclePoolHost} from '../src/simulation/ScmVehiclePool';
import {captureVehicles,checkpointVehicleSlots,prepareVehicles} from '../src/simulation/campaignVehicles';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const position={x:211,y:410,z:86},colours={primary:13,secondary:4,tertiary:99,quaternary:2};
function fixture(spawn:ScmVehiclePoolHost<unknown>['spawn']=async(model,at)=>({modelId:model,slot:at.vehicleSlot})){
 const applied:number[][]=[];
 const pool=new ScmVehiclePool<unknown>({
  spawn,
  slotOf:car=>(car as {slot:number}).slot,
  place:(_,p,h)=>applied.push([p.x,p.y,p.z,h]),positionOf:()=>position,headingOf:()=>90,
  aliveOf:()=>true,remove:()=>{},release:()=>{}
 },1024);
 const {runtime}=ScmRuntime.load(script,{
  fade:()=>{},vehicleHasDriver:()=>true,vehiclePassengerCount:()=>2,
  vehicleHealth:id=>id===1?567:879,vehicleDoorLockStatus:()=>3,vehicleColours:()=>colours,
  vehicleMatrix:()=>({position,right:{x:0,y:1,z:0},forward:{x:-1,y:0,z:0},up:{x:0,y:0,z:1}}),
  vehicleHeading:()=>90,setVehicleHealth:(id,hp)=>{applied.push([id,hp]);}
 });
 return {runtime,pool,applied};
}

test('early slot hints prioritize the driver, skip malformed rows and leave validation to MAIN',()=>{
 const {runtime,pool}=fixture();
 const data=captureVehicles(runtime,pool,{entity:{modelId:522},slot:4});
 const row=data.rows[0];
 data.rows.unshift({...row,handle:1023,slot:0});
 expect(checkpointVehicleSlots(data)).toEqual([4,0]);
 expect(checkpointVehicleSlots()).toEqual([]);
 const malformed=JSON.parse('{"rows":[null,{},{"slot":110},{"slot":-1},{"slot":"4"},{"slot":2.5}]}');
 expect(checkpointVehicleSlots(malformed)).toEqual([]);
 expect(()=>prepareVehicles(runtime,pool,malformed,true)).toThrow();
});

test('an unreferenced street bike gets a save-only handle and its physical slot without touching live handles',async()=>{
 const {runtime,pool}=fixture();
 const entity={modelId:522,dirtLevel:3},driver={entity,slot:18};
 const handle=pool.nextHandle;
 const saved=captureVehicles(runtime,pool,driver);
 expect(saved).toMatchObject({driver:handle,driverWorldOwned:true,next:handle+1,
  rows:[{handle,slot:18,model:522,position,heading:90,health:567,colours,lock:3,dirt:3}]});
 expect(pool.handleOf(entity)).toBeUndefined();
 expect(pool.nextHandle).toBe(handle);
 expect(captureVehicles(runtime,pool,driver)).toEqual(saved);
 const b=fixture();
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 expect(await b.pool.whenSettled(handle)).toEqual({modelId:522,slot:18});
 expect(b.applied).toEqual([[211,410,86,90],[handle,567]]);
 expect(b.pool.nextHandle).toBe(handle+1);
});

test('the player vehicle restores its stereo flag without importing garage-only equipment',async()=>{
 const a=fixture();
 const entity={modelId:560,upgradedStereo:true,paintjob:1,upgrades:new Map([[10,1086],[12,1025],[8,1008]])};
 const data=captureVehicles(a.runtime,a.pool,{entity});
 const row=data.rows[0];
 expect(row.upgradedStereo).toBe(true);
 expect(row).not.toHaveProperty('paintjob');
 expect(row).not.toHaveProperty('upgrades');
 const b=fixture();
 const mods:[number,number|string][]=[];
 b.runtime.world!.addVehicleMod=(handle,model)=>{mods.push([handle,model]);return -1;};
 expect(()=>prepareVehicles(b.runtime,b.pool,{...data,rows:[{...row,upgradedStereo:1}]} as unknown as typeof data,true))
  .toThrow('Invalid campaign vehicle table');
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(data)),true)();
 expect(mods).toEqual([]);
 await b.pool.whenSettled(row.handle);
 expect(mods).toEqual([[row.handle,1086]]);
});

test('campaign vehicles keep partial proofs and explicit cleared Rhino defaults across save and resave',async()=>{
 const cleared={bullet:false,fire:false,explosion:false,collision:false,melee:false};
 const custom={...cleared,fire:true,collision:true};
 const a=fixture(async model=>({modelId:model,proofs:{...custom}}));
 a.runtime.world!.vehicleHasDriver=()=>false;
 a.runtime.world!.vehiclePassengerCount=()=>0;
 const parked=a.pool.create(596,position),patrol=await a.pool.whenSettled(parked) as {proofs:typeof custom};
 const tank={modelId:432,proofs:{...cleared}};
 const saved=captureVehicles(a.runtime,a.pool,{entity:tank});
 patrol.proofs.fire=false;tank.proofs.explosion=true;
 expect(saved.rows.map(row=>row.proofs)).toEqual([custom,cleared]);
 const b=fixture(async model=>({modelId:model,proofs:{...cleared,bullet:true,explosion:true}}));
 b.runtime.world!.vehicleHasDriver=()=>false;
 b.runtime.world!.vehiclePassengerCount=()=>0;
 b.runtime.world!.setVehicleProofs=(id,proofs)=>{(b.pool.entity(id) as {proofs:typeof custom}).proofs=proofs;};
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 await Promise.all(saved.rows.map(r=>b.pool.whenSettled(r.handle)));
 const again=captureVehicles(b.runtime,b.pool,{entity:b.pool.entity(saved.driver!)});
 expect(again.rows.map(row=>row.proofs)).toEqual([custom,cleared]);
});

test('campaign proofs reject malformed flags and leave older saves at constructor defaults',async()=>{
 const a=fixture(),saved=captureVehicles(a.runtime,a.pool,{entity:{modelId:432}});
 const row=saved.rows[0];
 expect(row).not.toHaveProperty('proofs');
 for(const proofs of [null,false,{},[],{bullet:true,fire:false,explosion:false,collision:0,melee:false}]){
  const bad={...saved,rows:[{...row,proofs}]} as unknown as typeof saved;
  expect(()=>prepareVehicles(a.runtime,a.pool,bad,true)).toThrow('Invalid campaign vehicle table');
 }
 const set=vi.fn();a.runtime.world!.setVehicleProofs=set;
 prepareVehicles(a.runtime,a.pool,saved,true)();
 await a.pool.whenSettled(row.handle);
 expect(set).not.toHaveBeenCalled();
});

test('timing out a saved driver revokes creation before a late model can clear space around CJ',async()=>{
 const a=fixture();
 const saved=captureVehicles(a.runtime,a.pool,{entity:{modelId:492},slot:18});
 const handle=saved.driver!;
 let loaded!:()=>void,allowed:(()=>boolean)|undefined,created=false;
 const modelReady=new Promise<void>(resolve=>{loaded=resolve;});
 const b=fixture(async(model,at,_,permit)=>{
  allowed=permit;
  await modelReady;
  if(permit&&!permit())return;
  created=true;
  return {modelId:model,slot:at.vehicleSlot};
 });
 prepareVehicles(b.runtime,b.pool,saved,true)();
 expect(b.pool.settledFor(handle)).toBe(false);
 expect(allowed?.()).toBe(true);
 const pending=b.pool.whenSettled(handle);
 b.pool.delete(handle);
 loaded();
 expect(await pending).toBeUndefined();
 expect(created).toBe(false);
 expect(b.applied).toEqual([]);
 expect(b.pool.exists(handle)).toBe(false);
});

test('a driven car with passengers keeps its existing reference before and after release, excluding other occupied cars',async()=>{
 const {runtime,pool}=fixture();
 const handle=pool.create(492,{...position,vehicleSlot:3});
 const other=pool.create(400,position);
 const entity=await pool.whenSettled(handle);
 await pool.whenSettled(other);
 expect(captureVehicles(runtime,pool)).toEqual({rows:[],next:other+1});
 const saved=captureVehicles(runtime,pool,{entity});
 expect(saved).toMatchObject({driver:handle,next:other+1,rows:[{handle,slot:3,model:492,health:879}]});
 expect(saved.driverWorldOwned).toBeUndefined();
 pool.markNoLongerNeeded(handle);
 expect(captureVehicles(runtime,pool,{entity})).toEqual({...saved,driverWorldOwned:true});
 expect(pool.scriptOwned(handle)).toBe(false);
});

test('no dangling player reference for unsupported trains, missing rows or malformed ownership',()=>{
 const {runtime,pool}=fixture();
 const saved=captureVehicles(runtime,pool,{entity:{modelId:538}});
 expect(saved).toEqual({next:1024,rows:[]});
 for(const fields of [{driver:1024},{driverWorldOwned:true},{driverWorldOwned:1}]){
  expect(()=>prepareVehicles(runtime,pool,{...saved,...fields} as typeof saved,true)).toThrow('Invalid campaign vehicle table');
 }
 expect(pool.nextHandle).toBe(1024);
});

function engine(modelId:number,missionTrain:boolean){
 const carriage=new NativeTrainCarriage({model:modelId,boxLength:18,boxMinZ:-1.2,suspensionLowerLimit:-.1});
 Object.assign(carriage,{isFront:true,missionTrain,clockwise:!missionTrain,stopsAtStations:!missionTrain,
  forceSlowDown:false,trackId:1,railDistance:789.125,speed:.4,cruiseSpeed:20});
 carriage.next=new NativeTrainCarriage({...carriage.model,model:570});
 return {train:true,occupied:true,modelId,slot:18,colourIndices:[17,25,0,0],carriage};
}

test.each([537,538])('only the driven engine %i is restored, in its own slot with a rail placement',async(model)=>{
 const entity=engine(model,model===537);
 const {runtime,pool}=fixture(async()=>entity);
 const handle=pool.nextHandle;
 if(model===537){
  expect(pool.create(model,position)).toBe(handle);
  await pool.whenSettled(handle);
 }
 const saved=captureVehicles(runtime,pool,{entity,slot:entity.slot});
 const train={trackId:1,railDistance:789.125,clockwise:model===538,missionTrain:model===537,
  stopsAtStations:model===538,forceSlowDown:false};
 expect(saved.rows).toHaveLength(1);
 expect(saved.driver).toBe(handle);
 expect(saved.driverWorldOwned).toBe(model===538?true:undefined);
 expect(pool.handleOf(entity)).toBe(model===537?handle:undefined);
 expect(saved.rows[0].train).toEqual(train);
 entity.carriage.railDistance+=10;
 entity.colourIndices[0]=0;
 const b=fixture(async(id,at,_,permit)=>({id,at,allowed:permit?.()}));
 const unsupported=vi.fn();
 Object.assign(b.runtime.world!,{setVehicleQuaternion:unsupported,changeVehicleColour:unsupported,setExtraCarColours:unsupported,
  setVehicleDoorLock:unsupported,setVehicleDirtLevel:unsupported});
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 expect(await b.pool.whenSettled(handle)).toEqual({id:model,allowed:true,
  at:{...position,vehicleSlot:18,train:{...train,colours:[17,25,0,0]}}});
 expect(b.applied).toEqual([[handle,model===537?879:567]]);
 expect(unsupported).not.toHaveBeenCalled();
});

test('a streaming engine is never resaved as an empty road vehicle and can be cancelled before publication',async()=>{
 const a=fixture(),saved=captureVehicles(a.runtime,a.pool,{entity:engine(538,false)});
 const handle=saved.driver!;
 let finish!:()=>void,allowed:(()=>boolean)|undefined;
 const tracks=new Promise<void>(resolve=>{finish=resolve;});
 const b=fixture(async(_,position,__,permit)=>{
  if(position.train)allowed=permit;
  await tracks;
  if(permit?.())return engine(538,false);
 });
 b.runtime.world!.vehicleHasDriver=()=>false;
 b.runtime.world!.vehiclePassengerCount=()=>0;
 prepareVehicles(b.runtime,b.pool,saved,true)();
 expect(allowed?.()).toBe(true);
 const pending=b.pool.whenSettled(handle);
 const second=captureVehicles(b.runtime,b.pool);
 b.pool.delete(handle);
 expect(allowed?.()).toBe(false);
 finish();
 expect(await pending).toBeUndefined();
 expect(b.applied).toEqual([]);
 expect(second).toEqual({rows:[],next:saved.next});
});

test.each([true,false])('a Streak coach keeps its place flags without saving adjacent carriages (tail %s)',async isLast=>{
 const coach=engine(570,false);
 Object.assign(coach.carriage,{isFront:false,isLast,prev:engine(538,false).carriage});
 if(isLast)coach.carriage.next=undefined;
 const {runtime,pool}=fixture(),saved=captureVehicles(runtime,pool,{entity:coach,slot:coach.slot});
 expect(saved.driverWorldOwned).toBe(true);
 expect(saved.rows).toHaveLength(1);
 const row=saved.rows[0];
 expect(row).toMatchObject({model:570,handle:saved.driver,slot:18,train:{isFront:false,isLast,railDistance:789.125}});
 const b=fixture(async(model,at)=>({model,at}));
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 expect(await b.pool.whenSettled(saved.driver!)).toMatchObject({model:570,at:{vehicleSlot:18,train:row.train}});
 for(const fields of [{isFront:true},{isFront:undefined},{isLast:0},{isLast:undefined}]){
  const bad={...saved,rows:[{...row,train:{...row.train,...fields}}]};
  expect(()=>prepareVehicles(runtime,pool,bad as typeof saved,true)).toThrow('Invalid campaign vehicle table');
 }
 for(const model of [537,538,569,590]){
  expect(()=>prepareVehicles(runtime,pool,{...saved,rows:[{...row,model}]},true)).toThrow('Invalid campaign vehicle table');
 }
});

test('tram, mismatched, unoccupied and derailed carriages do not enter the checkpoint through the driver alias',()=>{
 const {runtime,pool}=fixture();
 const train=engine(537,false);
 for(const entity of [engine(449,false),engine(570,false),engine(569,false),{...train,occupied:false},
  {...train,carriage:{...train.carriage,isFront:false}},{...train,carriage:{...train.carriage,notOnARailRoad:true}}]){
  expect(captureVehicles(runtime,pool,{entity})).toEqual({rows:[],next:1024});
 }
});

test('invalid rail payloads, unsupported models and non-driver trains are refused before replacing MAIN',()=>{
 const {runtime,pool}=fixture();
 const data=captureVehicles(runtime,pool,{entity:engine(538,true)}),row=data.rows[0];
 const invalid=[{...data,driver:undefined,driverWorldOwned:undefined},
  ...[449,570,569,590,400].map(model=>({...data,rows:[{...row,model}]})),
  ...[undefined,null,...[{trackId:1.5},{trackId:-1},{trackId:4},{railDistance:-.1},{railDistance:Infinity},
   {railDistance:1e15},{clockwise:0},{missionTrain:'yes'},{stopsAtStations:null},{forceSlowDown:1}]
   .map(fields=>({...row.train,...fields}))].map(train=>({...data,rows:[{...row,train}]}))];
 for(const bad of invalid)expect(()=>prepareVehicles(runtime,pool,bad as typeof data,true)).toThrow('Invalid campaign vehicle table');
 expect(pool.nextHandle).toBe(1024);
});

const bonusCar=(modelId:number):FreebieVehicle=>({modelId,freebies:true});
async function restoreCar(data:ReturnType<typeof captureVehicles>){
 const b=fixture(async model=>bonusCar(Number(model)));
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(data)),true)();
 return await b.pool.whenSettled(data.rows[0].handle) as FreebieVehicle;
}

test.each([416,420,438,427,588])('restoring driver model %i cannot repeat its entry reward, including in older saves',async model=>{
 const a=fixture(),entity=bonusCar(model);
 expect(setDriverFreebie(entity)).toBeDefined();
 const saved=captureVehicles(a.runtime,a.pool,{entity});
 const car=await restoreCar(saved);
 expect(setDriverFreebie(car)).toBeUndefined();
 expect(setDriverFreebie(car)).toBeUndefined();
 delete saved.rows[0].freebies;
 const legacy=await restoreCar(saved);
 expect(setDriverFreebie(legacy)).toBeUndefined();
});

test.each([457,596])('model %i keeps a pending exit reward through remount but cannot regenerate a used one',async model=>{
 const a=fixture(),entity=bonusCar(model);
 setDriverFreebie(entity);
 const saved=captureVehicles(a.runtime,a.pool,{entity});
 const pending=await restoreCar(saved);
 expect(setDriverFreebie(pending)).toBeUndefined();
 expect(removeDriverFreebie(pending)).toEqual(model===457?{weapon:2,ammo:1}:{weapon:25,ammo:5});
 setDriverFreebie(pending);
 const used=await restoreCar(captureVehicles(a.runtime,a.pool,{entity:pending}));
 setDriverFreebie(used);
 expect(removeDriverFreebie(used)).toBeUndefined();
 // Legacy slots lack both flags. Keep the first exit reward available once.
 delete saved.rows[0].freebies;
 delete saved.rows[0].pendingClub;
 const legacy=await restoreCar(saved);
 setDriverFreebie(legacy);
 expect(removeDriverFreebie(legacy)).toBeDefined();
 expect(removeDriverFreebie(legacy)).toBeUndefined();
});

test('an unattended ambulance retains either a spent or unused bonus and rejects malformed flags',async()=>{
 const a=fixture(async model=>bonusCar(Number(model)));
 a.runtime.world!.vehicleHasDriver=()=>false;
 a.runtime.world!.vehiclePassengerCount=()=>0;
 const handle=a.pool.create(416,position),entity=await a.pool.whenSettled(handle) as FreebieVehicle;
 const unused=captureVehicles(a.runtime,a.pool);
 expect(unused.driver).toBeUndefined();
 expect(setDriverFreebie(await restoreCar(unused))).toEqual({kind:'health',amount:20});
 setDriverFreebie(entity);
 const used=captureVehicles(a.runtime,a.pool);
 expect(setDriverFreebie(await restoreCar(used))).toBeUndefined();
 for(const invalid of [{freebies:0},{pendingClub:true},{pendingClub:1}]){
  const saved={...used,rows:[{...used.rows[0],...invalid}]} as unknown as typeof used;
  const b=fixture();
  expect(()=>prepareVehicles(b.runtime,b.pool,saved,true)).toThrow('Invalid campaign vehicle table');
 }
});

test('aircraft and boats retain scripted paint and independent damage restrictions on resume',async()=>{
 const a=fixture(async model=>({modelId:model,onlyDamagedByPlayer:true,canBeDamaged:true}));
 a.runtime.world!.vehicleHasDriver=()=>false;
 a.runtime.world!.vehiclePassengerCount=()=>0;
 const air=a.pool.create(487,position);
 await a.pool.whenSettled(air);
 const sea=a.pool.nextHandle;
 const saved=captureVehicles(a.runtime,a.pool,{entity:{modelId:473,onlyDamagedByPlayer:false,canBeDamaged:false},slot:27});
 expect(saved).toMatchObject({driver:sea,rows:[{handle:air,model:487,onlyDamagedByPlayer:true},{handle:sea,model:473,canBeDamaged:false}]});
 expect(saved.rows[0]).not.toHaveProperty('canBeDamaged');
 expect(saved.rows[1]).not.toHaveProperty('onlyDamagedByPlayer');
 const b=fixture(),w=b.runtime.world!;
 const only=w.setVehicleOnlyDamagedByPlayer=vi.fn(),can=w.setVehicleCanBeDamaged=vi.fn();
 const paint=w.changeVehicleColour=vi.fn(),extra=w.setExtraCarColours=vi.fn();
 for(const invalid of [{onlyDamagedByPlayer:1},{canBeDamaged:0}]){
  const data={...saved,rows:[{...saved.rows[0],...invalid},saved.rows[1]]} as unknown as typeof saved;
  expect(()=>prepareVehicles(b.runtime,b.pool,data,true)).toThrow('Invalid campaign vehicle table');
 }
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 expect(only).not.toHaveBeenCalled();
 expect(can).not.toHaveBeenCalled();
 await Promise.all([air,sea].map(h=>b.pool.whenSettled(h)));
 expect(only.mock.calls).toEqual([[air,true]]);
 expect(can.mock.calls).toEqual([[sea,false]]);
 for(const handle of [air,sea]){
  expect(paint).toHaveBeenCalledWith(handle,colours.primary,colours.secondary);
  expect(extra).toHaveBeenCalledWith(handle,colours.tertiary,colours.quaternary);
 }
});

test('campaign restores strong vehicles and unburstable tyres independently of collision proofs',async()=>{
 const a=fixture(async model=>({modelId:model,takeLessDamage:true,tyresDontBurst:false}));
 a.runtime.world!.vehicleHasDriver=()=>false;
 a.runtime.world!.vehiclePassengerCount=()=>0;
 const parked=a.pool.create(468,position);
 await a.pool.whenSettled(parked);
 const driver=a.pool.nextHandle;
 const saved=captureVehicles(a.runtime,a.pool,{entity:{modelId:560,tyresDontBurst:true,takeLessDamage:false,heavy:true}});
 expect(saved.rows).toMatchObject([{handle:parked,takeLessDamage:true},{handle:driver,tyresDontBurst:true,heavy:true}]);
 expect(saved.rows[0]).not.toHaveProperty('tyresDontBurst');
 expect(saved.rows[1]).not.toHaveProperty('takeLessDamage');
 const b=fixture(),w=b.runtime.world!;
 const heavy=w.setVehicleHeavy=vi.fn();
 const strong=w.setVehicleStrong=vi.fn(),burst=w.setVehicleCanBurstTyres=vi.fn();
 for(const invalid of [{takeLessDamage:1},{tyresDontBurst:'false'},{heavy:1}]){
  const data={...saved,rows:[{...saved.rows[0],...invalid},saved.rows[1]]} as unknown as typeof saved;
  expect(()=>prepareVehicles(b.runtime,b.pool,data,true)).toThrow('Invalid campaign vehicle table');
 }
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 expect(strong).not.toHaveBeenCalled();
 expect(burst).not.toHaveBeenCalled();
 await Promise.all([parked,driver].map(h=>b.pool.whenSettled(h)));
 expect(heavy.mock.calls).toEqual([[driver,true]]);
 expect(strong.mock.calls).toEqual([[parked,true]]);
 expect(burst.mock.calls).toEqual([[driver,false]]);
});

test('a heavy chassis can be wet at stock buoyancy after a dry frame',async()=>{
 const a=fixture();
 const saved=captureVehicles(a.runtime,a.pool,{entity:{modelId:406,heavy:true,saveWater:()=>({touching:true,scale:1})}});
 expect(saved.rows[0]).toMatchObject({heavy:true,water:{touching:true,scale:1}});
 const seen:unknown[]=[],b=fixture(async()=>({modelId:406,restoreWater:(value:unknown)=>seen.push(value)}));
 b.runtime.world!.setVehicleHeavy=(_,value)=>seen.push(value);
 const invalid=[null,{touching:1,scale:1},{touching:true,scale:0},{touching:true,scale:Infinity},
  {touching:true,scale:2.01},{touching:false,scale:1.5}];
 for(const water of invalid){
  const next={...saved,rows:[{...saved.rows[0],water}]} as unknown as typeof saved;
  expect(()=>prepareVehicles(b.runtime,b.pool,next,true)).toThrow('Invalid campaign vehicle table');
 }
 prepareVehicles(b.runtime,b.pool,JSON.parse(JSON.stringify(saved)),true)();
 await b.pool.whenSettled(saved.rows[0].handle);
 expect(seen).toEqual([true,{touching:true,scale:1}]);
});

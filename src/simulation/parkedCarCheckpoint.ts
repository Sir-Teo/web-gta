import {requireAsset} from '../assets/binary';
import {GENERATOR_MODEL_FIRST,GENERATOR_MODEL_LAST,NUM_CAR_GENERATORS,ScmCarGenerators,storedGeneratorPosition} from '../engine/ScmCarGenerators';

// The slot is a script handle. IPL generators come from the map separately.
// Keep records compact because all eight save slots share browser storage.
type Switch=[slot:number,model:number,count:number,owned:boolean];
type SavedSwitch=Switch|[...Switch,waitFar:boolean,remaining:number];
type Placement=[...Switch,x:number,y:number,z:number,angle:number,primary:number,secondary:number,
 highPriority:boolean,ignoreLimit:boolean,alarm:number,lock:number,minDelay:number,maxDelay:number,
 waitFar:boolean,remaining:number];
export interface ParkedCars {
 rows:Placement[];
 plates:{generator:number;text:string}[];
}
const int=(n:number,max:number,min=0)=>Number.isInteger(n)&&n>=min&&n<=max;
const validSwitch=([slot,model,count,owned]:SavedSwitch|Placement)=>int(slot,NUM_CAR_GENERATORS-1)&&
 (model===-1||int(model,GENERATOR_MODEL_LAST,GENERATOR_MODEL_FIRST))&&int(count,65535)&&typeof owned==='boolean';

export function captureParkedCars(pool:ScmCarGenerators,now:number):ParkedCars{
 const rows:Placement[]=[];
 for(const [slot,g] of pool.generators.entries()){
  if(!g.used||g.iplId!==0)continue;
  rows.push([slot,g.modelId,g.generateCount,g.playerHasAlreadyOwnedCar,...g.position,g.angle,g.primaryColour,g.secondaryColour,
   g.highPriority,g.ignorePopulationLimit,g.alarmChance,g.doorLockChance,g.minDelay,g.maxDelay,g.waitUntilFarFromPlayer,
   Math.max(0,g.nextGenTime-Math.floor(now))]);
 }
 return {rows,plates:pool.plates.map(p=>({...p}))};
}

// Build and check the complete table before replacing any live mission state.
export function prepareParkedCars(saved:ParkedCars){
 const valid=(condition:boolean)=>requireAsset(condition,'Invalid parked car checkpoint.');
 valid(Array.isArray(saved.rows)&&saved.rows.length<=NUM_CAR_GENERATORS&&Array.isArray(saved.plates)&&saved.plates.length<=15);
 const pool=new ScmCarGenerators();
 for(const row of saved.rows){
  valid(Array.isArray(row)&&row.length===18&&validSwitch(row));
  const [slot,modelId,generateCount,playerHasAlreadyOwnedCar,x,y,z,angle,primaryColour,secondaryColour,
   highPriority,ignorePopulationLimit,alarmChance,doorLockChance,minDelay,maxDelay,waitUntilFarFromPlayer,nextGenTime]=row;
  valid(!pool.generators[slot]?.used&&[x,y,z].every(n=>Number.isFinite(n)&&Number.isFinite(Math.fround(n)))&&
   [angle,primaryColour,secondaryColour].every(n=>int(n,127,-128))&&[highPriority,ignorePopulationLimit,waitUntilFarFromPlayer].every(v=>typeof v==='boolean')&&
   int(alarmChance,255)&&int(doorLockChance,255)&&int(minDelay,65535)&&int(maxDelay,65535)&&int(nextGenTime,0xffffffff));
  // Keep holes available for the next CREATE_CAR_GENERATOR.
  while(pool.generators.length<=slot)pool.generators.push(pool.at(pool.generators.length));
  pool.generators[slot]={position:storedGeneratorPosition([x,y,z]),angle,modelId,primaryColour,secondaryColour,generateCount,playerHasAlreadyOwnedCar,
   highPriority,ignorePopulationLimit,alarmChance,doorLockChance,minDelay,maxDelay,waitUntilFarFromPlayer,nextGenTime,
   used:true,iplId:0,vehicleHandle:-1};
 }
 for(const {generator,text} of saved.plates){
  valid(int(generator,NUM_CAR_GENERATORS-1)&&!!pool.generators[generator]?.used&&typeof text==='string'&&text.length<=8);
  pool.addPlate(generator,text);
 }
 return (target:ScmCarGenerators,now:number)=>{
  for(const g of pool.generators)if(g.used)g.nextGenTime=(now+g.nextGenTime)>>>0;
  target.generators.splice(0,Infinity,...pool.generators);
  target.plates.splice(0,Infinity,...pool.plates);
 };
}

// A compact story save runs INITIAL again. Only apply the mutable switches
// for the corresponding starter models, without creating a second placement.
export function parkedSwitches(pool:ScmCarGenerators,now?:number){
 const rows:SavedSwitch[]=[];
 for(const [i,g] of pool.generators.entries()){
  if(!g.used||g.iplId)continue;
  const row:Switch=[i,g.modelId,g.generateCount,g.playerHasAlreadyOwnedCar];
  const remaining=now===undefined?0:Math.max(0,g.nextGenTime-Math.floor(now));
  rows.push(remaining||g.waitUntilFarFromPlayer?[...row,g.waitUntilFarFromPlayer,remaining]:row);
 }
 return rows.length?rows:undefined;
}
export function readParkedSwitches(rows:unknown):SavedSwitch[]|undefined{
 if(!Array.isArray(rows)||rows.length>NUM_CAR_GENERATORS)return;
 const slots=new Set<number>();
 for(const row of rows){
  if(!Array.isArray(row)||!validSwitch(row as SavedSwitch)||slots.has(row[0]))return;
  if(row.length!==4&&!(row.length===6&&typeof row[4]==='boolean'&&int(row[5],0xffffffff)))return;
  slots.add(row[0]);
 }
 return rows as SavedSwitch[];
}

// Pre-table campaign slots still have TRUTH1's counter and the eight original
// handles. Only these model-532 slots are exclusively enabled by that reward.
export function restoreLegacyCombines(pool:ScmCarGenerators,globals:DataView,now:number){
 if(globals.byteLength<11492||![1,2].includes(globals.getInt32(1964,true)))return;
 for(let at=11460;at<=11488;at+=4){
  const index=globals.getInt32(at,true),g=pool.generators[index];
  if(g?.used&&g.modelId===532&&!g.iplId)pool.switch(index,101,now);
 }
}

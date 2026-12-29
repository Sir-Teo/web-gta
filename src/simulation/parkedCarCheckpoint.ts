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

// Pre-table campaigns still have the script's reward flags and generator
// handles. Only change dedicated reward slots that match the startup model.
export function restoreLegacyParkedRewards(pool:ScmCarGenerators,globals:DataView,now:number){
 const read=(at:number)=>globals.getInt32(at,true);
 const enable=(at:number,model:number,owned=false)=>{
  const index=read(at),g=pool.generators[index];
  if(!g?.used||g.modelId!==model||g.iplId)return;
  pool.switch(index,101,now);
  if(owned)pool.setHasBeenOwned(index,true);
 };
 if(globals.byteLength>=11492&&[1,2].includes(read(1964))){
  for(let at=11460;at<=11488;at+=4)enable(at,532); // TRUTH1
 }
 // DESERT5 +25887–25979 also awards a second Hunter at Easter Bay.
 if(globals.byteLength>=7848){
  if(read(7836)===1)enable(7824,476);
  if(read(7840)===1)enable(7828,513);
  if(read(7844)===1){
   enable(7832,425);
   if(globals.byteLength>=20860)enable(20856,425);
  }
 }
 // CPRACE +50486, +50569. INITIAL marks these owned before the races.
 if(globals.byteLength>=11156){
  if(read(9300)===1){enable(11144,556);enable(11148,494);}
  if(read(9304)===1)enable(11152,424);
 }
 if(globals.byteLength>=20756&&read(7764)===1)enable(20752,504); // BLOOD +13153
 if(globals.byteLength>=21104&&read(360)===1)enable(21100,573); // KICKSTA +5240
 if(globals.byteLength>=11044&&read(5972)===1){ // QUARRY +27516
  enable(11036,406);enable(11040,486);
 }
 // DSKOOL +24852, +25100, +25348 leaves its three owned flags clear.
 if(globals.byteLength>=29680){
  if(read(29668)===1)enable(20712,506);
  if(read(29672)===1)enable(20732,541);
  if(read(29676)===1)enable(20736,434);
 }
 // BSKOOL +12544 and BOAT +38391 both set the ownership bit. A 1 is
 // pending. BOAT sets lower tiers to 99 and grants their boats itself.
 if(globals.byteLength>=8780){
  if(read(8756)===2)enable(8768,463,true);
  if(read(8760)===2)enable(8772,521,true);
  if(read(8764)===2)enable(8776,522,true);
 }
 if(globals.byteLength>=7964){
  const gold=read(7948)===2,silver=gold||read(7944)===2;
  if(gold)enable(7960,493,true);
  if(silver)enable(7956,446,true);
  if(silver||read(7940)===2)enable(7952,484,true);
 }
}

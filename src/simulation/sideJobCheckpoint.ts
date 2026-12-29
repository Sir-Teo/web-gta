import type {ScmStats} from '../engine/ScmGameState';

// BURGJB tracks the running haul across nights, separately from its one-time
// sprint and $3000 award. PIMP and TRUCK each guard a single progress credit.
// TRUCK +16579 advances the route counter, including on repeat deliveries.
// TAXIODD +18329 counts lifetime fares independently from the current shift.
const BURGLARY=5960,TAXI=5964,TRUCKING=5968,PIMP=7964;
const counters=[7160,7164,32636,720];
// STUNT always compares the new time with the record but only credits each
// challenge once (+1679 BMX and +1748 NRG-500).
const flags=[BURGLARY,TRUCKING,PIMP,TAXI,11180,11184];
const records=[40,41,191,194,36,171,210,161,162,149,150,154,49,222];
export interface SideJobCheckpoint {globals:Record<number,number>;stats:Record<number,number>}
const positiveInt=(n:number)=>Number.isInteger(n)&&n>0&&n<=0x7fffffff;

export function readSideJobCheckpoint(input:unknown,legacy?:{doesNotGetTired:boolean;pimp:boolean;taxiBoost:boolean}):SideJobCheckpoint|undefined{
 // Older compact slots kept only the permanent reward switches.
 if(input===undefined&&legacy&&(legacy.doesNotGetTired||legacy.pimp||legacy.taxiBoost)){
  input={globals:{[BURGLARY]:legacy.doesNotGetTired?1:0,[PIMP]:legacy.pimp?1:0,[TAXI]:legacy.taxiBoost?1:0}};
 }
 if(!input||typeof input!=='object')return;
 const data=input as SideJobCheckpoint,globals:Record<number,number>={},stats:Record<number,number>={};
 for(const at of flags)if(data.globals?.[at]===1)globals[at]=1;
 for(const at of counters)if(positiveInt(data.globals?.[at]))globals[at]=data.globals[at];
 for(const id of records){
  const value=data.stats?.[id];
  if(id<120){
   if(Number.isFinite(value)&&value>0&&Number.isFinite(Math.fround(value)))stats[id]=Math.fround(value);
  }else if(positiveInt(value)&&(id!==210||value<=10))stats[id]=value;
 }
 if(Object.keys(globals).length||Object.keys(stats).length)return {globals,stats};
}

export function captureSideJobCheckpoint(space:DataView,stats:ScmStats){
 const data:SideJobCheckpoint={globals:{},stats:{}};
 for(const at of [...flags,...counters])if(at+4<=space.byteLength)data.globals[at]=space.getInt32(at,true);
 for(const id of records)data.stats[id]=stats.get(id);
 return readSideJobCheckpoint(data);
}

export function restoreSideJobCheckpoint(space:DataView,stats:ScmStats,saved:SideJobCheckpoint){
 for(const at of [...flags,...counters])if(at+4<=space.byteLength&&saved.globals[at])space.setInt32(at,saved.globals[at],true);
 for(const id of records)if(saved.stats[id])stats.set(id,saved.stats[id]);
}

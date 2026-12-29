import type {ScmStats} from '../engine/ScmGameState';

// BURGJB tracks the running haul across nights, separately from its one-time
// sprint and $3000 award. PIMP and TRUCK each guard a single progress credit.
// TRUCK +16579 advances the route counter, including on repeat deliveries.
// TAXIODD +18329 counts lifetime fares independently from the current shift.
const BURGLARY=5960,TAXI=5964,TRUCKING=5968,PIMP=7964;
// CPRACE indices 25/26 use parallel arrays for place, total time and
// fastest lap. The script writes the same values to the corresponding stats.
// STUNT compares times in seconds against the BMX and NRG-500 globals
// at +1850 after registering the same times as stats 49 and 222.
// At the end of basketball, BBCHAL records the best score as stat 215.
const mirroredRecords=[[7688,215],[11188,49],[11192,222],[8940,172],[9060,48],[9180,212],[8944,221],[9064,220],[9184,219]] as const;
// SHRANGE opens two, three or four weapon classes as cities unlock.
const RANGE_SIZE=21092,RANGE_HINT=21096;
// MTBIKER indexes its three finish timers by course, independently of
// the one-time progress award and the current attempt's start time.
const MTB_COURSE=7196,MTB_PASSED=7204;
const counters=[7160,7164,32636,720,7216,7232,7236,7240];
// GYMLS, GYMSF and GYMLV track first victories separately from CJ’s
// current style. The second column is the active-style switch for each gym.
const trainers=[[32612,32624],[32616,32620],[32632,32628]] as const;
// STUNT always compares the new time with the record but only credits each
// challenge once (+1679 BMX and +1748 NRG-500).
const flags=[BURGLARY,TRUCKING,PIMP,TAXI,11180,11184,9300,9304,7764,360,RANGE_HINT,MTB_PASSED,...trainers.map(([won])=>won)];
const savedOffsets=[...flags,...counters,RANGE_SIZE,MTB_COURSE];
// GYMTREAD/GYMBIKE add distance and whole seconds at dismount. The
// two strength machines compare each completed lift against its own best.
const gymRecords=[28,29,44,45,46,47];
// BAR +113 selects the initial tier from the latest score written by DANCE.
const LAST_DANCE=156;
// Casino games share wagers, winnings and fractional skill. BLACKJ +444
// reads skill when the first dealer chooses its limit on the next visit.
// OTB registers the largest Inside Track payout and losing stake.
const casinoRecords=[35,37,38,39,81];
// PROJECT registers basketball shot distance independently of BBCHAL's
// high score. HJ keeps its best distance, height, flips, spin and stunt.
const stuntRecords=[139,140,141,142,143];
// CWanted records longest and last five-star pursuit times as whole
// seconds in float stats. Stars earned, evaded and police bribes are counts.
const chaseTimes=[51,52],policeRecords=[...chaseTimes,131,132,182];
// Keep wrecks, property damage, fires and casualties separately from
// the player's own kill count and the gang territory table.
const incidentRecords=[120,122,123,124,125,163,216,239,240];
// STRIP_AMBIENCE charges cash and increments a separate float budget.
const CLUB_SPENDING=54;
const records=[CLUB_SPENDING,...policeRecords,...incidentRecords,...gymRecords,...casinoRecords,2,...stuntRecords,LAST_DANCE,40,41,191,194,36,171,210,161,162,149,150,154,178,179,211,198,174,...mirroredRecords.map(([,id])=>id)];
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
 const course=data.globals?.[MTB_COURSE];
 if(Number.isInteger(course)&&course>=1&&course<=3)globals[MTB_COURSE]=course;
 const range=data.globals?.[RANGE_SIZE];
 if(Number.isInteger(range)&&range>=2&&range<=4)globals[RANGE_SIZE]=range;
 for(const id of records){
  const value=data.stats?.[id];
  if(gymRecords.includes(id)&&!Number.isInteger(value))continue;
  if(id===46&&![40,60,80,100,120,160,200,240,280,320].includes(value))continue;
  if(id===47&&(value<20||value>110||value%10!==0))continue;
  if((id===38||id===39||id===CLUB_SPENDING||chaseTimes.includes(id))&&!positiveInt(value))continue;
  if(id===143&&![1,3,5,7].includes(value))continue;
  if(id===174&&value>12)continue;
  if(mirroredRecords.some(([,stat])=>stat===id)&&(!positiveInt(value)||value>=999999999))continue;
  if(id<120){
   if(Number.isFinite(value)&&value>0&&Number.isFinite(Math.fround(value)))stats[id]=Math.fround(value);
  }else if(positiveInt(value)&&(id!==210||value<=10))stats[id]=value;
 }
 if(Object.keys(globals).length||Object.keys(stats).length)return {globals,stats};
}

export function captureSideJobCheckpoint(space:DataView,stats:ScmStats){
 const data:SideJobCheckpoint={globals:{},stats:{}};
 for(const at of savedOffsets)if(at+4<=space.byteLength)data.globals[at]=space.getInt32(at,true);
 for(const id of records)data.stats[id]=stats.get(id);
 return readSideJobCheckpoint(data);
}

export function restoreSideJobCheckpoint(space:DataView,stats:ScmStats,saved:SideJobCheckpoint|undefined,style:number){
 // Only the three trainers teach CJ styles 5–7. The equipment save runs
 // before their scripts swap the active switches. Older saves also kept
 // the equipped style, so recover that one victory without guessing others.
 const trainer=trainers[style-5];
 if(trainer&&space.byteLength>=32636){
  space.setInt32(trainer[0],1,true);
  for(const [,at] of trainers)space.setInt32(at,Number(at===trainer[1]),true);
 }
 if(!saved)return;
 for(const at of savedOffsets)if(at+4<=space.byteLength&&saved.globals[at])space.setInt32(at,saved.globals[at],true);
 for(const id of records)if(saved.stats[id])stats.set(id,saved.stats[id]);
 // SHRANGE +5617 compares the current round to the lifetime count before
 // granting skill, progress and the final prize. +5931 mirrors it into stat 174.
 if(saved.stats[174]&&space.byteLength>=21092){
  space.setInt32(7444,saved.stats[174],true);
  if(saved.stats[174]===12)space.setInt32(21088,1,true);
 }
 for(const [at,id] of mirroredRecords)if(at+4<=space.byteLength&&saved.stats[id])space.setInt32(at,saved.stats[id],true);
}

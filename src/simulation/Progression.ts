import {captureSideJobCheckpoint,readSideJobCheckpoint,restoreSideJobCheckpoint,type SideJobCheckpoint} from './sideJobCheckpoint';
import type {NativeCheats} from './nativeCheats';
import {captureGymCheckpoint,readGymCheckpoint,restoreGymCheckpoint,type GymCheckpoint} from './gymCheckpoint';
import {readSavedCalendar,type SavedCalendar} from '../engine/ScmClock';
import {STAT_DAYS_PASSED_IN_GAME,STAT_NUMBER_OF_HOSPITAL_VISITS,STAT_TIMES_BUSTED} from './nativeGameLogic';
import {readGarageCheckpoint,type GarageCheckpoint} from './garageCheckpoint';
import {readShoppingCheckpoint,type ShoppingCheckpoint} from './shoppingCheckpoint';
import {WEAPONS} from '../weapons/catalog';
import {skillStatWeapon,type WeaponInventory} from '../weapons/Inventory';
import {weaponTraining} from '../weapons/weaponTraining';
import type {Simulation} from './Simulation';
import {STAT_CITY_UNLOCKED,STAT_FIRES_EXTINGUISHED,STAT_HIGHEST_FIREFIGHTER_MISSION_LEVEL,STAT_CRIMINALS_KILLED_ON_VIGILANTE_MISSION,STAT_FLYING_SKILL,STAT_HIGHEST_PARAMEDIC_MISSION_LEVEL,STAT_HIGHEST_VIGILANTE_MISSION_LEVEL,STAT_LIVES_SAVED_ON_AMBULANCE_MISSION,STAT_KILLS_SINCE_LAST_CHECKPOINT,STAT_PEOPLE_YOUVE_WASTED,STAT_PHOTOGRAPHS_TAKEN,STAT_TOTAL_LEGITIMATE_KILLS,ScmStats} from '../engine/ScmGameState';
import {parseFlightSchoolProgress,readFlightSchoolProgress,writeFlightSchoolProgress,type FlightSchoolProgress} from '../assets/flightSchoolProgress';
import type {FlightSchoolLayout} from '../assets/scmFlightSchool';
import {CHEAT_ALL_TAXIS_NITRO,CHEAT_PROSTITUTES_PAY_YOU} from '../engine/ScmCheats';
import type {ScmRuntime} from '../engine/ScmRuntime';
import type {ScmPickups} from '../engine/ScmPickups';
import {bindFlightSchoolStory,parseFlightSchoolStory,type FlightSchoolStoryProgress} from './flightSchoolStory';
import {NativeZonesVisited} from '../world/nativeZonesVisited';
import {TRAVEL_STATS} from './nativePlayerTravel';
import {STAT_LONGEST_WHEELIE_DISTANCE,STAT_LONGEST_STOPPIE_DISTANCE,STAT_LONGEST_2_WHEELS_DISTANCE,
 STAT_LONGEST_WHEELIE_TIME,STAT_LONGEST_STOPPIE_TIME,STAT_LONGEST_2_WHEELS_TIME} from './nativeWheelStats';
import {STAT_AUTO_REPAIR_AND_PAINTING_BUDGET,STAT_VEHICLE_RESPRAYS,HIDEOUT_SLOT_COUNT,STORED_CARS_PER_GARAGE,readStoredCar,type StoredCar} from '../engine/ScmGarages';
import {applyScriptMeleeMove} from './nativeMelee';
import {assetRevenueKey,PICKUP_SLOTS} from '../assets/pickupTypes';
import {nativePickupCoordinate} from '../assets/nativePickupPosition';
import {readSavedMapVisibility,type SavedMapVisibility} from './nativeMapVisibility';
import {readSavedBuildingSwaps,type SavedBuildingSwaps} from './nativeBuildingSwap';
import {readSavedWeather,type SavedWeather} from '../world/nativeWeather';
import {readSavedExtraColour,type SavedExtraColour} from '../world/LocalTimecycle';
import type {SavedDealer} from '../engine/androidMissionOrders';
import type {CampaignCheckpoint} from './campaignCheckpoint';
import {checkpointMissionTitle,readIntroCheckpoint,type IntroCheckpoint} from './introCheckpoint';
const KEY='web-gta.progress.v1';
export const CHECKPOINT_SLOT_COUNT=8;
export interface CheckpointSlot {number:number;record:string|null;occupied:boolean;mission?:string}
export function readCheckpointSlot(value:string|null){
 return value&&/^[1-8]$/.test(value)?Number(value):undefined;
}
const checkpointKey=(slot:number)=>slot===1?KEY:`${KEY}.slot${slot}`;
// AMBULAN and COPCAR read these globals before awarding the one-time level 12 upgrades.
const FIREFIGHTER_COMPLETED=1489*4;
const PARAMEDIC_COMPLETED=1487*4;
const VIGILANTE_COMPLETED=1488*4;
const validMoney=(n:number)=>Number.isInteger(n)&&n>=-9999999&&n<=999999999;

// These are permanent mission rewards. The rest of the cheat table is session-only.
function missionRewards({playerInfo,cheats}:ScmRuntime['game']){
 return {doesNotGetTired:playerInfo.doesNotGetTired,fireProof:playerInfo.fireProof,fastReload:playerInfo.fastReload,
  taxiBoost:cheats.isActive(CHEAT_ALL_TAXIS_NITRO),pimp:cheats.isActive(CHEAT_PROSTITUTES_PAY_YOU)};
}
type MissionRewards=ReturnType<typeof missionRewards>;
function readMissionRewards(value:unknown):MissionRewards|undefined{
 if(!value||typeof value!=='object')return;
 const {doesNotGetTired,fireProof,fastReload,taxiBoost,pimp}=value as Partial<MissionRewards>;
 return {doesNotGetTired:doesNotGetTired===true,fireProof:fireProof===true,fastReload:fastReload===true,
  taxiBoost:taxiBoost===true,pimp:pimp===true};
}
const VEHICLE_STATS=[STAT_LONGEST_WHEELIE_DISTANCE,STAT_LONGEST_STOPPIE_DISTANCE,STAT_LONGEST_2_WHEELS_DISTANCE,
 STAT_LONGEST_WHEELIE_TIME,STAT_LONGEST_STOPPIE_TIME,STAT_LONGEST_2_WHEELS_TIME,
 STAT_AUTO_REPAIR_AND_PAINTING_BUDGET,STAT_VEHICLE_RESPRAYS] as const;
const STAT_SAFEHOUSE_VISITS=136;
const VISIT_STATS=[['arrests',STAT_TIMES_BUSTED],['days',STAT_DAYS_PASSED_IN_GAME],
 ['hospital',STAT_NUMBER_OF_HOSPITAL_VISITS],['safehouse',STAT_SAFEHOUSE_VISITS]] as const;
const KILL_STATS=[['people',STAT_PEOPLE_YOUVE_WASTED],['pending',STAT_KILLS_SINCE_LAST_CHECKPOINT],['career',STAT_TOTAL_LEGITIMATE_KILLS]] as const;
/** The largest save the loader reads, well above what its own caps allow (2000 pickups, 512 stunt jumps, 200 tags). A
 * save that would not fit is not written, so the last one the loader accepts stays. */
const MAX_SAVE_LENGTH=512*1024;
const finite=(v:unknown,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const int32=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=-0x80000000&&v<=0x7fffffff;
function readSave(raw:string|null|undefined){
 if(!raw||raw.length>MAX_SAVE_LENGTH)return undefined;
 try{const data=JSON.parse(raw);return data?.version===1?data:undefined;}catch{return undefined;}
}
const saveRevision=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0?value:0;
const nextRevision=(value:number)=>value<Number.MAX_SAFE_INTEGER?value+1:1;
function loadPropertyRows(rows:unknown,target:Map<string,number>,maxValue:number){
 if(!Array.isArray(rows))return;
 for(const row of rows.slice(0,64)){
  if(Array.isArray(row)&&typeof row[0]==='string'&&/^-?\d{1,5},-?\d{1,5}$/.test(row[0])&&Number.isInteger(row[1])&&finite(row[1],maxValue))target.set(row[0],row[1]);
 }
}
function loadAssetRevenue(rows:unknown,balances:Map<string,number>,elapsed:Map<string,number>){
 if(!Array.isArray(rows))return;
 for(const row of rows.slice(0,PICKUP_SLOTS)){
  if(!Array.isArray(row)||typeof row[0]!=='string'||!/^-?\d{1,5},-?\d{1,5},-?\d{1,5}$/.test(row[0])||
     typeof row[1]!=='number'||!finite(row[1],0xffffffff))continue;
  const [x,y,z]=row[0].split(',').map(Number);
  if(assetRevenueKey([x/8,y/8,z/8])!==row[0])continue;
  if(row[1]>0)balances.set(row[0],row[1]);
  if(Number.isInteger(row[2])&&row[2]>0&&finite(row[2],0xffffffff))elapsed.set(row[0],row[2]);
 }
}
type ScriptAssetRevenue=[x:number,y:number,z:number,limit:number,rate:number];
function readScriptAssetRevenue(rows:unknown):ScriptAssetRevenue[]|undefined{
 if(!Array.isArray(rows)||rows.length>PICKUP_SLOTS)return undefined;
 const assets:ScriptAssetRevenue[]=[];
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==5)return undefined;
  const [x,y,z,limit,rate]=row;
  if(![x,y,z].every(p=>typeof p==='number'&&nativePickupCoordinate(p)===p)||
     !Number.isInteger(limit)||!finite(limit,0xffffffff)||!Number.isInteger(rate)||!finite(rate,0xffff))return undefined;
  assets.push([x,y,z,limit,rate]);
 }
 return assets;
}
// Earlier activity records only stored a pending marker and always used mode 2.
interface SavedLocation {oddJobPending?:true;oddJobMode?:1;x:number;y:number;z:number;heading:number;timeMinutes:number;weekDay?:number;calendar?:SavedCalendar;armour?:number;area?:number;enexStack?:number[];enexLinks?:[number,number][];weather?:SavedWeather;extraColour?:SavedExtraColour;intro?:IntroCheckpoint;campaign?:CampaignCheckpoint;garages?:GarageCheckpoint;shopping?:ShoppingCheckpoint;storyUnavailable?:true}
const validEnexIndex=(i:unknown):i is number=>typeof i==='number'&&Number.isInteger(i)&&i>=0&&i<400;
const validCheckpointLocation=(saved:SavedLocation|undefined|null):saved is SavedLocation=>!!saved&&
 [saved.x,saved.y,saved.z,saved.heading,saved.timeMinutes].every(v=>typeof v==='number'&&Number.isFinite(v))&&
 Math.abs(saved.x)<4000&&Math.abs(saved.y)<4000&&saved.z>-200&&saved.z<2000&&saved.timeMinutes>=0&&saved.timeMinutes<1440;
type CheckpointData={location:SavedLocation;daysPassed?:number;storedCars?:Progression['storedCars'];mapVisibility?:SavedMapVisibility;buildingSwaps?:SavedBuildingSwaps};
interface ResumePlayer {
 script:string;health:number;wanted:number;chaos:number;multiplier:number;hoursDidntEat:number;
}
/** Silent door, suspension and 09BD saves share the activity key. Without the location's pending
 * marker their kind only identifies the storage format. */
export interface OddJobResume extends ResumePlayer {kind:1|2;silent?:true;dealer?:SavedDealer}
export interface MissionResume extends ResumePlayer {kind:'mission'}
type MobileResume=OddJobResume|MissionResume;
// Android slots 0–7 are manual. The browser numbers those 1–8, leaving 9 for pause checkpoints.
const RESUME_KEY=checkpointKey(9),AUTOSAVE_KEY=KEY+'.autosave';
const manualSlot=(slot:number)=>Number.isInteger(slot)&&slot>=1&&slot<=CHECKPOINT_SLOT_COUNT;
function validMobileResume(q:MobileResume|undefined){
 return (q?.kind===1||q?.kind===2||q?.kind==='mission')&&typeof q.script==='string'&&/^[A-Z0-9_]{1,16}$/.test(q.script)&&
  finite(q.health,10000)&&q.health>0&&Number.isInteger(q.wanted)&&finite(q.wanted,6)&&
  int32(q.chaos)&&q.chaos>=0&&typeof q.multiplier==='number'&&Number.isFinite(Math.fround(q.multiplier))&&
  Number.isInteger(q.hoursDidntEat)&&finite(q.hoursDidntEat,255)&&
  (q.kind==='mission'||q.silent===undefined||q.silent===true)&&
  (q.kind==='mission'||q.dealer===undefined||(q.dealer?.script===q.script&&['BLACKJ','WOF','ROULETE'].includes(q.script)&&
   typeof q.dealer.key==='string'&&q.dealer.key.length<=512&&Number.isInteger(q.dealer.limit)&&finite(q.dealer.limit,1000000)));
}
// Check the entire record before applying cash or equipment. The archive
// validator runs later, once MAIN has loaded and the pools are available.
function resumeChecksum(text:string){
 let sum=2166136261;
 for(let i=0;i<text.length;i++)sum=Math.imul(sum^text.charCodeAt(i),16777619);
 return sum>>>0;
}
function readResume(raw:string|null|undefined,mission=false){
 const data=readSave(raw),location=data?.savedLocation;
 if(!raw||!data||!Number.isInteger(data.checksum))return;
 const end=raw.lastIndexOf(',"checksum":');
 if(end<0||raw.slice(end)!==`,"checksum":${data.checksum}}`||resumeChecksum(raw.slice(0,end))!==data.checksum)return;
 const saved=mission?data.auto:data.quick;
 if((mission?data.quick:data.auto)!==undefined||!validMobileResume(saved)||(saved.kind==='mission')!==mission||data.reset||!validMoney(data.money)||
  !validCheckpointLocation(location)||location.intro)return;
 // Activity records from before file ordering have no date and sort first.
 if((mission||data.savedAt!==undefined)&&(!Number.isSafeInteger(data.savedAt)||data.savedAt<0))return;
 // The runtime validates the complete script and object tables against its archive on restore.
 const story=location.campaign;
 if(story?.passed!==undefined&&(typeof story.passed!=='string'||story.passed.length>32))return;
 if(story?.version===1&&typeof story.archive==='string'&&typeof story.globals==='string'&&story.globals.length&&
  Array.isArray(story.threads)&&story.threads.length&&story.threads.length<=96&&Array.isArray(story.ints)&&Array.isArray(story.floats))return data;
}
function latestResume(quick:string|null|undefined,auto:string|null|undefined){
 const activity=readResume(quick),mission=readResume(auto,true);
 // MainMenuScreen::HasCPSave at 0x710a78 chooses autosave 8 on equal dates.
 if(!mission||activity&&(activity.savedAt??0)>mission.savedAt)return activity;
 return mission;
}
/** The player's progress the game keeps between sessions, in a bounded, versioned local save: money, weapons and
 * their practice, vehicle/body/training stats, city unlocks, collected pickups, sprayed tags, stunt jumps, explored map squares, the cars in
 * the safehouse garages and the last save point. Saves from before the Activities were removed keep loading; their fields are ignored. */
export class Progression {
/** Raw integer stat 160: native counter awards update the saved value read by weak/std/pro ride sets. */
 drivingSkill=0;
 /** Raw integer cycling skill 230, shared with the script and native cycling awards. */
 cyclingSkill=0;
 /** Raw motorbike skill 229 also supplies CPed::GetBikeRidingSkill. */
 bikeSkill=0;
 private flyingSkill=0;
 private flightSchool?:FlightSchoolProgress;
 private flightSchoolBinding?:{base:number;view:DataView};
 private flightSchoolStory?:FlightSchoolStoryProgress|null;
 private readFlightSchoolStory?:()=>FlightSchoolStoryProgress|undefined;
 private cityUnlocked?:number;
 private maxArmour?:number;
 private paramedicCompleted=false;
 private livesSaved?:number;
 private highestParamedicLevel?:number;
 private firefighterCompleted=false;
 private firesExtinguished?:number;
 private highestFirefighterLevel?:number;
 private vigilanteCompleted=false;
 private vigilanteKills=0;
 private highestVigilanteLevel=0;
 private rewards?:MissionRewards;
 private gym?:GymCheckpoint;
 private sideJobs?:SideJobCheckpoint;
 private scriptBinding?:{game:ScmRuntime['game'];globals:DataView};
 private readonly vehicleStats:Record<number,number>={};
 private travelStats?:ScmStats;
 private photographsTaken?:number;
 private visits={arrests:0,days:0,hospital:0,safehouse:0};
 private killStats={people:0,pending:0,career:0};
 private killsByPedType=new Int32Array(32);
 private cheatHistory?:Pick<NativeCheats,'timesCheated'|'hasCheated'>;
 private radioListenTimes?:number[];
 /** CStats::Save/Load (PC 0x5D3B40/0x5D3BF0) store fat/stamina/muscle/raw max health (21–24) as floats and lungs (225) as int.
  * This browser-save subset keeps their current values; native training counters are not serialized. */
 readonly trainingStats={stamina:100,lungCapacity:0,fat:0,muscle:0,maxHealth:569};
 /** Body fields belong to a loaded save, or to MAIN after its initial defaults have run. */
 private bodyStatsOwned=new Set<'fat'|'muscle'|'maxHealth'>();
 /** CTagManager::Save: sprayed tags' alphas by tag key. */
 tags:[string,number][]=[];
 /** Collected one-time pickups and collectables (CPickups states), by ScmPickup id. */
 readonly pickups=new Set<string>();
 /** Property positions and what the player paid, independent of session-specific pickup handles. */
 readonly ownedProperties=new Map<string,number>();
 /** Uncollected revenue at each pickup's native position. Cash and revenue are saved together on payout. */
 readonly assetRevenue=new Map<string,number>();
 /** Time played since each asset's last scheduled update, relative to the current session. */
 readonly assetRevenueElapsed=new Map<string,number>();
 readAssetRevenueElapsed?:()=>ReadonlyMap<string,number>;
 private scriptAssetRevenue?:ScriptAssetRevenue[];
 private scriptRevenueSource?:ScmPickups;
 private restoredScriptAssetRevenue=false;
 /** Story offers earned so far, with the progress value used by their follow-up script when present. */
 readonly propertyOffers=new Map<string,number>();
 /** CTheZones' explored map squares, saved as the original saves them. */
 readonly zones=new NativeZonesVisited();
 /** CStuntJumpManager found/completed jumps, by ScmStuntJump id. */
 stuntJumpsFound=new Set<string>();stuntJumpsDone=new Set<string>();
 /** CGarages::aCarsInSafeHouse, which CGarages::Save writes: the cars each safehouse garage keeps behind its door. */
 storedCars:(StoredCar|null)[][]=Array.from({length:HIDEOUT_SLOT_COUNT},()=>Array<StoredCar|null>(STORED_CARS_PER_GARAGE).fill(null));
 /** Where the last save point put the player (native x/y, browser height), the clock it saved and, inside, the
  * interior (CGame::currArea) and the doors taken into it (CEntryExitManager's stack, as pool indices). */
 savedLocation?:SavedLocation;private saveTime=0;
 /** The permanent map flags from the last completed checkpoint save. */
 savedMapVisibility?:SavedMapVisibility;
 savedBuildingSwaps?:SavedBuildingSwaps;
 /** Whether stored progress was loaded (cash, weapons, stats or a save point), which New Game would throw away. */
 hadSave=false;
 /** The save's revision this tab last read or wrote; a write bumps it. */
 private revision=0;
 /** The record this session opened or last wrote. Undefined means it could not read the store at launch. */
 private lastStored?:string|null;
 private lastSavedState?:string;
 private activeSlot:number;
 private lastResume?:string|null;
 private lastAutosave?:string|null;
 readonly resumed?:MobileResume;
 /** Autosave is selectable only from the Load Game list. Keep its bytes for stale confirmations. */
 get missionAutosave(){
  try{
   const record=this.storage?.getItem(AUTOSAVE_KEY),data=readResume(record,true);
   if(record&&data)return {record,passed:data.savedLocation.campaign.passed as string|undefined};
  }catch{/* Other saves stay available. */}
 }
 get hasQuickResume(){
  try{return !!readResume(this.storage?.getItem(RESUME_KEY));}catch{return false;}
 }
 /** The saved game changed elsewhere, so this tab stopped overwriting it. */
 conflict=false;
 private preserveCheckpoint=false;
 get replacesCheckpoint(){return !!this.savedLocation||this.preserveCheckpoint;}
 get canAutosave(){return !this.manualSavesOnly;}
 /** A fresh game skips loading the old record. Campaign slots change only on a confirmed save. */
 constructor(private inventory:WeaponInventory,private sim:Simulation,private storage?:Pick<Storage,'getItem'|'setItem'>,fresh=false,private manualSavesOnly=false,source:number|'resume'|'autosave'=1){
  this.activeSlot=typeof source==='number'?source:1;
  try{
   if(!manualSlot(this.activeSlot))return;
   this.lastStored=storage?.getItem(checkpointKey(this.activeSlot));
   const manual=readSave(this.lastStored);this.revision=saveRevision(manual?.revision);
   if(manualSavesOnly){
    try{this.lastResume=storage?.getItem(RESUME_KEY);}catch{/* Manual slots are independent. */}
    try{this.lastAutosave=storage?.getItem(AUTOSAVE_KEY);}catch{/* Other slots are independent. */}
   }
   const data=source==='resume'?latestResume(this.lastResume,this.lastAutosave):source==='autosave'?readResume(this.lastAutosave,true):manual;
   if(typeof source==='string'&&!fresh)this.resumed=data?.auto??data?.quick;
   this.preserveCheckpoint=fresh&&manualSavesOnly&&data?.reset!==true&&validCheckpointLocation(data?.savedLocation);
   if(!data||fresh||data.reset===true)return;
   this.hadSave=true;
   // Android CPlayerInfo::Save/Load stores the signed balance and its
   // rolling display independently (+0 and +0xc). Older slots have only cash.
   if(validMoney(data.money)){
    sim.money=data.money;
    sim.displayMoney=validMoney(data.displayMoney)?data.displayMoney:data.money;
   }
   // Stat 160 is int32. Older browser distance awards stored fractions in the natural 0–1000 range.
   const driving=data.drivingSkill;
   if(typeof driving==='number'&&Number.isFinite(driving)&&driving>=-2147483648&&driving<=2147483647&&(Number.isInteger(driving)||driving>=0&&driving<=1000))this.drivingSkill=Math.trunc(driving);
   const bike=data.bikeSkill;
   if(Number.isInteger(bike)&&bike>=-2147483648&&bike<=2147483647)this.bikeSkill=bike;
   const cycling=data.cyclingSkill;
   if(Number.isInteger(cycling)&&cycling>=-2147483648&&cycling<=2147483647)this.cyclingSkill=cycling;
   const flying=data.flyingSkill;
   if(Number.isInteger(flying)&&flying>=-2147483648&&flying<=2147483647)this.flyingSkill=flying;
   this.flightSchool=parseFlightSchoolProgress(data.flightSchool);
   if(Object.hasOwn(data,'flightSchoolStory'))this.flightSchoolStory=parseFlightSchoolStory(data.flightSchoolStory)??null;
   if(Number.isInteger(data.cityUnlocked)&&data.cityUnlocked>=-2147483648&&data.cityUnlocked<=2147483647)this.cityUnlocked=data.cityUnlocked;
   if(Number.isInteger(data.maxArmour)&&finite(data.maxArmour,255))this.maxArmour=data.maxArmour;
   this.rewards=readMissionRewards(data.rewards);
   this.gym=readGymCheckpoint(data.gym);
   this.sideJobs=readSideJobCheckpoint(data.sideJobs,this.rewards);
   this.paramedicCompleted=data.paramedicCompleted===true;
   if(int32(data.livesSaved)&&data.livesSaved>=0)this.livesSaved=data.livesSaved;
   if(int32(data.highestParamedicLevel)&&data.highestParamedicLevel>=0&&data.highestParamedicLevel<=12)this.highestParamedicLevel=data.highestParamedicLevel;
   // In older compact slots only FIRETRU could grant fireproofing.
   this.firefighterCompleted=data.firefighterCompleted===true||(data.firefighterCompleted===undefined&&this.rewards?.fireProof===true);
   if(int32(data.firesExtinguished)&&data.firesExtinguished>=0)this.firesExtinguished=data.firesExtinguished;
   if(int32(data.highestFirefighterLevel)&&data.highestFirefighterLevel>=0&&data.highestFirefighterLevel<=12)this.highestFirefighterLevel=data.highestFirefighterLevel;
   else if(this.firefighterCompleted&&data.highestFirefighterLevel===undefined)this.highestFirefighterLevel=12;
   this.vigilanteCompleted=data.vigilanteCompleted===true;
   if(Number.isInteger(data.vigilanteKills)&&finite(data.vigilanteKills,0x7fffffff))this.vigilanteKills=data.vigilanteKills;
   if(Number.isInteger(data.highestVigilanteLevel)&&finite(data.highestVigilanteLevel,0x7fffffff))this.highestVigilanteLevel=data.highestVigilanteLevel;
   if(int32(data.photographsTaken)&&data.photographsTaken>=0)this.photographsTaken=data.photographsTaken;
   for(const [key] of VISIT_STATS){
    const value=data.visits?.[key];
    if(int32(value)&&value>=0)this.visits[key]=value;
   }
   if(data.vehicleStats&&typeof data.vehicleStats==='object'&&!Array.isArray(data.vehicleStats)){
    for(const id of [...VEHICLE_STATS,...TRAVEL_STATS]){
     const value=data.vehicleStats[id];
     if(typeof value!=='number'||value<0||!Number.isFinite(Math.fround(value)))continue;
     const integer=!ScmStats.isFloat(id);
     if(integer&&!int32(value))continue;
     this.vehicleStats[id]=integer?value:Math.fround(value);
    }
   }
   const kills=data.killStats;
   for(const [key] of KILL_STATS)if(int32(kills?.[key]))this.killStats[key]=kills[key];
   const byType=kills?.byType;
   if(Array.isArray(byType)&&byType.length===this.killsByPedType.length&&byType.every(int32))this.killsByPedType.set(byType);
   // CStats::Load (Android 0x56d95c) reads fourteen 32-bit station timers.
   const history=data.cheatHistory;
   if(int32(history?.timesCheated)&&history.timesCheated>=0&&typeof history.hasCheated==='boolean')
    this.cheatHistory={timesCheated:history.timesCheated,hasCheated:history.hasCheated};
   const radio=data.radioListenTimes;
   if(Array.isArray(radio)&&radio.length===14&&radio.every((ms:unknown)=>int32(ms)&&ms>=0))this.radioListenTimes=radio;
   const training=data.trainingStats,lung=training?.lungCapacity;
   for(const field of ['stamina','fat','muscle','maxHealth'] as const){const value=training?.[field];if(typeof value==='number'&&Number.isFinite(value)&&Number.isFinite(Math.fround(value))){this.trainingStats[field]=Math.fround(value);if(field!=='stamina')this.bodyStatsOwned.add(field);}}
   if(Number.isInteger(lung)&&lung>=-2147483648&&lung<=2147483647)this.trainingStats.lungCapacity=lung;
   // The clip is checked against the magazines once WEAPON.DAT has loaded (the inventory holds the rows until then).
   if(Array.isArray(data.ammo))inventory.restoreAmmo(data.ammo.filter((row:unknown):row is [number,number,number]=>Array.isArray(row)&&row.length===3&&WEAPONS.some(w=>w.id===row[0])&&finite(row[1],1000)&&finite(row[2],100000)&&Number.isInteger(row[1])&&Number.isInteger(row[2])));
   // The weapons held; older saves without slot ownership retain the new game's unarmed default.
   if(Array.isArray(data.owned)){inventory.owned.clear();inventory.owned.add(0);for(const id of data.owned)if(WEAPONS.some(w=>w.id===id))inventory.owned.add(id);}
   if(Array.isArray(data.practice))for(const row of data.practice)if(Array.isArray(row)&&WEAPONS.some(w=>w.id===row[0])&&finite(row[1],1000))inventory.practice.set(skillStatWeapon(row[0]),row[1]);
   if(Number.isInteger(data.fightingStyle)&&data.fightingStyle>=4&&data.fightingStyle<=16)inventory.fightingStyle=data.fightingStyle;
   const moves=data.allowedAttackMoves;
   if(Number.isInteger(moves)&&moves>=0&&moves<=15){
    // Old browser saves stored the latest script command in this field. Their new-game mask was already 15.
    inventory.allowedAttackMoves=data.meleeMoveMask===true||moves>6?moves:applyScriptMeleeMove(0,moves);
   }
   if(Array.isArray(data.pickups))for(const id of data.pickups.slice(0,2000))if(typeof id==='string'&&id.length<=64)this.pickups.add(id);
   loadPropertyRows(data.ownedProperties,this.ownedProperties,999999999);
   loadPropertyRows(data.propertyOffers,this.propertyOffers,32);
   loadAssetRevenue(data.assetRevenue,this.assetRevenue,this.assetRevenueElapsed);
   this.scriptAssetRevenue=readScriptAssetRevenue(data.scriptAssetRevenue);
   this.zones.load(data.zonesVisited);
   if(Array.isArray(data.tags))this.tags=data.tags.slice(0,200).filter((t:unknown)=>Array.isArray(t)&&typeof t[0]==='string'&&t[0].length<=64&&finite(t[1],255)&&Number.isInteger(t[1]));
   const saved=data.savedLocation;
   if(validCheckpointLocation(saved)){
    const intro=readIntroCheckpoint(saved.intro);
    // Validate the archive-dependent payload in restoreCampaign before changing the scheduler.
    const campaign=!intro&&saved.campaign?.version===1?saved.campaign:undefined;
    this.savedLocation={x:saved.x,y:saved.y,z:saved.z,heading:saved.heading,timeMinutes:saved.timeMinutes,weekDay:typeof saved.weekDay==='number'&&Number.isInteger(saved.weekDay)&&saved.weekDay>=1&&saved.weekDay<=7?saved.weekDay:undefined,
    ...(saved.oddJobPending===true?{oddJobPending:true,oddJobMode:saved.oddJobMode===1?1:undefined}:{}),
    calendar:readSavedCalendar(saved.calendar),armour:finite(saved.armour,255)?saved.armour:undefined,weather:readSavedWeather(saved.weather),extraColour:readSavedExtraColour(saved.extraColour),intro,campaign,garages:readGarageCheckpoint(saved.garages),shopping:readShoppingCheckpoint(saved.shopping),
    storyUnavailable:!intro&&!campaign&&(saved.storyUnavailable===true||saved.intro!=null||saved.campaign!=null)?true:undefined,
    ...(typeof saved.area==='number'&&Number.isInteger(saved.area)&&saved.area>0&&saved.area<=18?{area:saved.area,
     enexStack:Array.isArray(saved.enexStack)?saved.enexStack.slice(0,8).filter(validEnexIndex):[],
     enexLinks:Array.isArray(saved.enexLinks)?saved.enexLinks.slice(0,8).filter((pair:unknown)=>Array.isArray(pair)&&pair.length===2&&pair.every(validEnexIndex)):undefined}:{})};
   }
   // The opening starts unarmed. Only a valid checkpoint restores the active slot.
   if(this.savedLocation&&Number.isInteger(data.selected))inventory.select(data.selected);
   this.savedMapVisibility=readSavedMapVisibility(data.mapVisibility);
   this.savedBuildingSwaps=readSavedBuildingSwaps(data.buildingSwaps);
   for(const [key,set] of [['stuntJumpsFound',this.stuntJumpsFound],['stuntJumpsDone',this.stuntJumpsDone]] as const)if(Array.isArray(data[key]))for(const id of data[key].slice(0,256))if(typeof id==='string'&&id.length<=64&&/^jump:\d+$/.test(id))set.add(id);
   if(Array.isArray(data.storedCars))this.storedCars.forEach((slot,i)=>{const row=data.storedCars[i];if(Array.isArray(row))for(let k=0;k<STORED_CARS_PER_GARAGE;k++)slot[k]=readStoredCar(row[k])??null;});
  }catch{/* Disabled storage or invalid saves leave the playable defaults intact. */}
 }
 /** Share one value with SET/INCREMENT_STAT, natural training, breath/sprint capacity and body movement.
  * Binding itself neither awards a gain nor refills the player. */
 bindTrainingStats(stats:ScmStats,options:{deferBody?:boolean}={}){
  stats.bind(22,{get:()=>this.trainingStats.stamina,set:value=>{this.trainingStats.stamina=value;}});
  stats.bind(225,{get:()=>this.trainingStats.lungCapacity,set:value=>{this.trainingStats.lungCapacity=value;}});
  if(!options.deferBody)this.bindBodyStats(stats);
 }
 /** MAIN writes stat 160 = 0 at file offset 56079. Replay that setup before restoring saved driving ownership. */
 bindDrivingStats(stats:ScmStats){
  stats.bind(160,{get:()=>this.drivingSkill,set:value=>{this.drivingSkill=value;}});
 }
 /** Restore saved cycling skill after MAIN setup, before ordinary riding starts. */
 bindCyclingStats(stats:ScmStats){
  stats.bind(230,{get:()=>this.cyclingSkill,set:value=>{this.cyclingSkill=value;}});
 }
 /** Keep saved motorbike skill authoritative after MAIN setup. */
 bindBikeStats(stats:ScmStats){
  stats.bind(229,{get:()=>this.bikeSkill,set:value=>{this.bikeSkill=value;}});
 }
 /** Restore permanent rewards, workout history and emergency mission records after MAIN initializes. */
 bindScriptProgress({game,scriptSpace:space}:ScmRuntime){
  const globals=new DataView(space.buffer,space.byteOffset,space.byteLength);
  this.scriptBinding={game,globals};
  if(this.gym)restoreGymCheckpoint(globals,this.gym);
  if(this.hadSave)restoreSideJobCheckpoint(globals,game.stats,this.sideJobs,this.inventory.fightingStyle);
  if(this.rewards){
   const {doesNotGetTired,fireProof,fastReload,taxiBoost,pimp}=this.rewards;
   Object.assign(game.playerInfo,{doesNotGetTired,fireProof,fastReload});
   game.cheats.set(CHEAT_ALL_TAXIS_NITRO,taxiBoost);
   game.cheats.set(CHEAT_PROSTITUTES_PAY_YOU,pimp);
  }
  if(this.maxArmour!==undefined)game.playerInfo.maxArmour=this.maxArmour;
  // Keep these stats in the script arrays so a full campaign restore can still
  // replace them, including checkpoints made before background saves kept them.
  // AMBULAN sets 1 at the award, then 2 as its cleanup starts the temporary BACKON HUD task.
  if(this.paramedicCompleted)globals.setInt32(PARAMEDIC_COMPLETED,2,true);
  if(this.livesSaved!==undefined)game.stats.set(STAT_LIVES_SAVED_ON_AMBULANCE_MISSION,this.livesSaved);
  if(this.highestParamedicLevel!==undefined)game.stats.set(STAT_HIGHEST_PARAMEDIC_MISSION_LEVEL,this.highestParamedicLevel);
  // FIRETRU also uses 1 for its one-time award, then 2 after BACKON is started.
  if(this.firefighterCompleted)globals.setInt32(FIREFIGHTER_COMPLETED,2,true);
  if(this.firesExtinguished!==undefined)game.stats.set(STAT_FIRES_EXTINGUISHED,this.firesExtinguished);
  if(this.highestFirefighterLevel!==undefined)game.stats.set(STAT_HIGHEST_FIREFIGHTER_MISSION_LEVEL,this.highestFirefighterLevel);
  if(this.vigilanteCompleted)globals.setInt32(VIGILANTE_COMPLETED,1,true);
  game.stats.bind(STAT_CRIMINALS_KILLED_ON_VIGILANTE_MISSION,{get:()=>this.vigilanteKills,set:value=>{this.vigilanteKills=value;}});
  game.stats.bind(STAT_HIGHEST_VIGILANTE_MISSION_LEVEL,{get:()=>this.highestVigilanteLevel,set:value=>{this.highestVigilanteLevel=value;}});
 }
 /** Android saves stat 137 separately from m_bHasPlayerCheated.
  * ResetCheats clears the flag while preserving the lifetime count. */
 bindCheatHistory(stats:ScmStats,cheats:NativeCheats){
  if(this.cheatHistory){
   cheats.timesCheated=this.cheatHistory.timesCheated;
   cheats.hasCheated=this.cheatHistory.hasCheated;
  }
  this.cheatHistory=cheats;
  stats.bind(137,{get:()=>cheats.timesCheated,set:v=>{cheats.timesCheated=v;}});
 }
 /** CStats::Save persists recovery history alongside kill totals and counts by pedestrian type. */
 bindHistoryStats(stats:ScmStats){
  // A full campaign can already have a count. Snapshot collectibles (231)
  // survive separately and cannot tell us how many photos CJ has taken.
  this.photographsTaken??=stats.get(STAT_PHOTOGRAPHS_TAKEN);
  stats.bind(STAT_PHOTOGRAPHS_TAKEN,{get:()=>this.photographsTaken??0,set:value=>{this.photographsTaken=value;}});
  // Keep travel in the native arrays. A full campaign restores them after
  // this binding, and an older slot may have no compact copy of these stats.
  for(const id of TRAVEL_STATS){
   const value=this.travelStats?this.travelStats.storedValue(id):this.vehicleStats[id];
   if(value!==undefined)stats.set(id,value);
  }
  this.travelStats=stats;
  // GET_WHEELIE_STATS consumes the last run. Only the permanent records
  // in CStats survive a save, so loading cannot announce the stunt again.
  for(const id of VEHICLE_STATS){
   if(this.vehicleStats[id]===undefined&&stats.get(id)>0)this.vehicleStats[id]=stats.get(id);
   stats.bind(id,{get:()=>this.vehicleStats[id]??0,set:value=>{this.vehicleStats[id]=value;}});
  }
  // The ID sets already prevent repeat payouts, including on older saves.
  stats.set(144,this.stuntJumpsFound.size);
  stats.set(145,this.stuntJumpsDone.size);
  for(const [key,id] of VISIT_STATS)stats.bind(id,{get:()=>this.visits[key],set:value=>{this.visits[key]=value;}});
  for(const [key,id] of KILL_STATS)stats.bind(id,{get:()=>this.killStats[key],set:value=>{this.killStats[key]=value;}});
  stats.pedsKilledOfThisType.set(this.killsByPedType);
  this.killsByPedType=stats.pedsKilledOfThisType;
 }
 /** Audio may load after the first save. Restore the counters before the first station starts. */
 bindRadioStats(times:number[]){
  if(this.radioListenTimes)for(let i=0;i<times.length;i++)times[i]=this.radioListenTimes[i];
  this.radioListenTimes=times;
 }
 /** Restore just the asset pickups present in the saved game, rebinding globals to the new pool handles. */
 bindScriptAssetRevenue(runtime:ScmRuntime){
  const pickups=this.scriptRevenueSource=runtime.game.pickups,saved=this.scriptAssetRevenue;
  if(!saved)return false;
  const sites=runtime.assetRevenueGlobals();
  if(!sites?.size)return false;
  const pending=new Map<string,ScriptAssetRevenue>();
  for(const row of saved){
   const [x,y,z]=row,key=assetRevenueKey([x,y,z]);
   if(sites.get(key)==null)return false;
   pending.set(key,row);
  }
  const space=runtime.scriptSpace,globals=new DataView(space.buffer,space.byteOffset,space.byteLength);
  const restoreSite=(offset:number,handle:number)=>{
   globals.setInt32(offset,handle,true);
   // TRUCK creates the Flint pickup (MAIN 2770845) only after the eighth
   // delivery awards progress at 2784857. Legacy slots kept the site but
   // lost the route counter. Preserve later deliveries and recorded earnings.
   if(offset===7732){
    globals.setInt32(5968,1,true);
    globals.setInt32(32636,Math.max(8,globals.getInt32(32636,true)),true);
   }
   // BCOUR +15606, +15960 and +15252 set these one-time award bits just
   // before creating the revenue pickup. Older slots kept only the pickup.
   if(offset===7984)globals.setInt32(7968,1,true);
   if(offset===7992)globals.setInt32(7976,1,true);
   if(offset===8000)globals.setInt32(7972,1,true);
  };
  for(const pickup of pickups.protectionPickups()){
   const {x,y,z}=pickup.position,key=assetRevenueKey([x,y,z]),offset=sites.get(key);
   if(offset==null)continue;
   const restored=pending.get(key);
   if(restored){
    pickups.restoreProtectionTerms(pickup,restored[3],restored[4]);
    restoreSite(offset,pickup.handle);
    pending.delete(key);
   }else{
    if(globals.getInt32(offset,true)===pickup.handle)globals.setInt32(offset,-1,true);
    pickups.remove(pickup.handle);
   }
  }
  for(const [key,[x,y,z,limit,rate]] of pending){
   const handle=pickups.createProtectionPickup({x,y,z},limit,rate);
   restoreSite(sites.get(key)!,handle);
  }
  return this.restoredScriptAssetRevenue=true;
 }
 private savedScriptAssetRevenue(){
  if(!this.scriptRevenueSource)return this.scriptAssetRevenue;
  const assets=new Map<string,ScriptAssetRevenue>();
  for(const pickup of this.scriptRevenueSource.protectionPickups()){
   const {x,y,z}=pickup.position;
   assets.set(assetRevenueKey([x,y,z]),[x,y,z,pickup.price??0,pickup.moneyPerDay??0]);
  }
  return [...assets.values()];
 }
 private savedAssetRevenue(){
  const elapsed=this.readAssetRevenueElapsed?.()??this.assetRevenueElapsed;
  if(!this.assetRevenue.size&&!elapsed.size)return undefined;
  const rows:[site:string,balance:number,elapsed?:number][]=[];
  for(const [key,balance] of this.assetRevenue){
   const time=elapsed.get(key);
   rows.push(time?[key,balance,time]:[key,balance]);
  }
  for(const [key,time] of elapsed)if(!this.assetRevenue.has(key))rows.push([key,0,time]);
  return rows;
 }
 /** INITIAL sets the lesson defaults before the saved grades and selectors are restored. DESERT5 owns subsequent writes. */
 bindFlightSchool(runtime:ScmRuntime,layout?:FlightSchoolLayout){
  runtime.game.stats.bind(STAT_FLYING_SKILL,{get:()=>this.flyingSkill,set:value=>{this.flyingSkill=value;}});
  if(!layout)return;
  const {scriptSpace:space}=runtime,{scoreBase:base,graduation}=layout;
  const view=new DataView(space.buffer,space.byteOffset,space.byteLength);
  this.flightSchoolBinding={base,view};
  if(this.flightSchool)writeFlightSchoolProgress(view,base,this.flightSchool);
  if(graduation){
   // Saves from the first browser implementation kept the grades but dropped the story unlock.
   const legacyGraduate=this.flightSchoolStory===undefined&&this.flightSchool?.bestScores.every(score=>score>=70);
   const saved=this.flightSchoolStory??(legacyGraduate?{stage:graduation.firstStage,hasStoryMarker:true}:undefined);
   this.readFlightSchoolStory=bindFlightSchoolStory(runtime,view,graduation,saved,!this.restoredScriptAssetRevenue);
  }
 }
 private savedFlightSchool(){
  const binding=this.flightSchoolBinding;
  const school=binding?readFlightSchoolProgress(binding.view,binding.base):this.flightSchool;
  if(school&&(school.introduced||school.unlocked>1||school.licenceNoticeShown||school.bestScores.some(score=>score>0)))return school;
 }
 /** Restore city unlocks after MAIN's defaults when continuing from an actual save point. */
 bindCityUnlocked(stats:ScmStats){
  if(!this.savedLocation||this.cityUnlocked===undefined)this.cityUnlocked=stats.get(STAT_CITY_UNLOCKED);
  stats.bind(STAT_CITY_UNLOCKED,{get:()=>this.cityUnlocked!,set:value=>{this.cityUnlocked=value;}});
 }
 /** MAIN gives a fresh CJ fat 200 and muscle 50 after CStats::Init zeroes them (raw health stat starts at 569).
  * Apply saved fields after that setup, or adopt its current values when those fields were absent. */
 bindBodyStats(stats:ScmStats){
  for(const [field,id] of [['fat',21],['muscle',23],['maxHealth',24]] as const){
   if(!this.bodyStatsOwned.has(field)){this.trainingStats[field]=stats.get(id);this.bodyStatsOwned.add(field);}
   stats.bind(id,{get:()=>this.trainingStats[field],set:value=>{this.trainingStats[field]=value;}});
  }
 }
 private savedTrainingStats(){const {stamina,lungCapacity,fat,muscle,maxHealth}=this.trainingStats;return {stamina,lungCapacity,...(this.bodyStatsOwned.has('fat')?{fat}:{}),...(this.bodyStatsOwned.has('muscle')?{muscle}:{}),...(this.bodyStatsOwned.has('maxHealth')?{maxHealth}:{})};}
 weaponReactions?:readonly number[];
 private lastWeaponSkill=0;
 private weaponCounter=0;
 /** CStats::UpdateStatsWhenWeaponHit, Android 0x4bf904. Counters start at zero,
  * so a first pistol hit already belongs to the current training run. */
 hit(id:number){
  if(!Number.isInteger(id)||id<22||id>32)return;
  const key=skillStatWeapon(id),stat=key+47,current=this.inventory.practice.get(key)??0;
  if(current>=1000)return;
  const {increment,interval}=weaponTraining(stat,this.weaponReactions);
  this.inventory.practice.set(key,Math.min(1000,Math.fround(Math.fround(current)+increment)));
  if(this.lastWeaponSkill!==stat-69){
   this.lastWeaponSkill=stat-69;
   this.weaponCounter=0;
  }else if(this.weaponCounter<=interval)this.weaponCounter++;
  else{
   const value=Math.fround(this.weaponCounter*increment);
   this.weaponCounter=0;
   return {stat,value};
  }
 }
 /** Periodic save. Driving skill belongs to the native action/reaction counter, not distance traveled.
  * Legacy ride arguments remain accepted while old callers migrate to the counter. */
 tick(dt:number,_driving?:boolean,_arrested?:boolean){
  if(!this.canAutosave)return;
  this.saveTime+=dt;if(this.saveTime>=5){this.saveTime=0;this.autosave();}
 }
 snapshot(){return {practice:this.inventory.practice.get(skillStatWeapon(this.inventory.selected))??0,skill:this.inventory.snapshot().skill,drivingSkill:this.drivingSkill,tags:this.tags};}
 /** Told once when the periodic save starts failing (storage full, blocked, or the save too long), and again only
  * after one has succeeded since. */
 onSaveFailed?:(reason:'storage'|'conflict')=>void;
 private saveFailing=false;
 private autosave(){
  if(!this.storage)return;
  const ok=this.save();if(!ok&&!this.saveFailing)this.onSaveFailed?.(this.conflict?'conflict':'storage');this.saveFailing=!ok;
 }
 checkpointSlots():CheckpointSlot[]|undefined{
  if(!this.storage)return;
  const storage=this.storage;
  try{
   return Array.from({length:CHECKPOINT_SLOT_COUNT},(_,i)=>{
    const number=i+1,record=storage.getItem(checkpointKey(number)),data=readSave(record);
    const occupied=data?.reset!==true&&validCheckpointLocation(data?.savedLocation);
    const intro=occupied?readIntroCheckpoint(data.savedLocation.intro):undefined;
    const mission=intro?checkpointMissionTitle(intro):occupied&&data.savedLocation.campaign?.version===1?'Campaign':undefined;
    return {number,record,occupied,mission};
   });
  }catch{return undefined;}
 }
 private serialize(checkpoint?:CheckpointData,mobile?:MobileResume){
   const mapVisibility=checkpoint?.mapVisibility??this.savedMapVisibility;
   const buildingSwaps=checkpoint?checkpoint.buildingSwaps:this.savedBuildingSwaps;
   const script=this.scriptBinding;
   const vehicleStats={...this.vehicleStats};
   if(this.travelStats)for(const id of TRAVEL_STATS){
    const value=this.travelStats.storedValue(id);
    if(value)vehicleStats[id]=value;else delete vehicleStats[id];
   }
   // Open hideouts have empty slots while their cars stand in the world. A periodic or
   // page-hide save needs the same snapshot as a save disc, without committing its removals.
   const garages=script?.game.garages;
   const storedCars=checkpoint?.storedCars??(garages?.storedCars===this.storedCars
    ?garages.prepareHideoutSave().storedCars:this.storedCars);
   // Only a confirmed checkpoint commits pending kills. Save the projected totals before changing them in play.
   // Prepare the post-save counters without recording a visit on a refused or failed write.
   const visits=checkpoint&&!mobile?{...this.visits,safehouse:this.visits.safehouse+1,days:this.visits.days+(checkpoint.daysPassed??0)}:this.visits;
   const kills=checkpoint&&!mobile?{...this.killStats,pending:0,career:(this.killStats.career+Math.max(0,this.killStats.pending))|0}:this.killStats;
   const byType=this.killsByPedType.some(count=>count!==0)?[...this.killsByPedType]:undefined;
   const state=JSON.stringify({
    version:1,quick:mobile?.kind==='mission'?undefined:mobile,auto:mobile?.kind==='mission'?mobile:undefined,
    savedAt:mobile?Date.now():undefined,money:this.sim.money,displayMoney:this.sim.displayMoney,selected:this.inventory.selected,fightingStyle:this.inventory.fightingStyle,allowedAttackMoves:this.inventory.allowedAttackMoves,meleeMoveMask:true,
    ammo:this.inventory.ammoRows(),owned:[...this.inventory.owned],practice:[...this.inventory.practice],pickups:[...this.pickups],
    ownedProperties:this.ownedProperties.size?[...this.ownedProperties]:undefined,
    propertyOffers:this.propertyOffers.size?[...this.propertyOffers]:undefined,
    assetRevenue:this.savedAssetRevenue(),
    cheatHistory:this.cheatHistory&&(this.cheatHistory.hasCheated||this.cheatHistory.timesCheated)?
     {timesCheated:this.cheatHistory.timesCheated,hasCheated:this.cheatHistory.hasCheated}:undefined,
    radioListenTimes:this.radioListenTimes?.some(Boolean)?this.radioListenTimes:undefined,
    scriptAssetRevenue:this.savedScriptAssetRevenue(),
    stuntJumpsFound:[...this.stuntJumpsFound],stuntJumpsDone:[...this.stuntJumpsDone],savedLocation:checkpoint?.location??this.savedLocation,
    drivingSkill:this.drivingSkill,cyclingSkill:this.cyclingSkill,bikeSkill:this.bikeSkill,cityUnlocked:this.cityUnlocked,trainingStats:this.savedTrainingStats(),
    rewards:script?missionRewards(script.game):this.rewards,
    gym:script?captureGymCheckpoint(script.globals):this.gym,
    sideJobs:script?captureSideJobCheckpoint(script.globals,script.game.stats):this.sideJobs,
    maxArmour:script?.game.playerInfo.maxArmour??this.maxArmour,
    paramedicCompleted:(script?[1,2].includes(script.globals.getInt32(PARAMEDIC_COMPLETED,true)):this.paramedicCompleted)||undefined,
    livesSaved:(script?.game.stats.get(STAT_LIVES_SAVED_ON_AMBULANCE_MISSION)??this.livesSaved)||undefined,
    highestParamedicLevel:(script?.game.stats.get(STAT_HIGHEST_PARAMEDIC_MISSION_LEVEL)??this.highestParamedicLevel)||undefined,
    firefighterCompleted:(script?[1,2].includes(script.globals.getInt32(FIREFIGHTER_COMPLETED,true)):this.firefighterCompleted)||undefined,
    firesExtinguished:(script?.game.stats.get(STAT_FIRES_EXTINGUISHED)??this.firesExtinguished)||undefined,
    highestFirefighterLevel:(script?.game.stats.get(STAT_HIGHEST_FIREFIGHTER_MISSION_LEVEL)??this.highestFirefighterLevel)||undefined,
    vigilanteCompleted:(script?script.globals.getInt32(VIGILANTE_COMPLETED,true)===1:this.vigilanteCompleted)||undefined,
    vigilanteKills:this.vigilanteKills||undefined,highestVigilanteLevel:this.highestVigilanteLevel||undefined,
    photographsTaken:this.photographsTaken||undefined,
    vehicleStats,visits,killStats:kills.people||kills.pending||kills.career||byType?{...kills,byType}:undefined,
    flyingSkill:this.flyingSkill,flightSchool:this.savedFlightSchool(),
    flightSchoolStory:this.readFlightSchoolStory?this.readFlightSchoolStory()??null:this.flightSchoolStory,
    tags:this.tags,zonesVisited:this.zones.save(),storedCars,mapVisibility,buildingSwaps,
   });
   return {state,mapVisibility,buildingSwaps,visits,kills};
 }
 /** A background tab must not displace another tab's newer Resume
  * choice, even if it came from the other automatic slot. */
 get canSaveOnSuspend(){
  try{
   return !!this.storage&&this.lastResume!==undefined&&this.lastAutosave!==undefined&&
    this.storage.getItem(RESUME_KEY)===this.lastResume&&this.storage.getItem(AUTOSAVE_KEY)===this.lastAutosave;
  }catch{return false;}
 }
 /** Mobile saves leave the live world, manual-slot revision, pending kills and visits untouched. */
 saveQuickResume(checkpoint:CheckpointData,quick:OddJobResume){return this.saveMobile(checkpoint,quick);}
 saveMissionAutosave(checkpoint:CheckpointData,auto:MissionResume){return this.saveMobile(checkpoint,auto);}
 private saveMobile(checkpoint:CheckpointData,mobile:MobileResume){
  const mission=mobile.kind==='mission',key=mission?AUTOSAVE_KEY:RESUME_KEY;
  const previous=mission?this.lastAutosave:this.lastResume;
  if(!this.storage||previous===undefined||!validMoney(this.sim.money)||!validMobileResume(mobile)||
   !validCheckpointLocation(checkpoint.location)||!checkpoint.location.campaign)return false;
  try{
   const {state}=this.serialize(checkpoint,mobile);
   if(state.length>MAX_SAVE_LENGTH)return false;
   const body=state.slice(0,-1),record=`${body},"checksum":${resumeChecksum(body)}}`;
   if(record.length>MAX_SAVE_LENGTH||this.storage.getItem(key)!==previous)return false;
   this.storage.setItem(key,record);
   if(mission)this.lastAutosave=record;else this.lastResume=record;
   return true;
  }catch{return false;}
 }
 /** Save local progress only while the record still matches the one this session observed. */
 save(checkpoint?:CheckpointData,slot?:CheckpointSlot){
  if(!this.canAutosave&&!checkpoint)return false;
  if(!validMoney(this.sim.money)||!this.storage||(slot&&!checkpoint)||(this.conflict&&!slot))return false;
  try{
   const {state,mapVisibility,buildingSwaps,visits,kills}=this.serialize(checkpoint);
   if(!manualSlot(slot?.number??this.activeSlot))return false;
   const number=slot?.number??this.activeSlot,key=checkpointKey(number);
   const current=this.storage.getItem(key);
   if(this.lastStored===undefined&&current===null)this.lastStored=null;
   if(current!==(slot?slot.record:this.lastStored)){if(number===this.activeSlot)this.conflict=true;return false;}
   if(slot||state!==this.lastSavedState){
    const revision=nextRevision(slot?saveRevision(readSave(current)?.revision):this.revision);
    // Comparing an unchanged state takes one serialization. Only a changed state needs the revision appended.
    const text=`${state.slice(0,-1)},"revision":${revision}}`;
    if(text.length>MAX_SAVE_LENGTH)return false;
    this.storage.setItem(key,text);
    this.activeSlot=number;this.conflict=false;
    this.lastStored=text;this.lastSavedState=state;this.revision=revision;
   }
   if(checkpoint){this.preserveCheckpoint=false;this.savedLocation=checkpoint.location;this.savedMapVisibility=mapVisibility;this.savedBuildingSwaps=buildingSwaps;this.killStats=kills;this.visits=visits;}
   return true;
  }catch{return false;}
 }
 /** Delete Game must not remove a checkpoint replaced by another tab since the title loaded. */
 deleteCheckpoint(slot?:CheckpointSlot){
  const storage=this.storage;if(!storage||(slot?!slot.occupied:!this.savedLocation||this.conflict))return false;
  try{
   if(!manualSlot(slot?.number??this.activeSlot))return false;
   const number=slot?.number??this.activeSlot,key=checkpointKey(number),current=storage.getItem(key);
   if(current!==(slot?slot.record:this.lastStored)){if(number===this.activeSlot)this.conflict=true;return false;}
   const reset=JSON.stringify({version:1,revision:nextRevision(saveRevision(readSave(current)?.revision)),reset:true});
   storage.setItem(key,reset);
   if(storage.getItem(key)!==reset)return false;
   if(number===this.activeSlot){
    if(!slot)this.storage=undefined;
    this.conflict=true;
   }
   return true;
  }catch{return false;}
 }
}

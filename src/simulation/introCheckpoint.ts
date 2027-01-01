import {capturePedRelationships,restorePedRelationships,validPedRelationships} from './relationshipCheckpoint';
import {STAT_CITY_UNLOCKED,STAT_MISSION_ATTEMPTS,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../engine/ScmGameState';
import {BLIP_CONTACT_POINT,BLIP_COORD,BLIP_DISPLAY_BLIPONLY,BLIP_DISPLAY_BOTH} from '../engine/ScmRadar';
import type {ScmRuntime} from '../engine/ScmRuntime';
import {requireAsset} from '../assets/binary';
import {GENERATE_ALWAYS} from '../engine/ScmCarGenerators';
import {MAXIMUM_CHAOS} from './nativeWanted';
import {compactPathSwitches,readPathSwitches,restorePathSwitches} from './pathCheckpoint';
import {parkedSwitches,readParkedSwitches} from './parkedCarCheckpoint';
import {pendingPhoneAge,restorePhoneTimer} from './phoneCheckpoint';
import {captureTerritory,readTerritory,restoreTerritory,restoreTerritoryIncome,type TerritoryCheckpoint} from './territoryCheckpoint';

// MAIN's one-time calls and mission conditions are independent of the main pass counter.
// Only named flags can reach the runtime. Never interpret a save field as a script address.
const OG_LOC_DRIVE=10816;
// CPRACE case zero is the only course available before the countryside.
// Its selector reads script globals and its records also appear in CStats.
const LOWRIDER_POSITION=8840,LOWRIDER_TIME=8960;
const STAT_LOW_RIDER_POSITION=258,STAT_LOW_RIDER_TIME=259;
const OPENING_FLAGS={
 ryderFailed:6056,dobermanIntro:9652,dobermanTurf:9656,homeInvasionTutorial:11520,
 ogLocSkipHelp:10820,grayImportsDrive:26812,maddDoggDrive:27608,greenSabreDrive:21152,
 call19:5388,call9:5396,housePartyCall:5368,gymTour:5392,crashContact:5372,cesarContact:5376,
 // MAIN's HELP thread stores these bits in global *slots*. This table uses byte offsets.
 hospitalTutorial:119*4,stationTutorial:126*4,chatBack:125*4,
 pedalling:21*4,bikeControls:82*4,carControls:85*4,driveByTutorial:83*4,sprayTutorial:410*4,phoneSkipTutorial:1418*4,
 dobermanCall:5384,girlfriendTutorial:204,
 oystersAwarded:6064,horseshoesAwarded:6068,snapshotsAwarded:6072,tagsAwarded:6076,
 runningDogFailed:116,runningDogCall:5488,raceAttempted:7384,raceCall:5484,raceWon:1828,finaleContact:228,
 badlandsDrive:8832,catalinaContact:5424,countrysideCall:5436,
} as const;
type OpeningFlag=keyof typeof OPENING_FLAGS|'denisePending';
const flagNames=Object.keys(OPENING_FLAGS) as (keyof typeof OPENING_FLAGS)[];

export interface IntroCheckpoint {
 flags?:OpeningFlag[];
 swimmingLesson?:number;
 maximumWantedLevel?:5|6;
 ogLocDrive?:1|2;
 denise?:{rating:number;progress:number;carHelp:boolean};
 oysterDates?:[rating:number,progress:number][];
 lowriderRace?:{position:number;seconds:number};
 stage?:1|2|3|4|5|6|7|8|9|10|11|12|13|14;
 attempts?:number;
 lastPassed?:string;
 pedRelationshipVersion?:2;
 pedRelationships?:ReturnType<typeof capturePedRelationships>;
 nodeSwitches?:ReturnType<typeof readPathSwitches>;
 parked?:ReturnType<typeof parkedSwitches>;
 phoneTimerAge?:number;
 missionPassedAge?:number;
 territory?:TerritoryCheckpoint;
 streetRespect?:number;
 ryder?:1|2|3;
 smoke?:1|2|3|4;
 loc?:1|2|3|4|5;
 crash?:1|2;
 tutorial:2|3;
 passes:number;
 progress:number;
 respect:number;
}
// Each counter indexes one branch. Respect is cumulative within the branch.
// House Party setup advances the counter without REGISTER_MISSION_PASSED.
function milestone(key:string|undefined,title:string,respect=0){return {key,title,respect};}
const STORY=[
 milestone('INTRO_1','Big Smoke',3),milestone('INTRO_2','Ryder',6),
 milestone('SWEET_1','Tagging Up Turf',9),milestone('SWEET1B','Cleaning the Hood',12),
 milestone('SWEET_3','Drive-Thru',17),milestone('SWEET_2','Nines and AKs',21),
 milestone('SWEET_4','Drive-By',27),milestone('SWEET_5',"Sweet's Girl",34),
 milestone('SWEET_6','Cesar Vialpando',34),milestone('CRASH_2','Doberman',74),
 milestone('SWEET_7','Los Sepulcros',84),milestone('LA1FIN1','Reuniting the Families',99),
 milestone('LA1FIN2','The Green Sabre',99),milestone('BCRASH1','Badlands',99),
];
const RYDER=[milestone('RYDER_1','Home Invasion',3),milestone('RYDER_3','Catalyst',10),milestone('RYDER_2','Robbing Uncle Sam',15)];
const SMOKE=[
 milestone('SMOKE_1','OG Loc',5),milestone('SMOKE_2','Running Dog',8),
 milestone('SMOKE_3','Wrong Side of the Tracks',13),milestone('SMOKE_4','Just Business',23),
];
const LOC=[
 milestone('STRAP_1',"Life's a Beach",3),milestone('STRAP_2',"Madd Dogg's Rhymes",7),
 milestone('STRAP_3','Management Issues',12),milestone(undefined,'House Party (setup)',12),milestone('STRAP_4','House Party',22),
];
const CRASH=[milestone('CRASH_1','Burning Desire'),milestone('CRASH_3','Gray Imports')];
const RACE=milestone('CESAR_1','High Stakes, Low-Rider');

// Branch counters can be identical after different routes. Only accept
// REGISTER_MISSION_PASSED keys that could still be the latest pass.
function passedTitle(saved:IntroCheckpoint,key:unknown){
 if(typeof key!=='string')return;
 const stage=saved.stage??1,story=STORY[stage-1];
 if(key===story.key)return story.title;
 if(stage>=12)return; // All branches must finish before the finale.
 const loc=saved.loc===4?3:saved.loc;
 return [RYDER[(saved.ryder??0)-1],SMOKE[(saved.smoke??0)-1],LOC[(loc??0)-1],
  CRASH[(saved.crash??0)-1],saved.flags?.includes('raceWon')?RACE:undefined].find(pass=>pass?.key===key)?.title;
}

export function checkpointMissionTitle(saved:IntroCheckpoint){
 const title=passedTitle(saved,saved.lastPassed);
 if(title)return title;
 // Older checkpoints only stored counters. Keep their existing labels.
 const stage=saved.stage??1;
 if(stage>=10)return STORY[stage-1].title;
 if(saved.crash)return CRASH[saved.crash-1].title;
 if(saved.ryder)return RYDER[saved.ryder-1].title;
 if(saved.loc)return LOC[saved.loc-1].title;
 if(saved.smoke)return SMOKE[saved.smoke-1].title;
 return STORY[stage-1].title;
}

function scriptGlobals(runtime:ScmRuntime){
 const space=runtime.scriptSpace;
 return new DataView(space.buffer,space.byteOffset,space.byteLength);
}

export function hasIntroStoryProgress(runtime:ScmRuntime){
 return scriptGlobals(runtime).getInt32(448*4,true)>0;
}

export function readIntroCheckpoint(value:unknown):IntroCheckpoint|undefined{
 if(!value||typeof value!=='object')return;
 const {stage,ryder,smoke,loc,crash,attempts,lastPassed,ogLocDrive:drive,lowriderRace,denise,tutorial,passes,progress,respect,flags,swimmingLesson,streetRespect,territory}=value as Partial<IntroCheckpoint>;
 const completed=stage===undefined?1:stage;
 const turf=completed>=10?readTerritory(territory):undefined;
 if(completed>=10&&(!crash||!turf))return;
 // Stat 68 is a float outside CStats::IsStatCapped.
 if(streetRespect!==undefined&&(typeof streetRespect!=='number'||!Number.isFinite(Math.fround(streetRespect))||streetRespect<0))return;
 if(!Number.isInteger(completed)||completed<1||completed>STORY.length||(tutorial!==2&&tutorial!==3)||
    (completed>=2&&tutorial!==3)||(ryder!==undefined&&((ryder!==1&&ryder!==2&&ryder!==3)||completed<7))||
    (smoke!==undefined&&((smoke!==1&&smoke!==2&&smoke!==3&&smoke!==4)||completed<6))||
    (loc!==undefined&&(!Number.isInteger(loc)||loc<1||loc>5||smoke===undefined))||
    (crash!==undefined&&((crash!==1&&crash!==2)||(loc??0)<2)))return;
 // House Party advances the counter after its setup, before awarding a mission pass.
 const locPasses=(loc??0)-Number((loc??0)>=4);
 const missionCount=completed+Number(completed>=13)+(ryder??0)+(smoke??0)+locPasses+(crash??0);
 const missionRespect=STORY[completed-1].respect+(ryder?RYDER[ryder-1].respect:0)+
  (smoke?SMOKE[smoke-1].respect:0)+(loc?LOC[loc-1].respect:0);
 if(typeof passes!=='number'||!Number.isInteger(passes)||passes<missionCount||passes>0x7fffffff||
    typeof progress!=='number'||!Number.isFinite(Math.fround(progress))||progress<missionCount||
    typeof respect!=='number'||!Number.isInteger(respect)||respect<missionRespect||respect>0x7fffffff)return;
 // Discard unknown and premature flags without losing the rest of an older checkpoint.
 const allBranches=completed>=11&&ryder===3&&smoke===4&&loc===5&&crash===2&&Array.isArray(flags)&&flags.includes('raceWon');
 // Retry choices belong to a particular open mission. A completed drive only
 // enables the script's own skip prompt on a retry, never a mission pass.
 const ogLocDrive=completed>=6&&!smoke&&(drive===1||drive===2)?drive:undefined;
 const doberman=completed===9&&!!crash&&Array.isArray(flags)&&flags.includes('dobermanCall');
 const allowed:Record<OpeningFlag,boolean>={
  ryderFailed:completed===1&&tutorial===3,homeInvasionTutorial:completed>=7&&!ryder,
  dobermanIntro:doberman,dobermanTurf:doberman&&flags.includes('dobermanIntro'),
  ogLocSkipHelp:!!ogLocDrive,grayImportsDrive:crash===1,maddDoggDrive:loc===1,greenSabreDrive:completed===12,
  finaleContact:allBranches,badlandsDrive:completed===13,catalinaContact:completed===14,countrysideCall:completed===14,
  hospitalTutorial:true,stationTutorial:true,chatBack:true,
  pedalling:true,bikeControls:Array.isArray(flags)&&flags.includes('pedalling'),
  carControls:true,driveByTutorial:Array.isArray(flags)&&flags.includes('carControls'),sprayTutorial:completed>=3,phoneSkipTutorial:true,
  dobermanCall:!!crash&&completed>=9,girlfriendTutorial:!!crash,denisePending:!!crash,
  oystersAwarded:true,horseshoesAwarded:true,snapshotsAwarded:true,tagsAwarded:true,
  call19:tutorial===3,call9:completed>=3,housePartyCall:(loc??0)>=4,gymTour:completed>=5,
  crashContact:(loc??0)>=2,cesarContact:completed>=9,runningDogFailed:!!smoke,runningDogCall:!!smoke,
  raceAttempted:completed>=9,raceCall:completed>=9,raceWon:completed>=9,
 };
 const kept:OpeningFlag[]=Array.isArray(flags)?flagNames.filter(key=>allowed[key]&&flags.includes(key)):[];
 if(crash&&!kept.includes('crashContact'))return;
 if(completed>=10&&!kept.includes('dobermanCall'))return;
 if(completed>=12&&!kept.includes('finaleContact'))return;
 if(allowed.denisePending&&Array.isArray(flags)&&flags.includes('denisePending'))kept.push('denisePending');
 const saved:IntroCheckpoint={
  stage,tutorial,passes,progress,respect,
  ...(turf?{territory:turf}:{}),...(streetRespect?{streetRespect}:{}),
  ...(ogLocDrive?{ogLocDrive}:{}),
  ...(kept.length?{flags:kept}:{}),
  ...(ryder?{ryder}:{}),...(smoke?{smoke}:{}),...(loc?{loc}:{}),...(crash?{crash}:{}),
 };
 // MAIN +3838 caps the opening region at four stars. A cheat can
 // raise that cap before the story opens the next region.
 const {maximumWantedLevel}=value as Partial<IntroCheckpoint>;
 if(maximumWantedLevel===5||maximumWantedLevel===6)saved.maximumWantedLevel=maximumWantedLevel;
 // GFINIT starts Denise at 15. GFAGNT can give her a negative rating
 // even though the displayed relationship stat stops at zero.
 if(crash&&denise){
  const {rating,progress,carHelp}=denise;
  const ended=rating===-100||rating===-999;
  if((kept.includes('denisePending')||ended)&&Number.isInteger(rating)&&(ended||rating>=-99&&rating<=100)&&
     Number.isInteger(progress)&&progress>=0&&progress<=100){
   saved.denise={rating,progress,carHelp:carHelp===true};
  }
 }
 const {oysterDates,pedRelationships,pedRelationshipVersion}=value as Partial<IntroCheckpoint>;
 if(kept.includes('oystersAwarded')&&Array.isArray(oysterDates)&&oysterDates.length===4&&
    oysterDates.every(row=>Array.isArray(row)&&row.length===2&&Number.isInteger(row[0])&&
     (row[0]===-999||row[0]>=-100&&row[0]<=100)&&Number.isInteger(row[1])&&row[1]>=0&&row[1]<=100)){
  saved.oysterDates=oysterDates.map(([rating,progress])=>[rating,progress]);
 }
 if(validPedRelationships(pedRelationships)){
  saved.pedRelationships=structuredClone(pedRelationships);
  if(pedRelationshipVersion===2)saved.pedRelationshipVersion=2;
 }
 const nodeSwitches=readPathSwitches((value as Partial<IntroCheckpoint>).nodeSwitches);
 if(nodeSwitches)saved.nodeSwitches=nodeSwitches;
 const parked=readParkedSwitches((value as Partial<IntroCheckpoint>).parked);
 if(parked)saved.parked=parked;
 // Legacy slots lack both ages. A bad optional timer must not discard story progress.
 for(const name of ['phoneTimerAge','missionPassedAge'] as const){
  const age=(value as Partial<IntroCheckpoint>)[name];
  if(typeof age==='number'&&Number.isInteger(age)&&age>=0&&age<=0xffffffff)saved[name]=age;
 }
 // Older checkpoints kept the win flag alone. Never infer a record from
 // that flag or grant a win from a record. This course has six entrants.
 if(completed>=9&&lowriderRace){
  const {position,seconds}=lowriderRace;
  if(Number.isInteger(position)&&position>=1&&position<=6&&(position===1)===kept.includes('raceWon')&&
     Number.isInteger(seconds)&&seconds>=0&&seconds<=Math.floor(0x7fffffff/1000))
   saved.lowriderRace={position,seconds};
 }
 // MAIN 92937–93462 advances the swimming lesson after each card, from zero through seven.
 if(typeof swimmingLesson==='number'&&Number.isInteger(swimmingLesson)&&swimmingLesson>=1&&swimmingLesson<=7)saved.swimmingLesson=swimmingLesson;
 if(typeof attempts==='number'&&Number.isInteger(attempts)&&attempts>0&&attempts<=0x7fffffff)saved.attempts=attempts;
 if(passedTitle(saved,lastPassed))saved.lastPassed=lastPassed;
 return saved;
}

/** Capture the opening mission milestones, not live threads or entity handles. */
export function captureIntroCheckpoint(runtime:ScmRuntime,scriptedSave:boolean,nextAttackMs?:number,nowMs?:number){
 const g=scriptGlobals(runtime);
 // PSAVE1 temporarily sets ONMISSION while its save menu is open.
 if(runtime.game.alreadyRunningAMissionScript||(!scriptedSave&&runtime.playerOnAMission()))return;
 const intro=g.getInt32(448*4,true),sweet=g.getInt32(452*4,true);
 const ryder=g.getInt32(453*4,true),smoke=g.getInt32(454*4,true),loc=g.getInt32(455*4,true);
 const crash=g.getInt32(456*4,true);
 const race=g.getInt32(457*4,true),finale=g.getInt32(458*4,true);
 const badlands=g.getInt32(1972,true);
 // The short format cannot represent Wang Cars progression or the
 // modification shop unlock. Keep those in the full campaign snapshot.
 if(g.getInt32(544*4,true)>0||g.getInt32(1499*4,true)===1)return;
 // GF_MEETING sets bits 1–4 for the optional partners. GFAGNT owns
 // their home blips, rewards (21–24) and car hints (26–29). Keep these
 // in one campaign snapshot. The compact record still supports older
 // saves and the interval before Denise gets her first home marker.
 const partners=g.getUint32(1624,true);
 if(partners&(0x1e|(0x1e<<20)|(0x1e<<25)))return;
 // GFAGNT +144052 creates the first home marker and awards stats 184,
 // 186 and girlfriend respect (65) together. Keep the marker, counters
 // and running script together from the first award, even before a date.
 if([184,185,186,187,188,189].some(id=>runtime.game.stats.get(id)>0))return;
 // Missions 3–6 seed their arcade leaderboards on first use. Keep each
 // switch with its score, level and initials arrays in the full save.
 if([21416,21700,24636,25620].some(at=>at+4<=g.byteLength&&g.getInt32(at,true)===1))return;
 // Sweet's counter stops at nine. The two finale missions and the
 // Angel Pine contact have separate counters. Never roll a later save
 // back to the first Catalina contact.
 if(race<0||race>1||finale<0||finale>2||badlands<0||badlands>1)return;
 if(finale&&(intro!==2||sweet!==9)||badlands&&finale!==2)return;
 if(finale===2&&(g.getInt32(3540,true)!==14||g.getInt32(256,true)!==0||
    g.getInt32(1964,true)!==0||g.getInt32(1968,true)!==0||runtime.game.stats.get(STAT_CITY_UNLOCKED)!==1))return;
 const stage=intro===2&&sweet>=0&&sweet<=9?2+sweet+finale+badlands:sweet===0&&intro===1?1:undefined;
 if(stage===undefined||(race===1&&stage<9))return;
 // The initial 6-star/9200 pair precedes MAIN. Only a level set
 // through CWanted matches the table used to reconstruct its limit.
 const {maximumWantedLevel,maximumChaosLevel}=runtime.game;
 const stats=runtime.game.stats;
 const flags:OpeningFlag[]=flagNames.filter(key=>g.getInt32(OPENING_FLAGS[key],true)===1);
 // CRASH_1 sets one pending event bit. Other events share this word.
 if(g.getUint32(1624,true)&1)flags.push('denisePending');
 return readIntroCheckpoint({flags,pedRelationshipVersion:2,pedRelationships:capturePedRelationships(runtime),nodeSwitches:compactPathSwitches(runtime),parked:parkedSwitches(runtime.game.carGenerators,nowMs),
  phoneTimerAge:nowMs===undefined?undefined:pendingPhoneAge(g,nowMs),
  missionPassedAge:nowMs===undefined?undefined:runtime.game.missionPassedAge(nowMs),
  maximumWantedLevel:maximumChaosLevel===MAXIMUM_CHAOS[maximumWantedLevel]?maximumWantedLevel:undefined,
  swimmingLesson:g.getInt32(248*4,true),attempts:stats.get(STAT_MISSION_ATTEMPTS),lastPassed:runtime.game.missionPassedKey,
  oysterDates:flags.includes('oystersAwarded')?[0,1,2,3].map(i=>{
   // GF_DATE can award points above 100. GFAGNT 150899 caps that bonus
   // while syncing the stat, but a compact load skips the active date.
   const rating=g.getInt32(1440+4*i,true);
   return rating>100?[100,100]:[rating,stats.get(253+i)];
  }):undefined,
  denise:{rating:g.getInt32(1436,true),progress:stats.get(252),
   carHelp:!!(g.getUint32(1624,true)&(1<<25))},
  lowriderRace:{position:g.getInt32(LOWRIDER_POSITION,true),seconds:g.getInt32(LOWRIDER_TIME,true)},
  ogLocDrive:g.getInt32(OG_LOC_DRIVE,true),crash:crash||undefined,streetRespect:stats.get(68),
  territory:stage>=10?captureTerritory(runtime,nextAttackMs):undefined,stage:stage===1?undefined:stage,ryder:ryder||undefined,smoke:smoke||undefined,loc:loc||undefined,
  tutorial:g.getInt32(65*4,true),passes:stats.get(STAT_MISSIONS_PASSED),
  progress:stats.get(STAT_PROGRESS_MADE),respect:stats.get(STAT_RESPECT_MISSION)});
}

/** Apply durable shop access, icons and zone changes without replaying a pass or a tutorial. */
function checkpointUnlocks(runtime:ScmRuntime,mission:number|'MAIN',source:readonly (readonly [number,number])[]){
 return source.flatMap(([from,to])=>runtime.readMissionInstructions(mission,from,to).flatMap(({name,parameters:p})=>{
  const [a,b,c,d,e]=p;
  if(name==='REMOVE_BLIP'&&a.type===2&&typeof a.value==='number')return [];
  if(name==='DEACTIVATE_GARAGE'&&typeof a.value==='string'){
   const name=a.value;return [()=>runtime.game.garages.deactivate(name)];
  }
  if(name==='SWITCH_ENTRY_EXIT'&&typeof a.value==='string'&&(b.value===1||b.value===0)){
   const door=a.value,enabled=b.value===1;return [()=>runtime.world?.switchEntryExit?.(door,enabled)];
  }
  if(name==='SET_GANG_WEAPONS'&&typeof a.value==='number'&&typeof b.value==='number'&&typeof c.value==='number'&&typeof d.value==='number'){
   const gang=a.value,first=b.value,second=c.value,third=d.value;
   return [()=>runtime.world?.setGangWeapons?.(gang,first,second,third)];
  }
  if(name==='SET_ZONE_GANG_STRENGTH'&&typeof a.value==='string'&&typeof b.value==='number'&&typeof c.value==='number'){
   const zone=a.value,gang=b.value,strength=c.value;return [()=>runtime.game.zones.setGangStrength(zone,gang,strength)];
  }
  if(name==='SET_INT_STAT'&&typeof a.value==='number'&&typeof b.value==='number'){
   const stat=a.value,value=b.value;return [()=>runtime.game.stats.set(stat,value)];
  }
  // Only restore the PSAVE1 slot count and the delay before the next call.
  if(name==='SET_VAR_INT'&&a.type===2&&(a.value===3540||a.value===5680)&&typeof b.value==='number'){
   const global=a.value,value=b.value;
   return [()=>scriptGlobals(runtime).setInt32(global,value,true)];
  }
  const [, , , , , f,h]=p;
  if(name==='CREATE_PICKUP_WITH_AMMO'&&h?.type===2&&typeof h.value==='number'&&
     typeof a.value==='number'&&typeof b.value==='number'&&typeof c.value==='number'&&
     d.type===6&&e.type===6&&f.type===6&&typeof d.value==='number'&&typeof e.value==='number'&&typeof f.value==='number'){
   const model=a.value,type=b.value,ammo=c.value,position={x:d.value,y:e.value,z:f.value},global=h.value;
   return [()=>{
    const g=scriptGlobals(runtime),pickups=runtime.game.pickups;
    pickups.remove(g.getInt32(global,true));g.setInt32(global,pickups.createPickup(model,type,position,ammo),true);
   }];
  }
  if(name==='CHANGE_BLIP_DISPLAY'&&a.type===2&&typeof a.value==='number'&&typeof b.value==='number'){
   const global=a.value,display=b.value;
   return [()=>runtime.game.radar.changeDisplay(scriptGlobals(runtime).getInt32(global,true),display)];
  }
  const fullContact=name==='ADD_SPRITE_BLIP_FOR_CONTACT_POINT';
  const type=fullContact||name==='ADD_SHORT_RANGE_SPRITE_BLIP_FOR_CONTACT_POINT'?BLIP_CONTACT_POINT:BLIP_COORD;
  const coordinates=(a.type===6||a.type===2)&&a.type===b.type&&a.type===c.type;
  requireAsset((type===BLIP_CONTACT_POINT||name==='ADD_SHORT_RANGE_SPRITE_BLIP_FOR_COORD')&&coordinates&&e.type===2&&
   typeof a.value==='number'&&typeof b.value==='number'&&typeof c.value==='number'&&typeof d.value==='number'&&typeof e.value==='number',
   `Unexpected instruction in mission ${mission} checkpoint unlocks.`);
  const x=a.value,y=b.value,z=c.value,sprite=d.value,global=e.value;
  return [()=>{
   const g=scriptGlobals(runtime),radar=runtime.game.radar;
   const position=a.type===2?{x:g.getFloat32(x,true),y:g.getFloat32(y,true),z:g.getFloat32(z,true)}:{x,y,z};
   radar.clearBlip(g.getUint32(global,true));
   const marker=fullContact?radar.setCoordBlip(type,position,BLIP_DISPLAY_BOTH):radar.setShortRangeCoordBlip(type,position,BLIP_DISPLAY_BOTH);
   radar.setSprite(marker,d.type===2?g.getInt32(sprite,true):sprite);g.setInt32(global,marker,true);
  }];
 }));
}

/** MAIN has initialized coordinates by the time it launches INTRO. Recreate only the threads and marker
 * owned by the opening tail (284911–285055), then apply INTRO1's permanent changes (473504–473574). */
export function restoreIntroCheckpoint(runtime:ScmRuntime,saved:IntroCheckpoint,nowMs=0){
 const stage=saved.stage??1;
 const openingDoors=checkpointUnlocks(runtime,2,[[283524,283993]]);
 const unlocks=stage>=2?checkpointUnlocks(runtime,12,[[491662,491807],[491829,492687],[492863,492885],[492899,492989]]):undefined;
 const sweetUnlocks=stage>=3?checkpointUnlocks(runtime,13,[[509396,509424],[509618,509798]]):undefined;
 const hoodUnlocks=stage>=4?checkpointUnlocks(runtime,14,[[526805,526835]]):undefined;
 const driveThruUnlocks=stage>=5?checkpointUnlocks(runtime,15,[[542139,542146]]):undefined;
 const ninesUnlocks=stage>=6?checkpointUnlocks(runtime,16,[[565976,566057],[566075,566312]]):undefined;
 const locGym=(saved.loc??0)>=3?checkpointUnlocks(runtime,33,[[1012147,1012174]]):undefined;
 const flags=new Set(saved.flags);
 // MAIN also grants permanent unlocks. Recreate those without replaying the progress
 // increment, help message or jingle. Lung capacity already lives in the training save.
 const mainUnlocks=checkpointUnlocks(runtime,'MAIN',[
  ...flags.has('gymTour')?[[181196,181327] as const]:[],
  ...flags.has('horseshoesAwarded')?[[85927,86035] as const]:[],
  ...flags.has('snapshotsAwarded')?[[86107,86215] as const]:[],
  ...flags.has('tagsAwarded')?[[86284,86402] as const]:[],
 ]);
 // The call moves Sweet's marker away from Grove Street after the lowrider unlocks remove it.
 const doberman=stage===9&&flags.has('dobermanCall')?checkpointUnlocks(runtime,'MAIN',[[181787,181828]]):[];
 const territoryUnlocks=stage>=10?checkpointUnlocks(runtime,21,[[685361,685426],[685444,685686]]):[];
 const lowriderUnlocks=stage>=9?checkpointUnlocks(runtime,19,[[645108,645162]]):undefined;
 // Read positions, sprite indices, city unlocks and the call delay from the
 // installed pass blocks. Exclude rewards, pickup creation and live cutscenes.
 const countryside=stage>=13?checkpointUnlocks(runtime,38,[
  [1188215,1188222],[stage===13?1188584:1188601,1188629],[1188634,1188648],[1188719,1188726],
 ]):[];
 if(stage===14){
  countryside.push(...checkpointUnlocks(runtime,39,[[1204418,1204425],[1204441,1204449]]));
  if(flags.has('catalinaContact'))countryside.push(...checkpointUnlocks(runtime,'MAIN',[[182119,182135]]));
 }
 const g=scriptGlobals(runtime);
 const put=(i:number,n:number)=>g.setInt32(i*4,n,true);
 const at=(x:number,y:number,z:number)=>({x:g.getFloat32(x*4,true),y:g.getFloat32(y*4,true),z:g.getFloat32(z*4,true)});
 const {radar,stats}=runtime.game;
 const clear=(i:number)=>radar.clearBlip(g.getUint32(i*4,true));
 const contact=(entry:number,blip:number,coord:number,sprite:number,display=BLIP_DISPLAY_BOTH)=>{
  runtime.start(entry);
  clear(blip);
  const marker=radar.setCoordBlip(BLIP_CONTACT_POINT,at(coord,coord+1,coord+2),display);
  radar.setSprite(marker,g.getInt32(sprite*4,true));put(blip,marker);
 };
 // A story checkpoint starts after the ride home. MAIN 93568 and 93773 would
 // otherwise send the player back to CJ's marker over INTROST's directions to Ryder.
 put(24,1);put(84,1);put(54,2);put(248,saved.swimmingLesson??0);
 put(65,saved.tutorial);put(448,Math.min(stage,2));put(452,Math.min(9,Math.max(0,stage-2)));put(458,Math.min(2,Math.max(0,stage-11)));
 if(saved.maximumWantedLevel!==undefined)runtime.game.setMaximumWantedLevel(saved.maximumWantedLevel);
 if(saved.attempts!==undefined)stats.set(STAT_MISSION_ATTEMPTS,saved.attempts);
 runtime.game.missionPassedKey=saved.lastPassed;
 if(saved.missionPassedAge!==undefined)runtime.game.restoreMissionPassedAge(nowMs,saved.missionPassedAge);
 if(saved.phoneTimerAge!==undefined)restorePhoneTimer(g,nowMs,saved.phoneTimerAge);
 stats.set(STAT_MISSIONS_PASSED,saved.passes);
 stats.set(STAT_PROGRESS_MADE,saved.progress);
 stats.set(STAT_RESPECT_MISSION,saved.respect);
 if(saved.streetRespect!==undefined)stats.set(68,saved.streetRespect);
 // MOB_LA1 normally creates these contacts when the call is answered. Once saved,
 // the call will be skipped, so rebuild the still-open contact using fresh handles.
 for(const key of flags){
  if(key==='denisePending')g.setUint32(1624,g.getUint32(1624,true)|1,true);
  else g.setInt32(OPENING_FLAGS[key],1,true);
 }
 // COLLS +29687 (Android +29855) relaxes all six partners' requirements
 // but changes just the four optional ratings, and only if nonpositive.
 // Keep later dates and breakups. Older slots retained only the award bit.
 if(flags.has('oystersAwarded')){
  // GFAGNT +88874 (Android +95209) checks COLLS's last count when
  // reviving an optional relationship. The award guard stops new polls.
  g.setInt32(3192,50,true);
  stats.set(225,1000);
  for(let i=0;i<6;i++){
   g.setInt32(1412+4*i,1,true);
   g.setInt32(1460+4*i,-100,true);
  }
  for(let i=0;i<4;i++){
   const at=1440+4*i,date=saved.oysterDates?.[i];
   if(date){g.setInt32(at,date[0],true);stats.set(253+i,date[1]);}
   else if(g.getInt32(at,true)<=0)g.setInt32(at,45,true);
  }
 }
 // GFAGNT +90712 (Android +97047) chooses the HOMEGIRL car at 50%.
 // Keep the relationship and one-time help without reviving an active date.
 if(saved.denise){
  g.setInt32(1436,saved.denise.rating,true);stats.set(252,saved.denise.progress);
  if(saved.denise.carHelp)g.setUint32(1624,g.getUint32(1624,true)|(1<<25),true);
 }
 // MAIN creates new handles on every launch. Mirror HELP's REMOVE_PICKUP for
 // completed encounters, leaving both hospitals available until the first visit.
 if(flags.has('hospitalTutorial')){
  runtime.game.pickups.remove(g.getInt32(669*4,true));
  runtime.game.pickups.remove(g.getInt32(670*4,true));
 }
 if(flags.has('stationTutorial'))runtime.game.pickups.remove(g.getInt32(671*4,true));
 if(saved.ogLocDrive)g.setInt32(OG_LOC_DRIVE,saved.ogLocDrive,true);
 put(456,saved.crash??0);
 for(const unlock of mainUnlocks)unlock();
 if(saved.crash===2){clear(438);put(438,0);}
 else if(flags.has('crashContact'))contact(62883,438,477,444);
 if(saved.lowriderRace){
  const {position,seconds}=saved.lowriderRace;
  g.setInt32(LOWRIDER_POSITION,position,true);
  g.setInt32(LOWRIDER_TIME,seconds,true);
  stats.set(STAT_LOW_RIDER_POSITION,position);
  stats.set(STAT_LOW_RIDER_TIME,seconds);
 }
 if(flags.has('raceWon')){
  // The Los Santos story race is CPRACE case 0. Its first win also
  // consumes the one-time progress award and counts toward the race total.
  put(2300,1);put(2330,1);
  clear(440);put(440,0);
 }
 else if(flags.has('cesarContact'))contact(64441,440,480,447,BLIP_DISPLAY_BLIPONLY);
 runtime.terminateAllWithName('MOB_RAN');
 for(const entry of [159662,stage>=13?181863:180137,188238])runtime.start(entry);
 runtime.terminateAllWithName('INTROST');
 runtime.terminateAllWithName('INT');
 clear(439);clear(1717);
 const save=radar.setShortRangeCoordBlip(BLIP_CONTACT_POINT,at(886,904,922),BLIP_DISPLAY_BLIPONLY);
 radar.setSprite(save,35);put(1717,save);
 restorePedRelationships(runtime,g,saved.pedRelationships,saved.pedRelationshipVersion);
 restorePathSwitches(runtime,saved.nodeSwitches,0);
 for(const close of openingDoors)close();
 runtime.world?.switchEntryExit?.('CARLS',true);
 if(unlocks){
  if(stage<11)contact(62069,435,462,442);
  for(const unlock of unlocks)unlock();
  put(2655,1);
  if(sweetUnlocks){
   put(1903,1);
   for(const unlock of sweetUnlocks)unlock();
  }
  hoodUnlocks?.forEach(unlock=>unlock());
  driveThruUnlocks?.forEach(unlock=>unlock());
  if(ninesUnlocks){
   if(saved.smoke===4){clear(434);put(434,0);}
   else contact(63471,434,468,445);
   for(const unlock of ninesUnlocks)unlock();
   put(2656,1);
   if(saved.smoke){
    put(454,saved.smoke);put(455,saved.loc??0);
    if((saved.loc??0)>=4)put(1939,1);
    if(saved.loc===5){clear(437);put(437,0);stats.set(337,1);}
    else contact(63814,437,saved.loc===4?474:471,446);
    runtime.world?.switchEntryExit?.('LAHS1A',true);
    if((saved.loc??0)>=2){
     runtime.world?.switchEntryExit?.('MADDOGS',false);
     runtime.world?.switchEntryExit?.('MDDOGS',false);
    }
    if(locGym){
     stats.set(303,1);
     for(const unlock of locGym)unlock();
    }
   }
  }
  if(stage>=7){
   if(saved.ryder){
    put(453,saved.ryder);
    // GUNS1's cleanup reopens the house; INITIAL already switches its Boxville generator on.
    runtime.world?.switchEntryExit?.('BURHOUS',true);
   }
   if(saved.ryder===3){
    clear(436);put(436,0);
    // The tag-completion thread supersedes this loadout when all 100 tags have been painted.
    if(g.getInt32(1519*4,true)===0)runtime.world?.setGangWeapons?.(1,22,32,0);
    stats.set(310,1);
   }else contact(63122,436,465,443);
  }
  if(stage>=8)put(7248,1);
  if(lowriderUnlocks){
   for(const unlock of lowriderUnlocks)unlock();
   if(stage!==10){clear(435);put(435,0);}
   for(const unlock of doberman)unlock();
   for(const name of ['MODLAST','BODLAWN'])runtime.game.garages.activate(name);
   put(195,1);put(56,0);
   runtime.game.carGenerators.switch(g.getInt32(2789*4,true),101,nowMs);
  }
  if(saved.territory){
   for(const unlock of territoryUnlocks)unlock();
   put(67,1);put(2577,1);
   restoreTerritory(runtime,saved.territory,stage<13);
   restoreTerritoryIncome(runtime,stage<13);
   // Once MAIN has introduced the finale it will not issue this contact again.
   if(stage<13&&flags.has('finaleContact'))contact(64792,435,462,442);
   if(stage>=12)stats.set(314,1);
   // PSAVE1 owns the disc. MOB_CAT owns the first call and normally
   // launches CAT. Only restart CAT if the call has already completed.
   for(const unlock of countryside)unlock();
   if(stage===13)runtime.start(65139);
   if(stage===14){
    put(493,1);clear(484);put(484,0);
    if(flags.has('catalinaContact'))runtime.start(65326);
   }
  }
 }else if(saved.tutorial===2)runtime.start(94414); // INTROST recreates INT once CJ goes outside.
 else contact(61770,439,465,443);
 const prizes=new Map<number,number>();
 for(const [slot,model,count,owned,waitFar,remaining] of saved.parked??[]){
  const generator=runtime.game.carGenerators.generators[slot];
  if(!generator?.used||generator.iplId||generator.modelId!==model)continue;
  if(count===GENERATE_ALWAYS&&owned===generator.playerHasAlreadyOwnedCar)prizes.set(slot,model);
  generator.generateCount=count;
  generator.playerHasAlreadyOwnedCar=owned;
  if(remaining!==undefined){
   generator.nextGenTime=(nowMs+remaining)>>>0;
   generator.waitUntilFarFromPlayer=!!waitFar;
  }
 }
 // Older compact saves kept the stadium prizes without the progress guards.
 // Only the four first wins enable these specific starter slots.
 const won=(handle:number,model:number)=>prizes.get(g.getInt32(handle,true))===model;
 if(won(11144,556)&&won(11148,494))g.setInt32(9300,1,true);
 if(won(11152,424))g.setInt32(9304,1,true);
 if(won(20752,504))g.setInt32(7764,1,true);
 if(won(21100,573))g.setInt32(360,1,true);
}

import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../engine/ScmGameState';
import {BLIP_CONTACT_POINT,BLIP_COORD,BLIP_DISPLAY_BLIPONLY,BLIP_DISPLAY_BOTH} from '../engine/ScmRadar';
import type {ScmRuntime} from '../engine/ScmRuntime';
import {requireAsset} from '../assets/binary';

export interface IntroCheckpoint {stage?:1|2|3|4|5|6|7|8|9;ryder?:1|2|3;smoke?:1|2|3|4;loc?:1|2|3|4|5;tutorial:2|3;passes:number;progress:number;respect:number}
export const INTRO_CHECKPOINT_MISSIONS=['Big Smoke','Ryder','Tagging Up Turf','Cleaning the Hood','Drive-Thru','Nines and AKs','Drive-By',"Sweet's Girl",'Cesar Vialpando'] as const;
const STORY_RESPECT=[3,6,9,12,17,21,27,34,34] as const;
const RYDER_RESPECT=[0,3,10,15] as const;
const SMOKE_RESPECT=[0,5,8,13,23] as const;
const LOC_RESPECT=[0,3,7,12,12,22] as const;
export const RYDER_CHECKPOINT_MISSIONS=['Home Invasion','Catalyst','Robbing Uncle Sam'] as const;
export const SMOKE_CHECKPOINT_MISSIONS=['OG Loc','Running Dog','Wrong Side of the Tracks','Just Business'] as const;
export const LOC_CHECKPOINT_MISSIONS=["Life's a Beach","Madd Dogg's Rhymes",'Management Issues','House Party (setup)','House Party'] as const;

function scriptGlobals(runtime:ScmRuntime){
 const space=runtime.scriptSpace;
 return new DataView(space.buffer,space.byteOffset,space.byteLength);
}

export function hasIntroStoryProgress(runtime:ScmRuntime){
 return scriptGlobals(runtime).getInt32(448*4,true)>0;
}

export function readIntroCheckpoint(value:unknown):IntroCheckpoint|undefined{
 if(!value||typeof value!=='object')return;
 const {stage,ryder,smoke,loc,tutorial,passes,progress,respect}=value as Partial<IntroCheckpoint>;
 const completed=stage===undefined?1:stage;
 if(!Number.isInteger(completed)||completed<1||completed>INTRO_CHECKPOINT_MISSIONS.length||(tutorial!==2&&tutorial!==3)||
    (completed>=2&&tutorial!==3)||(ryder!==undefined&&((ryder!==1&&ryder!==2&&ryder!==3)||completed<7))||
    (smoke!==undefined&&((smoke!==1&&smoke!==2&&smoke!==3&&smoke!==4)||completed<6))||
    (loc!==undefined&&(!Number.isInteger(loc)||loc<1||loc>5||smoke===undefined)))return;
 // House Party advances the counter after its setup, before awarding a mission pass.
 const locPasses=(loc??0)-Number((loc??0)>=4);
 const missionCount=completed+(ryder??0)+(smoke??0)+locPasses;
 const missionRespect=STORY_RESPECT[completed-1]+RYDER_RESPECT[ryder??0]+SMOKE_RESPECT[smoke??0]+LOC_RESPECT[loc??0];
 if(typeof passes!=='number'||!Number.isInteger(passes)||passes<missionCount||passes>0x7fffffff||
    typeof progress!=='number'||!Number.isFinite(Math.fround(progress))||progress<missionCount||
    typeof respect!=='number'||!Number.isInteger(respect)||respect<missionRespect||respect>0x7fffffff)return;
 return {stage,...(ryder?{ryder}:{}),...(smoke?{smoke}:{}),...(loc?{loc}:{}),tutorial,passes,progress,respect};
}

/** Capture the opening mission milestones, not live threads or entity handles. */
export function captureIntroCheckpoint(runtime:ScmRuntime,scriptedSave:boolean){
 const g=scriptGlobals(runtime);
 // PSAVE1 temporarily sets ONMISSION while its save menu is open.
 if(runtime.game.alreadyRunningAMissionScript||(!scriptedSave&&runtime.playerOnAMission()))return;
 const intro=g.getInt32(448*4,true),sweet=g.getInt32(452*4,true);
 const ryder=g.getInt32(453*4,true),smoke=g.getInt32(454*4,true),loc=g.getInt32(455*4,true);
 if(g.getInt32(456*4,true)!==0)return;
 const stage=intro===2&&sweet>=0&&sweet<=7?2+sweet:sweet===0&&intro===1?1:undefined;
 if(stage===undefined)return;
 const stats=runtime.game.stats;
 return readIntroCheckpoint({stage:stage===1?undefined:stage,ryder:ryder||undefined,smoke:smoke||undefined,loc:loc||undefined,
  tutorial:g.getInt32(65*4,true),passes:stats.get(STAT_MISSIONS_PASSED),
  progress:stats.get(STAT_PROGRESS_MADE),respect:stats.get(STAT_RESPECT_MISSION)});
}

/** Read only durable INTRO2 shop access, icons, and zone changes. Do not replay the pass/cleanup. */
function checkpointUnlocks(runtime:ScmRuntime,mission:number,source:readonly (readonly [number,number])[]){
 return source.flatMap(([from,to])=>runtime.readMissionInstructions(mission,from,to).flatMap(({name,parameters:p})=>{
  const [a,b,c,d,e]=p;
  if(name==='REMOVE_BLIP'&&a.type===2&&typeof a.value==='number')return [];
  if(name==='SWITCH_ENTRY_EXIT'&&typeof a.value==='string'&&b.value===1){
   const door=a.value;return [()=>runtime.world?.switchEntryExit?.(door,true)];
  }
  if(name==='SET_ZONE_GANG_STRENGTH'&&typeof a.value==='string'&&typeof b.value==='number'&&typeof c.value==='number'){
   const zone=a.value,gang=b.value,strength=c.value;return [()=>runtime.game.zones.setGangStrength(zone,gang,strength)];
  }
  if(name==='SET_INT_STAT'&&typeof a.value==='number'&&typeof b.value==='number'){
   const stat=a.value,value=b.value;return [()=>runtime.game.stats.set(stat,value)];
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
  requireAsset(name==='ADD_SHORT_RANGE_SPRITE_BLIP_FOR_COORD'&&a.type===6&&b.type===6&&c.type===6&&e.type===2&&
   typeof a.value==='number'&&typeof b.value==='number'&&typeof c.value==='number'&&typeof d.value==='number'&&typeof e.value==='number',
   `Unexpected instruction in mission ${mission} checkpoint unlocks.`);
  const position={x:a.value,y:b.value,z:c.value},sprite=d.value,global=e.value;
  return [()=>{
   const g=scriptGlobals(runtime),radar=runtime.game.radar;
   radar.clearBlip(g.getUint32(global,true));
   const marker=radar.setShortRangeCoordBlip(BLIP_COORD,position,BLIP_DISPLAY_BOTH);
   radar.setSprite(marker,sprite);g.setInt32(global,marker,true);
  }];
 }));
}

/** MAIN has initialized coordinates by the time it launches INTRO. Recreate only the threads and marker
 * owned by the opening tail (284911–285055), then apply INTRO1's permanent changes (473504–473574). */
export function restoreIntroCheckpoint(runtime:ScmRuntime,saved:IntroCheckpoint,nowMs=0){
 const stage=saved.stage??1;
 const unlocks=stage>=2?checkpointUnlocks(runtime,12,[[491662,491807],[491829,492687],[492863,492885],[492899,492989]]):undefined;
 const sweetUnlocks=stage>=3?checkpointUnlocks(runtime,13,[[509396,509424],[509618,509798]]):undefined;
 const hoodUnlocks=stage>=4?checkpointUnlocks(runtime,14,[[526805,526835]]):undefined;
 const driveThruUnlocks=stage>=5?checkpointUnlocks(runtime,15,[[542139,542146]]):undefined;
 const ninesUnlocks=stage>=6?checkpointUnlocks(runtime,16,[[565976,566057],[566075,566312]]):undefined;
 const locGym=(saved.loc??0)>=3?checkpointUnlocks(runtime,33,[[1012147,1012174]]):undefined;
 const lowriderUnlocks=stage===9?checkpointUnlocks(runtime,19,[[645108,645162]]):undefined;
 const g=scriptGlobals(runtime);
 const put=(i:number,n:number)=>g.setInt32(i*4,n,true);
 const at=(x:number,y:number,z:number)=>({x:g.getFloat32(x*4,true),y:g.getFloat32(y*4,true),z:g.getFloat32(z*4,true)});
 const {radar,stats}=runtime.game;
 const clear=(i:number)=>radar.clearBlip(g.getUint32(i*4,true));
 const contact=(entry:number,blip:number,coord:number,sprite:number)=>{
  runtime.start(entry);
  clear(blip);
  const marker=radar.setCoordBlip(BLIP_CONTACT_POINT,at(coord,coord+1,coord+2),BLIP_DISPLAY_BOTH);
  radar.setSprite(marker,g.getInt32(sprite*4,true));put(blip,marker);
 };
 put(24,1);put(54,1);put(65,saved.tutorial);put(448,Math.min(stage,2));put(452,Math.max(0,stage-2));
 stats.set(STAT_MISSIONS_PASSED,saved.passes);
 stats.set(STAT_PROGRESS_MADE,saved.progress);
 stats.set(STAT_RESPECT_MISSION,saved.respect);
 for(const entry of [159662,180137,188238])runtime.start(entry);
 runtime.terminateAllWithName('MOB_RAN');
 runtime.terminateAllWithName('INTROST');
 runtime.terminateAllWithName('INT');
 clear(439);clear(1717);
 const save=radar.setShortRangeCoordBlip(BLIP_CONTACT_POINT,at(886,904,922),BLIP_DISPLAY_BLIPONLY);
 radar.setSprite(save,35);put(1717,save);
 runtime.world?.switchEntryExit?.('CARLS',true);
 if(unlocks){
  contact(62069,435,462,442);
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
   runtime.world?.setRelationship?.(4,7,0);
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
   clear(435);put(435,0);
   for(const name of ['MODLAST','BODLAWN'])runtime.game.garages.activate(name);
   put(195,1);put(56,0);
   runtime.game.carGenerators.switch(g.getInt32(2789*4,true),101,nowMs);
  }
 }else if(saved.tutorial===2)runtime.start(94414); // INTROST recreates INT once CJ goes outside.
 else contact(61770,439,465,443);
}

import {requireAsset} from '../assets/binary';
import {NUM_PATH_MAP_AREAS,ScmNodeSwitches,switchArea,type ScmNodeSwitch} from '../engine/ScmNodeSwitches';
import type {ScmRuntime} from '../engine/ScmRuntime';

// CPathFind::Save / Load (Android 0x56c3b0 / 0x56c460) store an ordered
// count and table of 28-byte entries, including explicit reopens and duplicates.
export function readPathSwitches(value:unknown){
 if(!Array.isArray(value)||value.length>NUM_PATH_MAP_AREAS)return;
 const out:ScmNodeSwitch[]=[];
 for(const entry of value){
  if(!entry||typeof entry!=='object')return;
  const {xMin,xMax,yMin,yMax,zMin,zMax,isOff,isCars}=entry;
  if(typeof isOff!=='boolean'||typeof isCars!=='boolean'||
     ![xMin,xMax,yMin,yMax,zMin,zMax].every(x=>typeof x==='number'&&Number.isFinite(Math.fround(x)))||
     xMin>xMax||yMin>yMax||zMin>zMax)return;
  out.push({xMin,xMax,yMin,yMax,zMin,zMax,isOff,isCars});
 }
 return out;
}

// The boot handoff interrupts INTRO before its bridge closures. Recover
// older saves from MAIN, INTRO and the SYN7 pass block for the last city.
function legacySwitches(runtime:ScmRuntime,city:number){
 const table=new ScmNodeSwitches();
 const apply=(id:number|'MAIN',from:number,to:number)=>{
  for(const {name,parameters} of runtime.readMissionInstructions(id,from,to)){
   requireAsset(name==='SWITCH_ROADS_OFF'||name==='SWITCH_ROADS_ON','Unexpected checkpoint road command.');
   const [x,y,z,u,v,w]=parameters.map(p=>Number(p.value));
   table.switchRoadsOffInArea(switchArea({x,y,z},{x:u,y:v,z:w}),name==='SWITCH_ROADS_OFF',true,false);
  }
 };
 apply('MAIN',57945,57977);
 apply(2,282417,283505);
 if(city>=2)apply(63,1656742,1657830);
 return table.switches;
}

// Keep the normal opening table implicit in compact saves.
export function compactPathSwitches(runtime:ScmRuntime){
 const rows=runtime.game.nodeSwitches.switches;
 // An explicit empty table differs from a legacy slot with no table.
 if(!rows.length)return rows;
 const keys=['xMin','xMax','yMin','yMax','zMin','zMax','isCars','isOff'] as const;
 const base=legacySwitches(runtime,0);
 if(rows.length===base.length&&rows.every((row,i)=>keys.every(k=>row[k]===base[i][k])))return;
 return rows;
}

export function restorePathSwitches(runtime:ScmRuntime,rows:ScmNodeSwitch[]|undefined,city:number){
 const table=runtime.game.nodeSwitches,next=rows??legacySwitches(runtime,city);
 for(const s of table.switches)table.onSwitch?.(s,false,s.isCars,true);
 table.clear();
 // Reissuing switch commands would drop overlapping entries. Install the
 // saved list directly for future streaming and notify already loaded areas.
 for(const s of next){
  table.switches.push({...s});
  table.onSwitch?.(s,s.isOff,s.isCars,false);
 }
}

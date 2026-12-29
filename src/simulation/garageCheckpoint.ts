import {GARAGE_DOOR_CLOSED,GARAGE_DOOR_CLOSED_DROPPED_CAR,isHideOutGarageType,type ScmGarages} from '../engine/ScmGarages';
import type {ScmRuntime} from '../engine/ScmRuntime';

// CGarages::Save / Load and CSaveGarage::CopyGarageIntoSaveGarage (Android 0x569af0).
// The map supplies each box and the door geometry. Keep the mutable fields in
// map order because the native garage array can contain repeated names.
type SavedGarage=[name:string,type:number,state:number,position:number,flags:number,delay:number];
export interface GarageCheckpoint {freeBombs:boolean;freeResprays:boolean;noResprays:boolean;rows:SavedGarage[]}
const CLOSING_EMPTY=1,INACTIVE=2,USED_RESPRAY=4,ALWAYS_FREE=128;
const MASK=CLOSING_EMPTY|INACTIVE|USED_RESPRAY|ALWAYS_FREE;
export function captureGarageCheckpoint(garages:ScmGarages,now:number):GarageCheckpoint{
 const {freeBombs,freeResprays,noResprays}=garages;
 const rows=garages.garages.map((g):SavedGarage=>{
  // prepareHideoutSave commits the closed door only after the slot write succeeds.
  const close=isHideOutGarageType(g.type);
  const flags=(g.closingEmpty?CLOSING_EMPTY:0)|(g.inactive?INACTIVE:0)|
   (g.usedRespray?USED_RESPRAY:0)|(g.resprayFree?ALWAYS_FREE:0);
  return [g.name,g.type,close?GARAGE_DOOR_CLOSED:g.doorState,close?0:g.doorPosition,
   flags,Math.max(0,Math.ceil(g.timeToOpen-now))];
 });
 return {freeBombs,freeResprays,noResprays,rows};
}
export function readGarageCheckpoint(value:unknown):GarageCheckpoint|undefined{
 if(!value||typeof value!=='object')return;
 const {freeBombs,freeResprays,noResprays,rows}=value as GarageCheckpoint;
 if(typeof freeBombs!=='boolean'||typeof freeResprays!=='boolean'||typeof noResprays!=='boolean'||
    !Array.isArray(rows)||rows.length>50)return;
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==6)return;
  const [name,type,state,position,flags,delay]=row;
  if(typeof name!=='string'||name.length>8||!Number.isInteger(type)||type<0||type>45||
     !Number.isInteger(state)||state<0||state>GARAGE_DOOR_CLOSED_DROPPED_CAR||
     !Number.isFinite(position)||position<0||position>1||
     !Number.isInteger(flags)||flags<0||flags>255||(flags&~MASK)!==0||
     !Number.isInteger(delay)||delay<0||delay>0xffffffff)return;
 }
 return {freeBombs,freeResprays,noResprays,rows};
}
// CSaveGarage::CopyGarageOutOfSaveGarage (PC 0x5D30C0). A target handle
// belongs to the old vehicle pool. Timers resume on the new session clock.
export function restoreGarageCheckpoint(garages:ScmGarages,saved:GarageCheckpoint,now:number){
 const data=readGarageCheckpoint(saved);
 if(!data||data.rows.length!==garages.garages.length||
    data.rows.some(([name],i)=>garages.garages[i].name!==name))return false;
 garages.freeBombs=data.freeBombs;garages.freeResprays=data.freeResprays;garages.noResprays=data.noResprays;
 data.rows.forEach(([,type,state,position,flags,delay],i)=>{
  const g=garages.garages[i];
  g.type=type;g.doorState=state;g.doorPosition=position;
  g.inactive=!!(flags&INACTIVE);g.usedRespray=!!(flags&USED_RESPRAY);
  g.closingEmpty=!!(flags&CLOSING_EMPTY);g.resprayFree=!!(flags&ALWAYS_FREE);
  g.timeToOpen=delay?now+delay:0;g.targetCar=undefined;
 });
 return true;
}

// Full campaign slots written before the garage table retain MAIN's blip
// handles. Check both the sprite and the generation before using an old slot.
export function restoreLegacyGarageAccess(runtime:ScmRuntime){
 const {radar,garages}=runtime.game;
 const globals=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset,runtime.scriptSpace.byteLength);
 const global=(slot:number)=>slot*4+4<=globals.byteLength?globals.getInt32(slot*4,true):0;
 const marked=(slot:number,sprite:number)=>{
  const handle=global(slot),trace=radar.traces[handle&0xffff];
  return !!trace?.tracking&&trace.counter===handle>>>16&&trace.sprite===sprite;
 };
 // INTRO closes the shops, then SWEET6, TRUTH2, STEAL1 and MAIN open them.
 if(global(195)!==1){garages.deactivate('MODLAST');garages.deactivate('BODLAWN');}
 if(!marked(2589,27))garages.deactivate('MDSSFSE');
 if(global(1499)!==1)garages.deactivate('MDS1SFS');
 if(!marked(2590,27))garages.deactivate('VECMOD');
 // MAIN +88371 (Android +94706) grants Michelle’s free resprays once.
 // The relationship flag prevents the script from reopening the bay after load.
 if(global(406)&(1<<21)){garages.changeType('MICHDR',5);garages.setResprayFree('MICHDR',true);}
 // BUYPRO1 replaces property icons with save discs. INITIAL already
 // deactivated the safehouse garages before this checkpoint was applied.
 if(marked(1719,35)){garages.activate('CN2GAR2');garages.activate('DHANGAR');}
 else garages.deactivate('DHANGAR');
 const homes=['BEACSV','VESVGRG','CN2GAR1','BLOB69','BLOB7','BURBDOO','BLOB6','CARLAS1','SAV1SFE','CESAFE1','SAV1SFW','SVGSFS1'];
 homes.forEach((name,i)=>{if(marked(1624+i,35))garages.activate(name);});
 if(marked(1646,35))garages.activate('BURBDO2');
}

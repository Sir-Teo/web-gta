import type {ScmRuntime} from '../engine/ScmRuntime';
import {involvesMissionPedType,type PedRelationshipEdit} from '../engine/ScmGameState';

// CPedType::Save/Load (Android 0x56da5c/0x56db9c) keep all five masks
// for each of 32 types. Save just the edits to the shipped ped.dat tables.
export function capturePedRelationships({game}:ScmRuntime){
 if(game.pedRelationships.size)return [...game.pedRelationships.values()];
}

export function validPedRelationships(value:unknown):value is PedRelationshipEdit[]{
 if(!Array.isArray(value)||value.length>32*32)return false;
 const seen=new Set<number>();
 for(const row of value){
  if(!Array.isArray(row)||row.length!==4)return false;
  const [from,to,set,cleared]=row;
  if(![from,to,set,cleared].every(Number.isInteger)||from<0||from>=32||to<0||to>=32||
     set< -1||set>=5||cleared<0||cleared>=32||(set===-1&&!cleared))return false;
  const key=from*32+to;
  if(seen.has(key))return false;
  seen.add(key);
 }
 return true;
}

export function restorePedRelationships({world,game}:ScmRuntime,g:DataView,saved?:PedRelationshipEdit[],version?:2){
 if(!saved){
  if(!world?.setRelationship)return;
  // MAIN starts the Ballas at dislike and the Families at like. SWEET4
  // changes the former to hate, but PIMP cleanup can return it to dislike.
  // SWEET7 sets respect for Grove Street until MANSIO3.
  const sweet=g.getInt32(1808,true);
  const set=(id:number,from:number)=>{
   world?.setRelationship?.(id,from,0);game.recordPedRelationship(id,from,0,true);
  };
  if(sweet>=5&&!g.getInt32(7964,true)&&!game.stats.get(210)&&!game.stats.get(171))set(4,7);
  if(sweet>=9&&g.getInt32(2504,true)<3)set(0,8);
  return;
 }
 // MAIN just initialized the standard gang relationships. Only replay
 // changes to avoid reporting duplicate commands to the world host.
 const before=new Map(game.pedRelationships);
 game.pedRelationships.clear();
 for(const [from,to,set,cleared] of saved){
  // Slots written before mission cleanup kept stale roles (e.g. SMOKE3
  // made MISSION1 hate CJ). A new slot may contain legitimate edits
  // made by a running script after the last mission ended.
  if(version!==2&&involvesMissionPedType(from,to))continue;
  const key=from*32+to,old=before.get(key);
  if(!old||old[2]!==set||old[3]!==cleared){
   if(set!==-1)world?.setRelationship?.(set,from,to);
   for(let id=0;id<5;id++)if(cleared&(1<<id))world?.clearRelationship?.(id,from,to);
  }
  game.pedRelationships.set(key,[from,to,set,cleared]);
 }
}

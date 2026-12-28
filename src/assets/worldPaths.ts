import type {openStaticWorld} from './staticWorldArchive';
import {readImgEntry} from './img';
import {readPathNodes,type PathArea} from './pathNodes';

/** Every path loader's loaded areas, so CPathFind's switches reach all of them (each of the browser's systems keeps
 * its own neighbourhood of areas where the original has one CPathFind). */
export const pathAreaMaps=new Map<Map<number,PathArea>,(previous:ReadonlySet<number>)=>void>();
/** LoadPathFindData's end, which the host sets: the stored switches onto an area just loaded. */
export const pathAreaLoaded:{hook?:(areas:ReadonlyMap<number,PathArea>,areaId:number)=>void}={};
type PathFocus={x:number;z:number};
export const pathGridIndex=(coordinate:number)=>Math.floor((coordinate+3000)/750);
const MISSION_PATH_RADIUS=300;
/** MakeRequestForNodesToBeLoaded keeps one rectangle in addition to normal streaming.
 * The script supplies opposite corners in native x/y coordinates, in either order. */
let requested:ReadonlySet<number>=new Set();
function requestedIndex(coordinate:number){
 const f=Math.fround;
 return Math.max(0,Math.min(7,Math.trunc(f(f(f(coordinate)+3000)/750))));
}
function changeRequest(next:ReadonlySet<number>){
 const previous=requested;
 requested=next;
 for(const update of pathAreaMaps.values())update(previous);
}
export function loadPathNodesInArea(x1:number,y1:number,x2:number,y2:number){
 const ids=new Set<number>();
 markAreas(ids,requestedIndex(Math.min(x1,x2)),requestedIndex(Math.min(y1,y2)),
  requestedIndex(Math.max(x1,x2)),requestedIndex(Math.max(y1,y2)));
 changeRequest(ids);
}
export function releasePathNodes(){
 if(requested.size)changeRequest(new Set());
}
/** The path rectangle tested before physics steering rejoins after losing a navigation record (iOS 0x10019863c). */
export function roadRecoveryAreasLoaded(areas:ReadonlyMap<number,PathArea>,x:number,z:number){
 const f=Math.fround,index=requestedIndex;
 const px=f(x),py=f(-z),right=index(f(px+270)),top=index(f(py+270));
 for(let row=index(f(py-270));row<=top;row++){
  for(let column=index(f(px-270));column<=right;column++)if(!areas.has(row*8+column))return false;
 }
 return true;
}
function markAreas(ids:Set<number>,left:number,bottom:number,right:number,top:number){
 for(let row=Math.max(0,bottom);row<=Math.min(7,top);row++){
  for(let column=Math.max(0,left);column<=Math.min(7,right);column++)ids.add(row*8+column);
 }
}

/** Lazy exterior paths around the player and the mission vehicles requested by the script host. */
export function worldPaths(source:Pick<Awaited<ReturnType<typeof openStaticWorld>>,'file'|'entry'>){
 const areas=new Map<number,PathArea>();
 let latest=new Set<number>();
 const pending=new Map<number,Promise<PathArea>>();
 const readArea=(id:number)=>{
  const loaded=areas.get(id);if(loaded)return Promise.resolve(loaded);
  let load=pending.get(id);
  if(!load){
   const entry=source.entry(`nodes${id}.dat`);
   if(!entry)return undefined;
   load=readImgEntry(source.file,entry).then(bytes=>readPathNodes(bytes,id)).finally(()=>pending.delete(id));
   pending.set(id,load);
  }
  return load;
 };
 const install=(area:PathArea)=>{
  if(areas.has(area.area))return;
  areas.set(area.area,area);pathAreaLoaded.hook?.(areas,area.area);
 };
 // A distant script request must not hold up local traffic or pedestrians.
 // A release or a replacement can arrive while the shared IMG read is in flight.
 const update=(previous?:ReadonlySet<number>)=>{
  if(previous)for(const id of previous)if(!requested.has(id)&&!latest.has(id))areas.delete(id);
  for(const id of requested){
   if(areas.has(id))continue;
   void readArea(id)?.then(area=>{
    if(requested.has(id)&&pathAreaMaps.has(areas))install(area);
   }).catch(error=>console.warn('Requested road nodes failed to load',error));
  }
 };
 pathAreaMaps.set(areas,update);
 if(requested.size)update();
 return {areas,hasArea(x:number,z:number){
  const column=pathGridIndex(x),row=pathGridIndex(-z);
  return column>=0&&column<8&&row>=0&&row<8&&areas.has(row*8+column);
 },async readAreasNear(x:number,z:number,radius:number){
  // A placement query can target a street outside the current traffic neighbourhood during a doorway transfer.
  const needed=new Set<number>();
  markAreas(needed,pathGridIndex(x-radius),pathGridIndex(-z-radius),pathGridIndex(x+radius),pathGridIndex(-z+radius));
  const results=await Promise.all([...needed].map(readArea));
  return results.filter((area):area is PathArea=>area!==undefined);
 },async loadAround(x:number,z:number,missionVehicles:readonly PathFocus[]=[]){
  if(!pathAreaMaps.has(areas))return;
  const needed=new Set<number>(),column=pathGridIndex(x),row=pathGridIndex(-z);
  markAreas(needed,column-1,row-1,column+1,row+1);
  // CPathFind::UpdateStreaming marks a 300-unit rectangle around each ground-based mission vehicle.
  for(const {x,z} of missionVehicles)markAreas(needed,pathGridIndex(x-MISSION_PATH_RADIUS),pathGridIndex(-z-MISSION_PATH_RADIUS),
   pathGridIndex(x+MISSION_PATH_RADIUS),pathGridIndex(-z+MISSION_PATH_RADIUS));
  latest=needed;
  for(const id of needed){
   if(areas.has(id))continue;
   const load=readArea(id);if(!load)continue;
   const area=await load;
   if(latest!==needed||!pathAreaMaps.has(areas))return;
   install(area);
  }
  for(const id of areas.keys())if(!needed.has(id)&&!requested.has(id))areas.delete(id);
  // Retry a missing file on the next streaming update, alongside the local window.
  if(requested.size)update();
 }};
}

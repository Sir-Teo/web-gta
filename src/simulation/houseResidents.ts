import {INTERIOR_TILE,type NativeInteriorRoom} from './nativeInteriorRoom';

export type Household={husbands:string[];wives:string[]};

/** Android StreamPedsForInterior(0) and SetupHousePeds (0x3b7d50, 0x527aac).
 * Duplicate entries in pedgrp.dat weight the second slot. */
export function houseModels({husbands,wives}:Household,gangModel:()=>string|undefined,random=Math.random){
 if(!husbands.length||!wives.length)return [];
 const draw=()=>Math.floor(random()*65536);
 const index=draw()%husbands.length;
 const partner=Math.min(wives.length-1,Math.max(0,index+3-Math.floor(draw()*6/65536)));
 const pair=[husbands[index],wives[partner]];
 const percent=()=>Math.floor(draw()*100/65536);
 const both=percent()<=50;
 const gang=gangModel();
 if(gang&&percent()<=15)return Array.from({length:4-(draw()&1)},()=>gangModel()??gang);
 return both?pair:[pair[1-(draw()&1)]];
}

/** Sample free tile centres after the furniture pass. Native room coordinates
 * use Z for height. The physics world uses Y. */
export function* residentTiles(room:NativeInteriorRoom,random=Math.random){
 const size=room.width*room.depth,start=Math.floor(random()*size);
 for(let i=0;i<size;i++){
  const cell=(start+i)%size,x=cell%room.width,y=Math.floor(cell/room.width);
  if(room.tileAt(x,y)!==INTERIOR_TILE.empty)continue;
  const point=room.pointAt(x+.5,y+.5,0);
  yield {x:point.x,y:point.z,z:-point.y};
 }
}

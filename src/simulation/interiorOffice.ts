import {INTERIOR_TILE,type NativeInteriorRoom,type WorkplaceFixture,type FloorFurnitureLocation} from './nativeInteriorRoom';
import {scaledFurnitureRandom} from '../assets/furniture';

type Turn=FloorFurnitureLocation['turn'];
type OfficeLayout={fixtures:WorkplaceFixture[];seats:WorkplaceFixture[]};
export const officeLayouts=new WeakMap<NativeInteriorRoom,OfficeLayout>();

// IT_OFFICE in furnitur.dat. Desk variants are shared across the room.
const desks=['med_office_desk_1','med_office5_desk_2','officedesk2','officedesk1','med_office2_desk_1','med_office4_desk_2'];
const chairs=['kb_swivelchair1','kb_swivelchair2','off_chairnu','est_chair1','med_office_chair','med_office_chair2'];
const cabinets=['filing_cab_nu01','cj_m_fileing1','cj_m_fileing2','cj_m_fileing3'];

/** Office_PlaceDesk uses a two by two footprint. Reserve the empty cell
 * beside each chair for access, and the two rows just inside the door. */
export function planOffice(room:NativeInteriorRoom,random=()=>Math.floor(Math.random()*65536)){
 const {width:w,depth:d,definition:{door}}=room;
 const draw=(n:number)=>scaledFurnitureRandom(n,random);
 const model=desks[draw(desks.length)];
 const used=new Set<number>(),fixtures:WorkplaceFixture[]=[],seats:WorkplaceFixture[]=[];
 const free=(x:number,y:number)=>room.tileAt(x,y)===INTERIOR_TILE.empty&&!used.has(x*d+y)&&
  !(y<2&&x>=door-2&&x<door+2);
 function pair(x:number,y:number,turn:Turn){
  if(!free(x,y)||!free(x+1,y)||!free(x,y+1)||!free(x+1,y+1))return false;
  for(let i=x;i<x+2;i++)for(let j=y;j<y+2;j++)used.add(i*d+j);
  const desk={model,turn,desk:true,x:x+Number(turn===3),y:y+Number(turn===0)};
  // The KB swivel meshes face local -Y. Keep the worker facing the desk.
  const chair=chairs[draw(chairs.length)];
  const seat={model:chair,turn:chair.startsWith('kb_swivelchair')?(turn^2) as Turn:turn,facing:turn,seat:true,x:x+Number(turn===0||turn===1),y:y+Number(turn===1||turn===2)};
  fixtures.push(desk,seat);seats.push(seat);
  return true;
 }
 // Office_FurnishEdges uses short groups of desks separated by free tiles.
 const edges:[number,number,number,Turn][]=[[1,0,w-2,2],[1,d-2,w-2,0],[0,1,d-2,1],[w-2,1,d-2,3]];
 for(const [x,y,length,turn] of edges){
  const dx=1-turn%2,dy=turn%2;
  for(let n=0;n<length-1;n++){
   if(draw(100)>30+draw(40))continue;
   const run=2+draw(2);
   for(let i=0;i<run&&n<length-1;i++){
    if(!pair(x+dx*n,y+dy*n,turn))break;
    n+=2;
   }
  }
 }
 // Groups of four desks are centred in six-tile bays with a perimeter aisle.
 for(let x=6+Math.floor((w-6)%6/2);x<=w-6;x+=6){
  for(let y=6+Math.floor((d-6)%6/2);y<=d-6;y+=6){
   pair(x,y-2,0);pair(x,y,2);pair(x-2,y,2);pair(x-2,y-2,0);
  }
 }
 for(const [x,y,length,turn] of edges){
  for(let i=0;i<length;i++){
   const a=x+(turn===3?1:0)+i*(1-turn%2),b=y+(turn===0?1:0)+i*(turn%2);
   if(!free(a,b)||draw(100)>=45)continue;
   fixtures.push({x:a,y:b,turn,model:draw(5)?cabinets[draw(cabinets.length)]:'water_coolnu'});
   used.add(a*d+b);
  }
 }
 return {fixtures,seats};
}

/** UpdateOfficePeds (0x528148) samples once on entry to the visible group. */
export function officeStaffCount(seats:number,hour:number,random=()=>Math.floor(Math.random()*65536)){
 if(hour<6||hour>=22)return 0;
 const half=Math.floor(seats/2);
 const count=hour>=9&&hour<18?half+scaledFurnitureRandom(seats-half,random):scaledFurnitureRandom(half,random);
 return Math.min(count,16);
}

export function officeSeat(room:NativeInteriorRoom,chair:WorkplaceFixture){
 const {x,y}=chair,turn=chair.facing??chair.turn;
 const center=room.pointAt(x+.5,y+.5,0);
 const front=room.pointAt(x+.5+[0,-1,0,1][turn],y+.5+[1,0,-1,0][turn],0);
 // Align the seated pose with the cushion, whose offset differs by mesh.
 center.lerp(front,chair.model.startsWith('kb_swivelchair') ? .085 : .165);
 return {position:{x:center.x,y:center.z,z:-center.y},heading:Math.atan2(front.x-center.x,center.y-front.y)};
}

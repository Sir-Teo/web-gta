import {INTERIOR_TILE,type NativeInteriorRoom,type WorkplaceFixture,type FloorFurnitureLocation} from './nativeInteriorRoom';
import {scaledFurnitureRandom} from '../assets/furniture';

// IT_SHOP in the Android furnitur.dat. The end caps and centre of a run
// share an item variant. Read across each triple as left, middle, right.
const cabinets=[
 ['shlf4_cablft','shlf4_cab_mid','shlf4_cab_rt'],
 ['shlf1_cablft1','shlf1_cab_mid','shlf1_cab_rt'],
 ['shlf3_cablft','shlf3_cab_mid2','shlf3_cab_rt'],
 ['shlf2_cablft','shlf2_cab_mid','shlf2_cab_rt'],
];
type Turn=FloorFurnitureLocation['turn'];
type Tile={x:number;y:number};
type Position={x:number;y:number;z:number};
export type ShopPoint={kind:'shelf'|'checkout';position:Position;heading:number;lookAt:Position};
export type ShopLayout={fixtures:WorkplaceFixture[];counter?:Tile;walk:Tile[];points:ShopPoint[]};
export const shopLayouts=new WeakMap<NativeInteriorRoom,ShopLayout>();

/** Interior_c::FurnishShop (Android 0x52c50c). Lay out the room once,
 * before asynchronous model reads. Refreshes keep the same aisle ends. */
export function planShop(room:NativeInteriorRoom,random=()=>Math.floor(Math.random()*65536)){
 const {width:w,depth:d,definition:{door}}=room;
 const plan:ShopLayout={fixtures:[],walk:[],points:[]};
 if(w<=6||d<=6)return plan;
 const draw=(range:number)=>scaledFurnitureRandom(range,random);
 const unit=()=>{
  const n=draw(100);
  return n>50?0:n>25?1:n>10?2:3;
 };
 const free=(x:number,y:number)=>room.tileAt(x,y)===INTERIOR_TILE.empty;
 // Shop_PlaceFixedUnits and Shop_PlaceCounter. Keep the door clear
 // and put the clerk between the 3-tile till and the front wall.
 if(door>=0&&(door>=8||w-door>=8)){
  const left=door>=8&&(w-door<8||!!(random()&1));
  const x=door+(left?-5:2);
  plan.fixtures.push({model:'shlf5_till',x,y:1,turn:0});
  const basket=door+(left?1:-2),turn=draw(4) as Turn;
  if(basket>=0&&basket<w)plan.fixtures.push({model:'shop_baskets',x:basket,y:0,turn});
  plan.counter={x:door+(left?-3:4),y:0};
 }
 // Shop_Place3PieceUnit. Fit runs of two to four units without
 // leaving a single cell between the last end cap and the wall.
 function row(x:number,y:number,length:number,turn:Turn){
  const type=unit(),vertical=turn%2,reverse=turn>=2;
  const at=(i:number)=>({x:x+(vertical?0:i),y:y+(vertical?i:0)});
  for(let i=0;i<length;){
   let available=0;
   while(available<length-i&&free(at(i+available).x,at(i+available).y))available++;
   if(available<2){i++;continue;}
   let count=Math.min(available,2+draw(3));
   if(available-count===1)count=available===3?3:count-1;
   const variant=draw(2);
   for(let j=0;j<count;j++){
    const side=j===0?(reverse?2:0):j===count-1?(reverse?0:2):1;
    const model=variant?'cj_ss_'+(type+1)+'_'+['l','m','r'][side]:cabinets[type][side];
    plan.fixtures.push({...at(i+j),turn,model});
   }
   i+=count;
  }
 }
 row(1,d-1,w-2,0);
 row(0,1,d-2,1);
 row(w-1,1,d-2,3);
 // Alternating back-to-back shelves and two-tile shopping aisles.
 for(let x=3;x<=w-4;x++){
  const column=(x-3)%4;
  if(column===0&&x<w-4)row(x,4,d-7,3);
  if(column===1)row(x,4,d-7,1);
  if(column===3)for(let y=4;y<=d-4;y++)if(free(x,y))plan.walk.push({x,y});
  if(free(x,3))plan.walk.push({x,y:3});
 }
 for(let y=3;y<=d-4;y++)for(const x of [2,w-3])if(free(x,y))plan.walk.push({x,y});
 // Shop_FurnishEdges and Shop_FurnishAisles offer stops beside, never inside,
 // the shelf units. AddInteriorInfo has 16 slots including both till roles.
 if(plan.counter)plan.points.push(shopPoint(room,plan.counter.x,2,0,-1,'checkout'));
 const shelves=new Set(plan.fixtures.filter(f=>f.y>0&&f.model!=='shlf5_till').map(f=>f.x*d+f.y));
 let spacing=0;
 function offer(x:number,y:number,dx:number,dy:number){
  if(plan.points.length>=(plan.counter?15:16)||!free(x,y)||!shelves.has((x+dx)*d+y+dy))return;
  if(spacing>=2&&draw(100)>60){
   plan.points.push(shopPoint(room,x,y,dx,dy,'shelf'));
   spacing=0;
  }
  spacing++;
 }
 for(let x=1;x<w-1;x++)offer(x,d-2,0,1);
 for(let y=2;y<d-2;y++){
  offer(1,y,-1,0);
  offer(w-2,y,1,0);
 }
 for(let x=5;x<=w-4;x+=4)for(let y=4;y<=d-4;y++)offer(x,y,-1,0);
 return plan;
}

function shopPoint(room:NativeInteriorRoom,x:number,y:number,dx:number,dy:number,kind:ShopPoint['kind']):ShopPoint{
 const a=room.pointAt(x+.5,y+.5,0),b=room.pointAt(x+.5+dx,y+.5+dy,0);
 return {kind,position:{x:a.x,y:a.z,z:-a.y},heading:Math.atan2(b.x-a.x,a.y-b.y),lookAt:{x:b.x,y:b.z+1.2,z:-b.y}};
}

/** CTaskInteriorBeInShop::ScanForStuff (Android 0x676d5c) samples a
 * newly encountered point once. A successful payment ends further scans. */
export function scanShop(points:readonly ShopPoint[],position:Position,last:ShopPoint|undefined,
 occupied:(point:ShopPoint)=>boolean,random=Math.random){
 let nearest:ShopPoint|undefined,rangeSq=4;
 for(const point of points){
  const {x,y,z}=point.position;
  const distanceSq=(position.x-x)**2+(position.y-y)**2+(position.z-z)**2;
  if(distanceSq<rangeSq&&!occupied(point)){nearest=point;rangeSq=distanceSq;}
 }
 if(!nearest||nearest===last)return;
 const roll=scaledFurnitureRandom(100,()=>Math.floor(random()*65536));
 const action=nearest.kind==='checkout'?(roll>80?'pay':'pass'):(roll>50?'browse':'look');
 return {point:nearest,action} as const;
}

/** SetupShopPeds (0x527d40). Only slot zero changes on entry. The other
 * seven come from the street and a vacant slot scans forward with wrap. */
export function shopVisitors(keepers:readonly string[],slots:readonly (string|undefined)[],rooms:number,random=Math.random){
 if(!keepers.length||rooms<1)return [];
 const draw=()=>Math.floor(random()*65536);
 const clerk=keepers[draw()%keepers.length];
 const count=rooms*(2+scaledFurnitureRandom(3,draw));
 const models=[clerk];
 for(let i=0;i<count;i++){
  let slot=1+scaledFurnitureRandom(7,draw);
  while(slot<8&&!slots[slot])slot++;
  models.push(slot<8?slots[slot]!:clerk);
 }
 return models;
}

export function* visitorTiles(room:NativeInteriorRoom,clerk:boolean){
 const plan=shopLayouts.get(room);
 if(!plan)return;
 // The arcade cabinet in X7_11S can occupy the register end. Test the
 // other two positions behind the same till before giving up.
 const tiles=clerk&&plan.counter?[0,1,2].map(offset=>({x:plan.counter!.x-offset,y:0})):plan.walk;
 const start=clerk?0:Math.floor(Math.random()*tiles.length);
 for(let i=0;i<tiles.length;i++){
  const {x,y}=tiles[(start+i)%tiles.length];
  if(room.tileAt(x,y)!==INTERIOR_TILE.empty)continue;
  const p=room.pointAt(x+.5,y+.5,0);
  const front=room.pointAt(x+.5,y+1.5,0);
  yield {x:p.x,y:p.z,z:-p.y,heading:clerk?Math.atan2(front.x-p.x,p.y-front.y):undefined};
 }
}

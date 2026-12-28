import {Matrix4,Vector3} from 'three';
import type {IdeInteriorRoom} from '../assets/ide';
import {scaledFurnitureRandom} from '../assets/furniture';

export const INTERIOR_TILE={empty:0,entranceSide:2,perimeter:3,furniture:5,tallFurniture:6,entrance:7,door:8,window:9,windowFurniture:10,excluded:11} as const;
export const INTERIOR_ROOM_TYPE={shop:0,office:1,lounge:2,bedroom:3,kitchen:4} as const;
const MAX_ROOM_SIDE=30;
export type FloorFurnitureLocation={x:number;y:number;lift:number;turn:0|1|2|3};
export type SurfaceFurnitureLocation={x:number;y:number;lift:number;heading:number};
export type WorkplaceFixture=Omit<FloorFurnitureLocation,'lift'>&{
 model:string;desk?:boolean;seat?:boolean;facing?:FloorFurnitureLocation['turn'];handle?:number;
};
type FloorFurniture={allowShopCorner?:boolean;width:number;depth:number;allowsWindow:boolean;tall:boolean;maxAngle:number};
type FurniturePose={matrix:Matrix4;local:Vector3};

/** One active interior effect. Layout coordinates start at the room's lower corner, while
 * the IDE effect position describes its centre. Tests and placement code share this frame. */
export class NativeInteriorRoom {
 readonly width:number;
 readonly depth:number;
 private readonly tiles:Uint8Array;
 private readonly transform:Matrix4;

 constructor(readonly definition:IdeInteriorRoom,buildingMatrix:Matrix4,readonly identity=JSON.stringify([definition,buildingMatrix.elements])){
  const {width,depth,rotation,position,door,type}=definition;
  // The native room stores a fixed 30×30 grid. Keep inactive columns out of the browser's grid.
  this.width=width<=MAX_ROOM_SIDE?width:0;
  this.depth=depth<=MAX_ROOM_SIDE?depth:0;
  this.tiles=new Uint8Array(this.width*this.depth);
  this.transform=new Matrix4().makeRotationZ(rotation*Math.PI/180).setPosition(...position).premultiply(buildingMatrix);

  this.markRanges(definition.doorRanges,INTERIOR_TILE.door);
  this.markRanges(definition.windowRanges,INTERIOR_TILE.window);
  for(const [x,y,w,d] of definition.exclusions)this.markEmptyRectangle(x,y,w,d,INTERIOR_TILE.excluded);

  if(type===INTERIOR_ROOM_TYPE.shop){
   this.markEmptyRectangle(door-1,0,2,1,INTERIOR_TILE.entrance);
   for(const x of [0,this.width-1])for(const y of [0,this.depth-1])this.markEmptyRectangle(x,y,1,1,INTERIOR_TILE.entranceSide);
  }
  // The three house routines reserve their main entrance before placing any items.
  const {lounge,bedroom,kitchen}=INTERIOR_ROOM_TYPE;
  if(type===lounge||type===bedroom||type===kitchen)this.markEmptyRectangle(door-1,0,2,type===bedroom?2:1,INTERIOR_TILE.entrance);
  if(type===lounge){
   this.markEmptyRectangle(door-2,0,1,1,INTERIOR_TILE.entranceSide);
   this.markEmptyRectangle(door+1,0,1,1,INTERIOR_TILE.entranceSide);
  }
  if(type===kitchen){
   this.markEmptyRectangle(1,0,this.width-2,1,INTERIOR_TILE.perimeter);
   this.markEmptyRectangle(1,this.depth-2,this.width-2,1,INTERIOR_TILE.perimeter);
   this.markEmptyRectangle(1,0,1,this.depth-1,INTERIOR_TILE.perimeter);
   this.markEmptyRectangle(this.width-2,0,1,this.depth-1,INTERIOR_TILE.perimeter);
  }
 }

 /** Interior_c::IsVisible uses the camera in scene axes and a five metre
  * margin in room axes. A doorway can also be seen from the corridor. */
 visibleFrom(camera:{x:number;y:number;z:number}){
  const m=this.transform.elements,x=camera.x-m[12],y=-camera.z-m[13],z=camera.y-m[14];
  const distance=(i:number)=>Math.abs(x*m[i]+y*m[i+1]+z*m[i+2]);
  if(distance(0)<=this.width/2+5&&distance(4)<=this.depth/2+5&&distance(8)<=this.definition.height/2+5)return true;
  if(this.definition.door<=0)return false;
  const entry=this.pointAt(this.definition.door,0,0);
  return (camera.x-entry.x)**2+(camera.z+entry.y)**2<100;
 }

 /** World XYZ in native axes. Furnishing positions can land between whole tiles. */
 pointAt(x:number,y:number,z:number){
  return new Vector3(x-this.width*.5,y-this.depth*.5,z-this.definition.height*.5).applyMatrix4(this.transform);
 }

 /** CInterior::PlaceFurniture at 0x1002c081c takes a fractional room coordinate and
  * a support height. It aligns the collision base to that height without filling floor tiles. */
 surfaceFurniturePose({x,y,lift,heading}:SurfaceFurnitureLocation,minZ:number):FurniturePose{
  const f=Math.fround;
  const local=new Vector3(f(f(x)-this.width*.5),f(f(y)-this.depth*.5),f(f(f(lift)-this.definition.height*.5)-f(minZ)));
  const angle=f(f(f(heading)*f(Math.PI))/180);
  return {matrix:this.furnitureMatrix(local,angle),local};
 }

 tileAt(x:number,y:number){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=this.width||y<0||y>=this.depth)return undefined;
  return this.tiles[x*this.depth+y];
 }

 placeFixture<T>(fixture:WorkplaceFixture,lift:number,random:()=>number,create:(matrix:Matrix4)=>T|undefined){
  const {model,x,y,turn}=fixture,till=model==='shlf5_till';
  // Shop_PlaceCounter passes the override flag to PlaceFurniture for the
  // basket only. On narrow layouts its position is a reserved corner.
  const item={width:till?3:fixture.desk?2:1,depth:1,maxAngle:till?5:0,allowsWindow:false,tall:false,
   allowShopCorner:model==='shop_baskets'&&this.definition.type===INTERIOR_ROOM_TYPE.shop};
  return this.placeFloorFurniture(item,{x,y,turn,lift},random,create);
 }

 /** Interior_c's floor placement (iOS 0x1002bfb70, mode 1). Commit the occupied
  * tiles only after the view or object pool accepts the placement. */
 placeFloorFurniture<T>(item:FloorFurniture,{x,y,lift,turn}:FloorFurnitureLocation,random:()=>number,create:(matrix:Matrix4,local:Vector3)=>T|undefined){
  const width=turn%2?item.depth:item.width,depth=turn%2?item.width:item.depth;
  if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isInteger(width)||!Number.isInteger(depth)||!Number.isFinite(lift)||
    x<0||y<0||width<0||depth<0||x+width>this.width||y+depth>this.depth)return undefined;
  for(let col=x;col<x+width;col++)for(let row=y;row<y+depth;row++){
   const tile=this.tiles[col*this.depth+row];
   if(item.allowShopCorner&&row===0&&(col===0||col===this.width-1)&&
     (tile===INTERIOR_TILE.entranceSide||tile===INTERIOR_TILE.door))continue;
   if(tile!==INTERIOR_TILE.empty&&!(tile===INTERIOR_TILE.window&&item.allowsWindow))return undefined;
  }
  const quarterHeading=Math.fround(turn*Math.fround(Math.PI)*.5);
  const angle=item.maxAngle?Math.fround((scaledFurnitureRandom(item.maxAngle*2,random)-item.maxAngle)*Math.fround(Math.PI/180)):0;
  const originX=x+.5+(turn===1||turn===2?width-1:0),originY=y+.5+(turn===2||turn===3?depth-1:0);
  // T(pivot) · R(jitter) · T(-pivot) in the item's frame. The rotated footprint keeps the same tiles.
  const pivotX=(item.width-1)*.5,pivotY=(item.depth-1)*.5;
  const cos=Math.cos(angle),sin=Math.sin(angle),dx=pivotX*(1-cos)+pivotY*sin,dy=pivotY*(1-cos)-pivotX*sin;
  const c=Math.cos(quarterHeading),s=Math.sin(quarterHeading);
  const local=new Vector3(originX+c*dx-s*dy-this.width*.5,originY+s*dx+c*dy-this.depth*.5,lift-this.definition.height*.5);
  const placed=create(this.furnitureMatrix(local,quarterHeading+angle),local);
  if(placed===undefined)return undefined;
  for(let col=x;col<x+width;col++)for(let row=y;row<y+depth;row++){
   const index=col*this.depth+row;
   this.tiles[index]=item.tall?INTERIOR_TILE.tallFurniture:
    this.tiles[index]===INTERIOR_TILE.window?INTERIOR_TILE.windowFurniture:INTERIOR_TILE.furniture;
  }
  return placed;
 }

 private furnitureMatrix(local:Vector3,angle:number){
  return new Matrix4().makeRotationZ(angle).premultiply(this.transform).setPosition(local.clone().applyMatrix4(this.transform));
 }

 /** Interior_c's initial tile setup (iOS 0x1002bdff0) reads half-open ranges in IDE order. */
 private markRanges([left,top,right]:IdeInteriorRoom['doorRanges'],value:number){
  this.markEmptyRectangle(0,left[0],1,left[1]-left[0],value);
  this.markEmptyRectangle(top[0],this.depth-1,top[1]-top[0],1,value);
  this.markEmptyRectangle(this.width-1,right[0],1,right[1]-right[0],value);
 }

 private markEmptyRectangle(x:number,y:number,width:number,depth:number,value:number){
  if(x<0||y<0||width<1||depth<1||x+width>this.width||y+depth>this.depth)return;
  for(let col=x;col<x+width;col++){
   const start=col*this.depth+y,end=start+depth;
   for(let i=start;i<end;i++)if(this.tiles[i]===INTERIOR_TILE.empty)this.tiles[i]=value;
  }
 }
}

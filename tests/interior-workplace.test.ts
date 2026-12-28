import {readFileSync} from 'node:fs';
import {Matrix4} from 'three';
import {expect,test} from 'vitest';
import {readIdeAssociations} from '../src/assets/ide';
import {readPedGroups} from '../src/assets/pedGroups';
import {INTERIOR_TILE,NativeInteriorRoom,type WorkplaceFixture} from '../src/simulation/nativeInteriorRoom';
import {planShop,scanShop,shopVisitors,type ShopPoint} from '../src/simulation/interiorShop';
import {officeSeat,officeStaffCount,planOffice} from '../src/simulation/interiorOffice';

function rooms(file:string,type:number){
 const path='public/play/world/files/ide/interior/'+file+'.ide';
 return readIdeAssociations(readFileSync(path,'latin1')).flatMap(d=>d.interiorRooms??[]).filter(d=>d.type===type)
  .map(d=>new NativeInteriorRoom(d,new Matrix4().makeRotationZ(.55).setPosition(100,125,20)));
}
function place(room:NativeInteriorRoom,fixtures:WorkplaceFixture[]){
 for(const fixture of fixtures){
  const {x,y,model}=fixture;
  const placed=room.placeFixture(fixture,0,()=>0,()=>true);
  expect(placed,model+' at '+x+','+y).toBe(true);
 }
}

test.each([0,32767,65535])('all seven shop rooms keep their doors, counters and aisles accessible at draw %i',draw=>{
 const stores=rooms('gen_int1',0);
 expect(stores).toHaveLength(7);
 for(const room of stores){
  const plan=planShop(room,()=>draw);
  place(room,plan.fixtures);
  expect(plan.counter).toBeDefined();
  expect(plan.fixtures.filter(f=>f.model==='shop_baskets')).toHaveLength(1);
  expect(room.tileAt(plan.counter!.x,0)).toBe(INTERIOR_TILE.empty);
  expect(room.tileAt(room.definition.door,0)).toBe(INTERIOR_TILE.entrance);
  expect(plan.walk.length).toBeGreaterThan(2);
  expect(plan.walk.every(({x,y})=>room.tileAt(x,y)===INTERIOR_TILE.empty)).toBe(true);
 }
});

test.each([0,32767,65535])('planning department seats face their desks and preserve door access at draw %i',draw=>{
 const offices=rooms('int_veg',1);
 expect(offices).toHaveLength(5);
 for(const room of offices){
  const {fixtures,seats}=planOffice(room,()=>draw);
  place(room,fixtures);
  expect(seats.length).toEqual(fixtures.filter(f=>f.desk).length);
  expect(room.tileAt(room.definition.door-1,0)).not.toBe(INTERIOR_TILE.furniture);
  for(const seat of seats){
   const {position,heading}=officeSeat(room,seat);
   const desk=fixtures[fixtures.indexOf(seat)-1];
   const facing=room.pointAt(desk.turn%2?desk.x+.5:seat.x+.5,desk.turn%2?seat.y+.5:desk.y+.5,0);
   const forward=Math.atan2(facing.x-position.x,-position.z-facing.y);
   expect(heading).toBeCloseTo(forward);
   expect(seat.turn).toBe(seat.model.startsWith('kb_')?desk.turn^2:desk.turn);
  }
 }
});

test('office activation uses the rotated camera volume and the corridor near the door',()=>{
 const room=rooms('int_veg',1)[0];
 const visible=(x:number,y:number,z:number)=>{
  const p=room.pointAt(x,y,z);
  return room.visibleFrom({x:p.x,y:p.z,z:-p.y});
 };
 expect(visible(room.width+4,room.depth,2)).toBe(true);
 expect(visible(room.width+12,room.depth,2)).toBe(false);
 expect(visible(room.definition.door,-9,2)).toBe(true);
 expect(visible(room.definition.door,-11,2)).toBe(false);
});

test('office staff shifts and the per-group limit',()=>{
 const counts=(hour:number)=>[0,65535].map(draw=>officeStaffCount(9,hour,()=>draw));
 for(const hour of [5,22,23,0])expect(counts(hour)).toEqual([0,0]);
 for(const hour of [6,8,18,21])expect(counts(hour)).toEqual([0,3]);
 for(const hour of [9,17])expect(counts(hour)).toEqual([4,8]);
 expect(officeStaffCount(50,12,()=>65535)).toBe(16);
 expect(officeStaffCount(0,12)).toBe(0);
});

test('pedgrp rosters, shop visitor slots, fallback and shared checkout for two rooms',()=>{
 const {shopkeepers,officeWorkers}=readPedGroups(readFileSync('public/play/world/files/data/pedgrp.dat','latin1'));
 expect(officeWorkers).toEqual(['wmybu','wfybu','sofybu','bmybu','bfybu']);
 expect(shopkeepers).toEqual(['wmybu','bmybu']);
 expect(shopVisitors(shopkeepers,['wrong',undefined,'visitor'],1,()=>0)).toEqual(['wmybu','visitor','visitor']);
 expect(shopVisitors(shopkeepers,[],2,()=>65535/65536)).toEqual(Array(9).fill('bmybu'));
});

test('shop interaction points fit the 16 slots and face a furnished tile in every rotated layout',()=>{
 for(const room of rooms('gen_int1',0)){
  const plan=planShop(room,()=>65535);
  place(room,plan.fixtures);
  expect(plan.points.length).toBeGreaterThan(1);
  expect(plan.points.length).toBeLessThanOrEqual(15); // the clerk has the last slot
  expect(plan.points.filter(p=>p.kind==='checkout')).toHaveLength(1);
  for(const point of plan.points){
   const {position:a,lookAt:b,heading}=point;
   expect(Math.sin(heading)).toBeCloseTo(b.x-a.x);
   expect(Math.cos(heading)).toBeCloseTo(b.z-a.z);
   const tiles=(p:{x:number;z:number})=>{
    for(let x=0;x<room.width;x++)for(let y=0;y<room.depth;y++){
     const center=room.pointAt(x+.5,y+.5,0);
     if(Math.hypot(p.x-center.x,p.z+center.y)<.01)return room.tileAt(x,y);
    }
   };
   expect(tiles(a)).toBe(INTERIOR_TILE.empty);
   expect(tiles(b)).toBe(INTERIOR_TILE.furniture);
  }
 }
});

test('ScanForStuff samples a newly encountered free point once, within two metres',()=>{
 const point=(kind:ShopPoint['kind'],x:number)=>({kind,position:{x,y:4,z:0},heading:0,lookAt:{x,y:5,z:1}});
 const p={x:0,y:4,z:0},shelf=point('shelf',1),checkout=point('checkout',1.5);
 const sample=(n:number,occupied?:ShopPoint)=>scanShop([checkout,shelf],p,undefined,t=>t===occupied,()=>(n+.5)/100);
 expect(sample(50)).toEqual({point:shelf,action:'look'});
 expect(sample(51)).toEqual({point:shelf,action:'browse'});
 expect(sample(80,shelf)).toEqual({point:checkout,action:'pass'});
 expect(sample(81,shelf)).toEqual({point:checkout,action:'pay'});
 const unexpected=()=>{throw new Error('repeated draw');};
 expect(scanShop([checkout,shelf],p,shelf,()=>false,unexpected)).toBeUndefined();
 expect(scanShop([shelf],p,undefined,()=>true,unexpected)).toBeUndefined();
 expect(scanShop([point('shelf',2)],p,undefined,()=>false,unexpected)).toBeUndefined();
});

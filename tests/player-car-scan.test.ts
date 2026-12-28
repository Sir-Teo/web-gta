import {expect,test} from 'vitest';
import {playerCarScan,playerCarReaction,vehicleKillsPeds,type PlayerCarScan} from '../src/combat/nativeCarPedHit';

const zero={x:0,y:0,z:0},right={...zero,x:1},forward={...zero,y:1},up={...zero,z:1};
const pos=(x:number,y:number,z=0)=>({x,y,z});
const car:PlayerCarScan={
 right,forward,up,relative:pos(0,2),boundsMin:pos(-1,-2,-1),boundsMax:pos(1,2,1),
 speed:pos(0,.24),intensity:15,standing:true,walkDot:0,stuck:false,normalZ:0,
};
const scan=(change:Partial<PlayerCarScan>)=>playerCarScan({...car,...change});
test('scanner compares squared speed and directional speed at the native single precision limits',()=>{
 const words=new Uint32Array([0x3b23d70a,0x3b23d70b,0x3b23d70c]);
 expect(Array.from(new Float32Array(words.buffer),vehicleKillsPeds)).toEqual([false,false,true]);
 expect(scan({speed:pos(0,5/50)}).event.kind).toBe('none');
 expect(scan({speed:pos(0,5.1/50)}).event.kind).toBe('hit');
 expect(scan({speed:pos(0,5.1/50),relative:pos(0,2,1)}).event.kind).toBe('none');
 expect(scan({speed:pos(0,5.1/50,.08),relative:pos(0,2,1)}).event.kind).toBe('hit');
 // Native normalization rounds the length, reciprocal and components.
 expect(scan({speed:pos(0,.10307764261960983),relative:pos(0,2,.5)}).event.kind).toBe('hit');
 expect(scan({speed:pos(0,-.3)}).event.kind).toBe('none');
 expect(scan({speed:pos(0,-.3),relative:pos(0,-2)}).event.kind).toBe('hit');
});
test('a glancing pass requires velocity toward the selected side of the box',()=>{
 for(const sign of [-1,1]){
  const relative=pos(1.4*sign,.2);
  expect(scan({relative}).event.kind).toBe('none');
  expect(scan({relative,speed:pos(.11*sign,.25)}).event.kind).toBe('hit');
  expect(scan({relative,speed:pos(-.11*sign,.25)}).event.kind).toBe('none');
 }
 // Rotated through 90 degrees, passenger side now faces +Y.
 expect(scan({right:forward,forward:pos(-1,0),relative:pos(0,1.5)}).event.kind).toBe('hit');
 // Offset bounds put the same location in the frontal cone. Project from the vehicle origin.
 expect(scan({relative:pos(1,1.5),boundsMin:pos(0,-2,-1),boundsMax:pos(2,2,1)}).event.kind).toBe('hit');
});
test('the scanner discounts inward standing motion before capping, a direct wall hit uses the raw intensity',()=>{
 expect(scan({intensity:23,walkDot:-.1}).event).toEqual({kind:'hit',intensity:16});
 expect(scan({intensity:23,walkDot:-.1,standing:false}).event).toEqual({kind:'hit',intensity:20});
 expect(scan({intensity:11,walkDot:.1}).event).toEqual({kind:'hit',intensity:11});
 expect(scan({intensity:12,walkDot:-.3}).event).toEqual({kind:'hit',intensity:0});
 expect(scan({stuck:true,speed:pos(0,.05)}).killWithCar).toBeUndefined();
 expect(scan({stuck:true,speed:pos(0,.051),walkDot:-.3}).killWithCar).toBe(15);
 expect(scan({stuck:true,speed:pos(0,.051),intensity:4,normalZ:-.81}).killWithCar).toBe(4);
 expect(scan({stuck:true,speed:pos(0,.051),intensity:4,normalZ:-.80}).killWithCar).toBeUndefined();
});
test('vehicle reaction uses signed speed in the chassis plane and a quarter arm',()=>{
 for(const sign of [-1,1]){
  const r=playerCarReaction(pos(0,2,1),up,pos(0,10*sign,2),1500);
  expect(r.arm).toEqual(pos(0,.5,0));
  expect(r.impulse.y/1500).toBeCloseTo(-4.6875*sign);
  expect(r.impulse.z/1500).toBeCloseTo(.9375*sign);
  expect(r.arm.y*r.impulse.z/3000).toBeCloseTo(.234375*sign);
 }
 expect(playerCarReaction(pos(2,0),up,pos(10,0),3200).impulse.x).toBeCloseTo(-8000);
 expect(playerCarReaction(pos(2,0),up,pos(0,10),1500).impulse.x).toBeCloseTo(0);
});

test('class 9 bikes and BMX receive the larger recoil at the same contact speed',()=>{
 const ordinary=playerCarReaction(pos(0,2,1),up,pos(0,12,0),400);
 const bike=playerCarReaction(pos(0,2,1),up,pos(0,12,0),400,true);
 expect(ordinary.impulse.y).toBe(-600);
 expect(bike.impulse.y).toBe(-900);
 expect(bike.impulse.z).toBe(180);
 expect(bike.arm).toEqual(ordinary.arm);
});

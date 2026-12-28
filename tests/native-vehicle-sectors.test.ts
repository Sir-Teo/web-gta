import {expect,test} from 'vitest';
import {NativeEntityScanner} from '../src/ped/nativePedScanner';
import {nativeVehicleSector,NativeVehicleSectors} from '../src/simulation/nativeVehicleSectors';
import {NativeVehicleSlots} from '../src/simulation/nativeVehicleSlots';

const point=(x:number,y=25)=>({x,y,z:0});

test('train wake edges use float32 division and addition before any world clipping',()=>{
 // The 3 m scan touches the next sector exactly at nose X=47 and 2197.
 // Multiplying by f32(.02) in double loses both positive boundaries.
 expect([47-3,47+3,2197-3,2197+3].map(nativeVehicleSector)).toEqual([60,61,103,104]);
 // At 2200, the preceding float still rounds up after the world offset.
 const ulp=2**-12;
 expect([2200-2*ulp,2200-ulp,2200].map(nativeVehicleSector)).toEqual([103,104,104]);
 expect([-3000-ulp,-3000,-1750,0,3000].map(nativeVehicleSector)).toEqual([-1,0,25,60,120]);
});

test('newest vehicle first on Add, opposite order after the moving list is processed head first',()=>{
 const lists=new NativeVehicleSectors<object>(),slots=new NativeVehicleSlots<object>();
 const a={id:1},b={id:2},c={id:3},at=point(25);
 for(const car of [a,b,c]){slots.allocate(car);lists.update(car,at,3);}
 expect(lists.scan(at,10)).toEqual([c,b,a]);
 // An incidental position check within a cell leaves its links alone.
 lists.update(a,point(26),3);
 expect(lists.scan(at,10)).toEqual([c,b,a]);
 // AddToMovingList pushes at the head. Even with zero speeds, the
 // successful collision pass calls RemoveAndAdd, pushing at the head again.
 for(const car of [c,b,a])lists.update(car,at,3,true);
 expect(lists.scan(at,10)).toEqual([a,b,c]);
 lists.update(b,at,3,true);
 expect(lists.scan(at,10)).toEqual([b,a,c]);
 expect([a,b,c].map(car=>slots.indexOf(car))).toEqual([0,1,2]);
});

test('a sensor visits southern rows then western columns, retaining the first equal-distance bus',()=>{
 const origin=point(0,0),lists=new NativeVehicleSectors<ReturnType<typeof point>>();
 const [sw,se,nw,ne]=[point(-6,-6),point(6,-6),point(-6,6),point(6,6)];
 for(const bus of [sw,se,nw,ne])lists.update(bus,bus,1);
 const scan=new NativeEntityScanner<typeof origin>();
 const tick=()=>scan.scan(()=>origin,15,()=>lists.scan(origin,15),bus=>bus);
 expect(tick()).toBe(true);
 expect(scan.entities).toEqual([sw,se,nw,ne]);
 // A transformed model sphere extends into the row below and column
 // to the left. The origin used for distance is still (+6,+6).
 lists.update(ne,point(2,2),3);
 expect(lists.scan(origin,15)).toEqual([ne,sw,se,nw]);
 for(let i=0;i<16;i++)expect(tick()).toBe(false);
 expect(scan.entities[0]).toBe(sw);
 expect(tick()).toBe(true);
 expect(scan.entities).toEqual([ne,sw,se,nw]);
});

test('multi-sector movement drops stale links, supports removal from the middle and preserves independent snapshots',()=>{
 const lists=new NativeVehicleSectors<object>(),at=point(50,50);
 const a={id:1},b={id:2},c={id:3};
 for(const car of [a,b,c])lists.update(car,at,2);
 const snapshot=lists.scan(at,10);
 lists.remove(b);lists.remove(b);
 lists.update(c,point(75,75),2);
 for(const x of [45,55])for(const y of [45,55])
  expect(lists.scan(point(x,y),1)).toEqual(x>50&&y>50?[c,a]:[a]);
 lists.update(c,at,2);
 expect(lists.scan(at,2000)).toEqual([c,a]);
 lists.clear();
 expect(lists.scan(at,10)).toEqual([]);
 lists.update(b,at,2);
 expect(lists.scan(at,10)).toEqual([b]);
 expect(snapshot).toEqual([c,b,a]);
});

test('50-unit cells use float32 divide then add, and include an upper edge on the sector boundary',()=>{
 const lists=new NativeVehicleSectors<object>(),left=point(-25),right=point(25);
 const edge={id:1},roundsRight={id:2},staysLeft={id:3};
 lists.update(edge,point(-1),1);
 // Despite the negative X, adding -0.000001 to 60 rounds to 60 in float32.
 lists.update(roundsRight,point(-.00005),0);
 lists.update(staysLeft,point(-.0002),0);
 expect(lists.scan(left,1)).toEqual([staysLeft,edge]);
 expect(lists.scan(right,1)).toEqual([roundsRight,edge]);
 expect(lists.scan(point(-1),1)).toEqual([staysLeft,edge,roundsRight]);
});

test('16×16 aliases yield one candidate apiece, with the 3D and 16-nearest cuts left to the scanner',()=>{
 const lists=new NativeVehicleSectors<ReturnType<typeof point>>(),origin=point(25);
 const near=Array.from({length:18},()=>point(32));
 for(const car of near)lists.update(car,car,2);
 const repeatedX=point(825),repeatedY=point(25,-775);
 for(const car of [repeatedX,repeatedY])lists.update(car,car,2);
 expect(lists.scan(origin,10)).toEqual([repeatedY,repeatedX,...near.slice().reverse()]);
 const scanner=new NativeEntityScanner<typeof origin>();
 scanner.scan(()=>origin,10,()=>lists.scan(origin,10),v=>v);
 expect(scanner.entities).toHaveLength(16);
 expect(scanner.entities[0]).toBe(near[17]);
 expect(scanner.entities[15]).toBe(near[2]);
 expect(scanner.entities).not.toContain(near[1]);
});

test('scan clips to 0..119, initial Add checks all four edges, and RemoveAndAdd wraps outside the world',()=>{
 const lists=new NativeVehicleSectors<object>(),west={id:1},east={id:2};
 lists.update(west,point(-2975),1);lists.update(east,point(2975),1);
 expect(lists.scan(point(-3001),.5)).toEqual([]);
 expect(lists.scan(point(-3001),1)).toEqual([west]);
 expect(lists.scan(point(3000),0)).toEqual([]);
 expect(lists.scan(point(3000),1)).toEqual([east]);
 // The last admissible Add cell 120 aliases cell 104. A sphere
 // touching 121 fails Add entirely, but can later be reinserted.
 const at120=point(3025),limit={id:3},outside={id:4};
 lists.update(limit,at120,1);lists.update(outside,at120,25);
 expect(lists.scan(point(2225),1)).toEqual([limit]);
 lists.update(outside,at120,25,true);
 expect(lists.scan(point(2225),1)).toEqual([outside,limit]);
 const lower={id:5},pastLower={id:6};
 lists.update(lower,point(-9000),0);lists.update(pastLower,point(-9001),0);
 expect(lists.scan(point(2201),0)).toEqual([lower,outside,limit]);
});

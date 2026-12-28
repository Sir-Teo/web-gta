import {expect,test} from 'vitest';
import {MAX_PERMANENT_SHADOWS,NativePermanentShadows,explosionScorch,pedBloodPool} from '../src/render/nativePermanentShadows';

test('bleeding samples the native origin within 50 metres and uses four independent draws',()=>{
 const values=[255,128,127,8191],draw=()=>values.shift()!;
 const at={x:5,y:8,z:10};
 expect(pedBloodPool(at,[5,8,60],draw)).toBeUndefined();
 expect(pedBloodPool(at,[35,48,10],draw)).toBeUndefined();
 expect(values).toHaveLength(4);
 const pool=pedBloodPool(at,[5,8,59],draw)!;
 expect(values).toHaveLength(0);
 expect(pool).toMatchObject({texture:'bloodpool_64',type:1,intensity:255,color:[200,0,0],zDistance:4,durationMs:6095});
 expect(pool.position).toEqual([expect.closeTo(4.552),expect.closeTo(8.441),11]);
 expect(pool.front).toEqual([expect.closeTo(.3405),0]);
 expect(pool.side).toEqual([0,-pool.front[0]]);
});

test('permanent marks fade by age then horizontal distance, retaining slots outside the draw range',()=>{
 const table=new NativePermanentShadows();
 table.add(pedBloodPool({x:0,y:0,z:0},[0,0,0],()=>64)!,0);
 expect(table.pools(0,[40,0,1])).toEqual([]);
 expect(table.count).toBe(1);
 expect(table.pools(1548,[30,0,200])[0]).toMatchObject({intensity:255,color:[200,0,0]});
 expect(table.pools(1806,[35,0,1])[0]).toMatchObject({intensity:63,color:[50,0,0]});
 expect(table.pools(2064)).toEqual([]);
});

test('only the oldest mark with both axes shorter than half a metre yields a full slot',()=>{
 const table=new NativePermanentShadows(),scorch=explosionScorch([0,0,0]);
 const small=pedBloodPool({x:0,y:0,z:0},[0,0,0],()=>0)!;
 table.add({...small,front:[.5,0]},0);
 table.add({...small,side:[0,-.5]},0);
 table.add(small,10);table.add(small,20);
 for(let i=4;i<MAX_PERMANENT_SHADOWS;i++)table.add(scorch,30);
 expect(table.add(scorch,40)).toBe(true);
 expect(table.pools(40).slice(0,4).map(p=>p.id)).toEqual([0,1,48,3]);
 table.remove(48);
 expect(table.count).toBe(47);
 expect(table.add(small,50)).toBe(true);
 expect(table.pools(50).slice(0,4).map(p=>p.id)).toEqual([0,1,49,3]);
});

test('an explosion scorch lasts 30 s, fades over its last quarter, and the table holds 48',()=>{
 const table=new NativePermanentShadows();
 expect(table.add(explosionScorch([1,2,3]),1000)).toBe(true);
 const [pool]=table.pools(1000);
 expect(pool).toMatchObject({position:[1,2,3],front:[8,0],side:[0,-8],intensity:200,color:[0,0,0],maxHeight:10});
 expect(table.pools(1000+22500)[0].intensity).toBe(200);
 expect(table.pools(1000+26250)[0].intensity).toBe(100);
 expect(table.pools(1000+30000)).toEqual([]);
 for(let i=0;i<MAX_PERMANENT_SHADOWS;i++)expect(table.add(explosionScorch([i,0,0]),0)).toBe(true);
 expect(table.add(explosionScorch([0,0,0]),0)).toBe(false);
});

test('oil removal selects only types 4 and 8 strictly inside XY bounds, preserving burning oil and scorch marks',()=>{
 const table=new NativePermanentShadows();
 for(const type of [1,4,5,6,7,8])table.add({...explosionScorch([5,5,1000]),type},0);
 table.removeOilInArea(0,10,0,10);
 expect(table.pools(0)).toHaveLength(4);
 // Scorches and other stages use their original ids; oil's z never exempts it from removal.
 expect(table.pools(0).map(p=>p.id)).toEqual([0,2,3,4]);
});

test('native oil removal preserves exact edges and degenerate rectangles, and releases pool capacity',()=>{
 const table=new NativePermanentShadows();
 for(const p of [[0,5,0],[10,5,0],[5,0,0],[5,10,0],[5,5,0]] as [number,number,number][])table.add({...explosionScorch(p),type:4},0);
 table.removeOilInArea(5,5,0,10);expect(table.count).toBe(5);
 table.removeOilInArea(0,10,0,10);expect(table.pools(0).map(p=>p.position)).toEqual([[0,5,0],[10,5,0],[5,0,0],[5,10,0]]);
 for(let i=4;i<MAX_PERMANENT_SHADOWS;i++)expect(table.add(explosionScorch([20,20,0]),0)).toBe(true);
 expect(table.count).toBe(MAX_PERMANENT_SHADOWS);
});

test('oil boundaries use the shadow table float32 coordinates',()=>{
 const table=new NativePermanentShadows();table.add({...explosionScorch([10-1e-8,5,0]),type:8},0);
 table.removeOilInArea(0,10,0,10);expect(table.count).toBe(1);
});

import {expect,test} from 'vitest';
import {MAX_SCRIPT_OBJECTS,OBJECT_TEMPORARY,ScmObjects} from '../src/engine/ScmObjects';
import {COMBINE_FRAMES,CombineModelStream,insideCombineBlades,stepCombine,stepCombineDischarge} from '../src/vehicle/nativeCombine';

const step=50/30,rest={reel:0,roll:0},front={x:1.5,y:2,z:-1};

test('the combine reel uses only forward motion and caps at 0.1 native units per step',()=>{
 const reel=(speed:number)=>stepCombine(rest,speed,step,front,-1,-1,0,0,true,false).reel;
 expect(reel(-1)).toBe(0);
 expect(reel(0)).toBe(0);
 expect(reel(.05)).toBeCloseTo(-.05*step,7);
 expect(reel(1)).toBeCloseTo(-.1*step,7);
});

test('the combine header follows the mean front suspension height and the height difference separately',()=>{
 const pose=(left:number,right:number)=>stepCombine(rest,0,step,front,left,right,0,0,true,false);
 expect(pose(-1,-1)).toMatchObject({pitch:0,tilt:0});
 expect(pose(-.6,-.6).pitch).toBeCloseTo(Math.atan2(.4,2),7);
 expect(pose(-.7,-1.3).tilt).toBeCloseTo(Math.atan2(.6,3),7);
 expect(pose(-1.3,-.7).tilt).toBeCloseTo(-Math.atan2(.6,3),7);
});

test('the cab rolls at the native rate with a 30 degree stop, easing back during boarding or inversion',()=>{
 const tilted=stepCombine(rest,0,step,front,-1,-1,0,.95,true,false);
 expect(tilted.roll).toBeCloseTo((1-.95**step)*Math.PI/6,7);
 for(const [upright,changing] of [[true,true],[false,false]]){
  const reset=stepCombine(tilted,0,step,front,-1,-1,0,.95,upright,changing);
  expect(reset.roll).toBeCloseTo(tilted.roll*.95**step,7);
 }
});

test('only targets strictly within the combine strip qualify, including on uneven ground',()=>{
 expect(insideCombineBlades(4.5,-3.99,3.99)).toBe(true);
 for(const d of [4,5,-4.5,0])expect(insideCombineBlades(d,0,0)).toBe(false);
 for(const d of [-4,4]){
  expect(insideCombineBlades(4.5,d,0)).toBe(false);
  expect(insideCombineBlades(4.5,0,d)).toBe(false);
 }
});

test('the discharge lasts 20 frames and spreads velocity in world XY, retaining the slope',()=>{
 const models:number[][]=[],puffs:number[]=[];
 let draws=0;
 const random=()=>[0,1,0,.5,1][draws++%5];
 const part=stepCombineDischarge(7,{x:0,y:.8,z:.6},random)!;
 expect(part.part?.turnSpeed).toEqual({x:-.04,y:0,z:.04});
 expect(part.velocity.x).toBe(-.05);
 expect(part.velocity.y).toBeCloseTo(-.03,7);
 expect(part.velocity.z).toBe(-.06);
 draws=0;
 for(let frame=COMBINE_FRAMES;frame>0;frame--){
  const part=stepCombineDischarge(frame,{x:0,y:1,z:0},random);
  if(part?.part)models.push([frame,part.part.model]);
  if(part?.smoke)puffs.push(frame);
 }
 expect(models).toEqual([[7,2906],[6,2907],[4,2905],[3,2908],[2,2905],[1,2906]]);
 expect(puffs).toEqual([19,16,13,10,7,4,1]);
 expect(draws).toBe(20*2+6*3);
});

test('debris skips saves, uses slot batches, and leaves existing temporary map props alone',()=>{
 const pool=new ScmObjects(),p={x:0,y:0,z:0};
 const map=pool.adoptWorld(2906,p,0,'prop');
 for(let i=1;i<9;i++)pool.create(100,p,{external:false,missionCleanup:true});
 const a=pool.createDebris(2906,p)!,b=pool.createDebris(2907,p)!;
 expect(a).toMatchObject({isStatic:false,missionCleanup:false,objectType:OBJECT_TEMPORARY});
 expect(pool.checkpoint().rows).toHaveLength(8);
 pool.manageDebris(31);
 expect(pool.count).toBe(11);
 pool.manageDebris(32);
 expect(pool.handles).not.toContain(a.handle);
 expect(pool.handles).toContain(b.handle);
 pool.manageDebris(33);
 expect(pool.handles).not.toContain(b.handle);
 expect(pool.handles).toContain(map.handle);
 while(pool.count<MAX_SCRIPT_OBJECTS)pool.create(100,p,{external:false,missionCleanup:true});
 expect(pool.createDebris(2906,p)).toBeUndefined();
});

test('combine streaming holds one request per model and renews it on re-entry',async()=>{
 const stream=new CombineModelStream(),held=new Map<number,object>();
 const catalog={scriptObjectModel:(id:number)=>({
  id,async retain(owner:object){held.set(id,owner);},
  release(owner:object){if(held.get(id)===owner)held.delete(id);}
 })};
 stream.step(catalog,0);
 await Promise.resolve();
 expect([...held.keys()]).toEqual([2906,2905,2908,2907]);
 const first=held.get(2906);
 stream.step(catalog,33);
 await Promise.resolve();
 expect(held.get(2906)).toBe(first);
 stream.step(undefined,66);
 expect(held.size).toBe(0);
 stream.step(catalog,100);
 await Promise.resolve();
 expect(held.size).toBe(4);
 expect(held.get(2906)).not.toBe(first);
 stream.step(undefined,133);
 expect(held.size).toBe(0);
});

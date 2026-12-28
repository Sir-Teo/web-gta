import {expect,test,vi} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {ScmRopes} from '../src/simulation/ScmRopes';
import {MAX_ROPES,ROPE_CRANE_MAGNO,ROPE_MAGNET,ROPE_RENDER_RANGE,ROPE_SWAT,
 registerRope,ropeHookModel,ropePoint} from '../src/simulation/nativeRope';

const top={x:0,y:5,z:30},idle={playerControlsCrane:0,raise:0,lower:0,release:0};

test('fractional browser time cannot release a script rope before the next whole millisecond',()=>{
 const pool=new ScmRopes(new ScmObjects(),{});
 const rope=pool.findSwatRope(pool.createRopeForSwatPed(top,1000/30))!;
 expect(rope.expires).toBe(4033);
 pool.step(1/30,1000/30,idle);
 pool.step(1/30,4000+1000/30,idle);
 expect(rope.segments[0]).toEqual(top);
 pool.step(.001,4034,idle);
 expect(rope.segments[0].z).toBeLessThan(top.z);
});

test('a long redraw advances the falling top by at most three native steps and a paused redraw by none',()=>{
 const pool=new ScmRopes(new ScmObjects(),{}),rope=pool.registerHeliRope({},0,top)!;
 pool.step(.02,20,idle);
 rope.speeds[0].x=.1;
 pool.step(0,20,idle);
 expect(rope.segments[0]).toEqual(top);
 pool.step(.1,120,idle);
 expect(rope.speeds[0].z).toBeCloseTo(-.0015*3,8);
 expect(rope.segments[0].z).toBeCloseTo(top.z-.0015*3*3,8);
 expect(rope.segments[0].x).toBeCloseTo(.3,8);
});

test('a SWAT rope unfolds from 32 alternating nodes and ignores the ground under the top',()=>{
 const groundBelow=vi.fn(()=>top.z+10),pool=new ScmRopes(new ScmObjects(),{groundBelow});
 const id=pool.createRopeForSwatPed(top,100),rope=pool.findSwatRope(id)!;
 expect(id).toBe(100);
 expect(rope).toMatchObject({type:ROPE_SWAT,height:.5,length:20,spacing:Math.fround(20/31),
  expires:4100,wound:0,groundClamp:false,registered:true});
 expect(ropeHookModel(rope.type)).toBeUndefined();
 expect(rope.segments).toHaveLength(32);
 for(const [i,p] of rope.segments.entries()){
  expect(p).toEqual({...top,x:i%2?rope.spacing:0});
  expect(rope.speeds[i]).toEqual({x:0,y:0,z:0});
 }
 // FindCoorsAlongRope clamps the share and interpolates a pair even at the last point.
 expect(ropePoint(rope,-1)).toEqual(top);
 expect(ropePoint(rope,.5)).toEqual({...top,x:rope.spacing/2});
 expect(ropePoint(rope,1).x).toBeCloseTo(rope.spacing*(.999*31-30),5);
 pool.step(.02,120,idle);
 expect(rope.registered).toBe(false);
 const node=rope.segments[1],ratio=rope.spacing/Math.hypot(rope.spacing,.15);
 expect(node.x).toBeCloseTo(rope.spacing*ratio,6);
 expect(node.z).toBeCloseTo(top.z-.15*ratio,6);
 expect(rope.speeds[1].z).toBeCloseTo(node.z-top.z,6);
 pool.step(.02,4100,idle);
 expect(groundBelow).not.toHaveBeenCalled();
 expect(rope.segments[0]).toEqual(top);
 pool.step(.02,4101,idle);
 expect(rope.speeds[0].z).toBeCloseTo(-.0015,8);
 expect(rope.segments[0].z).toBeCloseTo(top.z-.0015,8);
 for(let i=1;i<=340;i++)pool.step(.02,4101+i*20,idle);
 expect(pool.findSwatRope(id)).toBeUndefined();
 expect(pool.visible(top,ROPE_RENDER_RANGE)).toHaveLength(0);
});

test('script rope serials advance on pool exhaustion and wrap without restarting a live rope’s timer',()=>{
 const pool=new ScmRopes(new ScmObjects(),{});
 for(let i=0;i<MAX_ROPES;i++)expect(pool.createRopeForSwatPed(top,100)).toBe(100+i);
 const first=pool.findSwatRope(100)!;
 for(let i=MAX_ROPES;i<256;i++){
  const id=pool.createRopeForSwatPed(top,150);
  expect(id).toBe(100+i);expect(pool.findSwatRope(id)).toBeUndefined();
 }
 pool.step(.02,200,idle);
 first.speeds[0].z=-.03;
 const next={x:10,y:15,z:8},tail={...first.segments[1]};
 expect(pool.createRopeForSwatPed(next,220)).toBe(100);
 expect(pool.findSwatRope(100)).toBe(first);
 expect(first.registered).toBe(true);
 expect(first.segments[0]).toEqual(next);expect(first.speeds[0].z).toBe(0);
 expect(first.segments[1]).toEqual(tail);expect(first.expires).toBe(4100);
});

test('a helicopter owns four stable seat IDs and shares its eight slots with script ropes',()=>{
 const pool=new ScmRopes(new ScmObjects(),{}),heli={},other={};
 const lines=[0,1,2,3].map(slot=>pool.registerHeliRope(heli,slot,top)!);
 for(const [slot,rope] of lines.entries()){
  expect(rope.id).toBeLessThan(0);expect(rope.id).toBe(lines[0].id+slot);
  expect(pool.find(rope.id)).toBe(rope);expect(pool.findSwatRope(rope.id)).toBe(rope);
  expect(rope.expires).toBe(0);expect(rope.groundClamp).toBe(false);
 }
 pool.step(.02,20,idle);
 pool.step(.02,40,idle);
 expect(lines[3].segments[0].z).toBeLessThan(top.z);
 expect(pool.registerHeliRope(heli,3,top)).toBe(lines[3]);
 expect(lines[3].segments[0]).toEqual(top);expect(lines[3].speeds[0].z).toBe(0);
 const script=pool.createRopeForSwatPed(top,50);
 for(let i=0;i<3;i++)expect(pool.registerHeliRope(other,i,top)).toBeDefined();
 expect(pool.registerHeliRope(other,3,top)).toBeUndefined();
 pool.findSwatRope(script)!.type=0;
 const reused=pool.registerHeliRope(other,3,top)!;
 expect(pool.ropes[4]).toBe(reused);expect(reused.id).not.toBe(lines[3].id);
 expect(pool.findSwatRope(script)).toBeUndefined();
});

test('script SWAT IDs cannot capture a numerical crane handle in either registration order',()=>{
 const pool=new ScmRopes(new ScmObjects(),{});
 const crane=(id:number)=>registerRope(pool.ropes,id,ROPE_CRANE_MAGNO,top,false,0,true,{kind:'object',handle:id},false,0,0)!;
 const id=pool.createRopeForSwatPed(top,0);
 expect(pool.find(id)).toBeUndefined();
 const a=crane(id),b=crane(id+1);
 expect(pool.createRopeForSwatPed(top,0)).toBe(id+1);
 expect(pool.find(id)).toBe(a);expect(pool.find(id+1)).toBe(b);
 expect(pool.findSwatRope(id)?.type).toBe(ROPE_SWAT);expect(pool.findSwatRope(id+1)?.type).toBe(ROPE_SWAT);
 const magnet=registerRope(pool.ropes,500,ROPE_MAGNET,top,false,0,true,{kind:'vehicle',handle:1},true,0,0)!;
 expect(magnet.segments[31].x).toBe(Math.fround(10/31));
 expect(magnet.segments[30]).toEqual(top);
});

test('SWAT rendering and physics use their separate horizontal camera ranges',()=>{
 const camera={x:200,y:top.y,z:-1000},pool=new ScmRopes(new ScmObjects(),{cameraPosition:()=>camera});
 const rope=pool.findSwatRope(pool.createRopeForSwatPed(top,0))!;
 pool.step(.02,4100,idle);
 expect(rope.registered).toBe(true);
 camera.x=199;
 pool.step(.02,4120,idle);
 expect(rope.registered).toBe(false);
 camera.x=120;expect(pool.visible(camera,ROPE_RENDER_RANGE)).toEqual([]);
 camera.x=119.9;expect(pool.visible(camera,ROPE_RENDER_RANGE)).toEqual([rope]);
 pool.step(.02,4140,idle);
 expect(rope.segments[0].z).toBeLessThan(top.z);
});

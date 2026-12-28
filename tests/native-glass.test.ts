import {expect,test} from 'vitest';
import {carWindscreenFrame,findGlassTriangles,shotCrossesWindscreen,GlassPanes,PANE_POLY_CENTERS,PANE_TYPE,isGlassDefinition,newGlassState,glassBulletImpacts,wasGlassHitByBullet,windowFrame,windowRespondsToCollision,windowRespondsToExplosion,windowRespondsToSoftCollision,glassAlphaWithNormal,paneHighlightAlpha,paneShatterAlpha,MAX_PANES} from '../src/simulation/nativeGlass';

test('glass windows are IDE flags 0x200 and 0x400, and their piece centres average the corners',()=>{
 expect(isGlassDefinition(0x200)).toBe(true);expect(isGlassDefinition(0x400|0x1)).toBe(true);expect(isGlassDefinition(0x100)).toBe(false);expect(isGlassDefinition(undefined)).toBe(false);
 const f=Math.fround;
 expect(PANE_POLY_CENTERS).toEqual([[f(2/15),.5],[f(7/15),f(5/6)],[f(11/30),f(1/6)],[f(.7),.5],[f(.900000036),f(1/3)]]);
});
test('a 2 by 1.5 window throws 2 by 2 sections of five pieces, spread from the blow and delayed by distance under 300 damage',()=>{
 const panes=new GlassPanes(()=>0.5);
 const made=panes.generatePanesForWindow(PANE_TYPE.delayed,[10,20,5],[0,0,1.5],[2,0,0],[0,0.2,0],[11,20,5.75],0.1,true,false,1,false,1000,3);
 // Sections: min(floor(size + 0.75), 3) an axis, so 2 across and 2 up.
 expect(made).toBe(20);expect(panes.panes.length).toBe(20);
 const p=panes.panes[0];
 expect(p.size).toBeCloseTo(0.75);expect(p.right).toEqual([1,0,0]);expect(p.up).toEqual([0,0,0.75]);
 // The first piece of the first section sits at its centre inside the window and flies with the blow.
 expect(p.position[0]).toBeCloseTo(10+2/15);expect(p.position[2]).toBeCloseTo(5+0.75/2);
 expect(p.velocity[1]).toBeCloseTo(0.2+(64-64)*0.0015-0.1*0+0,1);
 expect(p.createdTime).toBeGreaterThanOrEqual(1000);expect(p.renderShatter).toBe(true);expect(p.groundZ).toBe(3);
 // One section only for the max1 flag; the pool holds 45.
 const one=new GlassPanes();expect(one.generatePanesForWindow(PANE_TYPE.default,[0,0,0],[0,0,3],[3,0,0],[0,0,0],[0,0,0],0,false,true,1,false,0,-1)).toBe(5);
 const full=new GlassPanes();for(let i=0;i<20;i++)full.generatePanesForWindow(PANE_TYPE.default,[0,0,0],[0,0,3],[3,0,0],[0,0,0],[0,0,0],0,false,false,1,false,0,-1);
 expect(MAX_PANES).toBe(45);expect(full.panes.length).toBe(MAX_PANES);
 const tiny=new GlassPanes();expect(tiny.generatePanesForWindow(PANE_TYPE.default,[0,0,0],[0,0,.2],[.1,0,0],[0,0,0],[0,0,0],0,false,false,1,false,0,-1)).toBe(5);
});
test('panes fall under gravity, tumble, and vanish at the ground',()=>{
 const panes=new GlassPanes(()=>0.5);
 panes.generatePanesForWindow(PANE_TYPE.default,[0,0,2],[0,0,1],[1,0,0],[0,0.1,0],[0.5,0,2.5],0,false,true,1,false,0,0);
 const p=panes.panes[0],z0=p.position[2];
 panes.update(1,0);expect(p.velocity[2]).toBeCloseTo(-1/50);expect(p.position[2]).toBeCloseTo(z0);
 let landed=0;for(let i=0;i<400;i++)panes.update(1,i,()=>{landed++;});
 expect(panes.panes.length).toBe(0);expect(landed).toBe(5);
 // Delayed panes wait for their start time.
 const late=new GlassPanes(()=>0.5);late.generatePanesForWindow(PANE_TYPE.delayed,[0,0,2],[0,0,1],[1,0,0],[0,0,0],[5,0,2],0,false,true,1,false,0,0);
 const q=late.panes[0];late.update(1,0);expect(q.velocity[2]).toBe(0);late.update(1,q.createdTime);expect(q.velocity[2]).toBeCloseTo(-1/50);
});
test('the window frame comes from the collision quad and the responses follow CGlass',()=>{
 const frame=windowFrame([[0,0,0],[2,0,0],[2,0,3],[0,0,3]],v=>[v[0]+10,v[1]+20,v[2]+5])!;
 expect(frame.vert0).toEqual([10,20,5]);expect(frame.fwd).toEqual([0,0,3]);expect(frame.right).toEqual([2,0,0]);
 const state=newGlassState(),panes=new GlassPanes(()=>0.5);
 expect(wasGlassHitByBullet(state,()=>0)).toBe('crack');expect(state.hasBrokenGlass).toBe(true);
 expect(wasGlassHitByBullet(state,()=>0)).toBeUndefined();expect(wasGlassHitByBullet(state,()=>0.6)).toBe('break');
 expect(windowRespondsToCollision(state,panes,frame,100,[0,0.1,0],[11,20,6],false,0,4)).toBe(true);
 expect(state.brokenAltogether).toBe(true);expect(panes.panes.length).toBe(30);
 expect(windowRespondsToCollision(state,panes,frame,100,[0,0.1,0],[11,20,6],false,0,4)).toBe(false);
 const soft=newGlassState();expect(windowRespondsToSoftCollision(soft,40)).toBe(false);expect(windowRespondsToSoftCollision(soft,60)).toBe(true);expect(windowRespondsToSoftCollision(soft,60)).toBe(false);
 expect(windowRespondsToExplosion([0,0,0],[20,0,0])).toBe('crack');expect(windowRespondsToExplosion([0,0,0],[40,0,0])).toBeUndefined();
 const blast=windowRespondsToExplosion([5,0,0],[0,0,0]) as any;expect(blast.damageIntensity).toBe(10000);expect(blast.moveSpeed[0]).toBeCloseTo(0.3);expect(blast.max1Section).toBe(true);
});
test('a shell cracks once and rolls per remaining contact through the extra centre hit',()=>{
 const p=[{x:1},{x:2},{x:3}],centre={x:0},state=newGlassState();
 let draws=0;
 expect(glassBulletImpacts(state,centre,p,()=>++draws===1 ? .5 : 0)).toEqual({count:2,shatter:p[1]});
 expect(draws).toBe(1);
 expect(state.hasBrokenGlass).toBe(true);
 state.brokenAltogether=true;
 expect(glassBulletImpacts(state,centre,p,()=>{throw Error('extra draw');})).toEqual({count:0});
 const rolls=[0,.99,.6];
 expect(glassBulletImpacts(newGlassState(),centre,p,()=>rolls.shift()!)).toEqual({count:4,shatter:centre});
 expect(rolls).toHaveLength(0);
 const pistol=newGlassState();
 expect(glassBulletImpacts(pistol,centre,undefined,()=>{throw Error('first hit');})).toEqual({count:1});
 expect(glassBulletImpacts(pistol,centre,undefined,()=>.6)).toEqual({count:1,shatter:centre});
});

test('pane alphas follow the reflection highlight, the 500 ms ramp and the 30 unit shatter fade',()=>{
 expect(glassAlphaWithNormal([0,0,1],[0,1,0])).toBeGreaterThanOrEqual(20);expect(glassAlphaWithNormal([0,0,1],[0,1,0])).toBeLessThanOrEqual(255);
 const p={piece:0,right:[1,0,0],up:[0,0,1],forward:[0,1,0],position:[0,0,0],velocity:[0,0,0],random:[0,0,0],createdTime:1000,groundZ:0,renderShatter:true,size:1,slow:false} as any;
 expect(paneHighlightAlpha(p,1000,[0,1,0])).toBe(0);expect(paneHighlightAlpha(p,1500,[0,1,0])).toBe(glassAlphaWithNormal([0,1,0],[0,1,0]));
 expect(paneHighlightAlpha({...p,slow:true},1000,[0,1,0])).toBe(64);
 expect(paneShatterAlpha(p,[0,0,0])).toBe(140);expect(paneShatterAlpha(p,[30.1,0,0])).toBe(138);expect(paneShatterAlpha(p,[35,0,0])).toBe(70);expect(paneShatterAlpha(p,[45,0,0])).toBe(0);
});

test('the Android light and its 500 ms highlight ramp truncate both alpha bytes',()=>{
 const pane={forward:[0,0,1],createdTime:1000,slow:false} as Parameters<typeof paneHighlightAlpha>[0];
 const a=1/Math.sqrt(3);
 for(const slow of [true,false]){
  const actual=[750,1000,1100,1250,1500].map(now=>paneHighlightAlpha({...pane,slow},now,[a,a,a]));
  expect(actual).toEqual(slow?[64,64,64,118,237]:[0,0,47,118,237]);
 }
});

test('windscreen shots test each glass triangle in the full forward-facing segment',()=>{
 const mesh={
  positions:new Float32Array([-1,1,0, 1,1,0, 1,1,1, -1,1,1, 2,1,1]),
  indices:new Uint32Array([0,1,2, 1,4,2, 0,2,3]),materials:new Uint8Array([45,0,45])
 };
 const glass=(m:number)=>m===45;
 expect(findGlassTriangles(mesh,glass)?.vertices.slice(3)).toEqual([[-1,1,0],[1,1,1],[-1,1,1]]);
 expect(findGlassTriangles({...mesh,materials:new Uint8Array([45,0,0])},glass)).toBeUndefined();
 for(const x of [-.75,0,.75])expect(shotCrossesWindscreen(mesh,glass,[x,4,.5],[0,-3,0],false)).toBe(true);
 expect(shotCrossesWindscreen(mesh,glass,[0,4,.5],[0,-2.99,0],false)).toBe(false);
 expect(shotCrossesWindscreen(mesh,glass,[1.2,4,.5],[0,-6,0],false)).toBe(false);
 expect(shotCrossesWindscreen(mesh,glass,[0,-2,.5],[0,6,0],true)).toBe(false);
 expect(shotCrossesWindscreen(mesh,glass,[0,4,1],[0,-6,-1],false)).toBe(true);
 for(const big of [false,true])expect(shotCrossesWindscreen(mesh,glass,[0,4,0],[0,-6,1],big)).toBe(big);
});
test('the Patriot’s first two horizontal glass faces retain width at level pitch',()=>{
 const positions=new Float32Array([.8984375,-2.3984375,-.390625, -.8984375,2.1015625,-.390625, -.8984375,-2.3984375,-.390625, .8984375,2.1015625,-.390625]);
 const glass=findGlassTriangles({positions,indices:new Uint32Array([0,1,2,0,3,1]),materials:new Uint8Array([45,45])},m=>m===45)!;
 const frame=carWindscreenFrame(glass.vertices,glass.normal,[1,0,0],[0,0,1])!;
 expect(frame.point).toEqual([-.8984375,-2.3984375,-.390625]);
 expect(frame.right).toEqual([1.796875,0,0]);
 expect(frame.center).toEqual([0,-.1484375,-.390625]);
});
test('a Greenwood shatters from its bottom left corner with rising panes',()=>{
 const positions=new Float32Array([-.9296875,1.0390625,.328125, .9296875,1.0390625,.328125, .7265625,.390625,.828125, -.7265625,.390625,.828125]);
 const glass=findGlassTriangles({positions,indices:new Uint32Array([0,1,2,3,0,2]),materials:new Uint8Array([45,45])},m=>m===45)!;
 const frame=carWindscreenFrame(glass.vertices,glass.normal,[1,0,0],[0,0,1])!;
 expect(frame.point).toEqual([-.9296875,1.0390625,.328125]);
 expect(frame.fwd[2]).toBeCloseTo(.5);
 expect(frame.fwd[1]).toBeCloseTo(-.6484375);
 expect(frame.right[0]).toBeCloseTo(1.859375);
});
test('a car windscreen frame comes from the first two glass triangles projected on the vehicle axes',()=>{
 // A collision mesh: a road triangle (material 0) then the windscreen quad (material 45) leaning back.
 const positions=new Float32Array([0,0,0, 1,0,0, 0,1,0, -0.8,0.5,1.0, 0.8,0.5,1.0, 0.8,0.9,1.4, -0.8,0.9,1.4]);
 const indices=new Uint32Array([0,1,2, 3,4,5, 3,5,6]),materials=new Uint8Array([0,45,45]);
 expect(findGlassTriangles({positions,indices,materials},m=>m===45)?.vertices.length).toBe(6);
 expect(findGlassTriangles({positions,indices,materials:new Uint8Array([0,0,0])},m=>m===45)).toBeUndefined();
 const glass=findGlassTriangles({positions,indices,materials},m=>m===45)!;
 const frame=carWindscreenFrame(glass.vertices,glass.normal,[1,0,0],[0,0,1])!;
 expect(frame.extentRight).toBeCloseTo(1.6,2);
 expect(frame.extentFwd).toBeCloseTo(Math.hypot(0.4,0.4),2);
 expect(frame.center[0]).toBeCloseTo(0,2);expect(frame.center[2]).toBeCloseTo(1.2,2);
 // The corner is the vertex with the least right + forward sum, and the extents run from it.
 expect(glass.vertices.some(v=>v===frame.point)).toBe(true);expect(frame.extentFwd).toBeGreaterThan(0);expect(frame.extentRight).toBeGreaterThan(0);
});

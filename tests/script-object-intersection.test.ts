import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmMission} from '../src/simulation/ScmMission';
import {ScmEntityPending} from '../src/engine/ScmThread';
const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

test('IS_OBJECT_INTERSECTING_WORLD waits for COL and queries without a collision-record or own-collision gate',()=>{
 const query=vi.fn<()=>boolean|undefined>(()=>undefined);
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{scriptObjectIntersectingWorld:query} as any),w=m.runtime.world!;
 const o=m.runtime.game.objects.create('kmb_woodenbox',{x:10,y:20,z:30},{external:false,missionCleanup:false});
 o.usesCollision=false;o.recordsCollisions=false;expect(o.recordsCollisions).toBe(false);
 expect(()=>w.isObjectIntersectingWorld!(o.handle)).toThrow(ScmEntityPending);
 query.mockReturnValue(true);expect(w.isObjectIntersectingWorld!(o.handle)).toBe(true);
 query.mockReturnValue(false);expect(w.isObjectIntersectingWorld!(o.handle)).toBe(false);
 expect(o.position).toEqual({x:10,y:20,z:30});expect(o.usesCollision).toBe(false);expect(o.recordsCollisions).toBe(false);
 expect(query).toHaveBeenLastCalledWith(o.handle);
});

test('REMOVE_OIL_PUDDLES_IN_AREA normalizes reversed script corners before the native pool call',()=>{
 const remove=vi.fn(),m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{removeScriptOilPuddles:remove} as any);
 m.runtime.world!.removeOilPuddlesInArea!(10,-5,-20,30);
 expect(remove).toHaveBeenCalledExactlyOnceWith(-20,10,-5,30);
});

function heldBox(){
 const query=vi.fn<()=>boolean|undefined>(()=>false);
 const position={x:8,y:9,z:10},hand={x:7,y:9,z:10.5};
 // A tilted frame makes the upward component distinguishable from world Z.
 const axes={forward:{x:-1,y:0,z:0},right:{x:0,y:0,z:1},up:{x:0,y:-1,z:0}};
 const host={playerPed:()=>({position,heading:90,matrix:{position,...axes}}),
  scriptPedBoneMatrix:()=>({position:hand,...axes}),scriptObjectIntersectingWorld:query,scriptObjectBaseOffset:()=>.25};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const w=m.runtime.world!,o=m.runtime.game.objects.create('cardboardbox',position,{external:false,missionCleanup:false});
 o.mass=10;
 w.givePedScriptedTask!(1,{kind:'pickUpObject',object:o.handle,offset:{x:0,y:0,z:0},bone:6,
  orientation:16,animationName:'NULL',animationFile:'NULL',time:-1},0x0687);
 expect(o.heldBy?.ped).toBe(1);
 o.velocity={x:.1,y:.2,z:.3};
 return {o,w,query,hand};
}

test('a forced drop waits for COL then adds local motion to the held velocity without moving the object',()=>{
 const {o,w,query,hand}=heldBox();
 query.mockReturnValueOnce(undefined);
 expect(()=>w.setPedDropsObject!(1,true)).toThrow(ScmEntityPending);
 expect(o.heldBy?.ped).toBe(1);expect(o.usesCollision).toBe(false);
 w.setPedDropsObject!(1,true);
 expect(o.heldBy).toBeUndefined();
 expect(o).toMatchObject({isStatic:false,usesCollision:true,position:hand,ignoredAttachment:{kind:'ped',handle:1}});
 expect(o.velocity.x).toBeGreaterThanOrEqual(.039999);expect(o.velocity.x).toBeLessThanOrEqual(.070001);
 expect(o.velocity.y).toBeCloseTo(.19,6);expect(Math.abs(o.velocity.z-.3)).toBeLessThanOrEqual(.030001);
 expect(query).toHaveBeenCalledTimes(2);
});

test('a silent detach keeps the live hand pose and motion without a clearance test or kick',()=>{
 const {o,w,query,hand}=heldBox();
 w.setPedDropsObject!(1,false);
 expect(o.heldBy).toBeUndefined();
 expect(o).toMatchObject({isStatic:false,usesCollision:true,position:hand,velocity:{x:.1,y:.2,z:.3}});
 expect(query).not.toHaveBeenCalled();
});

test('an obstructed forced drop rests the model base at the holder’s feet and clears translation',()=>{
 const {o,w,query}=heldBox();
 query.mockReturnValue(true);
 w.setPedDropsObject!(1,true);
 expect(query).toHaveBeenCalledOnce();
 expect(o).toMatchObject({isStatic:true,usesCollision:true,position:{x:8,y:9,z:9.25},velocity:{x:0,y:0,z:0}});
});

test('a frozen mission object goes directly to the floor without testing for a free fall',()=>{
 const {o,w,query}=heldBox();
 o.collisionForceDisabled=true;
 w.setPedDropsObject!(1,true);
 expect(query).not.toHaveBeenCalled();
 expect(o).toMatchObject({isStatic:true,visible:true,usesCollision:true,position:{x:8,y:9,z:9.25}});
});

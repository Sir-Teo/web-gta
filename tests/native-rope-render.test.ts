import {expect,test} from 'vitest';
import {Frustum,Line,OrthographicCamera,Scene} from 'three';
import {NativeRopes} from '../src/render/NativeRopes';
import {ROPE_QUARRY_CRANE_ARM,ROPE_SWAT,ropeLength} from '../src/simulation/nativeRope';

function fixture(){
 const scene=new Scene(),view=new NativeRopes(scene);
 const camera=new OrthographicCamera(-10,10,10,-10,1,100);
 const frustum=new Frustum().setFromProjectionMatrix(camera.projectionMatrix);
 const draw=(type:number,x:number)=>{
  const spacing=ropeLength(type)/31;
  const segments=Array.from({length:32},(_,i)=>({x,y:40,z:2+(16-i)*spacing}));
  view.update([{type,segments}]);
  return scene.children.filter((item):item is Line=>item instanceof Line&&item.visible);
 };
 return {view,draw,frustum};
}

test('the SWAT visibility sphere follows native node 16 in renderer coordinates',()=>{
 const {view,draw,frustum}=fixture();
 try{
  const [line]=draw(ROPE_SWAT,29.9);
  expect(line.frustumCulled).toBe(true);
  expect(frustum.intersectsObject(line)).toBe(true);
  expect(line.geometry.boundingSphere?.center.toArray()).toEqual([29.9,2,-40]);
  expect(line.geometry.boundingSphere?.radius).toBe(20);
  // The reused line moves outside the right plane at x=10 plus its 20 m radius.
  expect(draw(ROPE_SWAT,30.1)[0]).toBe(line);
  expect(frustum.intersectsObject(line)).toBe(false);
 }finally{view.dispose();}
});

test('the long quarry rope and its separate cab segment share the rope visibility test',()=>{
 const {view,draw,frustum}=fixture();
 try{
  const lines=draw(ROPE_QUARRY_CRANE_ARM,31);
  expect(lines.map(line=>line.geometry.getAttribute('position').count)).toEqual([32,2]);
  for(const line of lines){
   expect(frustum.intersectsObject(line)).toBe(false);
   expect(line.geometry.boundingSphere?.center.toArray()).toEqual([31,2,-40]);
   expect(line.geometry.boundingSphere?.radius).toBe(20);
  }
  draw(ROPE_QUARRY_CRANE_ARM,29);
  for(const line of lines)expect(frustum.intersectsObject(line)).toBe(true);
  draw(ROPE_SWAT,0);expect(lines[1].visible).toBe(false);
 }finally{view.dispose();}
});

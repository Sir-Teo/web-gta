import {expect,test} from 'vitest';
import {PerspectiveCamera,Vector3} from 'three';
import {NativeDrunkCamera} from '../src/render/nativeDrunkCamera';

test('native camera source, front and up use different offsets on the first active frame',()=>{
 const sway=new NativeDrunkCamera(),camera=new PerspectiveCamera(),up=camera.up.clone();
 sway.advance(255);
 sway.apply(camera);
 expect(camera.position.toArray()).toEqual([-.02,0,0]);
 const forward=camera.getWorldDirection(new Vector3());
 expect(forward.distanceTo(new Vector3(-.1,0,-1).normalize())).toBeLessThan(1e-10);
 const right=new Vector3().crossVectors(forward,new Vector3(.05,1,0)).normalize();
 expect(new Vector3(1,0,0).applyQuaternion(camera.quaternion).distanceTo(right)).toBeLessThan(1e-10);
 expect(camera.up).toEqual(up);
});

test('rotation advances five degrees per active frame and additional draws use the same angle',()=>{
 const sway=new NativeDrunkCamera();
 for(let i=0;i<18;i++)sway.advance(86);
 sway.advance(0);
 const sober=new PerspectiveCamera();
 sway.apply(sober);
 expect(sober.position.length()).toBe(0);
 expect(sober.quaternion.w).toBe(1);
 sway.advance(86);
 for(let i=0;i<3;i++){
  const camera=new PerspectiveCamera();
  camera.rotateZ(.4);
  sway.apply(camera);
  expect(camera.position.x).toBeCloseTo(0,10);
  expect(camera.position.y).toBeCloseTo(-.02*86/255,10);
  expect(camera.position.z).toBe(0);
  expect(camera.quaternion.length()).toBeCloseTo(1,10);
 }
});

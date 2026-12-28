import {expect,test,vi} from 'vitest';
import {ScmCamera} from '../src/engine/ScmCamera';
import {LiveCameraSettings} from '../src/render/cameraSettings';
import {remoteHeliCameraFraming,roadCameraFraming,vehicleZoomOffset} from '../src/vehicle/nativeVehicleCamera';

test('live car zoom follows keys, scripts and the barber pin without saving mission choices',()=>{
 let value=JSON.stringify({foot:'near',vehicle:'far'});
 vi.stubGlobal('localStorage',{getItem:()=>value,setItem:(_key:string,next:string)=>{value=next;}});
 try{
  const modes=new LiveCameraSettings(),camera=new ScmCamera();
  modes.bind(camera);
  expect(camera.carZoom).toBe(3);
  expect(modes.cycle(true,true)).toBe('bumper');
  expect(camera.carZoom).toBe(0);
  camera.setCarZoom(4);
  expect(modes.vehicle).toBe('bumper');
  camera.setFirstPersonInCar(false);
  expect(modes.vehicle).toBe('medium');
  expect(modes.cycle(false,true)).toBe('medium');
  expect(JSON.parse(value)).toEqual({foot:'medium',vehicle:'bumper'});
  expect(modes.cycle(true,false)).toBe('far');
  expect(modes.cycle(true,false)).toBe('near');
  expect(camera.carZoom).toBe(1);
  camera.carZoom=2;
  expect(modes.vehicle).toBe('medium');
  expect(JSON.parse(value)).toEqual({foot:'medium',vehicle:'near'});
  expect(new LiveCameraSettings().vehicle).toBe('near');
 }finally{vi.unstubAllGlobals();}
});

test('the road zoom uses twice the rear bound and a class-specific row for the distance and pitch',()=>{
 const road=(mode:number)=>roadCameraFraming(411,1,-2.5,0,mode)!;
 const dirt=(mode:number)=>roadCameraFraming(468,2,-1,0,mode)!;
 expect([1,2,3].map(mode=>road(mode).distance)).toEqual([5,7,12]);
 expect([1,2,3].map(mode=>dirt(mode).distance)).toEqual([Math.fround(2.8),Math.fround(4.4),9]);
 expect(road(1).pitch).toBeCloseTo(.01);
 expect(road(2).pitch).toBe(0);
 expect(road(3).pitch).toBeCloseTo(-.015);
 expect(dirt(3).pitch).toBeCloseTo(-.03);
 expect(roadCameraFraming(417,3,-8,0,2)).toBeUndefined();
 expect(vehicleZoomOffset(2,4)).toBe(15);
 expect(vehicleZoomOffset(2,5)).toBe(Math.fround(15.9));
 expect(vehicleZoomOffset(3,1)).toBeUndefined();
});

test('the tweak scales the combined car and trailer length before zoom and leaves other models alone',()=>{
 const camera=new ScmCamera();
 camera.setVehicleCameraTweak(403,1.5,.75,.12);
 const frame=(id:number)=>roadCameraFraming(id,1,-3,2,2,camera.cameraTweak,-1)!;
 expect(frame(403)).toMatchObject({distance:12,altitude:.75});
 expect(frame(403).pitch).toBeCloseTo(.12);
 expect(frame(514)).toEqual({distance:8,pitch:0,altitude:1});
 camera.resetVehicleCameraTweak();
 expect(frame(403)).toEqual(frame(514));
});

test('the RC Goblin wins the first matching slot before and after script reset',()=>{
 const camera=new ScmCamera(),f=Math.fround;
 const frame=(model:number)=>remoteHeliCameraFraming(model,-.75,camera.cameraTweak);
 const raider={distance:f(3.15),pitch:f(.3),altitude:1};
 const goblin={...raider,pitch:f(f(.3)+f(.178997))};
 expect(frame(501)).toEqual(goblin);
 expect(frame(465)).toEqual(raider);
 expect(frame(464)).toBeUndefined();
 camera.setVehicleCameraTweak(501,2,.5,-.1);
 expect(frame(501)).toEqual(goblin);
 expect(frame(465)).toEqual(raider);
 camera.setVehicleCameraTweak(465,2,.5,-.1);
 expect(frame(465)).toEqual({distance:f(4.65),pitch:f(f(.3)-f(.1)),altitude:.5});
 expect(frame(501)).toEqual(goblin);
 camera.resetVehicleCameraTweak();
 expect(frame(465)).toEqual(raider);
 expect(frame(501)).toEqual(goblin);
});

test('a disabled slot cannot match a missing model',()=>{
 const disabled={model:-1,distance:2,altitude:2,angle:1};
 expect(roadCameraFraming(-1,1,-2,0,2,disabled)).toEqual({distance:6,pitch:0,altitude:1});
});

test('the resting BMX fits the desktop lens with room for the rear tyre and the phone prompt',async()=>{
 const {bikeFramingDistance}=await import('../src/render/cameraLook');
 const {windowedCameraProjection}=await import('../src/render/cameraProjection');
 const bmx={baseOffset:.508776,nativeBody:{boundsMin:{y:-.939628}}};
 for(const [width,height,touch] of [[1440,900,false],[844,390,true],[568,320,true]] as const){
  const {verticalFov,viewWindowY}=windowedCameraProjection(width,height,70);
  const distance=bikeFramingDistance(verticalFov,touch,bmx);
  const c=Math.cos(.22),s=Math.sin(.22);
  for(const rear of [-.547368,.586469,.939628]){
   const projected=(rear*s+1.808776*c)/((distance-rear*c+1.808776*s)*viewWindowY);
   expect(projected).toBeLessThanOrEqual((touch ? .8 : .9)+1e-6);
  }
 }
});

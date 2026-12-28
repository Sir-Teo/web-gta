import {expect,test} from 'vitest';
import {firePointLight} from '../src/combat/nativeFireGlow';
import {nativeExtraLightState,NativePointLights} from '../src/world/nativePointLights';

test('a fire flickers through 16 yellow levels using just the low nibble of one draw',()=>{
 const point={x:12,y:-8,z:3};
 for(let i=0;i<16;i++){
  const light=firePointLight(point,0x24c0+i);
  expect(light).toEqual({position:[12,-8,3],radius:8,castExtraShadows:false,color:[(64+i)/512,(64+i)/512,0]});
 }
});

test('the native fire position lights a character within eight metres and fades out at 23 from the camera',()=>{
 const lights=new NativePointLights(),extra=nativeExtraLightState();
 const fire={x:0,y:3,z:1},light=firePointLight(fire,0);
 fire.x=100;
 lights.addLight(light,[0,0,0]);
 lights.sample({x:0,y:1,z:1},extra);
 expect(extra.count.value).toBe(1);
 expect(extra.colors.value[0].toArray()).toEqual([.03125,.03125,0]);
 expect(extra.directions.value[0].toArray()).toEqual([0,0,-1]);
 lights.sample({x:0,y:1,z:5},extra);
 expect(extra.count.value).toBe(0);
 lights.reset(0);
 lights.addLight(light,[23,3,1]);
 expect(lights.count).toBe(0);
});

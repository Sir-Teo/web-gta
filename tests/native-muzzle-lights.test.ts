import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {NativeMuzzleLights} from '../src/weapons/nativeMuzzleLights';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';
import {NativePointLights,nativeExtraLightState} from '../src/world/nativePointLights';

const muzzle={x:13,y:2,z:-7};
const ordinary={position:[13,7,2],radius:3,color:[.25,Math.fround(.22),0],castExtraShadows:false};

test('FireInstantHit gates the point light and ordinary firing effects together',()=>{
 const flashes=new NativeMuzzleLights();
 const ids=Array.from({length:49},(_,i)=>i);
 expect(ids.filter(id=>flashes.instantHit(id,muzzle))).toEqual([22,23,24,25,26,27,28,29,30,31,32,34]);
 expect(flashes.pointLights).toEqual(Array(12).fill(ordinary));
 expect(flashes.instantHit(38,muzzle)).toBe(true); // first 38 above consumed the dark round
 expect(flashes.instantHit(38,muzzle)).toBe(false);
});

test('only the shipped minigun primary loop alternates, starting dark',()=>{
 const table=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
 const flashes=new NativeMuzzleLights();
 const minigun=nativeWeaponInfo(table,38)!.loop;
 expect(flashes.instantHit(38,muzzle,minigun)).toBe(false);
 for(const id of [30,31])for(const skill of [0,1,2] as const){
  const loop=nativeWeaponInfo(table,id,skill)!.loop;
  expect(flashes.instantHit(id,muzzle,loop)).toBe(true);
 }
 expect(flashes.pointLights).toHaveLength(6);
 flashes.clear();
 expect(flashes.pointLights).toHaveLength(0);
 expect(flashes.instantHit(38,muzzle,minigun)).toBe(true);
 flashes.advance(1/30);
 expect(flashes.instantHit(38,muzzle,minigun)).toBe(false);
 expect(flashes.pointLights).toHaveLength(0);
});

test('AK, M4 and minigun share the short-loop counter at the truncation boundary',()=>{
 const flashes=new NativeMuzzleLights(),short={start:0,end:49.9/900},long={start:0,end:50/900};
 expect(flashes.instantHit(30,muzzle,short)).toBe(false);
 expect(flashes.instantHit(38,muzzle,long)).toBe(true);
 expect(flashes.instantHit(31,muzzle,short)).toBe(true);
 expect(flashes.instantHit(38,muzzle,short)).toBe(false);
 expect(flashes.instantHit(22,muzzle,short)).toBe(true);
 expect(flashes.instantHit(30,muzzle,short)).toBe(true);
 expect(flashes.pointLights).toHaveLength(4);
});

test('overlapping submissions retain copied positions for the shot step and the following step',()=>{
 const flashes=new NativeMuzzleLights(),batch=flashes.pointLights,point={...muzzle};
 flashes.round(point);
 point.x=17;
 flashes.advance(0);
 flashes.advance(1/60);
 flashes.aircraft(point);
 point.x=18;
 flashes.aircraft(point);
 expect(batch).toEqual([ordinary,
  {position:[17,7,2],radius:3,color:[.5,Math.fround(.4),0],castExtraShadows:false},
  {position:[18,7,2],radius:3,color:[.5,Math.fround(.4),0],castExtraShadows:false}]);
 flashes.advance(1/60);
 expect(batch.map(light=>light.position[0])).toEqual([17,18]);
 flashes.advance(1/60);
 expect(batch).toEqual([]);
 flashes.round(point);
 flashes.advance(.1);
 expect(batch).toEqual([]);
});

test('an ordinary round illuminates a nearby receiver without an extra shadow',()=>{
 const flashes=new NativeMuzzleLights(),scene=new NativePointLights(),state=nativeExtraLightState();
 flashes.round(muzzle);
 scene.addLights(flashes.pointLights,[13,7,2]);
 expect(scene.shadowCasters).toEqual([]);
 scene.sample({...muzzle,y:1},state);
 expect(state.count.value).toBe(1);
 expect(state.directions.value[0].y).toBe(1);
 expect(state.colors.value[0].x).toBeCloseTo(.25*4/9,6);
 expect(state.colors.value[0].y).toBeCloseTo(.22*4/9,6);
 scene.sample({...muzzle,y:-1},state);
 expect(state.count.value).toBe(0);
});

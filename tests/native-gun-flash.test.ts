import {expect,test} from 'vitest';
import {GUN_FLASH_START,gunFlashAlpha,stepGunFlash} from '../src/weapons/nativeGunFlash';

test('CPed applies the integer 350-scale component alpha and caps it at 255',()=>{
 expect(GUN_FLASH_START).toBe(10000);
 expect([-1,0,28,29,1000,7285,7286,10000].map(gunFlashAlpha)).toEqual([0,0,0,1,35,254,255,255]);
});

test('a 30 Hz frame spends 33 whole milliseconds of flash blend before rendering',()=>{
 let blend=GUN_FLASH_START;
 const alpha=[gunFlashAlpha(blend)];
 for(let frame=0;frame<8;frame++){
  blend=stepGunFlash(blend,1/30);
  alpha.push(gunFlashAlpha(blend));
 }
 expect(alpha).toEqual([255,255,255,211,165,119,72,26,0]);
 expect(blend).toBe(0);
 expect(stepGunFlash(GUN_FLASH_START,.0009)).toBe(GUN_FLASH_START);
 expect(stepGunFlash(GUN_FLASH_START,.249)).toBe(40);
 expect(stepGunFlash(GUN_FLASH_START,.25)).toBe(0);
});

test('the right flash can still fade as the left starts, and a fresh right shot resets only its own hand',()=>{
 let right=GUN_FLASH_START,left=0;
 for(let frame=0;frame<6;frame++)right=stepGunFlash(right,1/30);
 left=GUN_FLASH_START;
 expect([right,left].map(gunFlashAlpha)).toEqual([72,255]);
 right=stepGunFlash(right,1/30);left=stepGunFlash(left,1/30);
 expect([right,left].map(gunFlashAlpha)).toEqual([26,255]);
 right=GUN_FLASH_START;
 expect([right,left]).toEqual([10000,8680]);
});

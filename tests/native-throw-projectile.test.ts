import {expect,test} from 'vitest';
import {throwButtonCounter,throwClip,throwFireTime,throwFiresNow,THROW_CLIP,THROW_UP_CLIP} from '../src/weapons/nativeThrowProjectile';
import {molotovArmed} from '../src/weapons/nativeProjectile';
test('the button counter is the held time capped at 533 ms over 20',()=>{
 expect(throwButtonCounter(0)).toBe(0);expect(throwButtonCounter(200)).toBe(10);expect(throwButtonCounter(533)).toBeCloseTo(26.65,6);expect(throwButtonCounter(2000)).toBeCloseTo(26.65,6);expect(throwButtonCounter(-5)).toBe(0);
});
test('WEAPON_throwu only plays with a far target entity, a far target point, the button still held and no satchel',()=>{
 expect(throwClip({buttonReleased:false,satchel:false})).toBe(THROW_CLIP);
 expect(throwClip({targetEntityDistance:30,buttonReleased:false,satchel:false})).toBe(THROW_CLIP);
 expect(throwClip({targetEntityDistance:30,targetPointDistance:30,buttonReleased:false,satchel:false})).toBe(THROW_UP_CLIP);
 expect(throwClip({targetEntityDistance:30,targetPointDistance:9,buttonReleased:false,satchel:false})).toBe(THROW_CLIP);
 expect(throwClip({targetEntityDistance:8,targetPointDistance:30,buttonReleased:false,satchel:false})).toBe(THROW_CLIP);
 expect(throwClip({targetEntityDistance:30,targetPointDistance:30,buttonReleased:true,satchel:false})).toBe(THROW_CLIP);
 expect(throwClip({targetEntityDistance:30,targetPointDistance:30,buttonReleased:false,satchel:true})).toBe(THROW_CLIP);
});
test('the projectile leaves at anim loop 2 fire for WEAPON_throw and anim loop fire for WEAPON_throwu, once',()=>{
 const loops={loop:{fire:.2},loop2:{fire:.2667}};
 expect(throwFireTime(THROW_CLIP,loops)).toBe(.2667);expect(throwFireTime(THROW_UP_CLIP,loops)).toBe(.2);
 expect(throwFiresNow(.2667,.25,1/60)).toBe(false);expect(throwFiresNow(.2667,.27,1/60)).toBe(true);expect(throwFiresNow(.2667,.29,1/60)).toBe(false);
});

test('a molotov is tested for a burst only once its last position is √2 or more from its thrower',()=>{
 const thrower={x:0,y:1,z:0};
 expect(molotovArmed({x:1,y:1.9,z:0},thrower)).toBe(false);
 expect(molotovArmed({x:1,y:2,z:0},thrower)).toBe(true);
 expect(molotovArmed({x:1.2,y:1.8,z:.1},undefined)).toBe(true);
});

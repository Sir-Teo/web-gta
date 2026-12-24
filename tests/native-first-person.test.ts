import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readWeaponData,nativeWeaponInfo} from '../src/weapons/weaponData';
import {FirstPersonZoom,firstPersonAlphaRange,firstPersonMode,firstPersonSourceOffset,limitAttachedAim,wellBufferMe} from '../src/weapons/nativeFirstPerson';

const data=readWeaponData(new TextDecoder('windows-1252').decode(readFileSync('public/play/world/files/data/weapon.dat')));
const mode=(type:number)=>firstPersonMode(type,nativeWeaponInfo(data,type,1));

test('weapon.dat flags the sniper rifle, both rocket launchers and the camera as first-person weapons',()=>{
 expect([34,35,36,43].map(mode)).toEqual(['sniper','rocket','rocketHs','camera']);
 for(const type of [22,24,25,29,30,31,33,37,38,41])expect(mode(type)).toBeUndefined();
});

test('WellBufferMe accelerates toward the target speed and never overshoots it',()=>{
 const v={current:70,speed:0};
 wellBufferMe(60,v,.5,.25,1);
 // Target speed −5; a quarter of the way there in one frame.
 expect(v.speed).toBeCloseTo(-1.25,6);expect(v.current).toBeCloseTo(68.75,6);
 const big={current:70,speed:0};wellBufferMe(60,big,.5,.25,10);
 expect(big.speed).toBe(-5);expect(big.current).toBe(20);
});

test('Process_M16_1stPerson zooms by wheel notches and held keys between 15 (camera 3) and 70; rockets stay at 70',()=>{
 const zoom=new FirstPersonZoom(),frame=50/30;
 expect(zoom.fov).toBe(70);
 zoom.update('sniper',frame,1);expect(zoom.target).toBeCloseTo(70/1.084,8);expect(zoom.fov).toBeLessThan(70);
 for(let i=0;i<60;i++)zoom.update('sniper',frame);
 expect(Math.abs(zoom.fov-70/1.084)).toBeLessThanOrEqual(.5);
 // The lens and its target both stop at 15.
 for(let i=0;i<25;i++){zoom.update('sniper',frame,1);for(let j=0;j<20;j++)zoom.update('sniper',frame);}
 expect(zoom.target).toBe(15);expect(zoom.fov-15).toBeLessThanOrEqual(.5);
 zoom.update('sniper',frame,0,1);expect(zoom.fov).toBe(15);
 // Held zoom out scales by (255 × TimeStep + 10000) / 10000 each frame.
 zoom.update('sniper',frame,0,-1);expect(zoom.fov).toBeCloseTo(15*(255*frame+10000)/10000,6);
 for(let i=0;i<200;i++)zoom.update('sniper',frame,0,-1);expect(zoom.fov).toBe(70);
 for(let i=0;i<400;i++)zoom.update('camera',frame,0,1);expect(zoom.fov).toBe(3);
 expect(zoom.update('rocket',frame,1)).toBe(70);
 zoom.reset();expect(zoom.fov).toBe(70);
});

test('a touch pinch zooms the scope by its spread: what lies under the fingers grows with them, and stays put',()=>{
 const zoom=new FirstPersonZoom(),frame=50/30,half=(fov:number)=>Math.tan(fov*Math.PI/360);
 // Fingers spread to twice their distance: the view's half-width shrinks to half, so the scene doubles on screen.
 zoom.update('sniper',frame,0,0,2);expect(half(zoom.fov)).toBeCloseTo(half(70)/2,9);expect(zoom.target).toBe(zoom.fov);
 // The zoom holds where the fingers left it: no easing toward an old target.
 const held=zoom.fov;for(let i=0;i<30;i++)zoom.update('sniper',frame);expect(zoom.fov).toBe(held);
 // Closing them by the same ratio comes back to the start; past the limits it stops at them.
 zoom.update('sniper',frame,0,0,.5);expect(zoom.fov).toBeCloseTo(70,9);
 zoom.update('sniper',frame,0,0,100);expect(zoom.fov).toBe(15);zoom.update('camera',frame,0,0,100);expect(zoom.fov).toBe(3);
 zoom.update('camera',frame,0,0,.01);expect(zoom.fov).toBe(70);
 expect(zoom.update('rocket',frame,0,0,3)).toBe(70);
});

test('first-person camera sources, angle limits follow Process_Rocket and Process_M16_1stPerson',()=>{
 expect(firstPersonSourceOffset('rocket',false)).toEqual({up:.1,forward:0,right:0});
 expect(firstPersonSourceOffset('sniper',false)).toEqual({up:.1,forward:-.3,right:0});
 expect(firstPersonSourceOffset('camera',true)).toEqual({up:.1,forward:-.5,right:-.18});
 expect(firstPersonAlphaRange('rocketHs').min).toBeCloseTo(-85.5*Math.PI/180,9);
 expect(firstPersonAlphaRange('sniper').min).toBe(-1.2);
 expect(firstPersonAlphaRange('sniper').max).toBeCloseTo(60*Math.PI/180,9);
});


test('a wheel reversal cancels the pending zoom before the camera has settled',()=>{
 const z=new FirstPersonZoom();
 z.update('camera',1,1);z.update('camera',1,1);
 expect(z.target).toBeCloseTo(70/1.084**2,8);
 expect(z.fov).toBeGreaterThan(z.target);
 z.update('camera',1,-1);expect(z.target).toBeCloseTo(70/1.084,8);
 z.update('camera',1,-1);expect(z.target).toBeCloseTo(70,8);
 z.update('camera',1,-1);expect(z.target).toBe(70);
});

test('the camera on a bike uses the head and eases only in the outer quarter of the script arcs',()=>{
 expect(firstPersonSourceOffset('camera',false,true)).toEqual({up:0,forward:0,right:0});
 const mount={yaw:Math.PI-.02,pitch:.1,limit:1,verticalLimit:.8};
 const view={yaw:-Math.PI+.03,pitch:.65};
 limitAttachedAim(view,mount,1);
 expect(view).toEqual({yaw:-Math.PI+.03,pitch:.65});
 for(const sign of [-1,1]){
  view.yaw=mount.yaw+.95*sign;view.pitch=mount.pitch+.7*sign;
  limitAttachedAim(view,mount,50/30);
  expect(view.yaw).toBeCloseTo(mount.yaw+sign*(.95-.2*.05*50/30),9);
  expect(view.pitch).toBeCloseTo(mount.pitch+sign*(.7-.1*.05*50/30),9);
  view.yaw=mount.yaw+sign*2;view.pitch=mount.pitch+sign*2;
  limitAttachedAim(view,mount,1);
  expect(view.yaw).toBeCloseTo(mount.yaw+sign,9);
  expect(view.pitch).toBeCloseTo(mount.pitch+sign*.8,9);
 }
});

test('the final 1.2 radian bound still applies on a tilted mount',()=>{
 const view={yaw:1,pitch:-2};
 limitAttachedAim(view,{yaw:0,pitch:-.3,limit:0,verticalLimit:70*Math.PI/180},1);
 expect(view).toEqual({yaw:0,pitch:-1.2});
});

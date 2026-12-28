import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {gameFrameUseGun,nativeUseGunMarkers,stepNativeUseGun,stepNativeUseGunAim} from '../src/weapons/nativeUseGunStep';
import {nativeWeaponInfo,readWeaponData,WEAPON_FLAG} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const pistol=nativeWeaponInfo(data,22,2)!;
const micro=nativeWeaponInfo(data,28,2)!;
test('only the four pro dual-wield rows have a second marker',()=>{
 const dual=[...data.infos.values()].filter(info=>nativeUseGunMarkers(info).left!==undefined);
 expect(dual.map(info=>[info.type,info.skill])).toEqual([[22,2],[26,2],[28,2],[32,2]]);
 expect(dual.every(info=>info.flags&WEAPON_FLAG.twinPistol)).toBe(true);
});

// 60 Hz animation updates from a new association. No next FIRE command.
test.each([
 [22,false,13,25,36],[22,true,13,24,34],
 [26,false,13,22,30],[26,true,13,22,30],
 [28,false,13,17,19],[28,true,13,17,19],
 [32,false,25,29,29],[32,true,15,20,22],
] as const)('a tap with weapon %i, ducking %s, reaches right %i and left %i before release at %i',(type,crouched,right,left,end)=>{
 const info=nativeWeaponInfo(data,type,2)!;
 let time=0;
 const shots:number[][]=[];
 for(let i=1;i<=end;i++){
  const step=stepNativeUseGun(info,time,1/60,{crouched});
  time=step.time;
  if(step.fireFlags)shots.push([i,step.fireFlags]);
  expect(step.finished).toBe(i===end);
  expect(step.wrapped).toBe(false);
 }
 expect(shots).toEqual([[right,1],[left,2]]);
 expect(time).toBeGreaterThan((crouched?info.loop2:info.loop).end);
});

test('marker and end crossings require the new time to be strictly greater',()=>{
 const {right,left,end,start}=nativeUseGunMarkers(pistol);
 expect(stepNativeUseGun(pistol,0,right).fireFlags).toBe(0);
 expect(stepNativeUseGun(pistol,right,.001).fireFlags).toBe(1);
 expect(stepNativeUseGun(pistol,right,left!-right).fireFlags).toBe(1);
 expect(stepNativeUseGun(pistol,left!,.001).fireFlags).toBe(2);
 expect(stepNativeUseGun(pistol,0,end,{repeat:true}).wrapped).toBe(false);
 expect(stepNativeUseGun(pistol,end,.02,{repeat:true})).toMatchObject({wrapped:true,time:start,fireFlags:0,finished:false});
});

test('aim settles at start, fires on resumption and holds there again on release',()=>{
 let time=0;
 for(let i=0;i<11;i++)time=stepNativeUseGunAim(pistol,time,1/60);
 expect(time).toBe(pistol.loop.start);
 const start=stepNativeUseGun(pistol,time,1/60,{aim:true});
 expect(start).toMatchObject({right:true,left:false,finished:false});
 expect(stepNativeUseGun(pistol,start.time,.4,{aim:true})).toMatchObject({
  right:false,left:true,wrapped:false,finished:true,time:pistol.loop.start,
 });
});

test('a low blend or ongoing reload waits at the ready pose',()=>{
 for(const options of [{blend:.98},{reloading:true}]){
  const wait=stepNativeUseGun(micro,0,.23,options);
  expect(wait).toMatchObject({time:micro.loop.start,fireFlags:0,finished:false});
  expect(stepNativeUseGun(micro,wait.time,.02,options).fireFlags).toBe(0);
  expect(stepNativeUseGun(micro,wait.time,.02,{blend:.99}).fireFlags).toBe(1);
 }
});

test('a long frame dispatches right before left, even across a loop boundary',()=>{
 const both=stepNativeUseGun(micro,.2,.14,{repeat:true,rounds:3});
 expect(both).toMatchObject({time:micro.loop.start,right:true,left:true,markerFlags:3,fireFlags:3,wrapped:true});
 const last=stepNativeUseGun(micro,.2,.14,{repeat:true,rounds:1});
 expect(last).toMatchObject({right:true,left:false,markerFlags:3,fireFlags:1,wrapped:false});
 expect(stepNativeUseGun(micro,.24,.05,{rounds:0}).fireFlags).toBe(0);
 expect(stepNativeUseGun(micro,.24,.05,{reloading:true}).fireFlags).toBe(0);
});

test('FIREBURST checks the remaining count at loop end, after both markers',()=>{
 const first=stepNativeUseGun(micro,0,.23,{burstLeft:1});
 expect(first).toMatchObject({burstLeft:0,fireFlags:1,finished:false});
 const last=stepNativeUseGun(micro,first.time,.1,{burstLeft:first.burstLeft});
 expect(last).toMatchObject({burstLeft:0,fireFlags:2,wrapped:false,finished:true});
 expect(stepNativeUseGun(micro,.2,.14,{burstLeft:3})).toMatchObject({burstLeft:1,wrapped:true});
 expect(stepNativeUseGun(micro,.2,.14,{burstLeft:2,leftBlocked:true})).toMatchObject({burstLeft:1,fireFlags:1,wrapped:true});
});

test('piece 5 suppresses the second hand only during its crossing',()=>{
 let probes=0;
 const leftBlocked=()=>{probes++;return true;};
 const first=stepNativeUseGun(pistol,0,.22,{leftBlocked});
 expect(first.fireFlags).toBe(1);
 expect(probes).toBe(0);
 expect(stepNativeUseGun(pistol,first.time,.2).fireFlags).toBe(2);
 const blocked=stepNativeUseGun(pistol,first.time,.2,{leftBlocked});
 expect(blocked.markerFlags).toBe(0);
 expect(stepNativeUseGun(pistol,blocked.time,.05,{leftBlocked}).fireFlags).toBe(0);
 expect(probes).toBe(1);
});

test('the continuous row uses the open animation window and the host frame gate',()=>{
 const spray=nativeWeaponInfo(data,41)!;
 expect(stepNativeUseGun(spray,spray.loop.start,.01,{continuousFrame:false}).fireFlags).toBe(0);
 expect(stepNativeUseGun(spray,spray.loop.start,.01).fireFlags).toBe(1);
 expect(stepNativeUseGun(spray,spray.loop.end,.01).fireFlags).toBe(0);
});

test('only the spray can uses the continuous bit, while three other weapons use the short flame loop',()=>{
 const rows=[...data.infos.values()];
 expect(rows.filter(info=>gameFrameUseGun(info.type)).map(info=>info.type)).toEqual([37,38,41,42]);
 expect(rows.filter(info=>info.flags&WEAPON_FLAG.continuousFire).map(info=>info.type)).toEqual([41]);
 for(const type of [37,38,42]){
  const info=nativeWeaponInfo(data,type)!;
  expect(info.animGroup).toBe('flame');
  for(const crouched of [false,true]){
   const {start,right,end}=nativeUseGunMarkers(info,crouched);
   expect(right-start).toBeCloseTo(.01,6);
   expect(end-start).toBeCloseTo(.014,6);
   const held=stepNativeUseGun(info,start,1/30,{crouched,repeat:true,alreadyFired:true});
   expect(held).toMatchObject({fireFlags:1,wrapped:true,finished:false,time:start});
   const release=stepNativeUseGun(info,start,1/30,{crouched,alreadyFired:true});
   expect(release).toMatchObject({fireFlags:1,wrapped:false,finished:true});
  }
 }
});

test('a released spray command gives one initial pulse and never runs on through the clip',()=>{
 const spray=nativeWeaponInfo(data,41)!;
 const first=stepNativeUseGun(spray,spray.loop.start,1/30);
 expect(first).toMatchObject({fireFlags:1,finished:false});
 expect(stepNativeUseGun(spray,first.time,1/30,{alreadyFired:true,aim:true})).toMatchObject({
  fireFlags:0,markerFlags:0,finished:true,time:spray.loop.start,
 });
 const held=stepNativeUseGun(spray,first.time,1/30,{alreadyFired:true,repeat:true});
 expect(held).toMatchObject({fireFlags:1,finished:false});
 expect(stepNativeUseGun(spray,held.time,1/30,{alreadyFired:true})).toMatchObject({fireFlags:0,finished:true});
});

test('a spray burst keeps emitting while its remaining count is positive, even without a new FIRE',()=>{
 const spray=nativeWeaponInfo(data,41)!;
 const tick=(burstLeft:number)=>stepNativeUseGun(spray,.65,1/30,{alreadyFired:true,burstLeft});
 expect(tick(2)).toMatchObject({fireFlags:1,burstLeft:1,finished:false});
 expect(tick(1)).toMatchObject({fireFlags:1,burstLeft:0,finished:false});
 expect(tick(0)).toMatchObject({fireFlags:0,burstLeft:0,finished:true});
});

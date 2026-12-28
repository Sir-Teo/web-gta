import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {CHEATS} from '../src/simulation/nativeCheats';
import {readWeaponData,nativeWeaponInfo,nativeWeaponReloadMs,WEAPON_FLAG} from '../src/weapons/weaponData';
import {stepNpcCommandBurst,stepNpcGun,stepMountedNpcGun,stepObstructedGun,npcBurstLength,npcBurstPause,npcShotEnd,shotgunPelletCount,shotgunPelletOffset,shotgunPelletFrame,type NpcGunState} from '../src/simulation/npcGun';
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
test('UseGun crosses fire + 10 ms strictly and resets a repeated loop only after passing its end',()=>{
 const info=nativeWeaponInfo(data,22)!,{start,end,fire}=info.loop;
 const state:NpcGunState={time:0,rounds:17,reload:0,active:false};
 const tick=(dt:number)=>stepNpcGun(state,info,1,dt,true);
 expect(tick(fire)).toBe(false);
 expect(tick(.01)).toBe(false);
 expect(tick(.001)).toBe(true);
 expect(tick(end-state.time)).toBe(false);
 expect(state.time).toBe(end);
 expect(tick(.02)).toBe(false);
 expect(state.time).toBe(start);
 expect(tick(.011)).toBe(true);
 expect(state.rounds).toBe(15);
});
test('on-foot M4 markers are independent of the existing mounted cadence',()=>{
 const info=nativeWeaponInfo(data,31)!;
 const state:NpcGunState={time:0,rounds:50,reload:0,active:false},mounted={...state};
 const feet:number[]=[],car:number[]=[];
 for(let frame=1;frame<=30;frame++){
  if(stepNpcGun(state,info,1,1/60,true))feet.push(frame);
  if(stepMountedNpcGun(mounted,info,1,1/60,true))car.push(frame);
 }
 expect(feet).toEqual([15,22,29]);
 expect(car).toEqual([15,21,28]);
});
test.each([
 [22,0,31],[22,2,34],[24,0,60],[24,1,55],[32,0,22],[32,1,22],[32,2,22],
] as const)('weapon %i skill %i restarts its fire clip when ducking on standing frame %i', (type,skill,frames)=>{
 const info=nativeWeaponInfo(data,type,skill)!;
 const state:NpcGunState={time:0,rounds:info.clip,reload:0,active:false};
 const tick=(duck:boolean)=>stepNpcGun(state,info,1,1/60,true,{rate:40,random:()=>0},duck);
 for(let i=0;i<frames;i++)tick(false);
 // The standing animation is already beyond the crouched loop's end.
 // Reusing that time would miss every future marker and wrap.
 expect(state.time).toBeGreaterThan(info.loop2.end);
 expect(state.time).toBeLessThan(info.loop.end);
 const {rounds,burstLeft}=state;
 const first=Math.floor((info.loop2.fire+.01)*60)+1;
 for(let i=1;i<first;i++)expect(tick(true)).toBe(false);
 expect(state).toMatchObject({rounds,burstLeft,active:true,reload:0});
 expect(tick(true)).toBe(true);
 expect(state).toMatchObject({rounds:rounds-1,burstLeft:burstLeft!-1,reload:0});
});
test('the continuous spray window is strictly inside loop start and end, independent of the fire marker',()=>{
 const info=nativeWeaponInfo(data,41)!,{start,end,fire}=info.loop;
 const state:NpcGunState={time:0,rounds:500,reload:0,active:false};
 const sample=(time:number)=>{
  state.time=time-1/32;state.frameClock=.01;
  return stepNpcGun(state,info,1,1/32,true);
 };
 expect(sample(start)).toBe(false);
 expect(sample((start+fire)/2)).toBe(true);
 expect(sample(end)).toBe(false);
});
test.each([
 [37,false,12],[38,false,12],[41,false,13],[41,true,12],[42,false,12],
] as const)('on-foot weapon %i duck=%s has the same warmup and cadence at 30 and 60 Hz',(type,duck,first)=>{
 const info=nativeWeaponInfo(data,type)!;
 const expected=Array.from({length:61-first},(_,i)=>i+first).filter(frame=>type!==41||frame!==58);
 for(const substeps of [1,2]){
  const state:NpcGunState={time:0,rounds:500,reload:0,active:false};
  const shots:number[]=[];
  for(let i=1;i<=60*substeps;i++){
   if(stepNpcGun(state,info,1,1/(30*substeps),true,{rate:100},duck))shots.push(i/substeps);
   else expect(state.fireFlags).toBe(0);
  }
  expect(shots).toEqual(expected);
  expect(state.rounds).toBe(500-shots.length);
 }
});
test('a short NPC spray spends its requested count then waits for GunControl',()=>{
 const info=nativeWeaponInfo(data,41)!;
 const state:NpcGunState={time:0,rounds:500,reload:0,active:false,burstLeft:3};
 const tick=()=>stepNpcGun(state,info,1,1/60,true,{rate:40,random:()=>0});
 for(let i=1;i<=30;i++)expect(tick()).toBe(i===26||i===28||i===30);
 expect(state).toMatchObject({rounds:497,active:false,burstLeft:0,pause:.937});
 for(let i=0;i<50;i++)expect(tick()).toBe(false);
 expect(state.rounds).toBe(497);
});
test('a partial game frame cannot precharge the next firing association',()=>{
 const info=nativeWeaponInfo(data,38)!;
 const state:NpcGunState={time:0,rounds:500,reload:0,active:false};
 const tick=(engaged=true)=>stepNpcGun(state,info,1,1/60,engaged);
 for(let i=1;i<=23;i++)expect(tick()).toBe(false);
 expect(tick(false)).toBe(false);
 for(let i=1;i<=23;i++)expect(tick()).toBe(false);
 expect(tick()).toBe(true);
});
test.each([30,60])('all non-throw weapon.dat rows with ammunition reach UseGun markers at %i Hz',hz=>{
 const rows=[...data.infos.values()].filter(i=>i.clip>0&&!(i.flags&WEAPON_FLAG.throw));
 expect(rows).toHaveLength(44);
 for(const info of rows)for(const duck of [false,true]){
  const state:NpcGunState={time:0,rounds:info.clip,reload:0,active:false};
  let shots=0;
  for(let i=0;i<5*hz&&shots<2;i++)if(stepNpcGun(state,info,1,1/hz,true,undefined,duck))shots++;
  expect(shots,`${info.name} skill=${info.skill} duck=${duck}`).toBe(2);
 }
});
test('NPC shots cross native fire markers, consume magazines and pause for reload',()=>{
 const info=nativeWeaponInfo(data,22,3)!,state:NpcGunState={time:0,rounds:2,reload:0,active:false};
 const reload=nativeWeaponReloadMs(data,info)/1000;let shots=0,first=0;
 for(let i=0;i<300&&!state.reload;i++)if(stepNpcGun(state,info,reload,1/60,true)){shots++;first ||= (i+1)/60;}
 expect(shots).toBe(2);expect(first).toBeGreaterThanOrEqual(info.loop.fire);expect(first).toBeLessThan(info.loop.fire+1/60+.00001);
 expect(state.rounds).toBe(0);expect(state.reload).toBe(reload);
 expect(stepNpcGun(state,info,reload,reload,true)).toBe(false);expect(state.rounds).toBe(info.clip);
});
test('an NPC firing with infinite ammo keeps the last round until the cheat ends',()=>{
 const pistol=nativeWeaponInfo(data,22)!,state:NpcGunState={time:pistol.loop.fire,rounds:1,reload:0,active:true};
 CHEATS.enable('infiniteAmmo');
 try{
  expect(stepNpcGun(state,pistol,1,.02,true)).toBe(true);
  expect(state).toMatchObject({rounds:1,reload:0});
 }finally{CHEATS.disable('infiniteAmmo');}
 state.time=pistol.loop.fire;
 expect(stepNpcGun(state,pistol,1,.02,true)).toBe(true);
 expect(state).toMatchObject({rounds:0,reload:1});
});
test('an NPC camera reaches its flash marker without spending a round or starting a reload',()=>{
 const camera=nativeWeaponInfo(data,43)!,state:NpcGunState={time:camera.loop.fire,rounds:1,reload:0,active:true};
 expect(stepNpcGun(state,camera,1,.02,true)).toBe(true);
 expect(state.rounds).toBe(1);
 expect(state.reload).toBe(0);
});
test('loss of target cancels the fire marker; weapon loops retain different cadence',()=>{
 const count=(id:number)=>{const info=nativeWeaponInfo(data,id,3)??nativeWeaponInfo(data,id)!;const state={time:0,rounds:10000,reload:0,active:false};let shots=0;
 for(let i=0;i<120;i++)shots+=Number(stepNpcGun(state,info,1,1/60,true));return shots;};
 expect(count(28)).toBeGreaterThan(count(22));
 const info=nativeWeaponInfo(data,22,3)!,state={time:info.loop.fire-.01,rounds:17,reload:0,active:true};
 expect(stepNpcGun(state,info,1,.02,false)).toBe(false);expect(state.time).toBe(0);expect(state.rounds).toBe(17);
});
test('FIREBURST completes its three queued rounds after release, without starting a new burst',()=>{
 const info=nativeWeaponInfo(data,22,3)!,state:NpcGunState={time:0,rounds:17,reload:0,active:false};
 const command={shotsLeft:0};
 const step=(request:boolean)=>stepNpcCommandBurst(state,command,info,1,1/60,true,request);
 for(let i=0;i<120&&state.rounds===17;i++)step(true);
 expect(state.rounds).toBe(16);expect(command.shotsLeft).toBe(2);
 for(let i=0;i<180;i++)step(false);
 expect(state.rounds).toBe(14);expect(command.shotsLeft).toBe(0);expect(state.active).toBe(false);
 for(let i=0;i<120&&state.rounds===14;i++)step(true);
 expect(state.rounds).toBe(13);expect(command.shotsLeft).toBe(2);
});
test('ending FIREBURST during reload discards rounds that cannot be fired',()=>{
 const info=nativeWeaponInfo(data,22,3)!,state:NpcGunState={time:0,rounds:1,reload:0,active:false};
 const command={shotsLeft:0};
 for(let i=0;i<120&&!state.reload;i++)stepNpcCommandBurst(state,command,info,1,1/60,true,true);
 expect(command.shotsLeft).toBe(2);
 for(let i=0;i<180;i++)stepNpcCommandBurst(state,command,info,1,1/60,true,false);
 expect(command.shotsLeft).toBe(0);expect(state.rounds).toBe(info.clip);
});
test('Android checks the minimum burst length with a separate draw from the one selecting the count',()=>{
 const draws=[0,.99,.99,0,.99,0,.99,0];
 const roll=()=>draws.shift()!;
 expect(npcBurstLength(17,40,roll)).toBe(4);
 expect(npcBurstLength(17,40,roll)).toBe(5);
 expect(npcBurstLength(17,10,roll)).toBe(1); // First draw clamps, no second draw.
 expect(draws).toHaveLength(3);
 expect(npcBurstLength(17,10,roll)).toBe(1); // A zero counter still fires the first shot.
 expect(npcBurstLength(1,30,roll)).toBe(1);
 expect(npcBurstLength(17,100,roll)).toBe(17);
 expect(draws).toEqual([0]);
});
test('the attack deadline truncates float32 milliseconds after scaling the full mobile random sample',()=>{
 expect(npcBurstPause(false,40,()=>0)).toBe(.937);
 expect(npcBurstPause(false,40,()=>.116)).toBe(1.009);
 expect(npcBurstPause(false,30,()=>.354)).toBe(1.544);
 expect(npcBurstPause(true,40,()=>0)).toBe(1.875);
 expect(npcBurstPause(false,40,()=>0x7fffffff/0x80000000)).toBe(1.562);
 expect(npcBurstPause(false,0,()=>.5)).toBe(0);
});
test('CTaskSimpleGunControl bursts: 4-5 rounds at the default rate 40, 3-4 for a city cop, paused in between',()=>{
 expect([npcBurstLength(17,40,()=>0),npcBurstLength(17,40,()=>.99)]).toEqual([5,4]);
 expect([npcBurstLength(17,30,()=>0),npcBurstLength(17,30,()=>.99)]).toEqual([4,3]);
 expect(npcBurstLength(2,40,()=>0)).toBe(2);expect(npcBurstLength(1,40,()=>.99)).toBe(1);expect(npcBurstLength(30,100,()=>.99)).toBe(30);
 // The pause scales with 1 / (rate × 0.04) around the attack period, twice it for projectiles.
 expect(npcBurstPause(false,40,()=>.5)).toBeCloseTo(1.25,6);expect(npcBurstPause(true,40,()=>.5)).toBeCloseTo(2.5,6);
 const state:NpcGunState={time:0,rounds:17,reload:0,active:false};let shots=0,paused=0;
 const info=nativeWeaponInfo(data,22,1)!;
 for(let i=0;i<600;i++){const fired=stepNpcGun(state,info,1,1/60,true,{rate:40,random:()=>0});shots+=Number(fired);if(!state.active)paused++;}
 // Ten seconds: bursts of five with pauses between, never the unbroken stream a clip would give.
 expect(shots).toBeGreaterThan(5);expect(paused).toBeGreaterThan(100);
});
test('An engagement opens with a burst at once, and a reload drops the rest of the burst for a fresh pause',()=>{
 const info=nativeWeaponInfo(data,22,1)!;
 const state:NpcGunState={time:0,rounds:17,reload:0,active:false};let first=-1;
 for(let i=0;i<120&&first<0;i++)if(stepNpcGun(state,info,1,1/60,true,{rate:40,random:()=>0}))first=(i+1)/60;
 // The first shot comes at the fire marker, with no pause before it.
 expect(first).toBeGreaterThan(0);expect(first).toBeLessThan(info.loop.fire+2/60);
 // Two rounds left of a five-round burst: the second empties the clip, and after the reload a pause comes first.
 const low:NpcGunState={time:0,rounds:2,reload:0,active:false};
 for(let i=0;i<120&&!low.reload;i++)stepNpcGun(low,info,.5,1/60,true,{rate:40,random:()=>0});
 expect(low.burstLeft).toBe(0);expect(low.pause).toBeCloseTo(npcBurstPause(false,40,()=>0),6);
});
test.each([1,5])('briefly losing a line after %i shots does not let the NPC skip the burst pause',shotCount=>{
 const info=nativeWeaponInfo(data,22,1)!,state:NpcGunState={time:0,rounds:17,reload:0,active:false};
 const step=(engaged:boolean)=>stepNpcGun(state,info,1,1/60,engaged,{rate:40,random:()=>0});
 for(let i=0;i<180&&17-state.rounds<shotCount;i++)step(true);
 expect(state.rounds).toBe(17-shotCount);
 for(let i=0;i<6;i++)expect(step(false)).toBe(false);
 for(let i=0;i<45;i++)expect(step(true)).toBe(false);
 for(let i=0;i<60&&state.rounds===17-shotCount;i++)step(true);
 expect(state.rounds).toBe(16-shotCount);
});
test('a blocked M4 samples one due burst and one cooldown while the shot is held',()=>{
 const info=nativeWeaponInfo(data,31,1)!,state:NpcGunState={rounds:30,time:0,active:false,reload:0,pause:.125};
 let draws=0;
 const blocked=()=>stepObstructedGun(state,info,.125,40,()=>{draws++;return .5;});
 expect(blocked()).toBe(false);
 expect(draws).toBe(0);
 expect(state.pause).toBe(0);
 expect(blocked()).toBe(false);
 expect(draws).toBe(2); // Length draws precede the obstruction test.
 expect(blocked()).toBe(false);
 expect(draws).toBe(3);
 expect(state.pause).toBe(1.25);
 for(let i=0;i<10;i++)expect(blocked()).toBe(false);
 expect(draws).toBe(3);
 expect(state).toMatchObject({active:false,rounds:30,time:0,pause:0,burstLeft:0});
 expect(blocked()).toBe(false);
 expect(draws).toBe(5);
});
test.each([false,true])('reopening after one blocked frame waits for a fresh burst, previously fired=%s',fired=>{
 const info=nativeWeaponInfo(data,31,1)!;
 const state:NpcGunState={rounds:15,time:info.loop.fire+.005,active:true,reload:0,burstLeft:3,burstFired:fired};
 const unobstructed={...state};
 let draws=0;
 const burst={rate:40,random:()=>{draws++;return .5;}};
 expect(stepNpcGun(unobstructed,info,1,.01,true,burst)).toBe(true);
 expect(stepObstructedGun(state,info,.01,burst.rate,burst.random)).toBe(false);
 expect(draws).toBe(0);
 expect(state).toMatchObject({active:false,time:0,rounds:15,burstLeft:0,burstFired:false});
 expect(stepNpcGun(state,info,1,.01,true,burst)).toBe(false);
 expect(state.pause).toBe(1.25);
 expect(draws).toBe(1);
 for(let i=0;i<10;i++)expect(stepNpcGun(state,info,1,.125,true,burst)).toBe(false);
 expect(state.rounds).toBe(15);
 expect(stepNpcGun(state,info,1,info.loop.fire,true,burst)).toBe(false);
 expect(draws).toBe(3);
 expect(stepNpcGun(state,info,1,.011,true,burst)).toBe(true);
 expect(state.rounds).toBe(14);
});
test('a blocked launcher uses the longer projectile cooldown without spending its last round',()=>{
 const info=nativeWeaponInfo(data,35)!,state:NpcGunState={rounds:1,time:0,active:false,reload:0};
 const blocked=()=>stepObstructedGun(state,info,1/30,40,()=>0);
 expect(blocked()).toBe(false);
 expect(blocked()).toBe(false);
 expect(state).toMatchObject({active:false,rounds:1,reload:0,pause:1.875});
});
test('FireInstantHit sends an AI round to the weapon\'s range, its end moved by (100 - accuracy) over the weapon\'s',()=>{
 const pistol=nativeWeaponInfo(data,22,1)!,from={x:0,y:1,z:0};
 // The line runs on through the target to the weapon's range; with the draws at their ends the offset is the spread
 // times 0.2 across (x), 0.2 along native y (renderer -z) and 0.1 up.
 const spread=(100-60)/pistol.accuracy,edge=()=>1,centre=()=>.5;
 const straight=npcShotEnd(from,{x:0,y:1,z:-10},pistol,60,{},centre);
 expect(straight.z).toBeCloseTo(-pistol.weaponRange,4);expect(straight.x).toBeCloseTo(0,6);expect(straight.y).toBeCloseTo(1,6);
 const far=npcShotEnd(from,{x:0,y:1,z:-10},pistol,60,{},edge);
 expect(far.x).toBeCloseTo(.2*spread,4);expect(far.y-1).toBeCloseTo(.1*spread,4);expect(far.z+pistol.weaponRange).toBeCloseTo(-.2*spread,4);
 // The error is fixed at the range's end: a target three units off and thirty off get the same end point offsets.
 const near=npcShotEnd(from,{x:0,y:1,z:-3},pistol,60,{},edge),distant=npcShotEnd(from,{x:0,y:1,z:-30},pistol,60,{},edge);
 expect(near).toEqual(distant);
 // The army (84) misses by less than a street cop (60); the player's speed widens it up to 1.1 (0.8 still).
 expect(npcShotEnd(from,{x:0,y:1,z:-10},pistol,84,{},edge).x).toBeCloseTo(.2*(16/pistol.accuracy),4);
 expect(npcShotEnd(from,{x:0,y:1,z:-10},pistol,60,{targetIsPlayer:true,targetSpeed:0},edge).x).toBeCloseTo(.2*spread*.8,4);
 expect(npcShotEnd(from,{x:0,y:1,z:-10},pistol,60,{targetIsPlayer:true,targetSpeed:1},edge).x).toBeCloseTo(.2*spread*1.1,4);
 // A target in a car: three times the range, so a third of the angle.
 expect(npcShotEnd(from,{x:0,y:1,z:-10},pistol,60,{rangeMultiplier:3},centre).z).toBeCloseTo(-3*pistol.weaponRange,3);
 // A shotgun takes no random end point.
 const shotgun=nativeWeaponInfo(data,25,1)!;
 expect(npcShotEnd(from,{x:0,y:1,z:-10},shotgun,60,{},edge).x).toBeCloseTo(0,6);
});
test('steep shotgun patterns stay perpendicular to the shot and rotate with the shooter',()=>{
 const {right,up}=shotgunPelletFrame({x:0,y:0,z:-1},0);
 expect(right.x).toBe(1);expect(up.y).toBe(1);
 const dot=(a:{x:number;y:number;z:number},b:typeof a)=>a.x*b.x+a.y*b.y+a.z*b.z;
 for(const direction of [{x:0,y:1,z:0},{x:0,y:-1,z:0},{x:.2,y:Math.sqrt(.95),z:.1},{x:0,y:0,z:-1}]){
  const {right,up}=shotgunPelletFrame(direction,.78);
  expect(dot(right,right)).toBeCloseTo(1);expect(dot(up,up)).toBeCloseTo(1);
  expect(dot(direction,right)).toBeCloseTo(0);expect(dot(direction,up)).toBeCloseTo(0);expect(dot(right,up)).toBeCloseTo(0);
 }
 const vertical={x:0,y:1,z:0};
 expect(dot(shotgunPelletFrame(vertical,0).right,shotgunPelletFrame(vertical,Math.PI/2).right)).toBeCloseTo(0);
});

test('SetUpPelletCol: eight pellets for the SPAS 12, fifteen for the other shotguns, between a fifth and the whole depth off',()=>{
 expect([shotgunPelletCount(25),shotgunPelletCount(26),shotgunPelletCount(27)]).toEqual([15,15,8]);
 for(const r of [0,.25,.5,.999]){const o=shotgunPelletOffset(2,()=>r),d=Math.hypot(o.across,o.up);expect(d).toBeGreaterThanOrEqual(.4-1e-9);expect(d).toBeLessThanOrEqual(2+1e-9);}
});
test('ducking selects the second timing even for a camera sharing its standing clip',()=>{
 const info=nativeWeaponInfo(data,43)!;
 expect(info.flags&WEAPON_FLAG.crouchFire).toBe(0);
 const stand:NpcGunState={time:0,rounds:50,reload:0,active:false},crouch:NpcGunState={time:0,rounds:50,reload:0,active:false};
 let standFire=-1,crouchFire=-1;
 for(let i=0;i<120&&(standFire<0||crouchFire<0);i++){
  if(standFire<0&&stepNpcGun(stand,info,1,1/60,true,undefined,false))standFire=(i+1)/60;
  if(crouchFire<0&&stepNpcGun(crouch,info,1,1/60,true,undefined,true))crouchFire=(i+1)/60;
 }
 expect(standFire).toBe(23/60);
 expect(crouchFire).toBe(31/60);
});

test('the last shot of a burst emptying the clip schedules only one pause',()=>{
 const pistol=nativeWeaponInfo(data,22,1)!;
 const state:NpcGunState={rounds:1,burstLeft:1,time:pistol.loop.fire+.005,active:true,reload:0};
 let draws=0;
 expect(stepNpcGun(state,pistol,1,.01,true,{rate:30,random:()=>{draws++;return .5;}})).toBe(true);
 expect(draws).toBe(1);
 expect(state).toMatchObject({rounds:0,reload:1,burstLeft:0,burstFired:false,active:false});
 expect(state.pause).toBe(1.666);
});

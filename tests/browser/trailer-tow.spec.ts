import {test,expect,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';
import {highjackRequest,highjackReleases,runRoadScript} from './highjackRoads';
/** A trailer's tow link (CVehicle::UpdateTrailerLink and UpdateTractorLink, iOS 0x100481eb4 and 0x100482240): CAT3,
 * TORENO2 and the trucking jobs put a tanker or a box trailer behind a rig with ATTACH_TRAILER_TO_CAB or have CJ back
 * under it (CTrailer::ScanForTowLink), then ask IS_TRAILER_ATTACHED_TO_CAB. The browser had no link: the commands were
 * skipped and the missions gave up. */
const PETRO=514,PETROTR=584;
async function start(page:Page){
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 // Los Santos airport's south runway and the flat ground north of it.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1600,-2593,13.6));
 await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;},undefined,{timeout:60000});
 await page.waitForTimeout(1000);
 return errors;
}
/** Makes the two north of the player, heading north, with the cab `ahead` units in front of the trailer's origin. */
async function make(page:Page,ahead:number){
 const made=await page.evaluate(({PETRO,PETROTR,ahead})=>{const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  const trailer=m.vehicles.create(PETROTR,{x:p.x+6,y:-p.z+16,z:-100},0),cab=m.vehicles.create(PETRO,{x:p.x+6,y:-p.z+16+ahead,z:-100},0);
  return {trailer,cab};},{PETRO,PETROTR,ahead});
 for(const h of [made.trailer,made.cab])await page.waitForFunction((h:number)=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),h,{timeout:60000});
 return made;
}
const link=(page:Page,made:{trailer:number;cab:number})=>page.evaluate(({trailer,cab})=>{
 const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,t=m.vehicles.entity(trailer),c=m.vehicles.entity(cab);
 const hitch=t.towHitchPos(true,c),bar=c.towBarPos(true,t),q=t.car.body.rotation(),p=t.car.body.translation(),cp=c.car.body.translation();
 return {attached:w.trailerIsAttachedToCab(trailer,cab),any:w.trailerIsAttachedToCab(trailer,-1),gap:Math.hypot(hitch.x-bar.x,hitch.y-bar.y,hitch.z-bar.z),
  up:1-2*(q.x*q.x+q.z*q.z),legs:t.trailerLegs?.extension,trailer:{x:p.x,y:-p.z},cab:{x:cp.x,y:-cp.z}};},made);

test('ATTACH_TRAILER_TO_CAB puts the tanker on the rig\'s bar, it follows the rig, and DETACH lets it go',async({page})=>{
 test.setTimeout(240000);const errors=await start(page);
 const made=await make(page,30);
 expect((await link(page,made)).attached).toBe(false);
 await page.evaluate(({trailer,cab})=>(window as any).__game.missionForProfiling().runtime.world.attachTrailerToCab(trailer,cab),made);
 const placed=await link(page,made);
 expect(placed.attached).toBe(true);expect(placed.any).toBe(true);
 // Its legs are up at once, and it stands with its hitch on the bar.
 expect(placed.legs).toBe(0);
 await page.waitForTimeout(2000);
 const settled=await link(page,made);
 expect(settled.attached).toBe(true);expect(settled.gap).toBeLessThan(.3);expect(settled.up).toBeGreaterThan(Math.cos(5*Math.PI/180));
 // The legs up, drawn folded at the height they were modelled at.
 expect(await page.evaluate(t=>{const e=(window as any).__game.missionForProfiling().vehicles.entity(t);return e.trailerLegDrawnHeight-e.modelFramePoint('misc_a').z;},made.trailer)).toBeCloseTo(0,4);
 // CJ drives the rig north: the tanker comes along, on the bar.
 await page.evaluate(cab=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,cab),made.cab);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().nativeCar?.occupied),{timeout:15000}).toBe(true);
 await page.keyboard.down('KeyW');await page.waitForTimeout(4000);
 const driving=await link(page,made);await page.keyboard.up('KeyW');
 expect(driving.cab.y-settled.cab.y).toBeGreaterThan(10);
 expect(driving.trailer.y-settled.trailer.y).toBeGreaterThan(10);
 expect(driving.attached).toBe(true);expect(driving.gap).toBeLessThan(.7);
 // DETACH_TRAILER_FROM_CAB (the cab is not asked).
 await page.evaluate(({trailer})=>(window as any).__game.missionForProfiling().runtime.world.detachTrailerFromCab(trailer,-1),made);
 const free=await link(page,made);
 expect(free.attached).toBe(false);expect(free.any).toBe(false);
 expect(errors).toEqual([]);
});

test('a coupled tanker uses the cab’s range but keeps its own collision area',async({page})=>{
 test.setTimeout(90000);
 const errors=await start(page),rig=await make(page,30);
 await page.evaluate(({trailer,cab})=>(window as any).__game.missionForProfiling().runtime.world.attachTrailerToCab(trailer,cab),rig);
 const bodies=()=>page.evaluate(({trailer,cab})=>{
  const m=(window as any).__game.missionForProfiling();
  return [cab,trailer].map(h=>m.vehicles.entity(h).car.body.isEnabled());
 },rig);
 const setArea=(area:number)=>page.evaluate(({h,area})=>(window as any).__game.missionForProfiling().runtime.world.setVehicleAreaVisible(h,area),{h:rig.trailer,area});
 await expect.poll(bodies).toEqual([true,true]);
 await setArea(5);
 await expect.poll(bodies).toEqual([true,false]);
 await setArea(13);
 await expect.poll(bodies).toEqual([true,true]);
 expect((await link(page,rig)).attached).toBe(true);
 expect(errors).toEqual([]);
});

test('a rig backed under a parked tanker takes it on its bar by itself',async({page})=>{
 test.setTimeout(240000);const errors=await start(page);
 // The hitch is 6.8 ahead of the tanker's origin and the PETRO's bar 3.5 behind its own: 4 units clear.
 const made=await make(page,6.8+3.5+4);
 await page.waitForTimeout(1500);
 const parked=await link(page,made);
 expect(parked.attached).toBe(false);expect(parked.legs).toBe(1);expect(parked.gap).toBeGreaterThan(3);
 await page.evaluate(cab=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,cab),made.cab);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.state().nativeCar?.occupied),{timeout:15000}).toBe(true);
 // Back up (the brake, then reverse) until it hitches.
 await page.keyboard.down('KeyS');
 await expect.poll(async()=>(await link(page,made)).attached,{timeout:15000}).toBe(true);
 await page.keyboard.up('KeyS');
 // Hitched: its legs come up, and driving off it follows.
 await page.waitForTimeout(1000);
 const hitched=await link(page,made);
 expect(hitched.legs).toBeLessThan(1);
 await page.keyboard.down('KeyW');await page.waitForTimeout(3000);await page.keyboard.up('KeyW');
 const away=await link(page,made);
 expect(away.attached).toBe(true);expect(away.trailer.y-hitched.trailer.y).toBeGreaterThan(5);
 expect(errors).toEqual([]);
});

test('an immediate driver task flush frees the seat before the following SET_CHAR_COORDINATES',async({page})=>{
 test.setTimeout(120000);
 const errors=await start(page),made=await make(page,30);
 const seats=await page.evaluate(({cab})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.warpPedIntoCar(1,cab);
  w.clearPedTasks(1);
  const initial=w.pedVehicle(1),p=w.vehiclePosition(cab);
  w.clearPedTasksImmediately(1);
  const freed=w.pedVehicle(1)===undefined;
  w.setPedCoordinates(1,p.x+25,p.y,p.z);
  const after=w.vehiclePosition(cab);
  return {initial,freed,dx:after.x-p.x,engine:m.vehicles.entity(cab).engineRunning};
 },made);
 console.log('Seat after flush',seats);
 expect(seats).toEqual({initial:made.cab,freed:true,dx:0,engine:true});
 expect(errors).toEqual([]);
});

test('a distant scripted cab pulls its trailer around the bend and rejoins road physics as a pair',async({page})=>{
 test.setTimeout(145000);
 const errors=await start(page);
 // Match the unlocked city in Highjack. Crossing into San Fierro early starts a pursuit.
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,-1670,544,38.5);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold&&Math.abs(g.sim.player.position.x+1670)<3;
 });
 // Highjack's 0606 keeps the road to the goal loaded after CJ moves away.
 // Without area 25 the first route refill sends the cab back to node 384.
 // Start from rest here to keep exercising the cab's own acceleration.
 await runRoadScript(page,highjackRequest);
 await page.waitForFunction(()=>[17,25,33].every(id=>(window as any).__game.scriptCars().pathAreas()?.has(id)));
 const pair=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  const cab=m.vehicles.create(514,{x:-1687.8,y:537.7,z:36.8},137);
  const trailer=m.vehicles.create(584,{x:-1679.5,y:545.9,z:36.9},137);
  const driver=m.peds.createInCar(7,'MALE01',cab,'driver');
  return {cab,trailer,driver};
 });
 await page.waitForFunction(({cab,trailer,driver})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.runtime.world.vehicleDriver(cab)===driver&&[cab,trailer].every(h=>{
   const v=m.vehicles.entity(h);
   return v?.car.body.isEnabled()&&!v.waitingForCollision&&!v.settleSpawnGround;
  });
 },pair);
 await page.evaluate(({cab,trailer,driver})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.attachTrailerToCab(trailer,cab);
  w.givePedScriptedTask(driver,{kind:'carDriveToCoord',vehicle:cab,x:-1914.6,y:-1187.7,z:30,speed:15,driveStyle:0,model:0,drivingStyle:3},0x05d1);
  w.setPedCoordinates(1,-705,922,11.4);
 },pair);
 const sample=()=>page.evaluate(({cab,trailer})=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(cab),t=m.vehicles.entity(trailer);
  const p=c.car.body.translation(),q=t.car.body.translation(),h=t.towHitchPos(true,c),b=c.towBarPos(true,t);
  return {p,q,road:c.scriptGhostRoad,waiting:c.waitingForCollision,engine:c.engineRunning,driver:m.runtime.world.vehicleDriver(cab),attached:t.towingVehicle===c&&c.towedVehicle===t,
   gap:Math.hypot(h.x-b.x,h.y-b.y,h.z-b.z),active:[c,t].every(o=>o.car.body.isEnabled()),
   ground:[c,t].map(o=>o.wheelGround?.filter(Boolean).length)};
 },pair);
 const first=await sample();
 let remote=first,furthest=first.p.z,backtrack=0;
 await expect.poll(async()=>{
  remote=await sample();
  furthest=Math.max(furthest,remote.p.z);
  backtrack=Math.max(backtrack,furthest-remote.p.z);
  return {onRoad:remote.road!==undefined,advanced:remote.p.z-first.p.z>75,state:remote};
 },{timeout:35000}).toMatchObject({onRoad:true,advanced:true});
 console.log('Remote tow',JSON.stringify({first,remote,backtrack}));
 expect(backtrack).toBeLessThan(1);
 // The upper carriageway is at 37.7 m. A route below it also passes the XY check.
 expect(remote.road).toBeGreaterThan(35);
 expect(remote.attached).toBe(true);
 expect(remote.gap).toBeLessThan(.7);
 expect(remote.q.z-first.q.z).toBeGreaterThan(60);
 await page.evaluate(p=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,p.x+6,-p.z,p.y),remote.p);
 await expect.poll(async()=>{
  const s=await sample();
  return s.active&&s.ground.every((n:number)=>n>0);
 },{timeout:25000}).toBe(true);
 const near=await sample();
 console.log('Local tow',JSON.stringify(near));
 expect(near.attached).toBe(true);
 expect(near.gap).toBeLessThan(.7);
 await runRoadScript(page,highjackReleases[0]);
 expect(errors).toEqual([]);
});

test('changing cabs or deleting either vehicle releases the old tow references and collision filter',async({page})=>{
 test.setTimeout(120000);
 const errors=await start(page),first=await make(page,24),second=await make(page,48);
 const states=await page.evaluate(({first:a,second:b})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const cab=m.vehicles.entity(a.cab),trailer=m.vehicles.entity(a.trailer);
  const next=m.vehicles.entity(b.cab),other=m.vehicles.entity(b.trailer);
  const count=()=>g.sim.towBodyPairs.size,baseline=count();
  w.attachTrailerToCab(a.trailer,a.cab);
  w.attachTrailerToCab(a.trailer,b.cab);
  const switched={pairs:count()-baseline,old:!!cab.towedVehicle,new:next.towedVehicle===trailer};
  w.attachTrailerToCab(b.trailer,b.cab);
  const replaced={pairs:count()-baseline,old:!!trailer.towingVehicle,new:other.towingVehicle===next};
  w.deleteVehicle(b.cab);
  const cabGone={pairs:count()-baseline,attached:!!other.towingVehicle};
  w.attachTrailerToCab(a.trailer,a.cab);
  w.deleteVehicle(a.trailer);
  const trailerGone={pairs:count()-baseline,attached:!!cab.towedVehicle};
  return {switched,replaced,cabGone,trailerGone};
 },{first,second});
 console.log('Tow references',JSON.stringify(states));
 expect(states).toEqual({
  switched:{pairs:1,old:false,new:true},replaced:{pairs:1,old:false,new:true},
  cabGone:{pairs:0,attached:false},trailerGone:{pairs:0,attached:false},
 });
 expect(errors).toEqual([]);
});

test('CAT3 can freeze its cab at delivery with a live trailer, then release the pair',async({page})=>{
 test.setTimeout(120000);
 const errors=await start(page),made=await make(page,30);
 await page.evaluate(({trailer,cab})=>(window as any).__game.missionForProfiling().runtime.world.attachTrailerToCab(trailer,cab),made);
 await expect.poll(async()=>(await link(page,made)).gap).toBeLessThan(.15);
 const startTime=await page.evaluate(({cab,trailer})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  m.runtime.world.freezeVehiclePosition(cab,true);
  // A small gap exercises the trailer pull as the other end of the link is held still.
  const body=m.vehicles.entity(trailer).body,p=body.translation();
  body.setTranslation({x:p.x,y:p.y,z:p.z+.35},true);
  return g.gameTimeMs();
 },made);
 const held=await link(page,made);
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+1200,startTime,{timeout:10000});
 const settled=await link(page,made);
 expect(settled.attached).toBe(true);expect(settled.gap).toBeLessThan(.15);
 expect(settled.cab).toEqual(held.cab);
 const modes=await page.evaluate(({cab,trailer})=>{
  const m=(window as any).__game.missionForProfiling(),c=m.vehicles.entity(cab).body,t=m.vehicles.entity(trailer).body;
  const frozen=c.isKinematic()&&t.isDynamic();
  m.runtime.world.freezeVehiclePosition(cab,false);
  m.runtime.world.setVehicleForwardSpeed(cab,5);
  return {frozen,released:c.isDynamic()};
 },made);
 expect(modes).toEqual({frozen:true,released:true});
 await expect.poll(async()=>(await link(page,made)).trailer.y,{timeout:5000}).toBeGreaterThan(settled.trailer.y+.3);
 expect((await link(page,made)).attached).toBe(true);
 expect(errors).toEqual([]);
});

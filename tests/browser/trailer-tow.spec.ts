import {test,expect,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';
import {highjackRequest,highjackReleases,runRoadScript} from './highjackRoads';
/** A trailer's tow link (CVehicle::UpdateTrailerLink and UpdateTractorLink, iOS 0x100481eb4 and 0x100482240): CAT3,
 * TORENO2 and the trucking jobs put a tanker or a box trailer behind a rig with ATTACH_TRAILER_TO_CAB or have CJ back
 * under it (CTrailer::ScanForTowLink), then ask IS_TRAILER_ATTACHED_TO_CAB. The browser had no link: the commands were
 * skipped and the missions gave up. */
const PETRO=514,PETROTR=584;
async function start(page:Page,touch=false,at=[1600,-2593,13.6]){
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(touch?'/?touch=1':'/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await endStoryMission(page);
 // Most tests use the flat ground by Los Santos airport.
 await page.evaluate(([x,y,z])=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),at);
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

// Observe the cab's actual audio entity after Service consumes each event.
// A new page owns the class for each test, including when it fails.
async function recordTowAudio(page:Page){
 await page.waitForFunction(()=>{
  const banks=(window as any).__game.state().audio.native?.banks?.slots;
  return [[2,39],[3,27],[5,143],[19,138]].every(([slot,id])=>banks?.some(([s,b]:number[])=>slot===s&&id===b));
 },undefined,{timeout:60000});
 await page.evaluate(async()=>{
  const module='/src/audio/native/NativeVehicleAudio.ts';
  const proto=(await import(/* @vite-ignore */ module)).NativeVehicleAudio.prototype;
  const service=proto.service,events:any[]=[];
  (window as any).__towEvents=events;
  proto.service=function(input:any){
   service.call(this,input);
   if(!input.towSound)return;
   const voice=this.manager.sounds.find((s:any)=>s.inUse&&s.entity===this&&(s.event===113||s.event===114));
   events.push({cab:this.modelId,towing:input.towing,event:voice?.event,slot:voice?.slot,sample:voice?.sound,
    speed:voice?.speed,volume:voice?.volume,registered:!!voice?.physical});
  };
 });
 return ()=>page.evaluate(()=>(window as any).__towEvents);
}

test('the tractor plays one hitch sound and one release sound with the loaded banks',async({page})=>{
 test.setTimeout(195000);
 const errors=await start(page),events=await recordTowAudio(page);
 const made=await make(page,16);
 await page.evaluate(({trailer,cab})=>(window as any).__game.missionForProfiling().runtime.world.attachTrailerToCab(trailer,cab),made);
 await expect.poll(events).toHaveLength(1);
 expect(await events()).toMatchObject([{cab:514,towing:true,event:113,slot:5,sample:70,speed:.56,registered:true}]);
 await expect.poll(async()=>(await link(page,made)).gap).toBeLessThan(.2);
 await page.waitForTimeout(2200);
 await page.evaluate(({trailer,cab})=>(window as any).__game.missionForProfiling().runtime.world.detachTrailerFromCab(trailer,cab),made);
 await expect.poll(events).toHaveLength(2);
 const log=await events();
 console.log('Tanker audio',JSON.stringify(log));
 expect(log[1]).toMatchObject({cab:514,towing:false,event:114,slot:5,sample:70,speed:.5,registered:true});
 expect(errors).toEqual([]);
});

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

test('a stationary detached tanker deploys its supports and accepts the cab again',async({page})=>{
 test.setTimeout(120000);
 const errors=await start(page);
 const made=await make(page,30);
 await page.evaluate(({trailer,cab})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.attachTrailerToCab(trailer,cab);
  w.warpPedIntoCar(1,cab);
 },made);
 await expect.poll(()=>link(page,made)).toMatchObject({attached:true,legs:0});
 await page.evaluate(({trailer,cab})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.vehiclePosition(cab);
  w.detachTrailerFromCab(trailer,cab);
  w.setCarCoordinatesNoOffset(cab,p.x,p.y+8,p.z);
 },made);
 const before=await link(page,made);
 expect(before.attached).toBe(false);
 expect(before.gap).toBeGreaterThan(6);
 // PC Trailer.cpp resets the parked counter every frame until full
 // extension. An early sleep used to leave the nose on the road.
 await expect.poll(async()=>(await link(page,made)).legs,{timeout:36000}).toBe(1);
 const ready=await link(page,made);
 expect(ready.attached).toBe(false);
 expect(ready.up).toBeGreaterThan(Math.cos(5*Math.PI/180));
 await page.keyboard.down('KeyS');
 try{
  await expect.poll(async()=>(await link(page,made)).attached,{timeout:7000,intervals:[50,100]}).toBe(true);
 }finally{await page.keyboard.up('KeyS');}
 await expect.poll(async()=>(await link(page,made)).gap).toBeLessThan(.3);
 expect(errors).toEqual([]);
});

test('a broken hitch on the slope above Flint does not launch either overlapping vehicle',async({page})=>{
 test.setTimeout(120000);
 const x=-122.52,y=-981.56,z=26.55;
 const errors=await start(page,false,[x+6,y,z+1]);
 const made=await page.evaluate(({x,y,z})=>{
  const m=(window as any).__game.missionForProfiling();
  return {cab:m.vehicles.create(514,{x,y,z},0),trailer:m.vehicles.create(584,{x,y:y+11,z:z+.5},0)};
 },{x,y,z});
 await page.waitForFunction(({cab,trailer})=>{
  const v=(window as any).__game.missionForProfiling().vehicles;
  return !!v.entity(cab)&&!!v.entity(trailer);
 },made);
 const result=await page.evaluate(async({cab,trailer,x,y,z})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  w.setVehicleHeading(cab,175.7);
  w.setCarCoordinatesNoOffset(cab,x,y,z);
  w.attachTrailerToCab(trailer,cab);
  w.warpPedIntoCar(1,cab);
  const c=m.vehicles.entity(cab),t=m.vehicles.entity(trailer);
  const hitch=t.towHitchPos(true,c),bar=c.towBarPos(true,t);
  const gap=Math.hypot(hitch.x-bar.x,hitch.y-bar.y,hitch.z-bar.z);
  const start=g.gameTimeMs();
  let speed=0,rise=0;
  do{
   await new Promise(requestAnimationFrame);
   for(const car of [c,t]){
    const v=car.body.linvel();
    speed=Math.max(speed,Math.hypot(v.x,v.y,v.z));
    rise=Math.max(rise,car.body.translation().y-z);
   }
  }while(g.gameTimeMs()-start<1500);
  return {gap,speed,rise,attached:w.trailerIsAttachedToCab(trailer,cab)};
 },{...made,x,y,z});
 // The sloping rear axle placement separates the tow points by two
 // metres. The hitch must release before the unlinked hulls separate.
 expect(result.gap).toBeGreaterThan(1);
 expect(result.attached).toBe(false);
 expect(result.speed).toBeLessThan(20);
 expect(result.rise).toBeLessThan(6);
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

for(const [name,tractor,cargo] of [['tow truck',525,400],['farm tractor',531,610]] as const)
test(`the ${name} hoist picks up a load, lifts, tows and releases it with touch and keyboard controls`,async({page})=>{
 test.setTimeout(210000);
 const errors=await start(page,true);
 const pair=await page.evaluate(({tractor,cargo})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.state().player.position;
  return {cab:m.vehicles.create(tractor,{x:p.x+6,y:-p.z+20,z:-100},0),load:m.vehicles.create(cargo,{x:p.x+6,y:-p.z+8,z:-100},0)};
 },{tractor,cargo});
 await page.waitForFunction(({cab,load})=>{
  const m=(window as any).__game.missionForProfiling();
  return [cab,load].every(id=>m.vehicles.entity(id)?.body.isEnabled());
 },pair,{timeout:60000});
 // Stage the front hitch under the hook. Keep the script's ownership
 // through the first lowering, then let go without unlocking the doors.
 await page.evaluate(({cab,load})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,c=m.vehicles.entity(cab),b=m.vehicles.entity(load);
  w.warpPedIntoCar(1,cab);
  const bar=c.towBarPos(false,b),h=b.towHitchPos(true,c),p=w.vehiclePosition(load);
  w.setCarCoordinatesNoOffset(load,p.x+bar.x-h.x,p.y+bar.y-h.y,p.z);
  b.locked=true;
 },pair);
 const read=()=>page.evaluate(({cab,load})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),c=m.vehicles.entity(cab),b=m.vehicles.entity(load);
  const h=b.towHitchPos(true,c),bar=c.towBarPos(false,b);
  const up=c.worldOffset({x:0,y:0,z:1}),p=c.body.translation();
  const hookHeight=up.x*(bar.x-p.x)+up.y*(bar.z-p.y)+up.z*(-bar.y-p.z);
  const wire=c.car.nativeFrameMatrix('misc_b')?.elements;
  return {hoist:c.hoist,hookHeight,angle:c.car.nativeFrameMatrix('misc_a')?.elements[6],wire:wire?.[6],sway:wire?.[9],
   linked:b.towingVehicle===c&&c.towedVehicle===b,status:b.scriptStatus,protected:b.missionCar,locked:b.locked,
   x:h.x,y:h.y,z:h.z,barZ:bar.z,xy:Math.hypot(h.x-bar.x,h.y-bar.y),faults:g.state().subsystemFaults};
 },pair);
 const handle=page.getByRole('button',{name:'Hoist',exact:true});
 await expect(handle).toBeVisible({timeout:20000});
 async function drag(direction:number){
  const box=(await handle.boundingBox({timeout:4000}))!;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x,y+direction*(Math.max(24,box.width)+4),{steps:4});
 }
 await drag(-1);
 await expect.poll(async()=>(await read()).hoist,{timeout:15000}).toBe(20000);
 await page.mouse.up();
 const down=await read();
 console.log('Lowered',JSON.stringify(down));
 expect(down).toMatchObject({linked:false,protected:true,locked:true,status:4});
 expect(down.xy).toBeLessThan(.5);
 expect(down.angle).toBeCloseTo(Math.sin(.4),3);
 if(tractor===525)expect(down.wire).toBeCloseTo(0,3);
 await page.evaluate(id=>{(window as any).__game.missionForProfiling().vehicles.entity(id).missionCar=false;},pair.load);
 await expect.poll(read,{timeout:10000}).toMatchObject({hoist:19900,linked:true,locked:true,status:10});
 // The farm trailer stands higher on its support legs than the lowered
 // hook. Compare the coupled positions, once its weight has settled.
 await expect.poll(async()=>{const s=await read();return Math.abs(s.z-s.barZ);}).toBeLessThan(.05);
 const coupled=await read();
 await drag(1);
 await expect.poll(async()=>(await read()).hoist,{timeout:15000}).toBe(10000);
 await page.mouse.up();
 const raised=await read();
 console.log('Raised',JSON.stringify(raised));
 expect(raised.angle).toBeCloseTo(Math.sin(.2),3);
 // The farm trailer's legs retract while the arm rises. Measure the
 // travel along the tractor's own up axis independently of its suspension.
 expect(raised.hookHeight-coupled.hookHeight).toBeCloseTo(.2475,4);
 if(tractor===525)expect(raised.z-down.z).toBeGreaterThan(.12);
 expect(Math.abs(raised.barZ-raised.z)).toBeLessThan(.1);
 expect(raised.linked).toBe(true);
 await page.keyboard.down('KeyW');
 try{
  await expect.poll(async()=>(await read()).y-raised.y,{timeout:18000}).toBeGreaterThan(5);
  const rolling=await read();
  console.log('Rolling',JSON.stringify(rolling));
  expect(rolling.linked).toBe(true);
  expect(rolling.xy).toBeLessThan(.7);
  // Keyboard acceleration hides the touch panel. Use the same axis on
  // the keypad to lower the hook as the truck pulls clear.
  await page.keyboard.down('Numpad8');
  await expect.poll(read,{timeout:12000}).toMatchObject({hoist:20000,linked:false,status:4,faults:[]});
  if(tractor===525){
   // The free cable counter-rotates with the arm, then swings on its
   // up axis under acceleration. The loaded wire followed the hitch.
   expect(Math.abs(rolling.sway)).toBeLessThan(.08);
   await expect.poll(async()=>Math.abs((await read()).sway),{intervals:[100]}).toBeGreaterThan(.005);
   console.log('Free cable',JSON.stringify(await read()));
  }
 }finally{
  await page.keyboard.up('Numpad8');await page.keyboard.up('KeyW');
 }
 expect(errors).toEqual([]);
});

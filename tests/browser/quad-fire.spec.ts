import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('CAT1 passenger targets the exposed quad driver with the mission hate response',async({page},info)=>{
 test.setTimeout(130000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 const made=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,p=w.pedPosition(1);
  // The quad's rear collision sphere shields the lower spine on a level
  // broadside shot. A higher firing position exposes the driver's torso.
  const own=m.vehicles.create(471,{x:p.x+2,y:p.y,z:p.z+4.5},0),other=m.vehicles.create(471,{x:p.x+6,y:p.y,z:p.z+2},0);
  await Promise.all([m.vehicles.whenSettled(own),m.vehicles.whenSettled(other)]);
  for(const v of [own,other])w.freezeVehiclePosition(v,true);
  const passenger=m.peds.createInCar(23,294,own,0),target=m.peds.createInCar(24,162,other,'driver');
  return {passenger,target,other,own};
 });
 await page.waitForFunction(({passenger,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.weapons().seatedPeds(true).some((t:any)=>t.rider===m.peds.entity(target)&&t.hitSpheres?.()?.length===12);
 },made,{timeout:15000});
 const visuals=await page.evaluate(({other})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const cam=r.game.camera,p=w.vehiclePosition(other),v=m.vehicles.entity(other);
  cam.setCamPositionForFixedMode({x:p.x-2,y:p.y-5,z:p.z+1.5},{x:0,y:0,z:0});
  cam.takeControlNoEntity({x:p.x,y:p.y,z:p.z+.5},2,1);
  const wheels:string[]=[];
  v.root.traverse((node:any)=>{
   if(node.isMesh&&node.visible&&node.parent.name.startsWith('wheel_'))wheels.push(node.parent.name);
  });
  const paint=()=>v.visual.materialBindings.filter((b:any)=>b.source.color.slice(0,3).join(',')==='60,255,0')
   .map((b:any)=>b.material.color.toArray().map((x:number)=>Math.round(x*255)));
  const initial=paint(),expected=v.assets.colors[0];
  w.changeVehicleColour(other,3,1);
  return {wheels:wheels.sort(),initial,expected,colours:w.vehicleColours(other),updated:paint(),primary:v.assets.colors[0]};
 },made);
 expect(visuals.wheels).toEqual(['wheel_lb_dummy','wheel_lf_dummy','wheel_rb_dummy','wheel_rf_dummy']);
 expect(visuals.initial.length).toBeGreaterThan(0);
 expect(visuals.initial.every((rgb:number[])=>rgb.join()===visuals.expected.join())).toBe(true);
 expect(visuals.colours).toMatchObject({primary:3,secondary:1});
 expect(visuals.primary).not.toEqual(visuals.expected);
 expect(visuals.updated.every((rgb:number[])=>rgb.join()===visuals.primary.join())).toBe(true);
 await page.evaluate(({target,passenger})=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,w=r.world;
  w.setPedHealth(target,200);w.setPedSuffersCriticalHits(target,false);
  w.givePedWeapon(passenger,28,99999);
  w.setPedRelationship(passenger,4,24);
  // Use perfect accuracy to isolate the target point from the spread of a round.
  w.setPedAccuracy(passenger,100);w.setPedShootRate(passenger,100);
  const dm=r.game.decisionMakers.load(2,false,false);
  w.clearPedDecisionMakerEventResponse(dm,36);
  w.addPedDecisionMakerEventResponse(dm,36,1022,{respect:0,hate:100,like:0,dislike:0},true,false);
  w.setPedDecisionMaker(passenger,dm);
  w.givePedScriptedTask(passenger,{kind:'togglePedThreatScanner',onFoot:true,inCar:false,duringScriptTask:false},0x688);
 },made);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.driveBy?.shots>=1,made.passenger,{timeout:15000});
 const end=await page.evaluate(({passenger,target,other})=>{
  const m=(window as any).__game.missionForProfiling(),d=m.peds.entity(passenger)?.driveBy;
  return {hp:m.peds.healthOf(target),vehicle:m.runtime.world.vehicleHealth(other),target:d?.target,
   failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped};
 },made);
 expect(end).toMatchObject({target:{kind:'ped',handle:made.target},vehicle:1000,failed:[],skipped:[]});
 expect(end.hp).toBeLessThan(200);
 expect(errors).toEqual([]);
 await page.screenshot({path:info.outputPath('rider.png')});
});

test('the native all-wheels check follows quad and motorcycle contacts',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 for(const model of [471,461]){
  const h=await page.evaluate(async model=>{
   const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
   const h=m.vehicles.create(model,{x:p.x+3,y:p.y+1,z:p.z+6},0);
   await m.vehicles.whenSettled(h);return h;
  },model);
  const contact=()=>page.evaluate(h=>{
   const m=(window as any).__game.missionForProfiling();
   return [m.vehicles.entity(h).wheelContactPoints,m.runtime.world.vehicleIsOnAllWheels(h)];
  },h);
  expect(await contact()).toEqual([0,false]);
  await expect.poll(contact,{timeout:15000}).toEqual([4,true]);
  await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(h),h);
 }
});

test('a tractor driver exposes the body independently of auto-targeting',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const ped=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=m.runtime.world.pedPosition(1);
  const h=m.vehicles.create(531,{x:p.x+6,y:p.y+2,z:p.z+2},0);
  await m.vehicles.whenSettled(h);
  m.runtime.world.freezeVehiclePosition(h,true);
  return m.peds.createInCar(4,'MALE01',h,'driver');
 });
 await expect.poll(()=>page.evaluate(ped=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.peds.entity(ped),w=g.weapons();
  const target=w.seatedPeds(true).find((s:any)=>s.rider===r&&!!r);
  const spheres=target?.hitSpheres?.(),torso=spheres?.find((s:any)=>s.piece===3);
  if(!torso)return;
  const from={...torso.center,x:torso.center.x+4},dir={x:-1,y:0,z:0};
  const hit=()=>w.bikerHit(from,dir,6)?.target.rider===r;
  const exposed=hit();
  m.runtime.world.setPedCanBeShotInVehicle(ped,false);
  const protectedSeat=!hit();
  m.runtime.world.setPedCanBeShotInVehicle(ped,true);
  return {exposed,protectedSeat,bike:!!target.bike,regions:spheres.length};
 },ped),{timeout:15000}).toEqual({exposed:true,protectedSeat:true,bike:false,regions:12});
});

test('a quad with one unsupported corner has three contacts even when both axles touch',async({page})=>{
 await page.goto('/models.html');
 const results=await page.evaluate(async()=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldBike},{WorldBike},{Simulation},{nativeVehicleSuspension},{THREE,RAPIER}]=await Promise.all([
   '/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts','/src/assets/fixedWorldBike.ts',
   '/src/simulation/WorldBike.ts','/src/simulation/Simulation.ts','/src/simulation/nativeVehicleSuspension.ts',
   '/tests/fixtures/native-render-dependencies.ts',
  ].map(p=>import(p)));
  await RAPIER.init();
  const catalog=await openStaticWorldVehicles(await openStaticWorld(new URL('/play/world/',location.href).href));
  const assets=await loadFixedWorldBike(catalog,{modelId:471,primaryColor:-1,secondaryColor:-1});
  const lines=nativeVehicleSuspension(assets.vehicle,assets.handling,assets.model);
  const sim=new Simulation();
  for(const {end} of [lines.frontLeft,lines.frontRight,lines.rearLeft]){
   sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.1,.1,.1).setTranslation(end.x,10+end.z-.05,-end.y));
  }
  sim.world.step();
  const quad=new WorldBike(sim,new THREE.Scene(),assets,{x:0,y:10,z:0},0);
  try{
   const points=quad.wheelContactPoints,ratios=quad.wheelSuspensionRatios;
   quad.finishEnter();quad.beforeStep(1/60,{throttle:1,steer:0,brake:false});
   return {points,ratios,contacts:quad.quadWheels.counts,driven:quad.audio.driveOnGround};
  }
  finally{quad.dispose();sim.dispose();}
 });
 expect(results.points).toBe(3);
 expect(results.contacts).toEqual([4,4,4,0]);expect(results.driven).toBe(3);
 expect(results.ratios.map((r:number)=>r<1)).toEqual([true,true,true,false]);
});

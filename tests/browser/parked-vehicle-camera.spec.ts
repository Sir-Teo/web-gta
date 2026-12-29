import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('parking follows actual vehicle speed on the frame a script puts CJ in a moving vehicle',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,f=g.fleet(),sim=f.sim;
  const records=f.records,requests:{model:number;requested:string[];vz:number;seated:boolean}[]=[];
  // The script's warp points away from the direction of travel. On
  // foot with an RC, CJ remains stationary while the focus moves.
  for(const model of [520,521,473,400,420,501]){
   const id=m.vehicles.create(model,{x:2460+requests.length*15,y:-1680,z:35},0);
   const ride=await m.vehicles.whenSettled(id);
   if(!ride)throw Error('No vehicle '+model);
   if(model===501){
    w.takeRemoteControlOfCar(0,id);
    while(!f.remoteVehicle)await new Promise(requestAnimationFrame);
   }
   else if(model===420)w.warpPedIntoCarAsPassenger(1,id,0);
   else w.warpPedIntoCar(1,id);
   w.setVehicleForwardSpeed(id,20);
   const vel=(ride.body??ride.car.body).linvel(),p=sim.worldFocus;
   // CCamera::Process scales the 160 m outer radius, leaving the
   // 20 m approach band unchanged. Sample on each side of its edges.
   const distance=160*.875*70/g.render().drawFov-10;
   const scale=distance/Math.hypot(vel.x,vel.z);
   const spot=(id:string,direction:number)=>({id,source:'script',sourceIndex:0,position:[p.x+direction*scale*vel.x,-p.z-direction*scale*vel.z,p.y],angle:0,modelId:521,
    primaryColor:-1,secondaryColor:-1,flags:2,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:10000,timing:{nextGenTime:0,waitUntilFarFromPlayer:false}});
   f.setGenerators([spot('ahead',1),spot('behind',-1),spot('near',1-12/distance),spot('far',1+12/distance)]);
   const counter=f.closeCounter;
   f.closeCounter=0;
   f.processGenerators(g.gameTimeMs());
   const requested=['ahead','behind','near','far'].filter(id=>f.pendingGenerators.has(id));
   requests.push({model,requested,vz:vel.z,seated:!!sim.playerVehicleBody?.()});
   f.closeCounter=counter;f.setGenerators(records);
   while(f.busy)await new Promise(r=>setTimeout(r,5));
   if(model!==501)w.warpPedFromCarToCoord(1,2500,-1650,13);
  }
  return {requests,faults:g.state().subsystemFaults};
 });
 expect(result.faults).toEqual([]);
 for(const r of result.requests){
  expect(r.seated).toBe(r.model!==501);
  expect(r.vz).toBeCloseTo(-20);
  expect(r.requested).toEqual(r.model===501?['ahead','behind']:['ahead']);
 }
});

test('camera zoom controls model requests while parked cars retire by planar range',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{Simulation},{loadWorldRoadMaterials},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/Simulation.ts','/src/assets/worldRoadMaterials.ts','/tests/fixtures/native-render-dependencies.ts'
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(300,.5,300).setTranslation(2200,23.5,1200));
  sim.respawn={x:2200,y:24.05,z:1200};sim.resetPlayer();sim.world.step();
  const fleet=new WorldFleet(sim,new THREE.Scene(),await loadWorldRoadMaterials(base),undefined,base);
  let now=0,multiplier=1.5,frontZ=0;
  fleet.generationMultiplier=()=>multiplier;
  fleet.cameraFrontZ=()=>frontZ;
  fleet.canChangePopulation=()=>true;
  const id='alley';
  fleet.setGenerators([{id,source:'alley.ipl',sourceIndex:0,position:[1970,-1200,24],angle:0,modelId:549,
   primaryColor:-1,secondaryColor:-1,flags:0,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0}]);
  const tick=async(pullBack=false)=>{
   fleet.update(now+=134);
   const requested=fleet.pendingGenerators.has(id);
   if(pullBack)multiplier=.875;
   while(fleet.busy)await new Promise(r=>setTimeout(r,1));
   return {requested,present:!!fleet.carById(id)};
  };
  try{
   await fleet.catalogReady;
   fleet.closeCounter=0;
   // The 230 m origin is in the zoomed 220–240 m band.
   const cancelled=await tick(true);
   multiplier=1.5;
   const zoomed=await tick();
   sim.player.position.y+=90;
   sim.player.position.x=1970+254;
   const high=await tick();
   sim.player.position.x=1970+256;
   const far=await tick();
   sim.player.position={x:2200,y:24.05,z:1200};
   await tick();
   sim.player.position.x=1970+69;
   frontZ=-1;
   const down=await tick();
   sim.player.position.x+=2;
   const past=await tick();
   return {cancelled,zoomed,high,far,down,past};
  }finally{fleet.dispose();sim.dispose();}
 });
 expect(result.cancelled).toEqual({requested:true,present:false});
 expect(result.zoomed).toEqual({requested:true,present:true});
 expect([result.high,result.far,result.down,result.past].map(s=>s.present)).toEqual([true,false,true,false]);
});

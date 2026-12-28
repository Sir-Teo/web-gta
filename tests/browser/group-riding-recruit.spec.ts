import {expect,test} from '@playwright/test';

const scenarios={
 disband:'a recruit keeps his group place until dismissed while getting out of a parked car',
 mission:'a seated recruit makes room for a mission member without leaving the car early',
 limit:'the script limit removes a seated member before a later recruit on foot',
 streetFirst:'the script limit releases an earlier recruit on foot and keeps a later passenger',
 stay:'Stay while a passenger waits to get out holds him at his exit door',
 resume:'Follow before a passenger gets out cancels the earlier Stay order',
};
for(const scenario of Object.keys(scenarios) as (keyof typeof scenarios)[])test(scenarios[scenario],async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/models.html');
 const state=await page.evaluate(async scenario=>{
  const [{openStaticWorld},{openStaticWorldVehicles},{loadFixedWorldCar},{loadWorldRoadMaterials},
   {WorldCar},{Simulation},{CarEntry},{VehicleAnimationLibrary},{WorldPedestrians},{WantedSystem},{THREE,RAPIER}]=
   await Promise.all(['/src/assets/staticWorldArchive.ts','/src/assets/staticWorldVehicles.ts',
    '/src/assets/fixedWorldCar.ts','/src/assets/worldRoadMaterials.ts','/src/simulation/WorldCar.ts',
    '/src/simulation/Simulation.ts','/src/simulation/CarEntry.ts','/src/assets/vehicleAnimations.ts',
    '/src/simulation/WorldPedestrians.ts','/src/simulation/WantedSystem.ts',
    '/tests/fixtures/native-render-dependencies.ts'].map(path=>import(path)));
  await RAPIER.init();
  const base=new URL('/play/world/',location.href).href,scene=new THREE.Scene(),sim=new Simulation();
  sim.world.createCollider(RAPIER.ColliderDesc.cuboid(100,.5,100).setTranslation(2490,12,1680));
  sim.respawn={x:2492,y:12.55,z:1680};sim.resetPlayer();sim.world.step();sim.player.grounded=true;
  const catalog=await openStaticWorldVehicles(await openStaticWorld(base));
  const car=new WorldCar(sim,scene,await loadFixedWorldCar(catalog,{modelId:492,primaryColor:53,secondaryColor:0}),
   {x:2490,y:13.6,z:1680},await loadWorldRoadMaterials(base));
  const entry=new CarEntry(sim,new VehicleAnimationLibrary(base));
  const crowd=new WorldPedestrians(sim,scene,base,()=>undefined,new WantedSystem());
  entry.crowd=crowd;crowd.playerCarEntry=entry;
  // Respect allows five followers. Use a tighter script limit for these tests.
  crowd.totalRespect=()=>400;crowd.setScriptGangLimit(scenario==='disband'?1:2,0);
  try{
   await Promise.all([crowd.catalogLoad,entry.clips.load(car.animGroup)]);
   const spawn=async(model:string,spot:{x:number;z:number})=>{
    if(!await crowd.spawnPassenger(model,{x:spot.x,y:12.55,z:spot.z},0,false,{health:100,gang:1}))
     throw new Error(crowd.snapshot().error??'Families member did not load');
    const ped=crowd.snapshot().people.find((p:any)=>p.model===model);
    return {handle:ped.handle,range:10};
   };
   // The first two followers head to the front and rear seats in slot order.
   const onStreet={x:2483,z:1680},streetFirst=scenario==='streetFirst';
   const first=await spawn('fam1',streetFirst?onStreet:car.worldPoint(entry.seatDoorPoint(car,0)));
   const second=await spawn('fam2',streetFirst?car.worldPoint(entry.seatDoorPoint(car,1)):onStreet);
   const roster=()=>crowd.groupRoster().map((p:any)=>[p.modelRef,p.slot]).sort();
   const returned=async()=>{
    for(let i=0;i<90;i++)entry.stepPassengers(1/60);
    for(let i=0;i<100&&crowd.snapshot().people.length<2;i++)await new Promise(r=>setTimeout(r,10));
    return crowd.snapshot().people.map((p:any)=>[p.model,p.follow]).sort();
   };
   const joined=crowd.groupControl('forward',first);
   const joinedRoster=roster();
   if(streetFirst)crowd.groupControl('forward',second);
   entry.warpIn(car);entry.stepPassengers(1/60);
   if(streetFirst){
    const before=roster();
    crowd.setScriptGangLimit(1,0);
    const after={roster:roster(),riders:entry.recruitedPassengers().length,street:crowd.streetGroupMembers().length};
    entry.abandon();entry.stepPassengers(1/60);
    const people=await returned();
    return {before,after,people,restored:roster()};
   }
   if(scenario==='mission'){
    // One script member is already protected. A second needs the last
    // room, so only the seated street recruit can be released.
    crowd.makeRoomForMissionPeds(0,1);
    const before=entry.recruitedPassengers().length;
    crowd.makeRoomForMissionPeds(1,1);
    const after={roster:roster(),passengers:entry.snapshot().passengers.length,limit:crowd.scriptGangLimit};
    entry.abandon();entry.stepPassengers(1/60);
    return {joined,joinedRoster,before,after,returned:await returned()};
   }
   const seated={riders:entry.recruitedPassengers().length,street:crowd.streetGroupMembers().length,
    offer:crowd.groupOffer(second)};
   // The driver's on foot. The passenger keeps his seat for at least 250 ms.
   entry.abandon();entry.stepPassengers(1/60);
   if(scenario==='stay'||scenario==='resume'){
    // H and G both arrive before the first possible passenger exit.
    const stay=crowd.groupControl('back');
    entry.stepPassengers(.1);
    const riders=entry.recruitedPassengers().length;
    const resume=scenario==='resume'?crowd.groupControl('forward'):null;
    await returned();
    const member=crowd.streetGroupMembers()[0],exit={...member.actor.player.position};
    const hold=member.holdPosition;
    const heldAtExit=!!hold&&Math.hypot(hold.x-exit.x,hold.y-exit.y,hold.z-exit.z)<.01;
    const canBoard=crowd.followers().some((f:any)=>f.id===member.id);
    // Move CJ away and let the returned member's actual follow task run.
    sim.player.position={...exit,z:exit.z-25};
    const body={...sim.player.position,y:exit.y+.9};
    sim.playerBody.setTranslation(body,true);sim.playerBody.setNextKinematicTranslation(body);
    sim.world.step();
    for(let i=0;i<300;i++){crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();}
    const pos=member.actor.player.position;
    return {stay,resume,riders,heldAtExit,canBoard,crew:roster(),
     fromExit:Math.hypot(pos.x-exit.x,pos.z-exit.z),fromCJ:Math.hypot(pos.x-sim.player.position.x,pos.z-sim.player.position.z)};
   }
   if(scenario==='limit'){
    const next=crowd.groupControl('forward',second);
    // The first member's slot remains reserved while he is getting out.
    // The second gets his own slot before the first movement update.
    const immediate=roster();
    crowd.beforeStep(1/60,[]);sim.world.step();crowd.afterStep();
    const moving=roster();
    crowd.setScriptGangLimit(1,0);
    const after={roster:roster(),riders:entry.recruitedPassengers().length,street:crowd.streetGroupMembers().length};
    return {joined,joinedRoster,next,immediate,moving,after,returned:await returned()};
   }
   const leaving={riders:entry.recruitedPassengers().length,offer:crowd.groupOffer(second),
    commandable:crowd.groupCommandable(),attempt:crowd.groupControl('forward',second)};
   const dismissed=crowd.disbandGroup();
   const free={riders:entry.recruitedPassengers().length,offer:crowd.groupOffer(second),
    commandable:crowd.groupCommandable(),replacement:crowd.groupControl('forward',second)};
   // Returning the original passenger to the street must not restore his membership.
   return {joined,seated,leaving,dismissed,free,returned:await returned()};
  }finally{
   entry.crowd=undefined;crowd.playerCarEntry=undefined;crowd.dispose();car.dispose();sim.dispose();
  }
 },scenario);
 if(scenario==='stay'||scenario==='resume'){
  const stay=scenario==='stay';
  expect(state).toMatchObject({stay:'stay',resume:stay?null:'follow',riders:1,heldAtExit:stay,canBoard:!stay,crew:[['fam1',0]]});
  if(stay)expect(state.fromExit).toBeLessThan(1.5);
  else expect(state.fromCJ).toBeLessThan(12);
 }
 else if(scenario==='streetFirst')expect(state).toEqual({
  before:[['fam1',0],['fam2',1]],after:{roster:[['fam2',1]],riders:1,street:0},
  people:[['fam1',false],['fam2',true]],restored:[['fam2',1]],
 });
 else if(scenario==='mission')expect(state).toEqual({
  joined:'joined',joinedRoster:[['fam1',0]],before:1,after:{roster:[],passengers:1,limit:2},
  returned:[['fam1',false],['fam2',false]],
 });
 else if(scenario==='limit')expect(state).toEqual({
  joined:'joined',joinedRoster:[['fam1',0]],next:'joined',
  immediate:[['fam1',0],['fam2',1]],moving:[['fam1',0],['fam2',1]],
  after:{roster:[['fam2',1]],riders:0,street:1},returned:[['fam1',false],['fam2',true]],
 });
 else expect(state).toEqual({
  joined:'joined',seated:{riders:1,street:0,offer:{recruit:false,crew:1}},
  leaving:{riders:1,offer:{recruit:false,crew:1},commandable:true,attempt:'full'},
  dismissed:true,free:{riders:0,offer:{recruit:true,crew:0},commandable:false,replacement:'joined'},
  returned:[['fam1',false],['fam2',true]],
 });
 expect(errors).toEqual([]);
});

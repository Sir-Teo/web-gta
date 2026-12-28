import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet,stopDrawing} from './freeRoam';

// 634b2c checks an attached fire before either actor starts entry. The
// later check at 64e5a4 is player-only and precedes the pad disable flag.
for(const phase of ['initial','NPC initial','approach','NPC approach','pullout','mount'] as const)
test('05CB with a live NRG-500 fire during '+phase,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await stopDrawing(page);
 const result=await page.evaluate(async phase=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame),weapons=g.weapons();
  const npc=phase.startsWith('NPC'),initial=phase.endsWith('initial');
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id);
  const driver=phase==='pullout'?m.peds.createInCar(4,'MALE01',id,'driver'):undefined;
  const handle=npc?m.peds.create(24,'SMOKE',{x:2497,y:-1680,z:-100}):1;
  if(!npc)g.placePlayer(2497,g.groundAt(2497,1680,25)+.025,1680);
  await mount.clips.load(bike.assets.animGroup);
  const ready=g.gameTimeMs()+8000;
  while(!bike.body.isEnabled()||!mount.ready(bike)||
   (driver&&!m.peds.entity(driver))||!(npc?m.peds.entity(handle)?.actor.player:g.sim.player)?.grounded){
   if(g.gameTimeMs()>ready)throw Error('NRG-500 and entrant did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  const walker=npc?m.peds.entity(handle):undefined;
  const x=()=>npc?walker.actor.player.position.x:g.sim.player.position.x;
  const origin=x(),start=g.gameTimeMs(),status=()=>w.scriptTaskStatus(handle,0x05cb);
  const ignite=()=>{
   if(phase!=='pullout')w.startVehicleFire(id);
   else{
    const at=bike.body.translation();
    weapons.fires.startFireOn({kind:'vehicle',key:bike},{x:at.x,y:-at.z,z:at.y},3000,0,{nowMs:weapons.nowMs,random:Math.random});
   }
  };
  if(initial)ignite();
  w.givePedScriptedTask(handle,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  const accepted=status();
  if(!initial){
   while(phase.endsWith('approach')?x()-origin<.25:mount.phase!==phase||mount.time<.05){
    if(g.gameTimeMs()-start>6000)throw Error('Missing stage '+phase+' at '+x()+', task '+status());
    await frame();
   }
   ignite();
  }
  const atFire=g.gameTimeMs(),before={walk:x()-origin,time:mount.time,phase:mount.phase??null,
   approach:!!g.bikeApproach(),clip:mount.pose()?.clip??null};
  let active=false,lowHealth=false,elbowEnd=0,fall='',distance=0,startedMount=false;
  while(g.gameTimeMs()-atFire<6000){
   await frame();
   active||=!!weapons.fires.fireOn(bike);
   lowHealth||=bike.onFire;
   if(mount.phase==='pullout')elbowEnd=mount.time;
   startedMount||=mount.phase==='mount';
   if(driver&&m.peds.entity(driver)?.down>0)fall=m.peds.entity(driver).fallClip;
   distance=Math.max(distance,x()-origin);
   if(status()===7&&g.gameTimeMs()-atFire>1200)break;
  }
  return {accepted,active,lowHealth,before,elbowEnd,fall,startedMount,distance,status:status(),
   free:!mount.active&&!g.bikeApproach()&&!g.pedestrians().bikeEntryInUse(bike,'driver'),
   foot:w.pedVehicle(handle)==null&&(npc?walker.collider.isEnabled():g.sim.playerCollider.isEnabled()),
   seated:w.pedVehicle(handle)===id&&w.vehicleDriver(id)===handle,
   empty:!bike.hasDriver&&!bike.occupied&&w.vehicleDriver(id)===-1,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },phase);
 console.log('Bike entry fire',phase,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.accepted).not.toBe(7);
 const boards=phase==='mount'||phase==='NPC approach';
 expect(result).toMatchObject({active:true,lowHealth:false,free:true,status:7,foot:!boards,seated:boards,empty:!boards,faults:[]});
 if(phase.endsWith('initial'))expect(result.distance).toBeLessThan(.1);
 if(phase.endsWith('approach'))expect(result.before.walk).toBeLessThan(2);
 if(phase==='approach'){
  expect(result.before.approach).toBe(true);
  expect(result.distance).toBeLessThan(2);
 }
 if(phase==='pullout'){
  expect(result.before.clip).toBe('bike_elbowl');
  expect(result.before.time).toBeLessThan(.3);
  expect(result.elbowEnd).toBeGreaterThan(.8);
  expect(result.fall).toBe('bike_fall_off');
 }
 if(!phase.startsWith('NPC'))expect(result.startedMount).toBe(phase==='mount');
});

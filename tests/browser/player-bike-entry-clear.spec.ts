import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// SimpleCarGetIn (807) can refuse ordinary interruption once it has
// begun. Test ordinary clearing on approach and immediate on jump-on.
for(const immediate of [false,true])test(`05CB releases CJ and the bike on ${immediate?'immediate clear during mount':'ordinary clear on approach'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async immediate=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),cj=g.render().nativeCharacter,collider=g.sim.playerCollider;
  g.placePlayer(2503,g.groundAt(2503,1680,25)+.025,1680);
  const deadline=g.gameTimeMs()+8000;
  while(!bike.body.isEnabled()||!g.sim.player.grounded){
   if(g.gameTimeMs()>deadline)throw Error('Bike and player did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  while(immediate?mount.bike!==bike||mount.phase!=='mount'||mount.time<.1||!cj.inVehiclePose:!g.bikeApproach()){
   if(g.gameTimeMs()>deadline)throw Error('Missing scripted entry phase');
   await frame();
  }
  const before={approaching:!!g.bikeApproach(),clip:cj.snapshot().vehicleClip,collider:collider.isEnabled(),
   active:w.scriptTaskStatus(1,0x05cb)!==7,seated:bike.occupied};
  // An abandoned approach must not survive to set CJ in after CLEAR_CHAR_TASKS.
  const end=g.gameTimeMs()+2500;
  if(immediate)w.clearPedTasksImmediately(1);else w.clearPedTasks(1);
  let boarded=false;
  while(g.gameTimeMs()<end){
   await frame();
   boarded||=bike.occupied||w.pedVehicle(1)===id||w.vehicleDriver(id)===1;
  }
  return {before,boarded,free:!mount.active&&!g.bikeApproach()&&!bike.hasDriver,
   collider:collider.isEnabled(),clip:cj.snapshot().vehicleClip,pose:cj.inVehiclePose,
   status:w.scriptTaskStatus(1,0x05cb),faults:g.state().subsystemFaults};
 },immediate);
 expect(errors).toEqual([]);
 expect(result).toMatchObject({before:{approaching:!immediate,clip:immediate?'bikes_jumponl':null,collider:!immediate,active:true,seated:false},
  boarded:false,free:true,collider:true,clip:null,pose:false,status:7,faults:[]});
});

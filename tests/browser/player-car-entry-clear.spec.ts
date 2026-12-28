import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const immediate of [false,true])
test(`05CB releases CJ and the Greenwood on ${immediate?'immediate clear during GetIn':'ordinary clear on approach'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async immediate=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const cj=g.render().nativeCharacter,collider=g.sim.playerCollider,frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  await entry.clips.load(car.animGroup);
  const deadline=g.gameTimeMs()+8000;
  while(!car.wheelGround.some(Boolean)||!car.canStepOut()){
   if(g.gameTimeMs()>deadline)throw Error('Greenwood did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setVehicleDoorLock(id,1);
  const door=car.worldPoint(entry.doorPoint(car,'left')),x=door.x-2.5;
  g.placePlayer(x,g.groundAt(x,door.z,door.y+4)+.025,door.z);
  while(!g.sim.player.grounded){
   if(g.gameTimeMs()>deadline)throw Error('CJ did not settle');
   await frame();
  }
  w.setPlayerControl(0,false);
  const aboard=()=>car.occupied||w.pedVehicle(1)===id||w.vehicleDriver(id)===1;
  const state=()=>({phase:entry.phase??null,pinned:entry.pinned,collider:collider.isEnabled(),
   status:w.scriptTaskStatus(1,0x05cb),aboard:aboard(),clip:cj.snapshot().vehicleClip});
  if(w.vehicleDriver(id)!==-1)throw Error('Expected empty driver seat');
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  const ready=()=>entry.car===car&&(immediate?entry.phase==='getIn'&&entry.time>.1&&cj.inVehiclePose:
   entry.phase==='approach'&&w.scriptTaskStatus(1,0x05cb)===1);
  while(!ready()){
   if(g.gameTimeMs()>deadline)throw Error('Missing entry phase '+JSON.stringify(state()));
   await frame();
  }
  const before=state();
  if(immediate)w.clearPedTasksImmediately(1);else w.clearPedTasks(1);
  const cleared=state(),end=g.gameTimeMs()+5000;
  let boarded=false;
  // A stale approach can still get to the door, open it and take the wheel.
  while(g.gameTimeMs()<end){
   await frame();
   boarded||=aboard();
  }
  return {before,cleared,boarded,last:state(),vacant:w.vehicleDriver(id)===-1,
   free:!entry.active&&!entry.car&&!car.holdForEntry&&!cj.inVehiclePose,faults:g.state().subsystemFaults};
 },immediate);
 console.log(immediate?'immediate':'ordinary',JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.before).toMatchObject({phase:immediate?'getIn':'approach',pinned:immediate,
  collider:!immediate,status:1,aboard:false,clip:immediate?'car_getin_lhs':null});
 expect(result.cleared).toMatchObject({phase:null,pinned:false,collider:true,aboard:false});
 expect(result).toMatchObject({boarded:false,free:true,vacant:true,faults:[],
  last:{phase:null,pinned:false,collider:true,aboard:false,clip:null,status:7}});
});

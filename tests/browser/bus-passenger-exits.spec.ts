import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,clip] of [[431,'bus_getout_rhs'],[437,'coach_outr']] as const)
test(`passengers 1 and 7 on model ${model} wait for the shared right front exit`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,leave})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry(),views=g.occupants();
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(vehicle);
  w.freezeVehiclePosition(vehicle,true);
  const car=m.vehicles.entity(vehicle),body=car.car.body.handle;
  await entry.clips.load(car.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',vehicle,'driver');
  const seats=Array.from({length:8},()=>w.createCharInsideCar(vehicle,4,7,-1));
  const ready=()=>views.hitSpheresOf('script:'+body+':driver')?.length&&
   seats.every((h,i)=>m.peds.entity(h)&&views.hitSpheresOf('script:'+body+':'+i)?.length);
  const deadline=g.gameTimeMs()+12000;
  while(!ready()&&g.gameTimeMs()<deadline)await frame();
  if(!ready())throw Error('The eight passenger poses did not load');
  // All leave orders arrive on the same tick. The driver can use the
  // opposite door while the passengers take turns at the shared exit.
  const asked=[1,7];
  for(const ped of [driver,...asked.map(i=>seats[i])])w.givePedScriptedTask(ped,{kind:'leaveCar',vehicle},leave);
  const steps:{seat:number;clip:string;count:number;visible:boolean;held:boolean;waiting:boolean;front:boolean}[]=[];
  let overlap=false;
  const leftClips=new Set<string>();
  while(g.gameTimeMs()<deadline){
   await frame();
   const active=entry.npcPoses().filter(({pose}:any)=>pose.car===car&&pose.insideVehicle);
   const exiting=active.filter(({pose}:any)=>pose.seat>0);
   const left=active.find(({pose}:any)=>pose.seat===0);
   if(left?.pose.local.x<0&&exiting.length&&views.views.get('leaving:'+body+':0')?.view.root.visible)leftClips.add(left.pose.clip);
   overlap||=exiting.length>1;
   if(exiting.length===1){
    const {pose,clip}=exiting[0],i=pose.seat-1;
    if(pose.seconds>=clip.clip.duration*.25&&!steps.some(step=>step.seat===i)){
     const j=asked.find(k=>k!==i)!;
     const front=entry.seatDoorPoint(car,0,pose.seconds/clip.clip.duration);
     const held=(s:number)=>w.pedInPassengerSeat(vehicle,s)===seats[s]&&!w.vehiclePassengerSeatIsFree(vehicle,s);
     steps.push({seat:i,clip:pose.clip,count:w.vehiclePassengerCount(vehicle),
      visible:!!views.views.get('leaving:'+body+':'+pose.seat)?.view.root.visible,held:held(i),
      waiting:held(j)&&m.hasActiveScriptTask(seats[j])&&!m.peds.entity(seats[j]).exitingSeat,
      front:pose.local.x>0&&Math.hypot(pose.local.x-front.x,pose.local.y-front.y,pose.local.z-front.z)<.001});
    }
   }
   if([driver,...asked.map(i=>seats[i])].every(h=>!m.peds.rideOf(h)&&g.pedestrians().hasPed(m.peds.entity(h))))break;
  }
  return {steps,overlap,leftClips:[...leftClips],driverOut:g.pedestrians().hasPed(m.peds.entity(driver)),count:w.vehiclePassengerCount(vehicle),
   out:asked.every(i=>w.vehiclePassengerSeatIsFree(vehicle,i)&&w.pedInPassengerSeat(vehicle,i)===-1&&
    !entry.isSeatDoorInUse(car,i)&&g.pedestrians().hasPed(m.peds.entity(seats[i]))),
   stayed:seats.every((h,i)=>asked.includes(i)||w.pedInPassengerSeat(vehicle,i)===h)};
 },{model,leave:scmOpcode('TASK_LEAVE_CAR')});
 expect(result).toMatchObject({overlap:false,count:6,out:true,stayed:true,driverOut:true,leftClips:[model===431?'bus_getout_lhs':'coach_outl','car_close_lhs']});
 expect(result.steps.map(s=>s.seat).sort()).toEqual([1,7]);
 expect(result.steps).toMatchObject([true,false].map((waiting,i)=>({clip,count:8-i,visible:true,held:true,front:true,waiting})));
});

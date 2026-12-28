import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const passenger of [false,true])for(const player of [false,true])for(const cancel of [false,true])
test(`${passenger?'072B':'072A'} ${player?'CJ':'NPC'} ${passenger?'passenger':'driver'} warp `+
 (cancel?`can be cancelled before the tick, unlike ${passenger?'0430':'036A'}`:'leaves the incumbent in place until a simulation tick'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({passenger,player,cancel,opcode,clear,warp})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,peds=m.peds;
  const frame=()=>new Promise(requestAnimationFrame);
  const at={x:2501,y:-1680,z:g.groundAt(2501,1680,30)};
  const vehicle=m.vehicles.create(492,at,0);
  await m.vehicles.whenSettled(vehicle);
  const car=m.vehicles.entity(vehicle),seat=passenger?0:'driver',key='script:'+car.car.body.handle+':'+seat;
  w.freezeVehiclePosition(vehicle,true);
  const old=peds.createInCar(4,'MALE01',vehicle,seat),next=player?1:peds.create(4,18,{...at,x:at.x-5});
  const scan=(id:number)=>m.world.scriptPedCarried(peds.entity(id))?.driveScan;
  const ready=g.gameTimeMs()+5000;
  while((!scan(old)||!player&&!scan(next)||!g.occupants().hitSpheresOf(key)?.length)&&g.gameTimeMs()<ready)await frame();
  const original=peds.entity(old),ref=scan(old),before=player?undefined:peds.entity(next),incoming=player?undefined:scan(next);
  const seated=()=>passenger?w.pedInPassengerSeat(vehicle,0):w.vehicleDriver(vehicle);
  if(!ref||!player&&!incoming||seated()!==old)throw Error('Mission occupant or replacement missing');
  w.setPedHealth(old,81);
  const unchanged=()=>seated()===old&&w.pedVehicle(old)===vehicle&&peds.entity(old)===original&&
   peds.occupantOf(vehicle,seat)===old&&w.pedVehicle(next)==null&&!car.occupied&&g.sim.playerCollider.isEnabled()&&
   (player||before===peds.entity(next)&&!!before.actor);
  const installed=()=>seated()===next&&w.pedVehicle(old)==null&&w.pedVehicle(next)===vehicle&&
   (passenger?w.vehiclePassengerCount(vehicle)===1:car.occupied===player);
  const status=()=>w.scriptTaskStatus(next,opcode);
  // Dispatch through the SCM interpreter, then make the immediate
  // queries in the same JS turn, before any simulation tick.
  const dispatch=(command:number,...args:number[])=>{
   const code=new Uint8Array(4+args.length*5),view=new DataView(code.buffer);
   view.setUint16(0,command,true);
   args.forEach((arg,i)=>{code[2+5*i]=1;view.setInt32(3+5*i,arg,true);});
   code[code.length-2]=0x4e; // TERMINATE_THIS_SCRIPT
   m.runtime.start(0,[],{space:code}).thread.run(g.gameTimeMs(),1000,0);
  };
  const args=passenger?[next,vehicle,0]:[next,vehicle];
  dispatch(opcode,...args);
  const pending=unchanged(),atIssue=status(),issued=g.gameTimeMs();
  let survivedClear=false,direct=false;
  if(cancel){
   dispatch(clear,next);
   while(g.gameTimeMs()-issued<300)await frame();
   survivedClear=unchanged()&&scan(old)===ref&&ref.body===original&&status()===7;
   dispatch(warp,...args);
   direct=installed();
  }
  const deadline=g.gameTimeMs()+4000;
  const rendered=()=>player?!g.occupants().positionOf(key):!!peds.entity(next)?.rider&&
   g.occupants().views.get(key)?.model===peds.entity(next).model&&!!g.occupants().hitSpheresOf(key)?.length;
  while((!installed()||!peds.entity(old)?.actor||!rendered()||status()!==7)&&g.gameTimeMs()<deadline)await frame();
  const foot=peds.entity(old),slots=peds.occupantsOf(vehicle),targets=g.weapons().seatedPeds(false,car.car.body.handle).filter((t:any)=>t.car===car);
  const former=!!foot?.actor&&peds.handleOf(foot)===old&&scan(old)===ref&&ref.body===foot&&peds.healthOf(old)===81;
  const now=player?!slots.length&&!targets.length&&!g.occupants().positionOf(key)&&!g.sim.playerCollider.isEnabled():
   slots.length===1&&slots[0]===next&&targets.length===1&&targets[0].rider===peds.entity(next)&&!!g.occupants().positionOf(key)&&
   scan(next)===incoming&&incoming.body===peds.entity(next)&&peds.handleOf(incoming.body)===next;
  return {pending,atIssue,survivedClear,direct,installed:installed(),former,now,rendered:rendered(),finished:status()};
 },{passenger,player,cancel,opcode:scmOpcode(passenger?'TASK_WARP_CHAR_INTO_CAR_AS_PASSENGER':'TASK_WARP_CHAR_INTO_CAR_AS_DRIVER'),
  clear:scmOpcode('CLEAR_CHAR_TASKS_IMMEDIATELY'),warp:scmOpcode(passenger?'WARP_CHAR_INTO_CAR_AS_PASSENGER':'WARP_CHAR_INTO_CAR')});
 console.log(JSON.stringify({passenger,player,cancel,...result}));
 expect(result).toEqual({pending:true,atIssue:0,survivedClear:cancel,direct:cancel,installed:true,former:true,now:true,rendered:true,finished:7});
 expect(errors).toEqual([]);
});

for(const model of [492,522])
test(`072A waits for the driver's active GetOut on ${model} before installing him in another car`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,leave,warp})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,peds=m.peds,views=g.occupants();
  const bike=model===522,entry=g.carEntry(),frame=()=>new Promise(requestAnimationFrame);
  const wait=async(check:()=>boolean,label:string)=>{
   const end=g.gameTimeMs()+6000;
   while(!check()&&g.gameTimeMs()<end)await frame();
   if(!check())throw Error('Timeout waiting for '+label);
  };
  const at={x:2485,y:-1732.25,z:g.groundAt(2485,1732.25,30)};
  const from=m.vehicles.create(model,at,90),to=m.vehicles.create(492,{...at,x:at.x-10},90);
  await Promise.all([from,to].map(h=>m.vehicles.whenSettled(h)));
  const old=m.vehicles.entity(from),car=m.vehicles.entity(to),key=(v:any)=>'script:'+v.car.body.handle+':driver';
  await wait(()=>[old,car].every(v=>v.car.body.isEnabled()&&!m.world.scriptVehicleWaitingForCollision(v)),'vehicles');
  for(const h of [from,to])w.freezeVehiclePosition(h,true);
  await (bike?g.bikeMount().clips:entry.clips).load(bike?old.assets.animGroup:old.animGroup);
  const who=peds.createInCar(4,'MALE01',from,'driver');
  const scan=()=>m.world.scriptPedCarried(peds.entity(who))?.driveScan;
  await wait(()=>w.vehicleDriver(from)===who&&old.canStepOut()&&!!views.hitSpheresOf(key(old))?.length&&!!scan(),'original driver');
  const rider=peds.entity(who),ref=scan();
  const progress=()=>bike?rider.bikeExit?.time:entry.npcPoses().find(({pose}:any)=>pose.car===old)?.pose.seconds;
  w.givePedScriptedTask(who,{kind:'leaveCar',vehicle:from},leave);
  await wait(()=>rider.exitingSeat&&progress()>0,'GetOut underway');
  const start=progress(),pending=()=>w.scriptTaskStatus(who,warp)===0&&w.vehicleDriver(from)===who&&
   peds.entity(who)===rider&&w.pedVehicle(who)===from&&peds.driverOf(to)===undefined;
  // The foot body can be replaced before the next rendered frame. Observe
  // SetPedOut at the exact point the source relinquishes its driver.
  const detach=peds.detachFromCar;
  let releases=0,pendingAtRelease=false,advanced=false,held=true;
  peds.detachFromCar=function(id:number,...args:any[]){
   if(id===who){releases++;pendingAtRelease=pending();}
   return detach.call(this,id,...args);
  };
  try{
   w.taskWarpCharIntoCarAsDriver(who,to);
   const issued=pending();
   const end=g.gameTimeMs()+5000;
   while(g.gameTimeMs()<end){
    await frame();
    if(!releases&&w.pedVehicle(who)===from){
     held&&=pending()&&rider.exitingSeat&&!w.pedIsSittingInCar(who,from);
     advanced||=progress()>start;
    }
    if(w.scriptTaskStatus(who,warp)===7&&w.pedVehicle(who)===to&&views.hitSpheresOf(key(car))?.length)break;
   }
   const final=peds.entity(who),slots=peds.occupantsOf(to);
   const cleared=w.vehicleDriver(from)===-1&&peds.occupantsOf(from).length===0&&!views.positionOf(key(old))&&
    !m.world.scriptVehicleExitDoor(old,'driver')?.busy&&
    (bike?!rider.bikeExit:!old.driverLeaving&&!old.holdForEntry&&!entry.npcPoses().some(({pose}:any)=>pose.car===old));
   const installed=w.vehicleDriver(to)===who&&w.pedIsSittingInCar(who,to)&&slots.length===1&&slots[0]===who&&
    !!views.hitSpheresOf(key(car))?.length&&peds.handleOf(final)===who&&ref.body===final&&scan()===ref;
   return {issued,held,advanced,releases,pendingAtRelease,cleared,installed,finished:w.scriptTaskStatus(who,warp)};
  }finally{peds.detachFromCar=detach;}
 },{model,leave:scmOpcode('TASK_LEAVE_CAR'),warp:scmOpcode('TASK_WARP_CHAR_INTO_CAR_AS_DRIVER')});
 console.log(model,JSON.stringify(result));
 expect(result).toEqual({issued:true,held:true,advanced:true,releases:1,pendingAtRelease:true,cleared:true,installed:true,finished:7});
 expect(errors).toEqual([]);
});

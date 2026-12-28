import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [phase,destination] of [['getin','passenger'],['getout','driver'],['getout','on foot']] as const)
test(`a scripted warp during the Maverick ${phase} clip keeps CJ at his destination (${destination})`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async({phase,destination})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,sim=g.sim;
  const frame=()=>new Promise(requestAnimationFrame);
  const create=async(model:number,x:number)=>{
   const handle=m.vehicles.create(model,{x,y:-1680,z:g.groundAt(x,1680,30)},0);
   await m.vehicles.whenSettled(handle);
   w.freezeVehiclePosition(handle,true);
   return handle;
  };
  const source=await create(487,2507),target=destination==='on foot'?undefined:await create(492,2522);
  const heli=m.vehicles.entity(source),car=target===undefined?undefined:m.vehicles.entity(target);
  const clips=g.carEntry().clips;
  await clips.load(heli.assets.animGroup);
  if(car)await clips.load(car.animGroup);
  if(phase==='getout')w.warpPedIntoCar(1,source);
  const start=g.gameFrame();
  while(g.gameFrame()-start<4)await frame();
  if(!heli.grounded||heli.occupied!==(phase==='getout')||phase==='getout'&&!heli.exitFoot())
   throw Error('Maverick not ready for '+phase);
  g.entryTransfer=(async()=>{
   const until=g.gameTimeMs()+4000;
   while(g.gameTimeMs()<until){
    await frame();
    const e=heli.entry;
    if(e?.phase!==phase||e.time<.1||e.index!==e.steps.length-1)continue;
    const clip=e.steps[e.index],remaining=clip.clip.duration-e.time;
    const before={phase:e.phase,clip:g.render().nativeCharacter.snapshot().vehicleClip,active:g.fleet().entryPlane===heli,remaining};
    const passenger=destination==='passenger';
    if(destination==='on foot')w.warpPedFromCarToCoord(1,2516,-1680,g.groundAt(2516,1680,30)+.05);
    else if(passenger)w.warpPedIntoCarAsPassenger(1,target,1);
    else w.warpPedIntoCar(1,target);
    const inspect=()=>({
     cancelled:!heli.entry&&!g.fleet().entryPlane,sourceFree:!heli.playersVehicle&&!g.fleet().occupiedPlane,
     atDestination:car?car.playersVehicle&&w.pedVehicle(1)===target&&w.pedIsSittingInCar(1,target)&&
      (passenger?w.pedInPassengerSeat(target,1)===1&&!car.occupied:w.vehicleDriver(target)===1&&car.occupied):
      w.pedVehicle(1)==null&&Math.hypot(sim.player.position.x-2516,sim.player.position.z-1680)<.25,
     collider:sim.playerCollider.isEnabled()===!car,camera:sim.cameraExcludedBody===car?.body,
     lastRide:sim.lastVehicleBody===(car??heli).body,
    });
    // A stale finishEnter or finishExit takes effect at the old clip deadline.
    const immediate=inspect(),end=g.gameTimeMs()+1000*remaining+350;
    while(g.gameTimeMs()<end)await frame();
    const pose=g.render().vehiclePose;
    return {before,immediate,after:inspect(),pose:car?pose?.frame.vehicle===car.car.root:!pose};
   }
   throw Error('Did not see the active '+phase+' clip');
  })();
 },{phase,destination});
 await page.keyboard.press('KeyF');
 const result=await page.evaluate(()=>(window as any).__game.entryTransfer);
 console.log('Aircraft interruption',JSON.stringify(result));
 expect(result.before).toMatchObject({phase,active:true,clip:'car_'+phase+'_lhs'});
 expect(result.before.remaining).toBeGreaterThan(0);
 const state={cancelled:true,sourceFree:true,atDestination:true,collider:true,camera:true,lastRide:true};
 expect(result).toMatchObject({immediate:state,after:state,pose:true});
 expect(errors).toEqual([]);
});

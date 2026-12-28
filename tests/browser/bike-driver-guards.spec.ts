import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 0x64d710–72c tests membership and 039E before choosing either side.
// Use the same named driver order for all three, outside the frontal cone.
for(const guard of ['039E','same group','none'] as const)test('Smoke approaching CJ’s NRG-500 from the side via 05CB, guard '+guard,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async guard=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),crowd=g.pedestrians();
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),frame=()=>new Promise(requestAnimationFrame);
  await mount.clips.load(bike.assets.animGroup);
  w.warpPedIntoCar(1,id);
  const smoke=m.peds.create(24,'SMOKE',{x:2498,y:-1680,z:-100});
  const seated=()=>bike.occupied&&w.pedVehicle(1)===id&&w.vehicleDriver(id)===1;
  const ready=g.gameTimeMs()+8000;
  while(!seated()||!bike.canStepOut()||!bike.audio.contactWheels||!m.peds.entity(smoke)?.actor.player.grounded){
   if(g.gameTimeMs()>ready)throw Error('CJ and Smoke did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  const walker=m.peds.entity(smoke);
  const pose=()=>g.occupants().views.get('script:'+bike.body.handle+':driver')?.view.inVehiclePose===true;
  if(guard==='same group'){
   const group=w.getPlayerGroup();
   w.setGroupFollowStatus(group,false);
   w.setGroupMember(group,smoke);
  }
  w.setPedCantBeDraggedOut(1,guard==='039E');
  w.setPedHealth(1,86);w.addArmourToPed(1,19);
  w.setPedHealth(smoke,77);w.addArmourToPed(smoke,13);
  const stats=()=>[w.pedHealth(1),w.pedArmour(1),w.pedHealth(smoke),m.peds.armourOf(smoke)];
  const before=stats(),grouped=m.sameEntryGroup(walker,'player');
  const start=g.gameTimeMs(),clips=new Set<string>();
  let kept=true,double=false,hit=false,fall='',released=false;
  w.givePedScriptedTask(smoke,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  const accepted=w.scriptTaskStatus(smoke,0x05cb);
  while(g.gameTimeMs()-start<10000){
   await frame();
   const clip=walker.view.snapshot().vehicleClip;
   if(clip)clips.add(clip);
   hit||=mount.phase==='jacked'&&seated();
   kept&&=seated()&&!mount.active;
   double||=bike.occupied&&(pose()||w.pedVehicle(smoke)===id);
   if(!bike.occupied&&w.pedVehicle(1)==null){
    released=true;
    if(g.sim.playerSimpleFall)fall||=g.render().nativeCharacter.reactionName;
   }
   if(g.gameTimeMs()-start>1000&&w.scriptTaskStatus(smoke,0x05cb)===7&&
    (guard!=='none'||pose()&&!g.sim.knockdown&&g.sim.playerCollider.isEnabled()))break;
  }
  const current=m.peds.entity(smoke);
  return {accepted,grouped,before,after:stats(),hit,kept,double,fall,released,clips:[...clips],
   done:w.scriptTaskStatus(smoke,0x05cb),free:!mount.active&&!crowd.bikeEntryInUse(bike,'driver'),
   cjFoot:g.sim.playerCollider.isEnabled()&&w.pedVehicle(1)==null&&!g.sim.knockdown,
   smokeFoot:current===walker&&crowd.hasPed(walker)&&walker.collider.isEnabled()&&w.pedVehicle(smoke)==null,
   newDriver:pose()&&w.pedVehicle(smoke)===id&&w.vehicleDriver(id)===smoke&&!crowd.hasPed(walker),
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },guard);
 console.log('05CB driver guard',guard,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result).toMatchObject({grouped:guard==='same group',done:7,before:[86,19,77,13],after:result.before,double:false,free:true,faults:[]});
 expect(result.accepted).not.toBe(7);
 if(guard==='none')expect(result).toMatchObject({kept:false,hit:true,fall:'bike_fall_off',released:true,cjFoot:true,smokeFoot:false,newDriver:true,clips:['bike_elbowl','bikes_jumponr']});
 else expect(result).toMatchObject({kept:true,hit:false,fall:'',released:false,cjFoot:false,smokeFoot:true,newDriver:false,clips:[]});
});

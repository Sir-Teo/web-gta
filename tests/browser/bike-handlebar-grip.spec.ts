import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,prefix] of [[481,'bmx'],[509,'choppa'],[510,'mtb']] as const)
test(`Smoke and CJ keep both hands at the ${model} grips after mounting`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const wait=async(done:()=>boolean)=>{
   const timeout=g.gameTimeMs()+12000;
   while(!done()){
    if(g.gameTimeMs()>timeout)throw Error('Bicycle riders did not settle');
    await new Promise(requestAnimationFrame);
   }
  };
  const smoke=m.peds.create(24,'SMOKE',{x:2498,y:-1680,z:-100});
  const first=m.vehicles.create(model,{x:2501,y:-1680,z:-100},0);
  const second=m.vehicles.create(model,{x:2505,y:-1680,z:-100},35);
  await Promise.all([m.vehicles.whenSettled(first),m.vehicles.whenSettled(second)]);
  const a=m.vehicles.entity(first),b=m.vehicles.entity(second);
  await wait(()=>a.body.isEnabled()&&b.body.isEnabled()&&m.peds.entity(smoke)?.actor.player.grounded);
  w.givePedScriptedTask(smoke,{kind:'enterCarAsDriver',vehicle:first,time:-1},0x05cb);
  const rider=()=>g.occupants().views.get('script:'+a.body.handle+':driver')?.view;
  await wait(()=>w.vehicleDriver(first)===smoke&&rider()?.inVehiclePose);
  w.warpPedIntoCar(1,second);
  const cj=g.render().nativeCharacter;
  await wait(()=>b.occupied&&g.render().vehiclePose?.frame.vehicle===b.root&&cj.inVehiclePose);

  // FixHandsToBars (0x6bd97c–0x6bda58, 0x6bdc54). Apply the right wrist's
  // rotation to the palm offset. Mirror that same target in chassis space.
  const measure=(bike:any,view:any)=>{
   const frames=bike.assets.model.frames,grip=frames.find((f:any)=>f.name==='bargrip');
   const chassis=bike.root.getObjectByName('chassis_dummy');
   if(!chassis||grip?.parent!==0)throw Error('Expected the bicycle chassis and root bargrip');
   const right=view.bonePosition(24),left=view.bonePosition(34);
   const offset=right.clone().set(-.075,-.03,0).applyMatrix4(view.boneMatrix(24)).sub(right);
   const target=chassis.localToWorld(right.clone().fromArray(grip.matrix,12)).add(offset);
   const mirror=chassis.worldToLocal(target.clone());
   mirror.x=-mirror.x;
   return {clip:view.snapshot().vehicleClip,right:right.distanceTo(target),left:left.distanceTo(chassis.localToWorld(mirror))};
  };
  const sample=()=>({smoke:measure(a,rider()),cj:measure(b,cj)});
  const ready=g.gameTimeMs()+400;
  await wait(()=>g.gameTimeMs()>=ready);
  const samples=[sample()];
  await wait(()=>g.gameTimeMs()>=ready+250);
  samples.push(sample());
  return {samples,faults:g.state().subsystemFaults};
 },model);
 console.log(model,'wrist errors in metres',JSON.stringify(result));
 for(const sample of result.samples)for(const pose of [sample.smoke,sample.cj]){
  expect(pose.clip).toBe(prefix+'_ride');
  expect(pose.right).toBeLessThan(.001);
  expect(pose.left).toBeLessThan(.001);
 }
 expect(result.faults).toEqual([]);
 expect(errors).toEqual([]);
});

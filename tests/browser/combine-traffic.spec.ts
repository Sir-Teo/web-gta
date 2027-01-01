import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';

for(const model of [400,461] as const)for(const claimed of [false,true])
test(`a moving combine clears the ${claimed?'borrowed':'unqueried'} traffic driver on model ${model}`,async({page})=>{
 test.setTimeout(90000);
 await stageTraffic(page,model);
 const result=await page.evaluate(async({model,claimed})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const v=g.scanVehicle,ref=g.scanDriver,view=g.pedestrians().playerPedScanner;
  const present=()=>model===461?!!v.ambientRider:!!g.traffic().scriptDriverInSeat(v);
  const h=m.vehicles.create(532,{x:2490,y:-1688,z:-100},0);
  await m.vehicles.whenSettled(h);
  const combine=m.vehicles.entity(h);
  const wait=async(frames:number)=>{
   const start=g.gameFrame();
   while(g.gameFrame()-start<frames)await new Promise(requestAnimationFrame);
  };
  w.warpPedIntoCar(1,h);
  w.setVehicleHeading(h,0);
  // Separate the two hulls vertically. The seat remains inside the
  // four-unit blade height without a collision or an impact dismount.
  const p=m.world.randomStreetPeds(true).find((candidate:any)=>candidate.identity===ref)?.position;
  if(!p)throw Error('Missing traffic seat in the pedestrian pool');
  const handle=claimed?w.vehicleDriver(m.vehicles.handleFor(v,model)):undefined;
  if(claimed&&(!(handle>1)||m.peds.entity(handle)!==ref.body))throw Error('Expected the original driver');
  // The SCM teleport also clears nearby traffic.
  combine.car.body.setTranslation({x:p.x,y:p.z+3.2,z:4.45-p.y},true);
  w.freezeVehiclePosition(h,true);
  await wait(8);
  const before={seated:present(),passive:m.peds.handleOf(ref.body)===undefined,scanned:view.references.includes(ref)};
  w.freezeVehiclePosition(h,false);
  w.setVehicleForwardSpeed(h,2);
  const inside=combine.combineBlades()?.contains(p.x,p.y,p.z);
  await wait(5);
  const after={seated:present(),passive:m.peds.handleOf(ref.body)===undefined,scanned:view.references.includes(ref),
   released:!claimed||!m.peds.exists(handle),gone:ref.body.gone,vehicle:!v.disposed,player:w.pedVehicle(1)===h,faults:g.state().subsystemFaults};
  return {before,inside,after};
 },{model,claimed});
 console.log('combine',model,JSON.stringify(result));
 expect(result).toEqual({before:{seated:true,passive:!claimed,scanned:true},inside:true,
  after:{seated:false,passive:true,scanned:false,released:true,gone:true,vehicle:true,player:true,faults:[]}});
});

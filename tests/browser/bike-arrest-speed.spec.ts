import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const speed of [5,5.01])test('06E4 reaches the NRG-500 at '+speed+' m/s',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({speed,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),mount=g.bikeMount();
  const wait=async(condition:()=>boolean)=>{
   const end=g.gameTimeMs()+6000;
   while(!condition()){
    if(g.gameTimeMs()>end)throw Error('Expected a stationary bike and a ready officer');
    await new Promise(requestAnimationFrame);
   }
  };
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),body=bike.body;
  await mount.clips.load(bike.assets.animGroup);
  w.warpPedIntoCar(1,id);
  const seated=()=>bike.occupied&&w.vehicleDriver(id)===1;
  await wait(()=>seated()&&bike.canStepOut()&&bike.audio.contactWheels);
  w.freezeVehiclePosition(id,true);
  const p=body.translation(),officer=m.peds.create(6,'LAPD1',{x:p.x-2,y:-p.z,z:-100});
  await wait(()=>!!m.peds.entity(officer));
  const cop=m.peds.entity(officer);
  const at=mount.driverApproach(bike,bike.seat(),cop.actor.player.position).at;
  w.setPedCoordinates(officer,at.x,-at.z,-100);
  await wait(()=>cop.actor.player.grounded);
  w.givePedWeapon(officer,3,1);
  // Braking can drop the speed below the threshold during a single
  // render frame. Sample the decision before that first physics step.
  let arrival:{speed:number;gap:number;clip:string;down:number;held:boolean}|undefined;
  const step=crowd.stepBikeArrest;
  crowd.stepBikeArrest=function(...args:any[]){
   if(args[1]!==cop||arrival)return step.apply(this,args);
   const q=cop.actor.player.position,v=body.linvel(),gap=Math.hypot(q.x-at.x,q.z-at.z);
   const action=step.apply(this,args);
   arrival={speed:Math.hypot(v.x,v.z),gap,clip:cop.view.reactionName,down:cop.down,held:seated()};
   return action;
  };
  try{
   w.freezeVehiclePosition(id,false);
   body.setLinvel({x:0,y:0,z:-speed},true);
   w.givePedScriptedTask(officer,{kind:'arrestPed',target:1},arrest);
   const start=g.gameTimeMs();
   await wait(()=>g.gameTimeMs()-start>=1200);
   return {arrival,seated:seated(),faults:g.state().subsystemFaults};
  }finally{crowd.stepBikeArrest=step;}
 },{speed,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('Bike arrest speed',speed,JSON.stringify(result));
 expect(result.arrival?.speed).toBeCloseTo(speed,4);
 expect(result.arrival?.gap).toBeLessThan(.5);
 expect(result.arrival?.held).toBe(true);
 expect(result.arrival?.clip).toBe(speed>5?'ko_spin_l':'bike_elbowl');
 expect(result.arrival!.down>0).toBe(speed>5);
 expect(result.seated).toBe(speed>5);
 expect(result.faults).toEqual([]);
});

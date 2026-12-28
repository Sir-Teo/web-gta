import {expect,test} from '@playwright/test';
import {stagePillion} from './ambientDriver';

for(const queried of [true,false])
test(`an ambient PCJ crash throws and recovers both riders ${queried?'with borrowed handles':'without SCM queries'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await stagePillion(page);
 const result=await page.evaluate(async queried=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,R=g.RAPIER;
  const bike=g.testBike,vehicle=g.testVehicle,body=bike.body,crowd=g.pedestrians();
  const refs=[g.driverRef,g.pillionRef],seats=refs.map(ref=>ref.body);
  const handles=queried?[w.vehicleDriver(vehicle),w.pedInPassengerSeat(vehicle,0)]:[undefined,undefined];
  if(queried)handles.forEach((h,i)=>{
   if(!(h>1)||m.peds.entity(h)!==seats[i])throw Error('SCM seat does not match the scanned rider');
   w.setPedHealth(h,85+i*5);
   m.peds.setArmour(h,20+i*5);
  });
  // Move the populated PCJ to a raised road. Hold its rotation to isolate
  // a head-on impact from spin-triggered ejection.
  const x=2496,y=30,z=1680,world=g.sim.world;
  world.createCollider(R.ColliderDesc.cuboid(18,.3,10).setTranslation(x+3,y-.3,z));
  world.createCollider(R.ColliderDesc.cuboid(.4,1.3,9).setTranslation(x+6,y+1.3,z));
  // Keep this driver's pedals neutral instead of steering back to his
  // original street link on the approach to the test wall.
  const traffic=g.traffic(),drive=traffic.driveMotorcycle.bind(traffic);
  traffic.driveMotorcycle=(driver:any,...args:unknown[])=>{
   if(driver.bike!==bike)return drive(driver,...args);
   bike.autopilot={steering:0,throttle:0,brake:0,handbrake:false};
  };
  w.freezeVehiclePosition(vehicle,false);
  body.setEnabledRotations(false,false,false,true);
  body.setTranslation({x,y:y+.55,z},true);
  body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  body.setAngvel({x:0,y:0,z:0},true);
  body.setLinvel({x:18,y:0,z:0},true);
  let impact=0,weight=0;
  const apply=bike.applyBikeImpact.bind(bike);
  bike.applyBikeImpact=(hit:any)=>{
   if(hit.normal.x<-.99&&hit.intensity>impact){
    // Project the wall normal (-X) into the chassis frame. A little
    // suspension pitch can change the contribution of the up component.
    const {x,y,z,w}=body.rotation();
    const forward=2*(x*z+y*w),up=2*(z*w-x*y),right=2*(y*y+z*z)-1;
    impact=hit.intensity;
    weight=-forward*.6+Math.abs(right)*.45+up*(up>0 ? .05 : -1.5);
   }
   return apply(hit);
  };
  const frame=()=>new Promise(requestAnimationFrame),start=g.gameTimeMs();
  while(g.gameTimeMs()-start<1700&&refs.some((ref,i)=>ref.body===seats[i]))await frame();
  const riders=refs.map((ref,i)=>{
   const p=ref.body,h=handles[i];
   return {out:p!==seats[i]&&crowd.hasPed(p)&&p.lastVehicle===bike,scan:m.world.scriptPedCarried(p)?.driveScan===ref,
    same:m.peds.handleOf(p)===h&&(!queried||m.peds.entity(h)===p&&!m.peds.rideOf(h)),
    down:p.down>0,clip:p.view?.reactionName,health:p.health,armour:p.armour??0,defend:seats[i].defendMult??1,
    weapon:m.world.scriptPedLastWeaponDamage(p),source:m.world.scriptPedLastDamagedBy(p)?.car===bike,
    script:queried?{weapon:w.pedLastWeaponDamage(h),source:w.pedLastDamagedBy(h)?.vehicle===vehicle,
     health:m.peds.healthOf(h),armour:m.peds.armourOf(h)}:null};
  });
  const after={impact,weight,x:body.translation().x-x,bikeHealth:bike.health,driver:bike.ambientRider,count:w.vehiclePassengerCount(vehicle)};
  if(riders.every(p=>p.out))while(g.gameTimeMs()-start<8000&&refs.some(ref=>ref.body.down>0))await frame();
  return {after,riders,recovered:refs.every((ref,i)=>ref.body.down===0&&crowd.hasPed(ref.body)&&ref.body.health===riders[i].health)};
 },queried);
 console.log('Ambient bike crash',JSON.stringify(result));
 expect(result.after.x).toBeGreaterThan(3);
 expect(result.after.bikeHealth).toBeLessThan(1000);
 // Non-mission riders have zero bike skill. The PCJ weighs 500 kg.
 const score=result.after.impact*800/500*result.after.weight;
 expect(score).toBeGreaterThan(75);
 expect(result.after).toMatchObject({driver:false,count:0});
 for(const [i,p] of result.riders.entries()){
  expect(p).toMatchObject({out:true,scan:true,same:true,down:true,clip:'ko_skid_back',armour:queried?20+i*5:0,
   weapon:54,source:true,script:queried?{weapon:54,source:true,health:p.health,armour:p.armour}:null});
  expect(p.health).toBeCloseTo((queried?85+i*5:100)-score*.05*p.defend,3);
 }
 expect(result.recovered).toBe(true);
 expect(errors).toEqual([]);
});

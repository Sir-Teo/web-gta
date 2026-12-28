import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('mission drivers use the scripted knock-off mode on the same wall impact',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const rows=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),R=g.RAPIER;
  const x=2483,y=1677,height=30;
  g.sim.world.createCollider(R.ColliderDesc.cuboid(18,.3,20).setTranslation(x+3,height-.3,y+8));
  g.sim.world.createCollider(R.ColliderDesc.cuboid(.2,1.3,20).setTranslation(x+6,height+1.3,y+8));
  return [0,1,2,3].map(mode=>{
   const z=y+mode*5;
   const bike=m.vehicles.create(461,{x,y:-z,z:height+.55},270);
   return {x,z,height,mode,bike,driver:m.peds.createInCar(4,'MALE01',bike,'driver')};
  });
 });
 await page.waitForFunction(rows=>{
  const m=(window as any).__game.missionForProfiling();
  return rows.every((r:any)=>m.vehicles.entity(r.bike)?.body.isEnabled()&&m.peds.entity(r.driver));
 },rows,{timeout:20000});
 await page.evaluate(rows=>{
  const m=(window as any).__game.missionForProfiling();
  for(const {x,z,height,bike,mode,driver} of rows){
   m.runtime.world.setPedCanBeKnockedOffBike(driver,mode);
   m.peds.setArmour(driver,20);
   // Pair normal and strong bikes for both the seated and ejected outcomes.
   m.runtime.world.setVehicleStrong(bike,mode%2===1);
   const ride=m.vehicles.entity(bike),body=ride.body;
   // Record the contact before the genuine response changes the pose.
   const apply=ride.applyBikeImpact.bind(ride);
   ride.applyBikeImpact=(hit:any)=>{
    if(!ride.wall||hit.intensity>ride.wall.intensity){
     // The wall faces -X. Read the projected local axes directly from the
     // physical orientation; the suspension can pitch even an upright bike.
     const {x,y,z,w}=body.rotation();
     ride.wall={intensity:hit.intensity,normalX:hit.normal.x,forward:2*(x*z+y*w),
      up:2*(z*w-x*y),right:2*(y*y+z*z)-1};
    }
    return apply(hit);
   };
   // Keep the bikes upright to isolate impact force from spin.
   body.setEnabledRotations(false,false,false,true);
   body.setTranslation({x,y:height+.55,z},true);
   body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
   body.setAngvel({x:0,y:0,z:0},true);
   body.setLinvel({x:12,y:0,z:0},true);
  }
 },rows);
 const read=()=>page.evaluate(rows=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  if(g.state().subsystemFaults.length)throw Error(JSON.stringify(g.state().subsystemFaults));
  return rows.map(({x,bike,driver}:any)=>{
   const ride=m.vehicles.entity(bike),ped=m.peds.entity(driver);
   return {wall:ride.wall,bikeHealth:ride.health,armour:m.peds.armourOf(driver),defend:ped?.defendMult,
    weapon:m.runtime.world.pedLastWeaponDamage(driver),source:m.runtime.world.pedLastDamagedBy(driver)?.vehicle,
    multiplier:ride.assets.handling.values.collisionDamageMultiplier,distance:ride.body.translation().x-x,speed:ride.body.linvel().x,mode:m.peds.bikeKnockOffMode(driver),
    seated:m.runtime.world.pedVehicle(driver)===bike,down:!!ped?.down,health:m.peds.healthOf(driver)};
  });
 },rows);
 await expect.poll(async()=>(await read()).every((r:any)=>r.distance>3&&r.speed<2)).toBe(true);
 console.log('Driver impacts',await read());
 await expect.poll(read).toMatchObject([{mode:0,seated:true,health:100},{mode:1,seated:true,health:100},
  {mode:2,seated:false,down:true},{mode:3,seated:false,down:true}]);
 const result=await read();
 const losses=result.map(r=>1000-r.bikeHealth);
 for(const rider of result){
  expect(rider.armour).toBe(20);
  if(rider.seated){
   expect(rider.weapon).not.toBe(54);
   expect(rider.source).toBeUndefined();
   continue;
  }
  // Recover the raw wall impulse from CBike's independent damage record.
  // Both 500 kg PCJs hit head-on. Mode 2 ignores the mission driver's
  // skill reduction; mode 3 retains it while lowering the ejection gate.
  const intensity=25+losses[rider.mode]*(rider.mode===3?12:4)/rider.multiplier;
  const {normalX,forward,up,right}=rider.wall;
  expect(intensity).toBeCloseTo(rider.wall.intensity,3);
  expect(normalX).toBeCloseTo(-1,5);
  expect(forward).toBeLessThan(-.9);
  const weight=-forward*.6+Math.abs(right)*.45+up*(up>0?.05:-1.5);
  const score=intensity*800/500*(rider.mode===3?.4:1)*weight;
  expect(rider.health).toBeCloseTo(100-score*.05*rider.defend,3);
  expect(rider.weapon).toBe(54);
  expect(rider.source).toBe(rows[rider.mode].bike);
 }
 // The bike itself takes damage even when the impact throws its driver.
 for(const loss of losses)expect(loss).toBeGreaterThan(0);
 expect(losses[1]*3).toBeCloseTo(losses[0],3);
 expect(losses[3]*3).toBeCloseTo(losses[2],3);
 expect(errors).toEqual([]);
});

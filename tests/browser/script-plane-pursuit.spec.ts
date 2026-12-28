import {test,expect} from '@playwright/test';
import RAPIER from '@dimforge/rapier3d-compat';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

for(const mobile of [false,true])test.describe(mobile?'Phone streaming':'Desktop streaming',()=>{
 if(mobile)test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
test('a remote mission pilot sees the ridge before reaching the reservoir',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const target=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(520,{x:-976.727,y:2430.587,z:51.765},0);
  await m.vehicles.whenSettled(h);w.freezeVehiclePosition(h,true);w.warpPedIntoCar(1,h);return h;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),r=s.following?.region;
  return r&&Math.abs(r.x+976.727)<10&&!s.terrainHold&&!s.following.pending;
 });
 // Reproduce the low, fast approach from the mission trace, with the player
 // aircraft held stationary. CREATE_CAR registers the pursuer for terrain.
 const op=(name:string,...args:number[])=>{const id=scmOpcode(name);return [id&255,id>>8,...args];};
 const float=(n:number)=>{const b=Buffer.alloc(4);b.writeFloatLE(n);return [6,...b];};
 const code=[
  ...op('CREATE_CAR',5,520&255,520>>8,...float(-1137.469),...float(1757.238),...float(74.439),3,51,0),
  ...op('WAIT',1,0x60,0xea,0,0),
 ];
 const result=await page.evaluate(async({target,fixed,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,t=m.vehicles.entity(target);
  const initiallyLoaded=g.sim.collisionLoaded(-1116,-1830);
  t.health=100000;t.body.setBodyType(fixed,true);t.frozen=false;
  m.runtime.start(0,[],{mission:true,space:Uint8Array.from(code)});
  let h=0;
  do{
   await new Promise(requestAnimationFrame);
   h=m.runtime.missionLocals.getInt32(51*4,true);
  }while(!m.vehicles.entity(h));
  const plane=m.vehicles.entity(h);
  plane.random=()=>0;plane.heliSeed=100;
  w.setCarCoordinatesNoOffset(h,-1137.469,1757.238,74.439);w.setVehicleHeading(h,346.772);
  // Preserve MANSIO2's activation order before switching from pursuit to dogfight.
  w.setVehicleStatus(h,3);w.setVehicleForwardSpeed(h,75);w.setPlaneThrottle(h,.5);w.planeStartsInAir(h);
  w.planeFollowEntity(h,1,-1,70);w.planeAttackPlayerUsingDogFight(h,0,30);
  const start=g.gameTimeMs();let ridge=false,clearance=Infinity,highestOrder=0;
  while(g.gameTimeMs()-start<8000&&plane.health>0){
   await new Promise(requestAnimationFrame);
   const p=w.vehiclePosition(h);
   if(p.y>1790&&p.y<2000){
    const ground=g.groundAt(p.x,-p.y,200);
    if(ground!=null){
     ridge ||= ground>80;
     clearance=Math.min(clearance,p.z-ground);
    }
   }
   highestOrder=Math.max(highestOrder,plane.planePilot.ai.altitude);
  }
  return {initiallyLoaded,ridge,clearance,highestOrder,health:plane.health,end:w.vehiclePosition(h)};
 },{target,fixed:RAPIER.RigidBodyType.Fixed,code});
 console.log('Reservoir pursuit',JSON.stringify(result));
 expect(result.initiallyLoaded).toBe(false);
 expect(result.ridge).toBe(true);
 expect(result.clearance).toBeGreaterThan(0);
 expect(result.highestOrder).toBeGreaterThan(120);
 expect(result.health).toBeGreaterThan(0);
 expect(result.end.y).toBeGreaterThan(1990);
 expect(errors).toEqual([]);
});

});

test('the attack pilot reads the current aircraft nose and starts a climb on the next step',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const samples=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  const h=m.vehicles.create(520,{x:p.x+40,y:p.y,z:p.z+160},0);
  const targets=[411,487,520].map(model=>m.vehicles.create(model,{x:p.x,y:p.y,z:p.z+160},270));
  await Promise.all([h,...targets].map(v=>m.vehicles.whenSettled(v)));
  const attacker=m.vehicles.entity(h),samples=[];
  w.setVehicleStatus(h,3);w.planeStartsInAir(h);w.setVehicleForwardSpeed(h,55);
  w.planeFollowEntity(h,1,-1,70);
  // Force the pull-up draw. Step the real pilot before physics advances the target.
  attacker.random=()=>15/0x80000000;
  for(const [target,heading,command] of [
   [targets[0],270,'planeAttackPlayer'],[targets[1],270,'planeAttackPlayer'],
   [targets[2],90,'planeAttackPlayer'],[targets[2],270,'planeAttackPlayerUsingDogFight'],
   [targets[2],270,'planeAttackPlayer'],
  ] as const){
   w.warpPedIntoCar(1,target);
   w.setVehicleHeading(target,heading);w.setVehicleForwardSpeed(target,90);
   w[command](h,0,30);
   attacker.steerAIPlane(1/60);
   const pilot=attacker.planePilot;
   const action=pilot.tempAction,first=pilot.ai.pitch,until=pilot.tempActionFinish;
   attacker.steerAIPlane(1/60);
   samples.push({action,first,next:pilot.ai.pitch,duration:until===undefined?0:Math.round(until-attacker.planeClockMs+1000/60)});
   w.warpPedFromCarToCoord(1,p.x,p.y,p.z-1);
  }
  return samples;
 });
 console.log('Attack passes',JSON.stringify(samples));
 expect(samples.map(s=>s.action)).toEqual([0,0,0,0,15]);
 expect(samples[4].first).toBeLessThan(1);
 expect(samples[4].next).toBe(1);
 expect(samples[4].duration).toBe(3015);
});

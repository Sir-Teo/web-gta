import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

const approaches=[522,481,471].flatMap(model=>[-1,1].map(side=>({model,side,patrol:false})));
approaches.push({model:522,side:-1,patrol:true});

for(const approach of approaches)test(`a ${approach.patrol?'patrol driver':'foot officer'} pulls CJ off a stopped ${approach.model} from the ${approach.side<0?'left':'right'} before arresting him`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 if(approach.patrol)await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.paths&&g.police().defaultPoliceCar()===596;
 });
 const result=await page.evaluate(async({model,side,patrol})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const mount=g.bikeMount(),crowd=g.pedestrians(),police=g.police(),frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(model,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),body=bike.body;
  await mount.clips.load(bike.assets.animGroup);
  w.warpPedIntoCar(1,id);
  const seated=()=>bike.occupied&&w.pedVehicle(1)===id&&w.vehicleDriver(id)===1;
  const speed=()=>Math.hypot(body.linvel().x,body.linvel().z);
  const deadline=g.gameTimeMs()+5000;
  while(!seated()||!bike.canStepOut()||!bike.audio.contactWheels||speed()>.2){
   if(g.gameTimeMs()>deadline)throw Error('Expected a stationary occupied bike');
   await frame();
  }
  const p=body.translation(),x=p.x+side*(patrol?3.6:2),z=p.z;
  const prior=new Set(crowd.people);
  let unit:any,cop:any;
  if(patrol){
   // A lone driver in a cruising LAPD car. Going wanted inside its exit box
   // should bring that driver out through his own door to confront CJ.
   const {random,canSpawn}=police;
   let car;
   try{
    police.random=()=>.75;police.canSpawn=()=>true;
    car=await police.spawnPatrol({x,y:g.groundAt(x,z,p.y+5),z},Math.PI);
   }finally{police.random=random;police.canSpawn=canSpawn;}
   if(!car)throw Error('Missing patrol car');
   m.world.setScriptVehicleFrozen(car,true);
   await g.carEntry().clips.load(car.animGroup);
   unit=police.units.find((u:any)=>u.car===car);
   if(!unit?.seats[0]||unit.seats.filter(Boolean).length!==1)throw Error('Expected just a patrol driver');
   g.setWantedLevel(2);
  }else{
   g.setWantedLevel(2);
   if(!await g.placeCop(x,g.groundAt(x,z,p.y+5)+.05,z))throw Error('Missing foot officer');
   cop=crowd.people.find((c:any)=>!prior.has(c)&&c.officer&&!c.crew);
   if(!cop)throw Error('Expected an independent patrol officer');
  }

  // Observe the real rider step after the officers act. In particular, catch
  // the fall before the next police tick can turn it into an arrest.
  let seconds=0,exiting=false,arrestedInSeat=false;
  const sample=()=>({
   seconds:+seconds.toFixed(3),seated:seated(),speed:+speed().toFixed(2),health:g.sim.player.health,
   x:g.sim.player.position.x,z:g.sim.player.position.z,heading:g.sim.player.heading,
   officer:cop?.view.reactionName,crew:!!cop?.crew,phase:crowd.pursuitDoors.get(cop)?.bike?.phase,
   rider:mount.pose()?.clip,hitDuration:mount.clipFor()?.clip.duration,
   reaction:g.render().nativeCharacter?.reactionName,fall:g.sim.playerSimpleFall,arrested:police.law.arrested,
  });
  type State=ReturnType<typeof sample>;
  let pursuit:State|undefined,elbow:State|undefined,hit:State|undefined,release:State|undefined,arrest:State|undefined;
  const step=mount.step;
  mount.step=function(dt:number,...args:any[]){
   seconds+=dt;
   if(unit&&!cop){
    exiting||=unit.leaving.some((e:any)=>e.seat===0);
    cop=crowd.people.find((c:any)=>c.crew?.unit===unit&&c.crew.seat===0);
   }
   if(!pursuit&&cop&&crowd.pursuers.has(cop))pursuit=sample();
   arrestedInSeat||=police.law.arrested&&bike.occupied;
   if(!elbow&&/^bike_elbow/i.test(cop?.view.reactionName))elbow=sample();
   const value=step.call(this,dt,...args);
   if(!hit&&mount.phase==='jacked'&&mount.pose())hit=sample();
   if(!release&&!bike.occupied)release=sample();
   if(!arrest&&police.law.arrested)arrest=sample();
   return value;
  };
  try{
   while(seconds<(patrol?14:8)&&!arrest&&g.sim.player.health>0)await frame();
  }finally{mount.step=step;}
  return {exiting,arrestedInSeat,pursuit,elbow,hit,release,arrest,last:sample()};
 },approach);
 console.log('bike arrest',JSON.stringify(result));
 expect(result.exiting).toBe(approach.patrol);
 expect(result.arrestedInSeat).toBe(false);
 expect(result.pursuit).toMatchObject({seated:true,arrested:false,crew:approach.patrol});
 expect(result.elbow).toMatchObject({seated:true,arrested:false,officer:approach.side<0?'bike_elbowl':'bike_elbowr'});
 expect(result.elbow!.rider).toBeUndefined();
 // The same rider animation ID resolves to a different sequence on BMX and quad.
 const rider=approach.model===481?'bmx_still':approach.model===471?'quad_ride':'bikes_hit';
 expect(result.hit).toMatchObject({seated:true,arrested:false,rider});
 expect(result.hit!.seconds-result.elbow!.seconds).toBeCloseTo(.3,1);
 expect(result.release).toMatchObject({seated:false,fall:true,reaction:'bike_fall_off',arrested:false});
 // All three supplied clips last two 60 Hz ticks. The pose is visible after
 // the first tick and the rider comes off on the second, between renders.
 expect(result.hit!.hitDuration).toBeCloseTo(2/60,5);
 expect(result.release!.seconds-result.hit!.seconds).toBeCloseTo(1/60,2);
 expect(result.arrest).toMatchObject({seated:false,officer:'arrestgun'});
 const from=result.release!,to=result.arrest!;
 const retreat=(from.x-to.x)*Math.sin(from.heading)+(from.z-to.z)*Math.cos(from.heading);
 expect(retreat).toBeGreaterThan(.2);
 expect(retreat).toBeLessThan(2.8);
});

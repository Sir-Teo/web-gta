import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// 634b20 and 64e5a4 inspect the attached CFire. The engine flame below
// 250 health alone does not prevent CJ from getting into a car.
for(const scenario of ['driver','passenger','driver approaching','engine flame only'] as const)
test('Greenwood entry with fire • '+scenario,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async scenario=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,entry=g.carEntry();
  const player=g.sim.player,frame=()=>new Promise(requestAnimationFrame);
  const passenger=scenario==='passenger',late=scenario==='driver approaching',engine=scenario==='engine flame only';
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),fire=()=>g.weapons().fires.fireOn(car);
  await entry.clips.load(car.animGroup);
  const x=passenger?2507:2495;
  g.placePlayer(x,g.groundAt(x,1680,25)+.025,1680);
  const ready=g.gameTimeMs()+8000;
  while(!car.car.body.isEnabled()||!player.grounded||!car.canStepOut()){
   if(g.gameTimeMs()>ready)throw Error('Car and player did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPlayerControl(0,false);
  const empty=()=>!car.occupied&&w.vehicleDriver(id)===-1&&w.pedInPassengerSeat(id,0)===-1;
  if(!empty()||fire())throw Error('Expected an empty, unlit Greenwood');
  const ignite=async()=>{
   const start=g.gameTimeMs();
   w.startVehicleFire(id);
   while(!fire()?.script){
    if(g.gameTimeMs()-start>1000)throw Error('No attached script fire');
    await frame();
   }
  };
  if(engine)car.health=249;
  else if(!late)await ignite();
  const op=passenger?0x05ca:0x05cb,status=()=>w.scriptTaskStatus(1,op);
  const start=g.gameTimeMs(),origin={...player.position};
  const walk=()=>Math.hypot(player.position.x-origin.x,player.position.z-origin.z);
  w.givePedScriptedTask(1,passenger?{kind:'enterCarAsPassenger',vehicle:id,seat:0,time:-1}:
   {kind:'enterCarAsDriver',vehicle:id,time:-1},op);
  const accepted=status();
  if(late){
   while(walk()<.25&&g.gameTimeMs()-start<2500)await frame();
   if(entry.phase!=='approach'||entry.car!==car||status()!==1)throw Error('Expected active driver approach');
   await ignite();
  }
  const published=g.gameTimeMs(),health=car.health,atFire=walk();
  let boarded=false,distance=0,active=false,done:number|undefined;
  const phases:string[]=[];
  while(g.gameTimeMs()-published<(engine?4700:1400)){
   await frame();
   boarded||=w.pedVehicle(1)===id||car.occupied;
   distance=Math.max(distance,walk());
   active||=!!fire();
   if(entry.phase&&phases.at(-1)!==entry.phase)phases.push(entry.phase);
   if(status()===7)done??=g.gameTimeMs()-published;
   if(done!==undefined&&(engine||g.gameTimeMs()-published>500))break;
  }
  return {accepted,health,atFire,active,engine:car.onFire,boarded,distance,done,phases,status:status(),
   free:!entry.active&&g.sim.playerCollider.isEnabled()&&empty()&&w.pedVehicle(1)==null,
   driver:entry.seated&&w.vehicleDriver(id)===1&&w.pedVehicle(1)===id,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },scenario);
 console.log('Car entry fire',scenario,JSON.stringify(result));
 expect(errors).toEqual([]);
 expect(result.accepted).not.toBe(7);
 expect(result.status).toBe(7);
 expect(result.faults).toEqual([]);
 if(scenario==='engine flame only'){
  expect(result).toMatchObject({health:249,engine:true,active:false,boarded:true,driver:true});
  expect(result.phases).toContain('getIn');
 }else{
  expect(result).toMatchObject({engine:false,active:true,boarded:false,free:true});
  expect(result.health).toBeGreaterThan(600);
  expect(result.done).toBeLessThan(500);
  if(scenario==='driver approaching'){
   expect(result.atFire).toBeGreaterThanOrEqual(.25);
   expect(result.distance).toBeLessThan(2);
  }else expect(result.distance).toBeLessThan(.1);
 }
});

test('IS_CAR_ON_FIRE reads same-tick attachments, engine damage and health independently',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const states=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id),out:any[]=[];
  const sample=()=>out.push([w.vehicleIsOnFire(id),car.engineStatus,w.vehicleHealth(id)]);
  const attach=()=>{const fire=w.startVehicleFire(id);sample();m.runtime.game.fires.removeScriptFire(fire);sample();};
  attach();
  w.setVehicleHealth(id,250);sample();
  w.setVehicleHealth(id,249);sample();
  w.setVehicleHealth(id,300);
  car.damage(60);sample();
  w.setVehicleHealth(id,1000);sample();
  attach();
  car.fix();sample();
  return out;
 });
 expect(states).toEqual([
  [true,0,1000],[false,0,1000],[false,0,250],[true,0,249],
  [true,225,240],[true,225,1000],[true,215,1000],[false,215,1000],[false,0,1000],
 ]);
});

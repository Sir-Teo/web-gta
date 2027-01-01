import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [armoured,scripted,name] of [
 [false,false,'an unqueried gang crew keeps both scanner identities and the shooter’s damage source after a fire exit'],
 [true,false,'a shot stopped by CJ’s armour identifies the dismounted shooter through SCM'],
 [false,true,'SCM identifies the gang shooter in his seat and after TASK_LEAVE_CAR'],
] as const)test(name,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.driveby()?.snapshot().ready&&g.pedestrians()?.snapshot().ready&&g.sim.player.grounded;
 });
 const result=await page.evaluate(async({armoured,scripted,leave,byPed,byWeapon,clearWeapon,clearSource})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),gang=g.driveby(),crowd=g.pedestrians(),view=crowd.playerPedScanner;
  const x=2499,z=1680,y=g.groundAt(x,z,30);
  if(y===null)throw Error('Missing Grove Street ground');
  const car=await g.fleet().spawnTrafficCar(492,{x,y,z},0);
  if(!car||!gang.adoptAttackCar(car,0))throw Error('Gang attack car unavailable');
  m.world.setScriptVehicleFrozen(car,true);
  g.sim.playerCanBeDamaged=false;
  await g.carEntry().clips.load(car.animGroup);
  const unit=gang.units.find((u:any)=>u.car===car);
  unit.driverHealth=74;unit.shooterHealth=62;
  const frame=()=>new Promise(requestAnimationFrame);
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await frame();
  const occupants=()=>view.references.filter((ref:any)=>ref?.body?.car===car);
  const seats=occupants(),driver=seats.find((r:any)=>r.body.seat==='driver'),shooter=seats.find((r:any)=>r.body.seat===0);
  if(!driver||!shooter)throw Error('Missing gang driver or passenger in CJ’s scan');
  const before={count:seats.length,unqueried:seats.every((r:any)=>m.peds.handleOf(r.body)===undefined),
   health:[driver.body.health,shooter.body.health]};
  // Observe the source carried by the actual gun trace into damage handling.
  const shot=gang.seatedShot,random=gang.random,hp=g.sim.player.health;
  let source:any;
  gang.seatedShot=(...args:any[])=>{
   if(args[3]===car)source=args[5]?.shooter;
   return shot(...args);
  };
  const armour=g.sim.player.armour=armoured?100:0;
  g.sim.playerCanBeDamaged=true;
  try{
   // Test damage attribution with a centred shot. An entire random
   // burst can miss CJ before the next burst timer expires.
   gang.random=()=>.5;
   const time=g.gameTimeMs();
   while(g.sim.player.health===hp&&g.sim.player.armour===armour&&g.gameTimeMs()-time<6000)await frame();
  }finally{gang.random=random;gang.seatedShot=shot;g.sim.playerCanBeDamaged=false;}
  const near=(a:any,b:any)=>!!a&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.001;
  const hit={hurt:g.sim.player.health<hp,absorbed:g.sim.player.armour<armour,weapon:g.sim.lastWeaponDamage,shooter:source?.damageSource===unit.shooter,
   credited:g.sim.lastDamageSource?.ped===unit.shooter,mounted:near(source?.mountedPosition(),car.worldPoint(car.seat('right')))};
  const w=m.runtime.world;
  const command=(op:number,...args:number[])=>{
   const space=new Uint8Array([op&255,op>>8,...args.flatMap(v=>[1,v&255,v>>8&255,v>>16&255,v>>24&255]),78,0]);
   const {thread}=m.runtime.start(0,[],{space});
   thread.usesMissionCleanup=false;thread.run(g.gameTimeMs(),20,1);
   return thread.condition as boolean;
  };
  let named;
  if(scripted){
   const vehicle=m.vehicles.handleFor(car,492),handle=w.pedInPassengerSeat(vehicle,0);
   named={handle,same:handle>1&&m.peds.entity(handle)===shooter.body,person:command(byPed,1,handle),source:w.pedLastDamagedBy(1)?.ped??null};
   w.givePedScriptedTask(handle,{kind:'leaveCar',vehicle},leave);
  }else{
   // A frozen chassis skips the normal heat and ignition step.
   m.world.setScriptVehicleFrozen(car,false);
   car.holdForEntry=true;
   car.health=249;
  }
  const exit=g.gameTimeMs();
  while(!((scripted||driver.body.actor)&&shooter.body.actor)&&g.gameTimeMs()-exit<4000)await frame();
  const old=view.references;
  while(view.references===old)await frame();
  const walkers=scripted?[shooter]:seats,people=walkers.map((r:any)=>r.body);
  const after={out:!!unit.shooterGone&&(scripted?occupants()[0]===driver&&!car.driverOut:car.driverOut),seated:occupants().length,
   projected:walkers.every((r:any)=>crowd.hasPed(r.body)&&view.entities[view.references.indexOf(r)]===r.body),
   unqueried:people.every((p:any)=>m.peds.handleOf(p)===undefined),
   same:seats.every((r:any)=>m.world.scriptPedCarried(r.body)?.driveScan===r),
   count:view.references.filter((r:any)=>people.includes(r?.body)).length,health:[driver.body.health,shooter.body.health],
   credited:g.sim.lastDamageSource?.ped===unit.shooter,
   tracked:!!shooter.body.actor&&near(source?.mountedPosition(),shooter.body.body.translation())};
  // GET_RANDOM_CHAR_IN_SPHERE can first name this shooter after dismount.
  // The earlier hit must resolve to the same CPed without another shot.
  const at=shooter.body.actor.player.position;
  const handle=named?.handle??w.randomPedInSphere(at.x,-at.z,at.y+1,.25,false,true,false);
  const adoption={handle,same:handle>1&&m.peds.entity(handle)===shooter.body,
   source:w.pedLastDamagedBy(1)?.ped??null};
  const read=()=>({person:command(byPed,1,handle),weapon:command(byWeapon,1,28)});
  const checks=[read()];
  if(armoured){
   command(clearWeapon,1);checks.push(read());
   command(clearSource,1);checks.push(read());
  }
  const slots=view.references;
  if(adoption.same)w.deletePed(handle);
  for(const p of people)if(crowd.hasPed(p))crowd.removeScripted(p);
  const gone=walkers.every((r:any)=>!slots.includes(r))&&!source?.mountedPosition();
  const cleared=w.pedLastDamagedBy(1)?.ped===undefined;
  while(view.references===slots)await frame();
  const ghosts=view.references.filter((r:any)=>r&&(walkers.includes(r)||people.includes(r.body)||r.body?.car===car&&r!==driver)).length;
  const remaining=occupants().map((r:any)=>r===driver?'driver':'other');
  return {before,hit,named,after,adoption,checks,gone,cleared,ghosts,remaining};
 },{armoured,scripted,leave:scmOpcode('TASK_LEAVE_CAR'),byPed:scmOpcode('HAS_CHAR_BEEN_DAMAGED_BY_CHAR'),byWeapon:scmOpcode('HAS_CHAR_BEEN_DAMAGED_BY_WEAPON'),
  clearWeapon:scmOpcode('CLEAR_CHAR_LAST_WEAPON_DAMAGE'),clearSource:scmOpcode('CLEAR_CHAR_LAST_DAMAGE_ENTITY')});
 console.log(JSON.stringify(result));
 expect(result.before).toEqual({count:2,unqueried:true,health:[74,62]});
 expect(result.hit).toEqual({hurt:!armoured,absorbed:armoured,weapon:28,shooter:true,credited:true,mounted:true});
 if(scripted)expect(result.named).toEqual({handle:result.adoption.handle,same:true,person:true,source:result.adoption.handle});
 expect(result.checks).toEqual(armoured?[{person:true,weapon:true},{person:true,weapon:false},{person:false,weapon:false}]:[{person:true,weapon:true}]);
 expect(result.after).toEqual({out:true,seated:scripted?1:0,projected:true,unqueried:!scripted,same:true,count:scripted?1:2,health:[74,62],credited:true,tracked:true});
 expect(result.adoption.same).toBe(true);
 expect(result.adoption.source).toBe(result.adoption.handle);
 expect(result.gone).toBe(true);
 expect(result.cleared).toBe(true);
 expect(result.ghosts).toBe(0);
 expect(result.remaining).toEqual(scripted?['driver']:[]);
});

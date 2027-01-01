import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function findPatrolBike(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.police()?.defaultPoliceCar()),{timeout:30000}).toBe(596);
 await page.evaluate(()=>{
  const g=(window as any).__game,p=g.police(),game=g.missionForProfiling().runtime.game;
  g.setWantedLevel(0);
  game.disableCopBikes=true;p.streamResponseModels();
  p.copBikeSwitchAt=p.seconds-1;
  game.disableCopBikes=false;p.streamResponseModels();
  p.fleet.patrolCarDue=()=>true;
  for(const car of p.fleet.cars)if(car.trafficOrigin&&!car.occupied)p.fleet.removeTrafficCar(car);
  g.traffic().nextCheck=0;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.traffic().motorcycleDrivers.some((d:any)=>d.bike.modelId===523&&d.bike.ambientRider&&d.distance>1);
 },undefined,{timeout:30000});
}

test('a player hit on an active patrol bike raises one star until the rider leaves',async({page})=>{
 test.setTimeout(90000);
 await findPatrolBike(page);
 const result=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const {bike}=g.traffic().motorcycleDrivers.find((d:any)=>d.bike.modelId===523&&d.bike.ambientRider);
  const hit=(by:object)=>{
   const before=bike.health;
   bike.damage(10,undefined,false,undefined,{weapon:28,byPlayer:true,by});
   return [bike.lawEnforcer,before-bike.health,r.game.wanted.level];
  };
  g.setWantedLevel(0);
  const mounted=hit({car:{}}),player=hit({player:true});
  g.setWantedLevel(3);
  const higher=hit({player:true});
  bike.releaseAmbientRider();
  g.setWantedLevel(0);
  const empty=hit({player:true});
  return {mounted,player,higher,empty,faults:g.state().subsystemFaults};
 });
 expect(result).toEqual({mounted:[true,10,0],player:[true,10,1],higher:[true,10,3],empty:[false,10,0],faults:[]});
});

test('a patrol motorcycle crash transfers the same wounded officer from traffic to the street',async({page})=>{
 test.setTimeout(90000);
 await findPatrolBike(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,traffic=g.traffic();
  const {bike,vitals}=traffic.motorcycleDrivers.find((d:any)=>d.bike.modelId===523&&d.bike.ambientRider);
  const {world}=g.sim,R=g.RAPIER,body=bike.body,view=g.pedestrians().playerPedScanner;
  const x=2483,z=1677,y=30,frame=()=>new Promise(requestAnimationFrame);
  world.createCollider(R.ColliderDesc.cuboid(18,.3,10).setTranslation(x+3,y-.3,z));
  world.createCollider(R.ColliderDesc.cuboid(.2,1.3,10).setTranslation(x+6,y+1.3,z));
  g.placePlayer(x,y+.025,z+5);
  body.setTranslation({x,y:y+.55,z},true);
  body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  body.setLinvel({x:0,y:0,z:0},true);
  body.setAngvel({x:0,y:0,z:0},true);
  m.world.setScriptVehicleFrozen(bike,true);
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await frame();
  const ref=view.references.find((r:any)=>r?.body===vitals);
  if(!ref||m.peds.handleOf(vitals)!==undefined)throw Error('Missing unqueried police rider');
  const vehicle=m.vehicles.handleFor(bike,523),driver=w.vehicleDriver(vehicle);
  if(driver<=1||m.peds.entity(driver)!==vitals)throw Error('Officer identity mismatch before crash');
  w.setPedHealth(driver,81);m.peds.setArmour(driver,18);
  w.freezeVehiclePosition(vehicle,false);
  // A square wall strike, without a roll-induced fall or another vehicle.
  body.setEnabledRotations(false,false,false,true);
  body.setLinvel({x:24,y:0,z:0},true);
  const before=bike.health,hit=g.gameTimeMs();
  while(ref.body===vitals&&g.gameTimeMs()-hit<2600)await frame();
  const ped=ref.body,clip=ped.view?.reactionName,down=ped.down>0,after=g.gameFrame();
  while(g.gameFrame()-after<19)await frame();
  return {loss:before-bike.health,seat:bike.ambientRider,seated:!!traffic.motorcyclistInSeat(bike),driver:w.vehicleDriver(vehicle),
   transfer:ped!==vitals&&ped.lastVehicle===bike&&g.pedestrians().hasPed(ped),same:m.peds.entity(driver)===ped&&!m.peds.rideOf(driver),
   scanned:view.entities[view.references.indexOf(ref)]===ped,officer:ped.officer,model:ped.modelRef,clip,down,
   hp:m.peds.healthOf(driver),armour:m.peds.armourOf(driver),weapon:w.pedLastWeaponDamage(driver),
   source:w.pedLastDamagedBy(driver)?.vehicle===vehicle,faults:g.state().subsystemFaults};
 });
 console.log('Highway patrol crash',result);
 expect(result.loss).toBeGreaterThan(0);
 expect(result).toMatchObject({seat:false,seated:false,driver:-1,transfer:true,same:true,scanned:true,
  officer:true,model:'lapdm1',clip:'ko_skid_back',down:true,armour:18,weapon:54,source:true,faults:[]});
 expect(result.hp).toBeLessThan(81);
 expect(result.hp).toBeGreaterThan(5);
});

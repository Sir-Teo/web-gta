import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CJ scans both patrol officers before a driver query and keeps the unqueried partner through a round trip',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.police()?.paths&&g.police().defaultPoliceCar()===596&&g.pedestrians()?.catalog;
 });
 const initial=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),police=g.police(),view=g.pedestrians().playerPedScanner;
  const x=2499,z=1680,y=g.groundAt(x,z,30),{random,canSpawn}=police;
  if(y===null)throw Error('No patrol car support');
  // Force the ordinary zero-star partner draw and allow the patrol to spawn in view.
  let car;
  try{
   police.random=()=>.25;
   police.canSpawn=()=>true;
   car=await police.spawnPatrol({x,y,z},Math.PI/2);
  }finally{police.random=random;police.canSpawn=canSpawn;}
  if(!car)throw Error('No Grove Street patrol car');
  m.world.setScriptVehicleFrozen(car,true);
  const unit=police.units.find((u:any)=>u.car===car);
  const start=g.gameFrame();
  while(g.gameFrame()-start<19)await new Promise(requestAnimationFrame);
  const seats=view.references.filter((r:any)=>r?.body?.car===car);
  const driver=seats.find((r:any)=>r.body.seat==='driver'),partner=seats.find((r:any)=>r.body.seat===0);
  g.scanPatrol={car,unit,driver,partner};
  return {crew:unit.seats.filter(Boolean).length,count:seats.length,both:!!driver&&!!partner,
   unqueried:seats.every((r:any)=>m.peds.handleOf(r.body)===undefined),
   hidden:seats.every((r:any)=>view.entities[view.references.indexOf(r)]===undefined)};
 });
 console.log(JSON.stringify(initial));
 expect(initial).toEqual({crew:2,count:2,both:true,unqueried:true,hidden:true});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,police=g.police(),crowd=g.pedestrians();
  const {car,unit,driver,partner}=g.scanPatrol,view=crowd.playerPedScanner,slots=view.references;
  const frame=()=>new Promise(requestAnimationFrame);
  const vehicle=m.vehicles.handleFor(car,car.modelId),id=w.vehicleDriver(vehicle),body=m.peds.entity(id);
  const seatCount=()=>view.references.filter((r:any)=>r?.body?.car===car).length;
  const query={same:id>1&&body===driver.body&&m.world.scriptPedCarried(body)?.driveScan===driver,
   inPlace:slots===view.references&&slots.includes(driver)&&slots.includes(partner),count:seatCount()};
  // Let the native passenger exit complete before the unit recalls its crew.
  const list=police.crew.list;
  let foot;
  try{
   police.crew.list=()=>[];
   police.beginExit(unit,1);
   const start=g.gameTimeMs();
   while(!partner.body.officer&&g.gameTimeMs()-start<6000)await frame();
   const old=view.references;
   while(view.references===old)await frame();
   const walker=partner.body,index=view.references.indexOf(partner);
   foot={present:!!walker.officer&&crowd.hasPed(walker)&&!unit.seats[1],
    projected:index>=0&&view.entities[index]===walker,same:m.world.scriptPedCarried(walker)?.driveScan===partner,
    unqueried:m.peds.handleOf(walker)===undefined,count:seatCount()};
  }finally{police.crew.list=list;}
  const start=g.gameTimeMs();
  while(!unit.seats[1]&&g.gameTimeMs()-start<12000)await frame();
  const old=view.references;
  while(view.references===old)await frame();
  const index=view.references.indexOf(partner),rider=partner.body;
  const back={seated:unit.seats[1]&&rider.car===car&&rider.seat===0,
   hidden:index>=0&&view.entities[index]===undefined,same:m.world.scriptPedCarried(rider)?.driveScan===partner,
   unqueried:m.peds.handleOf(rider)===undefined,count:seatCount(),
   driver:view.references.includes(driver)&&w.vehicleDriver(vehicle)===id&&m.peds.entity(id)===driver.body};
  return {query,foot,back};
 });
 console.log(JSON.stringify(result));
 expect(result.query).toEqual({same:true,inPlace:true,count:2});
 expect(result.foot).toEqual({present:true,projected:true,same:true,unqueried:true,count:1});
 expect(result.back).toEqual({seated:true,hidden:true,same:true,unqueried:true,count:2,driver:true});
});

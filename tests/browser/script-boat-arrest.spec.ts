import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const driver of ['NPC','CJ'])test('06E4 fires on the Speeder with '+driver+' at the helm',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error'&&e.text().includes('Subsystem fault'))errors.push(e.text());});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({driver,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame);
  // Isolate the arrest task on a fixed broadside, away from wave motion.
  const x=2501,z=1680,y=g.groundAt(x,z,30);
  const id=m.vehicles.create(452,{x,y:-z,z:y+1},0);
  await m.vehicles.whenSettled(id);
  const boat=m.vehicles.entity(id);
  w.freezeVehiclePosition(id,true);
  w.setVehicleHeading(id,0);
  const target=driver==='CJ'?1:m.peds.createInCar(4,24,id,'driver');
  if(target===1)w.warpPedIntoCar(1,id);
  const actor=m.peds.create(6,'LAPD1',{x:x-9,y:-z,z:g.groundAt(x-9,z,y+5)});
  const ready=g.gameTimeMs()+7000;
  while(!m.peds.entity(actor)||w.vehicleDriver(id)!==target){
   if(g.gameTimeMs()>ready)throw Error('Missing driver or officer');
   await frame();
  }
  g.setWantedLevel(0);
  const cop=m.peds.entity(actor),start=g.gameTimeMs(),health=boat.health;
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  while(g.gameTimeMs()-start<9500&&boat.health===health)await frame();
  const order=cop.order;
  const hit={order:order?.kind,suspect:order?.target===target,weapon:cop.weaponType,ammo:cop.totalAmmo,
   phase:cop.order?.attack?.phase,body:cop.order?.attack?.car.car.body===boat.body,
   damage:health-boat.health,driver:w.vehicleDriver(id)===target};
  w.warpPedFromCarToCoord(target,x-5,-z+5,y);
  const exit=g.gameTimeMs();
  while(g.gameTimeMs()-exit<600)await frame();
  return {...hit,released:w.pedVehicle(target)!==id,followed:!!order&&cop.order===order&&
   !order.attack&&order.target===target,skipped:m.snapshot().skipped};
 },{driver,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log(driver,result);
 expect(errors).toEqual([]);
 expect(result).toMatchObject({order:'arrestPed',suspect:true,body:true,weapon:22,driver:true,released:true,followed:true,skipped:[]});
 expect(result.damage).toBeGreaterThan(0);
 expect(result.ammo).toBeLessThan(10);
});

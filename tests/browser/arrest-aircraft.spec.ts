import {test,expect} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,pilot] of [[487,'NPC'],[520,'CJ']] as const)
test('06E4 follows '+pilot+' from foot combat into aircraft '+model,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({model,pilot,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const frame=()=>new Promise(requestAnimationFrame);
  const x=2501,z=1680,y=g.groundAt(x,z,30);
  const id=m.vehicles.create(model,{x,y:-z,z:y+2},0);
  await m.vehicles.whenSettled(id);
  const aircraft=m.vehicles.entity(id);
  w.freezeVehiclePosition(id,true);
  const target=pilot==='CJ'?1:m.peds.create(4,'MALE01',{x:x-4,y:-z,z:y});
  const actor=m.peds.create(6,'LAPD1',{x:x-12,y:-z,z:g.groundAt(x-12,z,y+5)});
  const ready=g.gameTimeMs()+8000;
  while(!m.peds.entity(actor)||target!==1&&!m.peds.entity(target)){
   if(g.gameTimeMs()>ready)throw Error('Missing pilot or officer');
   await frame();
  }
  g.setWantedLevel(0);
  w.givePedWeapon(actor,22,35);
  w.givePedWeapon(actor,3,1);
  w.givePedScriptedTask(actor,{kind:'arrestPed',target},arrest);
  const cop=m.peds.entity(actor);
  while(!cop.order?.footCombat&&g.gameTimeMs()<ready)await frame();
  if(!cop.order?.footCombat||cop.weaponType!==3)throw Error('Expected foot combat with a nightstick');
  const order=cop.order;
  w.warpPedIntoCar(target,id);
  const boarded=g.gameTimeMs(),health=aircraft.health;
  while(g.gameTimeMs()-boarded<8000&&aircraft.health===health&&cop.order===order)await frame();
  return {same:cop.order===order,target:order.attack?.car.car.body===aircraft.body,weapon:cop.weaponType,
   driver:w.vehicleDriver(id)===target,damage:health-aircraft.health,skipped:m.snapshot().skipped};
 },{model,pilot,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('Aircraft arrest',model,result);
 expect(errors).toEqual([]);
 expect(result).toMatchObject({same:true,target:true,weapon:22,driver:true,skipped:[]});
 expect(result.damage).toBeGreaterThan(0);
});

import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [mode,title] of [
 ['walls','cannot pull through two obstructions, then uses the clear right side'],
 ['protected','leaves a protected driver seated until the flag clears'],
 ['pillion','does not substitute the driver when CJ is the pillion'],
] as const)test('06E4 on an NRG-500 '+title,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({mode,arrest})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians(),mount=g.bikeMount();
  const wait=async(done:()=>boolean,ms=5000)=>{
   const end=g.gameTimeMs()+ms;
   while(!done()&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),pillion=mode==='pillion';
  const driver=pillion?m.peds.createInCar(4,'MALE01',id,'driver'):1;
  await mount.clips.load(bike.assets.animGroup);
  await wait(()=>!pillion||!!m.peds.entity(driver));
  const original=pillion?m.peds.entity(driver):undefined;
  if(pillion)w.warpPedIntoCarAsPassenger(1,id,0);else w.warpPedIntoCar(1,id);
  const held=()=>w.pedVehicle(1)===id&&w.vehicleDriver(id)===driver&&(pillion?
   original&&m.peds.entity(driver)===original&&!bike.occupied&&bike.playerPassengerSeat===1&&w.pedInPassengerSeat(id,0)===1:bike.occupied);
  await wait(()=>held()&&bike.canStepOut()&&bike.audio.contactWheels);
  if(!held()||!bike.canStepOut())throw Error('Missing stationary rider');
  w.freezeVehiclePosition(id,true);
  const p=bike.body.translation();
  // Start closer to the left side. In the obstruction case leave a path
  // around the front wheel to the alternate approach.
  const officer=m.peds.create(6,'LAPD1',mode==='walls'?{x:p.x-.3,y:-p.z+2.5,z:-100}:{x:p.x-2,y:-p.z,z:-100});
  await wait(()=>!!m.peds.entity(officer));
  const cop=m.peds.entity(officer);
  const route=()=>mount.driverApproach(bike,bike.seat(),cop.actor.player.position)?.side;
  const before=route();
  const block=(side:string)=>{
   const at=mount.exitPoint(bike,side,false,1,true);
   return g.sim.world.createCollider(g.RAPIER.ColliderDesc.cuboid(.14,1,.14).setTranslation(at.x,at.y+.55,at.z));
  };
  let right,alternate;
  if(mode==='walls'){
   block('left');
   await wait(()=>route()==='right');
   alternate=route();
   right=block('right');
   await wait(()=>!route());
  }
  if(mode==='protected')w.setPedCantBeDraggedOut(1,true);
  const initial=route();
  w.givePedWeapon(officer,3,1);
  w.givePedScriptedTask(officer,{kind:'arrestPed',target:1},arrest);
  const started=g.gameTimeMs();
  let active=false,stayed=true,attempted=false;
  await wait(()=>{
   active||=cop.order?.kind==='arrestPed'&&cop.order.target===1;
   stayed&&=!!held();
   attempted||=mount.phase==='jacked'||!!cop.order?.bike||/^bike_elbow/.test(cop.view.reactionName);
   return g.gameTimeMs()-started>=2500;
  });
  const denied={active,stayed,attempted,arrested:g.state().wanted.arrested};
  if(pillion)return {before,initial,denied};
  if(right)g.sim.world.removeCollider(right,true);
  else w.setPedCantBeDraggedOut(1,false);
  await wait(()=>!!route());
  const opened=route();
  let clip;
  await wait(()=>{
   if(/^bike_elbow/.test(cop.view.reactionName))clip??=cop.view.reactionName;
   return !held();
  },8000);
  return {before,initial,alternate,denied,opened,clip,released:!held(),last:cop.order?.bike?.phase};
 },{mode,arrest:scmOpcode('TASK_CHAR_ARREST_CHAR')});
 console.log('bike guard',mode,JSON.stringify(result));
 expect(result.before).toBe('left');
 expect(result.initial).toBe(mode==='walls'?undefined:'left');
 expect(result.denied).toEqual({active:true,stayed:true,attempted:false,arrested:false});
 if(mode!=='pillion'){
  if(mode==='walls')expect(result).toMatchObject({alternate:'right',opened:'right'});
  expect(result.clip).toBe(mode==='walls'?'bike_elbowr':'bike_elbowl');
  expect(result.released).toBe(true);
 }
});

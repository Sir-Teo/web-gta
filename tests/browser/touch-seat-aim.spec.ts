import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
test.use({hasTouch:true});
for(const mode of ['driver','lone passenger','driven passenger','facing away','short range'])test(`touch aim reports the targeted rider to the script (${mode})`,async({page})=>{
 test.setTimeout(65000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.placePlayer(2470,g.groundAt(2470,1676,20)+.025,1676);
 });
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(async mode=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,guns=g.weapons(),p=w.pedPosition(1);
  guns.inventory.give(22,60);guns.inventory.select(22);
  g.turnPlayer(Math.PI/2);g.render().yaw=-Math.PI/2;
  const id=m.vehicles.create(492,{x:p.x+9,y:p.y,z:p.z},0);
  await m.vehicles.whenSettled(id);
  const car=m.vehicles.entity(id);
  w.setVehicleHeading(id,mode==='facing away'?270:90);w.freezeVehiclePosition(id,true);
  const passenger=mode==='lone passenger'||mode==='driven passenger';
  const ped=m.peds.createInCar(4,'MALE01',id,passenger?0:'driver');
  const driver=mode==='driven passenger'?m.peds.createInCar(4,'MALE01',id,'driver'):undefined;
  while(!guns.ready||!m.peds.entity(ped)||driver&&!m.peds.entity(driver))await new Promise(requestAnimationFrame);
  w.setPedIsTargetPriority(ped,true);
  if(driver)w.setPedNeverTargeted(driver,true);
  if(mode==='short range')w.setPedSenseRange(ped,4);
  let seen=false;
  const clear=m.world.clearScriptPedEvents;
  m.world.clearScriptPedEvents=()=>{
   if(w.getCharHighestPriorityEvent(ped)===31)seen=true;
   clear();
  };
  const matches=()=>guns.automaticAimTargets(guns.inventory.info(22)).filter((t:any)=>t.vehicleBody===car.body.handle);
  g.__seatAim=()=>{
   const candidates=matches(),lock=g.render().aimAssist,p=candidates[0]?.position;
   return {locked:candidates.length===1&&!!lock&&Math.hypot(lock.x-p.x,lock.y-p.y,lock.z-p.z)<.1,seen};
  };
 },mode);
 await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch'});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,end=g.gameTimeMs()+900;
  while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  return g.__seatAim();
 });
 expect(result).toEqual({locked:true,seen:mode==='driver'||mode==='lone passenger'});
});

import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:667,height:375}});

for(const [control,turn] of [[true,65],[false,65],[true,25]] as const)
test(`05CA rear approach with the stick ${turn}° off course and controls ${control?'enabled':'disabled'}`,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const actors=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=m.vehicles.create(461,{x:2501,y:-1680,z:-100},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  const deadline=g.gameTimeMs()+7000;
  while(!bike.body.isEnabled()||!m.peds.entity(driver)||!g.sim.player.grounded){
   if(g.gameTimeMs()>deadline)throw Error('Bike, driver or CJ did not settle');
   await new Promise(requestAnimationFrame);
  }
  w.freezeVehiclePosition(id,true);
  // Start 9 m east of the bike looking west. Apply the touch before
  // handing control to the script so the same stick is held in both cases.
  w.freezePedPosition(1,true);
  return {id,driver};
 });
 const zone=page.locator('.touch-stick-zone'),area=(await zone.boundingBox())!;
 const travel=Number(await zone.getAttribute('data-travel')),angle=turn*Math.PI/180;
 const x=area.x+area.width/2,y=area.y+area.height/2;
 const client=await page.context().newCDPSession(page);
 await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
 await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x+travel*Math.sin(angle),y:y-travel*Math.cos(angle)}]});
 const approach=await page.evaluate(async({id,control})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const sim=g.sim,start=sim.player.position.x;
  w.freezePedPosition(1,false);
  sim.player.heading=-Math.PI/2;
  w.setCameraBehindPlayer();
  w.setPlayerControl(0,control);
  w.givePedScriptedTask(1,{kind:'enterCarAsPassenger',vehicle:id,time:-1,seat:-1},0x05ca);
  // Observe every physics step. The task sees the pad before sim.step,
  // and the player heading at this point is still the incoming heading.
  const step=sim.step;
  let elapsed=0,doneAt:number|undefined,held=false,advance=0,angle=0;
  sim.step=function(dt:number,...args:any[]){
   elapsed+=dt;
   if(w.scriptTaskStatus(1,0x05ca)===7)doneAt??=elapsed;
   if(elapsed>.48&&elapsed<.5){
    const pad=m.runtime.game.pads.pads[0],yaw=g.render().yaw;
    // The SCM pad reports negative Y for forward. Rotate its vector
    // into world space before comparing against CJ's current heading.
    const dx=pad.leftStickX*Math.cos(yaw)+pad.leftStickY*Math.sin(yaw);
    const dz=-pad.leftStickX*Math.sin(yaw)+pad.leftStickY*Math.cos(yaw);
    held=Math.hypot(dx,dz)>96;
    angle=Math.acos(Math.cos(Math.atan2(dx,dz)-sim.player.heading))*180/Math.PI;
    advance=start-sim.player.position.x;
   }
   return step.call(this,dt,...args);
  };
  const startMs=g.gameTimeMs();
  try{
   // Release before the follow camera starts trailing the turn and
   // changes the angle of an otherwise stationary thumb.
   while(g.gameTimeMs()-startMs<700)await new Promise(requestAnimationFrame);
  }finally{sim.step=step;}
  return {held,angle,advance,doneAt,earlyMount:mount.active||w.pedVehicle(1)===id};
 },{...actors,control});
 await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const result=await page.evaluate(async({id,driver})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const bike=m.vehicles.entity(id),original=m.peds.entity(driver),deadline=g.gameTimeMs()+10000;
  let mounted=false,sameDriver=true,finished:number|undefined;
  while(g.gameTimeMs()<deadline){
   await new Promise(requestAnimationFrame);
   mounted||=mount.phase==='mount'&&mount.bike===bike;
   sameDriver&&=w.vehicleDriver(id)===driver&&m.peds.entity(driver)===original&&!bike.occupied;
   if(w.scriptTaskStatus(1,0x05ca)===7)finished??=g.gameTimeMs();
   if(finished!==undefined&&g.gameTimeMs()>finished+500)break;
  }
  return {sameDriver,mounted,passenger:w.pedInPassengerSeat(id,0)===1,finished:finished!==undefined,
   seated:w.pedVehicle(1)===id,collider:g.sim.playerCollider.isEnabled(),faults:g.state().subsystemFaults};
 },actors);
 await test.info().attach('stick measurement',{body:JSON.stringify({turn,control,...approach,...result}),contentType:'application/json'});
 const cancel=control&&turn>45;
 expect(errors).toEqual([]);
 expect(approach).toMatchObject({held:true,earlyMount:false});
 expect(approach.advance).toBeGreaterThan(.25);
 expect(approach.angle>45).toBe(turn>45);
 if(cancel){
  expect(approach.doneAt).toBeGreaterThan(.5);
  expect(approach.doneAt).toBeLessThan(.56);
 }else expect(approach.doneAt).toBeUndefined();
 expect(result).toMatchObject({sameDriver:true,mounted:!cancel,passenger:!cancel,seated:!cancel,collider:cancel,finished:true,faults:[]});
});

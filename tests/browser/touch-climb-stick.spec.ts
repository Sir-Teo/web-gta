import {test,expect} from '@playwright/test';
import {endStoryMission,stopDrawing} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('a touch drag can drop from a ledge even with Auto Climb off',async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steeringChosen:true,autoClimb:false})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);await stopDrawing(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold&&g.state().climbReady;});
 const start=await page.evaluate(()=>{
  const g=(window as any).__game,s=g.sim,R=g.RAPIER;
  const {x,y,z}=s.player.position,before=s.climbsFinished;
  g.placePlayer(x,y+8,z);g.turnPlayer(0);s.player.grounded=true;
  const wall=s.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,y+9.5,z+1.25));
  s.world.createCollider(R.ColliderDesc.cuboid(2,1.5,.6),wall);s.world.step();
  const hold=g.testClimb();
  s.step(1/60,{x:0,y:0,cameraYaw:0,sprint:false,jump:true,jumpHeld:false});
  return {before,hold,active:s.climbing};
 });
 console.log('start',start);
 expect(start.active).toBe(true);
 const read=()=>page.evaluate(()=>{const g=(window as any).__game,s=g.sim;return {clip:s.climb?.anim?.clip,active:s.climbing,count:s.climbsFinished,faults:g.state().subsystemFaults};});
 await expect.poll(read,{timeout:3000}).toMatchObject({clip:'CLIMB_idle'});
 const zone=page.locator('.touch-stick-zone'),box=(await zone.boundingBox())!,travel=Number(await zone.getAttribute('data-travel'));
 const finger={id:1,x:box.x+box.width*.5,y:box.y+box.height*.45};
 const session=await page.context().newCDPSession(page);
 const send=(type:'touchStart'|'touchMove'|'touchEnd',touchPoints:typeof finger[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
 try{
  await send('touchStart',[finger]);await send('touchMove',[{...finger,y:finger.y-travel}]);
  await expect.poll(read,{timeout:5000}).toMatchObject({clip:'CLIMB_idle'});
  await send('touchMove',[{...finger,y:finger.y+travel*.18}]);
  await page.waitForTimeout(120);expect(await read()).toMatchObject({clip:'CLIMB_idle'});
  await send('touchMove',[{...finger,y:finger.y+travel*.37}]);
  await expect.poll(read,{timeout:2200}).toMatchObject({active:false,count:start.before,faults:[]});
  console.log('release',travel,await read());
 }finally{await send('touchEnd',[]);await session.detach();}
});

import {expect,test} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Bike School unlocks Wheelie after riding the 180 around the cones on touch',async({page})=>{
 test.setTimeout(85000);
 await page.addInitScript(()=>localStorage.setItem('grove-touch-v1',JSON.stringify({steering:'stick',steeringChosen:true})));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&!g.state().terrainHold;});
 await page.evaluate(city=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.globals.setInt32(2162*4,2,true);r.loadAndLaunchMission(120);
 },STAT_CITY_UNLOCKED);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),b=g.fleet().occupiedBike;
  const global=(offset:number)=>m.runtime.globals.getInt32(offset,true);
  const q=b?.body.rotation(),p=b?.body.translation();
  return {lesson:global(988),gate:global(1096),record:global(8668),unlocked:global(8648),faults:g.state().subsystemFaults,
   control:m.playerControl,x:p?.x,z:p?.z,speed:b?.speed(),steer:b?.steer,
   heading:q?Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y)):0};
 });
 await page.locator('[data-code=MenuSelect]').tap({timeout:24000});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet()?.occupiedBike&&g.missionForProfiling().playerControl;},undefined,{timeout:22000});
 const start=await read();
 expect(start.lesson).toBe(2);
 const session=await page.context().newCDPSession(page);
 const center=async(name:string,id:number)=>{
  const box=(await page.getByRole('button',{name,exact:true}).boundingBox({timeout:6500}))!;
  return {id,x:box.x+box.width/2,y:box.y+box.height/2};
 };
 const gas=await center('Gas',1),brake=await center('Brake',2),hand=await center('H-brake',3);
 const zone=page.locator('.touch-stick-zone'),box=(await zone.boundingBox())!;
 const finger={id:4,x:box.x+box.width*.45,y:box.y+box.height*.34},travel=Number(await zone.getAttribute('data-travel'));
 const send=(type:'touchStart'|'touchMove'|'touchEnd',touchPoints:typeof gas[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
 let pressing=gas,accelerate=false,returning=false,stop=false,last=0;
 try{
  await send('touchStart',[gas,finger]);
  for(;;){
   const a=await read();
   if(!a.control)break;
   const x=a.x-start.x,z=a.z-start.z;
   let pedal,turn;
   if(!a.gate){
    // Approach just to the right of the three centre cones at 74, 78 and 82 m.
    const error=a.heading-Math.PI-Math.atan2(1.38-x,Math.max(12,52-z));
    const correction=Math.atan2(Math.sin(error),Math.cos(error));
    turn=Math.min(.23,Math.max(-.23,3.7*(correction-.15*a.steer)));
    pedal=z>68?brake:gas;
   }else{
    // Hold full lock through the slide. Unwind before reaching the
    // return heading and aim the stick back at the original mark.
    if(a.speed<=4.5)accelerate=true;
    if(Math.abs(a.heading)<.51)returning=true;
    if(returning&&z<16)stop=true;
    const error=a.heading-Math.atan2(x,Math.max(7,z));
    turn=returning?Math.max(-1,Math.min(1,1.7*(error-.27*a.steer))):1;
    pedal=stop?brake:accelerate?gas:hand;
   }
   const thumb={...finger,x:finger.x+travel*turn};
   if(pedal!==pressing){await send('touchEnd',[pressing]);await send('touchStart',[pedal,thumb]);pressing=pedal;}
   if(last!==turn){await send('touchMove',[pedal,thumb]);last=turn;}
   await page.waitForTimeout(16);
  }
 }finally{await send('touchEnd',[]);await session.detach();}
 expect(returning).toBe(true);
 await expect.poll(read,{timeout:7000}).toMatchObject({unlocked:3,faults:[]});
 expect((await read()).record).toBeGreaterThanOrEqual(70);
});

import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({isMobile:true,hasTouch:true,viewport:{width:667,height:375}});

test('CJ can climb both Jefferson motel flights in the stance used by DRUGS4',async({page},info)=>{
 test.setTimeout(115000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.switchEntryExit('MOTEL1',true);
  w.setPedCoordinates(1,2232.87,-1159.71,24.94);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.terrainForProfiling()?.area===15&&g.entryExits().state===0&&g.state().fadeAlpha===0&&g.sim.player.grounded;
 },undefined,{timeout:30000});
 // Stage the foot of the stairs once. The two flights turn through
 // a right angle. Only change the camera and walk after this point.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2221,-1147,1024.8));
 await page.waitForFunction(()=>{
  const p=(window as any).__game.sim.player;
  return p.grounded&&Math.abs(p.position.z-1147)<.1&&p.position.y<1025;
 });
 await page.getByRole('button',{name:'Crouch',exact:true}).tap();
 await page.waitForFunction(()=>(window as any).__game.sim.player.crouched);
 for(const [heading,axis,goal,height] of [
  [Math.PI,'z',1139.4,1026.8],[Math.PI/2,'x',2226.2,1028.8],
 ] as const){
  await page.evaluate(a=>(window as any).__game.turnPlayer(a),heading);
  await page.keyboard.down('KeyW');
  try{
   await page.waitForFunction(({axis,goal})=>{
    const p=(window as any).__game.sim.player.position;
    return axis==='z'?p.z<goal:p.x>goal;
   },{axis,goal},{timeout:6500});
  }finally{await page.keyboard.up('KeyW');}
  const top=await page.evaluate(()=>{
   const g=(window as any).__game,p=g.sim.player;
   return {crouched:p.crouched,grounded:p.grounded,y:p.position.y,faults:g.state().subsystemFaults};
  });
  expect(top).toMatchObject({crouched:true,grounded:true,faults:[]});
  expect(top.y).toBeCloseTo(height,1);
  await page.screenshot({path:info.outputPath('landing-'+axis+'.png')});
 }
 expect(errors).toEqual([]);
});

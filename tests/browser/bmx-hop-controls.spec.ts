import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('all vehicle fire inputs charge and release a BMX hop',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded,undefined,{timeout:45000});
 await endStoryMission(page);
 const handle=await page.evaluate(()=>{
  const game=(window as any).__game,position=game.sim.player.position;
  return game.missionForProfiling().vehicles.create(481,{x:position.x+3,y:-position.z,z:-100},0) as number;
 });
 await page.waitForFunction(handle=>(window as any).__game.missionForProfiling().vehicles.entity(handle)?.body.isEnabled(),handle);
 await page.evaluate(handle=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCar(1,handle),handle);
 await page.locator('canvas.world').hover({position:{x:400,y:300}});
 const input=[
  {label:'left Ctrl',down:()=>page.keyboard.down('ControlLeft'),up:()=>page.keyboard.up('ControlLeft')},
  {label:'right Ctrl',down:()=>page.keyboard.down('ControlRight'),up:()=>page.keyboard.up('ControlRight')},
  {label:'left mouse',down:()=>page.mouse.down(),up:()=>page.mouse.up()},
 ];
 const bike=()=>page.evaluate(()=>{
  const bike=(window as any).__game.fleet().occupiedBike;
  return {charge:bike.controlJump as number,y:bike.body.translation().y as number};
 });
 await page.waitForFunction(()=>{
  const bike=(window as any).__game.fleet().occupiedBike;
  return bike?.constructor.hopClipSeconds?.(bike.modelId)>0&&Math.abs(bike.body.linvel().y)<.05;
 });
 for(const {label,down,up} of input){
  const start=(await bike()).y;
  await down();
  try{
   await expect.soft.poll(async()=>(await bike()).charge,{message:`${label} charges a hop`,timeout:2500}).toBeGreaterThan(5);
  }finally{await up();}
  await expect.soft.poll(async()=>(await bike()).y-start,{message:`releasing ${label} lifts the bike`,timeout:2500,intervals:[25]}).toBeGreaterThan(.15);
  await expect.poll(async()=>Math.abs((await bike()).y-start),{timeout:5000}).toBeLessThan(.05);
 }
 expect(errors).toEqual([]);
});

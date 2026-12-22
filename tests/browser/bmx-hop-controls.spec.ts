import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

/** INTRO1's help gives the hop to VEHICLE_FIREWEAPON_ALT: L1, and Left Ctrl on the PC. The fire button (circle, the left
 * mouse button and Right Ctrl) shoots and nothing else. */
test('the alternate fire charges and releases a BMX hop, and the fire button only fires',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{const w=window as any;
  w.__pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[w.__pad]});});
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
 const pad=(index:number,on:boolean)=>page.evaluate(({index,on})=>{(window as any).__pad.buttons[index]={pressed:on,value:on?1:0};},{index,on});
 const input=[
  {label:'left Ctrl',hops:true,down:()=>page.keyboard.down('ControlLeft'),up:()=>page.keyboard.up('ControlLeft')},
  {label:'L1',hops:true,down:()=>pad(4,true),up:()=>pad(4,false)},
  {label:'right Ctrl',hops:false,down:()=>page.keyboard.down('ControlRight'),up:()=>page.keyboard.up('ControlRight')},
  {label:'left mouse',hops:false,down:()=>page.mouse.down(),up:()=>page.mouse.up()},
  {label:'circle',hops:false,down:()=>pad(1,true),up:()=>pad(1,false)},
 ];
 // The script's pad as the running game last built it: 255 while a button is down.
 const scriptPad=()=>page.evaluate(()=>{const p=(window as any).__game.missionForProfiling().runtime.game.pads.pads[0];return {circle:p.circle as number,leftShoulder1:p.leftShoulder1 as number};});
 const bike=()=>page.evaluate(()=>{
  const bike=(window as any).__game.fleet().occupiedBike;
  return {charge:bike.controlJump as number,y:bike.body.translation().y as number};
 });
 await page.waitForFunction(()=>{
  const bike=(window as any).__game.fleet().occupiedBike;
  return bike?.constructor.hopClipSeconds?.(bike.modelId)>0&&Math.abs(bike.body.linvel().y)<.05;
 });
 for(const {label,hops,down,up} of input){
  // A press during the last hop's fade starts nothing, whichever button it is.
  await expect.poll(async()=>(await bike()).charge,{timeout:5000}).toBe(0);
  const start=(await bike()).y;
  await down();
  if(!hops){
   try{
    // Wait until the game has read the button, then for longer than a hop takes to show a charge.
    await expect.poll(scriptPad,{message:`${label} reaches the game`,timeout:5000}).toEqual({circle:255,leftShoulder1:0});
    const seen=await page.evaluate(async()=>{const g=(window as any).__game,from=g.state().tick;let charge=0;
     while(g.state().tick<from+30){await new Promise(requestAnimationFrame);charge=Math.max(charge,g.fleet().occupiedBike.controlJump);}return charge;});
    expect.soft(seen,`${label} charges no hop`).toBe(0);
   }finally{await up();}
   await expect.poll(async()=>(await scriptPad()).circle,{timeout:5000}).toBe(0);
   continue;
  }
  try{
   await expect.soft.poll(async()=>(await bike()).charge,{message:`${label} charges a hop`,timeout:2500}).toBeGreaterThan(5);
  }finally{await up();}
  await expect.soft.poll(async()=>(await bike()).y-start,{message:`releasing ${label} lifts the bike`,timeout:2500,intervals:[25]}).toBeGreaterThan(.15);
  await expect.poll(async()=>Math.abs((await bike()).y-start),{timeout:5000}).toBeLessThan(.05);
 }
 await page.waitForFunction(()=>{
  const b=(window as any).__game.fleet().occupiedBike,w=b.wheelContacts();
  return w.front&&w.rear&&Math.abs(b.body.linvel().y)<.05&&!b.controlJump;
 });
 // Keep a single, grounded pose so only the live stats and the number
 // of unsupported steps can change the impulse between samples.
 const launches=await page.evaluate(()=>{
  const g=(window as any).__game,b=g.fleet().occupiedBike,stats=g.missionForProfiling().runtime.game.stats;
  const sample=()=>{
   const v=b.body.linvel(),w=b.body.angvel();
   b.launchBunnyHop(25);
   const next=b.body.linvel();
   b.body.setLinvel(v,true);b.body.setAngvel(w,true);
   return Math.hypot(next.x-v.x,next.y-v.y,next.z-v.z);
  };
  stats.set(21,1000);stats.set(230,0);
  const heavy=sample();
  stats.set(230,1000);
  const trained=sample();
  const support=b.tyreSupport;
  try{
   b.tyreSupport=()=>undefined;
   for(let i=0;i<4;i++)b.beforeStep(1/60);
   const brief=sample();
   b.beforeStep(1/60);
   return {heavy,trained,brief,expired:sample()};
  }finally{b.tyreSupport=support;}
 });
 expect(launches.heavy).toBeCloseTo(3,4);
 expect(launches.trained).toBeCloseTo(9,4);
 expect(launches.brief).toBeCloseTo(9,4);
 expect(launches.expired).toBe(0);
 expect(errors).toEqual([]);
});

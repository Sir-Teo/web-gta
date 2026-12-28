import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test.setTimeout(100000);

type Entry='keyboard'|'touch';
const enterOrExit=(page:Page,input:Entry)=>input==='keyboard'?page.keyboard.press('f'):page.locator('[data-code="KeyF"]:visible').tap();
async function enterDockCrane(page:Page,nearby?:Entry){
 await page.goto('/');
 const start=page.getByRole('button',{name:'Explore San Andreas',exact:true});
 if(nearby==='keyboard')await start.click({timeout:60000});else await start.tap({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(async nearby=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,2);
  // Replay STEAL4's import unlock and cleanup, including clearing the
  // demonstration flag (g7648). MAIN then streams the real CRANE2.
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  r.start(0,[],{space:Uint8Array.of(...bytes.slice(1789832,1789854),...bytes.slice(1795426,1795433),...bytes.slice(1795498,1795540),0x4e,0)});
  if(nearby){
   // Put the crane at the Customs Fast Track end of the rails. Run
   // STEAL4 +2259 through its positioning subroutine at +28749.
   const space=bytes.slice(1764601,1793776);space.set([0x4e,0],2340);
   r.start(2259,[],{space}).thread.run(g.gameTimeMs(),80,0);
   r.world.setPedCoordinates(1,-1594,83,3);
  }else r.world.setPedCoordinates(1,-1551,120,3);
 },nearby);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const t=r.active.find(({thread}:any)=>thread.name==='CRANE2')?.thread;
  return !g.state().terrainHold&&t?.locals.getInt32(0,true)===1;
 },undefined,{timeout:15000});
 const car=await page.evaluate(async nearby=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  let car=0;
  if(nearby){
   car=m.vehicles.create(567,{x:-1584,y:87,z:4.25},90);
   if(!await m.vehicles.whenSettled(car))throw Error('Savanna did not load');
  }
  const t=r.active.find(({thread}:any)=>thread.name==='CRANE2').thread,f=(i:number)=>t.locals.getFloat32(i*4,true);
  r.world.setPedCoordinates(1,f(1),f(2),f(3)-.7);
  if(nearby)r.world.setCharHeading(1,180);
  return car;
 },nearby);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.help.message==='CR_2',undefined,{timeout:7000});
 await enterOrExit(page,nearby??'touch');
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const t=r.active.find(({thread}:any)=>thread.name==='CRANE2')?.thread;
  return t?.locals.getInt32(0,true)===3&&r.game.playerInfo.controlsCrane&&g.state().fadeAlpha===0;
 },undefined,{timeout:10000});
 return car;
}

for(const input of ['keyboard','touch'] as const)test.describe(input,()=>{
 test.use({hasTouch:input==='touch',isMobile:input==='touch'});
 test('the dock crane owns Enter at its marker and the Savanna takes it again outside',async({page})=>{
  const car=await enterDockCrane(page,input);
  const read=()=>page.evaluate(id=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   return {operating:!!r.game.playerInfo.controlsCrane,phase:g.carEntry().phase,driving:w.pedVehicle(1)===id,
    available:g.touchEntryVehicle()===m.vehicles.entity(id),faults:[...m.gaveUp,...g.state().subsystemFaults]};
  },car);
  expect(await read()).toMatchObject({operating:true,phase:undefined,driving:false,available:false,faults:[]});
  await enterOrExit(page,input);
  await page.waitForFunction(()=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   return !m.runtime.game.playerInfo.controlsCrane&&m.playerControl&&g.state().fadeAlpha===0;
  });
  // Step clear of the 1.2 m entry box, on the driver's side of the same car.
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1586,85,2.6));
  await page.waitForFunction(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   return !r.game.pads.craneEntry&&g.sim.player.grounded;
  });
  if(input==='touch')await expect.poll(async()=>(await read()).available).toBe(true);
  await enterOrExit(page,input);
  await expect.poll(read,{timeout:12000}).toMatchObject({operating:false,phase:'seated',driving:true,faults:[]});
 });
});

for(const control of ['touch','keyboard','pad'])test(`CRANE2 changes the fixed camera with ${control} and keeps CJ's walking zoom`,async({page})=>{
 if(control==='pad')await page.addInitScript(()=>{
  const pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await enterDockCrane(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,v=g.render(),q=v.camera.position;
  const t=r.active.find(({thread}:any)=>thread.name==='CRANE2')?.thread;
  const f=(n:number)=>r.globals.getFloat32(n,true);
  return {frame:g.gameFrame(),view:t.locals.getInt32(27*4,true),zoom:v.cameraSettings.foot,saved:localStorage.getItem('grove-camera-v1'),
   source:[q.x,-q.z,q.y],error:Math.hypot(q.x-f(41988),-q.z-f(41992),q.y-f(41996)),faults:[...m.gaveUp,...g.state().subsystemFaults]};
 });
 const select=(pressed:boolean)=>page.evaluate(on=>Object.assign(navigator.getGamepads()[0]!.buttons[8],{pressed:on,value:on?1:0}),pressed);
 const tap=()=>page.getByRole('button',{name:'Camera view',exact:true}).tap({timeout:3000});
 const initial=await read();
 console.log('initial',control,JSON.stringify(initial));
 let previous=initial;
 for(let i=0;i<(control==='touch'?3:1);i++){
  if(control==='touch')await tap();
  else if(control==='keyboard')await page.keyboard.down('v');
  else await select(true);
  // CRANE2 l29 latches a held button. The rendered camera eases towards
  // the new fixed source, written to 41988..41996 on each script pass.
  const frame=await page.evaluate(()=>(window as any).__game.gameFrame());
  await page.waitForFunction(frame=>(window as any).__game.gameFrame()>frame+12,frame);
  const next=await read();
  if(control==='keyboard')await page.keyboard.up('v');
  if(control==='pad')await select(false);
  console.log('cycle',control,JSON.stringify(next));
  expect(next.view).toBe((previous.view+1)%3);
  expect(next.error).toBeLessThan(.01);
  expect(Math.hypot(...next.source.map((v:number,i:number)=>v-previous.source[i]))).toBeGreaterThan(5);
  expect(next).toMatchObject({zoom:initial.zoom,saved:initial.saved,faults:[]});
  previous=next;
 }
 if(control==='touch'){
  await page.locator('[data-code="KeyF"]:visible').tap();
  await page.waitForFunction(()=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   return !m.runtime.game.playerInfo.controlsCrane&&m.playerControl&&g.state().fadeAlpha===0;
  },undefined,{timeout:10000});
  expect(await read()).toMatchObject({zoom:initial.zoom,saved:initial.saved,faults:[]});
  await tap();
  await expect.poll(async()=>(await read()).zoom).not.toBe(initial.zoom);
 }
});

test('HEIST5 helicopter winch responds to short vertical touch drags in both directions',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1600,-2593,13.6));
 await page.waitForFunction(()=>{const g=(window as any).__game;return !g.state().terrainHold&&g.sim.player.grounded&&g.sim.player.position.z>2500;});
 const id=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const id=m.vehicles.create(417,{x:1620,y:-2593,z:28},0);
  await m.vehicles.whenSettled(id);
  r.world.freezeVehiclePosition(id,true);
  r.world.warpPedIntoCar(1,id);
  // Original HEIST5 ATTACH_WINCH_TO_HELI, local 34 = Leviathan.
  const path='/src/engine/ScmThread.ts',{ScmThread}=await import(path);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const locals=new DataView(new ArrayBuffer(35*4));locals.setInt32(34*4,id,true);
  new ScmThread(Uint8Array.of(...bytes.subarray(2361764,2361771),0x4e,0),0,0,locals,r).run(g.gameTimeMs(),4);
  return id as number;
 });
 const read=()=>page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.ropes.winchRope(id);
  return {axis:m.runtime.game.pads.state(0,3),height:r?.height as number,faults:[...m.gaveUp,...g.state().subsystemFaults]};
 },id);
 const winch=page.getByRole('button',{name:'Winch',exact:true});
 await expect(winch).toBeVisible();
 const box=(await winch.boundingBox())!,x=box.x+box.width/2,y=box.y+box.height/2;
 // Move past the 8px tap threshold but keep the finger on the widget.
 const drag=Math.max(11,Math.round(box.height/3));
 const client=await page.context().newCDPSession(page);
 const move=(dy:number)=>client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x,y:y+dy}]});
 await expect.poll(async()=>(await read()).height).toBeCloseTo(.84);
 await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
 await move(drag);
 try{
  await expect.poll(async()=>(await read()).height,{timeout:3000}).toBeLessThan(.8);
  const lower=await read();
  expect(lower.axis).toBe(128);
  await move(-drag);
  await expect.poll(async()=>(await read()).height,{timeout:5000}).toBeGreaterThan(.82);
  const raise=await read();
  expect(raise.axis).toBe(-128);
  console.log('winch directions',JSON.stringify({lower,raise}));
  await move(0);
  await expect.poll(async()=>(await read()).axis).toBe(0);
 }finally{
  console.log('winch',JSON.stringify({width:box.width,drag,...await read()}));
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 expect(await read()).toMatchObject({axis:0,faults:[]});
});

import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {hudPointer} from './hudPointer';
import {lowriderWager,placeLowriderWager} from './lowriderContest';
test.use({hasTouch:true,isMobile:true,viewport:{width:568,height:320}});
test('SWEET6 repeats wager taps within cash and script limits, then confirms the stake',async({page,browserName},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1793.068,-1904.254,12.399));
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().player.grounded&&!g.state().terrainHold&&Math.abs(g.sim.player.position.x-1793.068)<3;});
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(536,{x:1793.068,y:-1904.254,z:12.399},171.67));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.car.body.isEnabled(),car);
 await page.evaluate(h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  w.setVehicleHydraulics(h,true);w.warpPedIntoCar(1,h);
 },car);
 const controls=page.locator('.touch-controls');
 await expect(controls).toHaveAttribute('data-mode','vehicle',{timeout:20000});
 const steering=page.locator('.touch-steering-choice [data-steering=stick]');
 if(await steering.isVisible())await steering.tap();
 // Start at the wager setup with the original car type, organiser and
 // camera mark. The mission performs the debit and reads all pad inputs.
 await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,w=r.world;
  const organiser=m.peds.create(24,116,{x:1792.6309,y:-1909.2736,z:12.4371});
  w.setCharHeading(organiser,331.0204);
  w.setPlayerControl(0,false);r.game.money=53;
  r.loadAndLaunchMission(19);w.loadMissionText('SWEET6');
  const t=r.active.find(({thread}:any)=>thread.base>0).thread;
  t.name='SWEET6';t.ip=t.base+627159-609138;
  t.restoreMainStack([t.base+609156-609138,t.base+609561-609138]);
  for(const [i,value] of [[34,4],[35,4],[71,h],[98,organiser],[274,50],[275,1000]])t.locals.setInt32(i*4,value,true);
 },car);
 await expect(controls).toHaveAttribute('data-activity','wager');
 const read=()=>lowriderWager(page);
 await expect.poll(read).toMatchObject({amount:50,balance:3,ready:true});
 // Project the actual head bone so both a vertically cropped shot
 // and an overlapping help box fail the test.
 const framed=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),t=m.runtime.namedThread('SWEET6');
  const organiser=m.pedByHandle(t.locals.getInt32(98*4,true));
  const head=organiser?.view?.bonePosition(5)?.project(g.render().camera);
  const help=document.querySelector('.help-box')!.getBoundingClientRect();
  return !!head&&head.y>0&&head.y<.88&&help.width>0&&help.right<(1+head.x)*innerWidth/2-20;
 });
 await expect.poll(framed).toBe(true);
 const pointer=await hudPointer(page,browserName);
 const hold=async(name:string,amount:number,balance:number)=>{
  const box=(await page.getByRole('button',{name,exact:true}).boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await pointer.down(box.x+box.width/2,box.y+box.height/2);
  try{
   const latch=name==='Increase wager'?{increase:2}:{decrease:2};
   await expect.poll(read,{intervals:[50],timeout:12000}).toMatchObject({amount,balance,...latch});
  }finally{await pointer.up();}
  await expect.poll(read).toMatchObject({amount,balance,increase:0,decrease:0});
 };
 try{
  await hold('Increase wager',53,0);
  await hold('Decrease wager',50,3);
  // Increase only the wallet to exercise the separate upper limit.
  await page.evaluate(()=>{(window as any).__game.missionForProfiling().runtime.game.money=1200;});
  await hold('Increase wager',1000,250);
  await hold('Decrease wager',50,1200);
 }finally{await pointer.detach();}
 await page.screenshot({path:info.outputPath('small.png')});
 await page.setViewportSize({width:844,height:390});
 await expect.poll(framed).toBe(true);
 const result=await placeLowriderWager(page,info);
 expect(result).toEqual({amount:51,balance:1199});
 expect(await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return [...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults];
 })).toEqual([]);
 expect(errors).toEqual([]);
});

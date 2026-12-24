import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {loadCountryside,walk} from './countryside';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
const from=process.env.SWEEP_ESCORT_FROM;
test('Doherty waits for the Micro SMG to be lowered before starting Outrider',async({page})=>{
 test.skip(!from,'Supply the disc save after Mike Toreno');
 test.setTimeout(120000);
 const start=await loadCountryside(page,from!);
 expect(start).toMatchObject({pass:'FAR_3',passes:45,syndStage:5,garageMarker:{sprite:43}});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(1,28));
 const aim=page.getByRole('button',{name:'Aim',exact:true});
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=g.weapons();
  return {now:g.gameTimeMs(),selected:w.inventory.selected,aiming:w.aiming,attack:r.world.playerMissionGates(0).attackTask,
   busy:r.playerOnAMission(),active:r.active.some(({thread}:any)=>thread.name==='SYN3')};
 });
 await aim.tap();
 await expect.poll(state).toMatchObject({aiming:true,selected:28,busy:false});
 const before=await state();console.log('aim',before);
 await walk(page,start.garageMarker!.position);
 await page.waitForFunction(time=>(window as any).__game.gameTimeMs()>time+1000,before.now);
 const held=await state();console.log('at garage',held);
 expect(held).toMatchObject({aiming:true,attack:true,busy:false,active:false});
 await aim.tap();
 await expect.poll(state,{timeout:15000}).toMatchObject({attack:false,busy:true,active:true});
});

test('gun aim counts as a secondary attack even before a shot',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(undefined,true));
 const aim=page.getByRole('button',{name:'Aim',exact:true});
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=g.weapons();
  return {selected:w.inventory.selected,aiming:w.aiming,attack:r.world.playerMissionGates(0).attackTask};
 });
 for(const id of [0,22,34,35]){
  await page.evaluate(id=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   if(id)w.givePedWeapon(1,id,10);
   w.setPedCurrentWeapon(1,id);
  },id);
  await expect.poll(state).toEqual({selected:id,aiming:false,attack:false});
  await aim.tap();
  await expect.poll(state).toEqual({selected:id,aiming:true,attack:id!==0});
  await aim.tap();
  await expect.poll(state).toEqual({selected:id,aiming:false,attack:false});
 }
});

test('removing the aimed launcher lets CJ use the Doherty save disc without another tap',async({page})=>{
 test.skip(!from,'Supply the disc save after Mike Toreno');
 test.setTimeout(120000);
 const start=await loadCountryside(page,from!);
 const disc=start.doherty!;
 await walk(page,{...disc,x:disc.x+6});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCurrentWeapon(1,35));
 await page.getByRole('button',{name:'Aim',exact:true}).tap();
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.weapons().firstPerson==='rocket'&&g.sim.player.grounded&&!g.state().terrainHold;
 });
 const now=await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedCoordinatesNoOffset(1,x,y,g.groundAt(x,-y,z+2));
  return g.gameTimeMs();
 },disc);
 const menu=page.getByRole('dialog',{name:'Save game'});
 await page.waitForFunction(now=>(window as any).__game.gameTimeMs()>now+700,now,{timeout:4000});
 await expect(menu).toBeHidden();
 // SYN6 cleanup removes weapon 35 while touch Aim can still be on.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.removeWeaponFromPed(1,35));
 await expect(menu).toBeVisible({timeout:5000});
});

test('a melee swing and a throw keep an attack task after the fire button is released',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPlayerControl(undefined,true));
 const task=()=>page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons();
  return {gun:w.inventory.selected,ready:w.ready,melee:w.fightStance,throwing:!!w.throwing,
   attack:g.missionForProfiling().runtime.world.playerMissionGates(0).attackTask};
 });
 for(const id of [5,16]){
  await page.evaluate(id=>{
   const w=(window as any).__game.missionForProfiling().runtime.world;
   w.givePedWeapon(1,id,5);w.setPedCurrentWeapon(1,id);
  },id);
  await expect.poll(task).toMatchObject({gun:id,ready:true,attack:false});
  await page.getByRole('button',{name:'Fire',exact:true}).tap();
  await expect.poll(task).toMatchObject({melee:id===5,throwing:id===16,attack:true});
  await expect.poll(task,{timeout:6000}).toMatchObject({melee:false,throwing:false,attack:false});
 }
});

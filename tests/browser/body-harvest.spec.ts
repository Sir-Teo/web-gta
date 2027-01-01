import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

// Stage the travel only. MAIN must own both sets of vehicles and drivers,
// the switch between them and the working combine's repeating field route.
for(const touch of [false,true])test.describe(touch?'Touch':'Desktop',()=>{
 test.use({hasTouch:touch,isMobile:touch,viewport:touch?{width:844,height:390}:{width:1280,height:720}});
 test('Body Harvest replaces the introduction vehicle and starts the field circuit',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(46));
  await page.waitForFunction(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   if(r.game.cutscene.running){g.skipCutscene();return false;}
   return m.playerControl&&r.game.messages.briefs[0]?.key==='TRU1_1'&&!g.state().fadeAlpha;
  },undefined,{timeout:40000});
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1047.59,-1347.25,129.39));
  const sample=()=>page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   const local=(i:number)=>r.missionLocals.getInt32(i*4,true);
   const id=local(34),driver=local(38),v=id>0&&m.vehicles.entity(id),tractor=local(90)>0&&m.vehicles.entity(local(90));
   return {id,driver,control:m.playerControl,stage:local(117),working:local(118),cue:r.game.messages.briefs[0]?.key,
    tractor:tractor&&tractor.modelId,tractorHealth:tractor&&tractor.health,model:v&&v.modelId,health:v&&v.health,
    occupied:driver>0&&m.peds.exists(driver)&&w.pedVehicle(driver)===id,position:v&&w.vehiclePosition(id),
    faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
  });
  const intro={control:false,cue:'TRU1_2',model:532,occupied:true,tractor:531,tractorHealth:touch?4000:2000};
  await expect.poll(sample,{timeout:30000}).toMatchObject(intro);
  const first=await sample();
  const working={stage:5,working:1,control:true,model:532,health:touch?10350:9000,occupied:true,faults:[],errors:[],skips:[]};
  await expect.poll(sample,{timeout:45000}).toMatchObject(working);
  const field=await sample();
  expect(field.id).not.toBe(first.id);
  expect(field.driver).not.toBe(first.driver);
  expect(field.position.y).toBeGreaterThan(first.position.y+70);
  await expect.poll(async()=>(await sample()).position?.y,{timeout:16000}).toBeLessThan(field.position.y-10);
  expect(await sample()).toMatchObject(working);
 });
});

test.describe('Approach to the cab',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('Enter walks around a combine from the side opposite its recessed door',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1115,-941,-100));
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.sim.player.grounded&&Math.abs(g.sim.player.position.x+1115)<1;
  });
  const id=await page.evaluate(async()=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   const id=m.vehicles.create(532,{x:-1120,y:-941,z:g.groundAt(-1120,941,180)+2.1},0);
   await m.vehicles.whenSettled(id);
   await g.carEntry().clips.load(m.vehicles.entity(id).animGroup);
   return id;
  });
  await page.waitForFunction(id=>{
   const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(id);
   return g.touchEntryVehicle()===v&&v.speed2D()<.1&&v.car.body.isEnabled();
  },id);
  await page.getByRole('button',{name:'Enter',exact:true}).tap();
  await page.waitForFunction(()=>{
   const p=(window as any).__game.sim.player.position;
   return Math.abs(p.x+1120)<1&&(p.z>943.44||p.z<935.31);
  },undefined,{timeout:15000});
  await page.waitForFunction(id=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===id,id,{timeout:18000});
  expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
 });
});

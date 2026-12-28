import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('the HS launcher locks onto a single mission train carriage and follows it along the track',async({page},info)=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,game=g.missionForProfiling().runtime.game;
  game.carDensityMultiplier=0;game.pedDensityMultiplier=0;
  g.placePlayer(1880,20,1940);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&Math.abs(g.sim.player.position.x-1880)<2;
 });
 // The passenger train has two visually identical STREAKC carriages.
 // Exercise the actual SCM targeting opcode against their distinct handles.
 const train=await page.evaluate(async op=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,world=r.world,w=g.weapons();
  const engine=world.createMissionTrain(11,1880.06,-1953.67,12.44,false);
  await m.vehicles.whenSettled(engine);
  world.setTrainSpeed(engine,0);world.setTrainCruiseSpeed(engine,0);
  const handles=[engine,world.trainCarriage(engine,1),world.trainCarriage(engine,2)];
  const cars=handles.map(h=>m.vehicles.entity(h));
  const keys=cars.map(c=>c.body.handle);
  const slots=cars.map(c=>g.fleet().vehicleSlot(c));
  const eligible=()=>{
   const candidates=w.heatSeekCandidates();
   return keys.map((key,i)=>candidates.some((c:any)=>c.key===key&&c.slot===slots[i]&&c.health>0&&c.targetable!==false));
  };
  g.setTrainTarget=(handle:number,enabled:boolean)=>{
   const code=new Uint8Array([op&255,op>>8,1,0,0,0,0,4,Number(enabled),0x4e,0]);
   new DataView(code.buffer).setInt32(3,handle,true);
   const slot=r.start(0,[],{space:code});slot.thread.usesMissionCleanup=false;
   slot.thread.run(g.gameTimeMs(),20,1);
   return eligible();
  };
  const initial=eligible(),disabled=g.setTrainTarget(handles[1],false);
  const restored=g.setTrainTarget(handles[1],true);
  const p=cars[1].body.translation();
  // The warehouse wall blocks the view farther north along this strip.
  g.placePlayer(p.x,20,p.z-8);
  return {handles,keys,slots,models:cars.map(c=>c.modelId),initial,disabled,restored,p:{...p}};
 },scmOpcode('VEHICLE_CAN_BE_TARGETTED_BY_HS_MISSILE'));
 expect(train.models).toEqual([538,570,570]);
 expect(new Set(train.keys).size).toBe(3);
 expect(new Set(train.slots).size).toBe(3);
 expect(train.slots.every(Number.isInteger)).toBe(true);
 expect(train.initial).toEqual([true,true,true]);
 expect(train.disabled).toEqual([true,false,true]);
 expect(train.restored).toEqual(train.initial);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded;
 });
 await page.keyboard.press('Backquote');
 await page.locator('[data-weapon="36"]').click();
 await page.waitForFunction(()=>{
  const w=(window as any).__game.weapons();
  return w.ready&&w.inventory.selected===36;
 });
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setCharHeading(1,180);
  // Exclude ambient traffic. All three carriages remain eligible.
  for(const {vehicle} of g.fleet().nativeVehicles())if(!vehicle.train)vehicle.hsTargetable=false;
 });
 await page.mouse.move(720,450);
 await page.mouse.down({button:'right'});
 const key=train.keys[1];
 const sight=()=>page.evaluate(()=>(window as any).__game.weapons().snapshot().heatSeek);
 await expect.poll(sight,{timeout:12000}).toEqual({target:key,locked:true});
 expect(await page.evaluate(h=>(window as any).__game.setTrainTarget(h,false),train.handles[1])).toEqual(train.disabled);
 await expect.poll(sight).toEqual({target:null,locked:false});
 expect(await page.evaluate(h=>(window as any).__game.setTrainTarget(h,true),train.handles[1])).toEqual(train.initial);
 await expect.poll(sight,{timeout:12000}).toEqual({target:key,locked:true});
 // Start the train at launch so input latency cannot move the target
 // out of the sight. Sample the live steering inputs on successive ticks.
 await page.evaluate(h=>{
  const g=(window as any).__game,w=g.weapons(),world=g.missionForProfiling().runtime.world;
  const aim=w.missileAim,trace:any[]=g.trainMissile=[];
  w.missileAim=function(p:any){
   const result=aim.call(this,p);
   if(p.weapon===36&&p.byPlayer){
    if(!trace.length){world.setTrainSpeed(h,5);world.setTrainCruiseSpeed(h,5);}
    trace.push({kind:p.kind,target:p.target,vx:p.velocity.x,
     x:result?.position.x,speed:result?.velocity.x,plane:result?.plane});
   }
   return result;
  };
 },train.handles[0]);
 await page.keyboard.press('ControlLeft');
 await page.waitForFunction(()=>(window as any).__game.trainMissile.length>=8,undefined,{timeout:10000});
 const trace=await page.evaluate(()=>(window as any).__game.trainMissile);
 await info.attach('train-lock.json',{body:JSON.stringify({train,trace}),contentType:'application/json'});
 const first=trace[0],last=trace[7];
 expect(first).toMatchObject({kind:'guided',target:key,plane:false});
 expect(last).toMatchObject({kind:'guided',target:key,plane:false});
 expect(Math.abs(last.speed)).toBeGreaterThan(1);
 expect((last.x-first.x)*Math.sign(last.speed)).toBeGreaterThan(0);
 expect((last.vx-first.vx)*Math.sign(last.speed)).toBeGreaterThan(0);
 await page.mouse.up({button:'right'});
 const removed=await page.evaluate(({handles,keys})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=g.weapons();
  const cars=handles.map(h=>m.vehicles.entity(h));
  m.runtime.world.deleteMissionTrain(handles[0]);
  return {released:cars.every(c=>g.fleet().vehicleSlot(c)===undefined),
   tracking:keys.some(key=>!!w.heatSeekTarget(key)),
   eligible:w.heatSeekCandidates().some((t:any)=>keys.includes(t.key))};
 },train);
 expect(removed).toEqual({released:true,tracking:false,eligible:false});
 expect(errors).toEqual([]);
});

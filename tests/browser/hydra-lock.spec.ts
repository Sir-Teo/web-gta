import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

// GetPlaneWeaponFiringStatus (0x6e6c60–d98) handles UseRocket before GetTarget.
test('a Hydra fires once per press, resumes aiming while held and uses a red lock on aim release',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),world=m.runtime.world;
  for(const {vehicle} of g.fleet().nativeVehicles())vehicle.hsTargetable=false;
  const spawn=async(model:number,x:number,y:number)=>{
   const id=m.vehicles.create(model,{x,y,z:140},0);
   const vehicle=await m.vehicles.whenSettled(id);
   world.freezeVehiclePosition(id,true);
   return {id,vehicle};
  };
  const jet=await spawn(520,2510,-1680);
  // Keep the target in the acquisition cone but off the unguided flight path.
  const car=await spawn(400,2535,-1540);
  world.vehicleCanBeTargettedByHomingMissile(car.id,true);
  world.warpPedIntoCar(1,jet.id);
  g.hydraTarget=car.vehicle.car.body.handle;
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.fleet().occupiedPlane?.modelId===520&&!g.state().terrainHold;
 });
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),plane=g.fleet().occupiedPlane;
  const rounds=w.projectiles.filter((p:any)=>p.owner===plane.body.handle&&(p.weapon===35||p.weapon===36));
  return {ms:g.gameTimeMs(),marked:!!w.aircraftLock,red:w.aircraftLock?.locked&&w.aircraftLock.target===g.hydraTarget,
   plain:rounds.filter((p:any)=>p.kind==='rocket'&&p.target===undefined).length,
   guided:rounds.filter((p:any)=>p.kind==='guided'&&p.target===g.hydraTarget).length};
 });
 expect((await read()).marked).toBe(false);
 // Fire and aim in the same tick. Inspect the first dispatch before
 // the held buttons can produce another game frame.
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons(),canvas=document.querySelector('canvas')!;
  const fire=w.fireAircraft;
  g.launchFrame=[];
  w.fireAircraft=function(plane:any,rocket:boolean){
   const shot=fire.call(this,plane,rocket);
   if(!g.launchFrame.length)canvas.dispatchEvent(new KeyboardEvent('keyup',{code:'ControlLeft',bubbles:true}));
   g.launchFrame.push({rocket,marked:!!this.aircraftLock,shot});
   return shot;
  };
  canvas.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true}));
  for(const code of ['ControlLeft','KeyB'])canvas.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
 });
 await expect.poll(async()=>(await read()).plain).toBe(2);
 const firing=await read();
 expect(firing.guided).toBe(0);
 await expect.poll(async()=>(await read()).red,{timeout:10000}).toBe(true);
 const locked=await read();
 expect(locked.plain).toBe(2);
 expect(await page.evaluate(()=>(window as any).__game.launchFrame)).toEqual([{rocket:true,marked:false,shot:true}]);
 await page.evaluate(()=>document.querySelector('canvas')!.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyB',bubbles:true})));
 // Dispatch both edges in one browser task so no simulation step can
 // run between the release and the rocket tap.
 const tap=await page.evaluate(()=>{
  const canvas=document.querySelector('canvas')!;
  canvas.dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true}));
  for(const type of ['keydown','keyup'])canvas.dispatchEvent(new KeyboardEvent(type,{code:'KeyB',bubbles:true}));
  return (window as any).__game.gameTimeMs() as number;
 });
 await page.waitForFunction(start=>(window as any).__game.gameTimeMs()>start+100,tap);
 const released=await read();
 await page.mouse.up({button:'right'});
 await info.attach('hydra-lock.json',{body:JSON.stringify({firing,locked,released}),contentType:'application/json'});
 expect(locked.guided).toBe(0);
 expect(released).toMatchObject({marked:false,guided:1});
});

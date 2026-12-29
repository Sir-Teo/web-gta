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

test.describe('Vertical Bird',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('keyboard and right mouse lock the Hydra onto the first anchored ship',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  await page.evaluate(async()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const jet=m.vehicles.create(520,{x:2510,y:-1680,z:140},0);
   const plane=await m.vehicles.whenSettled(jet);
   w.freezeVehiclePosition(jet,true);
   w.warpPedIntoCar(1,jet);
   // MANSIO2's anchored ship at mainv1.scm 2540545.
   const x=-1178.2198486328125,y=2775.03955078125,z=40;
   const ship=m.vehicles.create(454,{x,y,z},327.18328857421875);
   const boat=await m.vehicles.whenSettled(ship);
   w.setVehicleHealth(ship,500);
   w.anchorBoat(ship,true);
   w.freezeVehiclePositionAndDontLoadCollision(ship,true);
   const pitch=-Math.atan2(18,60);
   w.setCarCoordinatesNoOffset(jet,x-3.7,y-60,z+19);
   plane.body.setRotation({x:Math.sin(pitch/2),y:0,z:0,w:Math.cos(pitch/2)},true);
   g.hydraTarget=boat.body.handle;
  });
  const controls=page.locator('.touch-controls');
  await expect(controls).toHaveAttribute('data-mode','aircraft');
  await page.waitForFunction(()=>!(window as any).__game.state().terrainHold);
  await page.keyboard.press('KeyW');
  await expect(controls).toHaveClass(/keys/);
  await page.mouse.move(422,195);
  await page.mouse.down({button:'right'});
  try{
   await page.waitForFunction(()=>{
    const g=(window as any).__game,lock=g.weapons().aircraftLock;
    return lock?.locked&&lock.target===g.hydraTarget;
   },undefined,{timeout:12000});
   await page.keyboard.press('KeyB');
   await page.waitForFunction(()=>{
    const g=(window as any).__game;
    return g.weapons().projectiles.some((p:any)=>p.byPlayer&&p.target===g.hydraTarget&&p.weapon===36);
   },undefined,{timeout:3000});
  }finally{await page.mouse.up({button:'right'});}
  await page.waitForFunction(()=>!(window as any).__game.weapons().aircraftLock);
 });
});

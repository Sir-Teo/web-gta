import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a stored Sultan retains the fitted parts, remaining nitro and resprayed paintjob',async({page},info)=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=async()=>{
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().player.grounded&&g.fleet()?.upgradeTables()&&g.groundAt(2505.5,1695.2,15)!==null;});
 };
 const stand=(d:number)=>page.evaluate(d=>{
  const g=(window as any).__game,z=1691.01-d;
  g.placePlayer(2505.5,g.groundAt(2505.5,z,20)+.05,z);
  const w=g.missionForProfiling().runtime.world;
  w.setCharHeading(1,180);w.setCameraBehindPlayer();
 },d);
 const garage=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),f=g.fleet(),garages=m.runtime.game.garages;
  const door=garages.garages.find((x:any)=>x.name==='cjsafe').doorState;
  const cars=[...f.cars].filter((c:any)=>{
   if(c.modelId!==560||c.disposed)return false;
   const p=c.car.body.translation();return Math.hypot(p.x-2505.5,p.z-1695.2)<4;
  });
  const c=cars[0];
  if(!c)return {door,kept:garages.storedCars[0][0],count:0};
  const wheels=(Object.values(c.car.wheelFrameNames()) as string[]).map(n=>{
   let k=0;c.car.root.getObjectByName(n)?.traverse((o:any)=>{if(o.userData.nativePart)k++;});return k;
  });
  return {door,count:cars.length,mods:Object.fromEntries(c.upgrades),nitro:c.car.nitro,paint:c.assets.colourIndices,
   stereo:c.upgradedStereo,hydraulics:!!c.hydraulics,job:c.paintjob,worn:f.remapped.has(c),wheels};
 });
 await page.goto('/');await start();await stand(3);
 await expect.poll(garage,{timeout:15000}).toMatchObject({door:1});
 const id=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const id=w.createCar(560,2505.5,-1695.2,g.groundAt(2505.5,1695.2,15));
  await m.vehicles.whenSettled(id);
  for(const part of [1010,1086,1087,1025])w.addVehicleMod(id,part);
  w.giveVehiclePaintjob(id,1);
  return id;
 });
 const expected={count:1,mods:{8:1010,9:1087,10:1086,12:1025},stereo:true,hydraulics:true,job:1,worn:true,wheels:[1,1,1,1]};
 await expect.poll(garage,{timeout:15000}).toMatchObject({...expected,nitro:{boosts:10}});
 await page.evaluate(id=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  w.changeVehicleColour(id,11,3);w.setExtraCarColours(id,6,7);
  m.vehicles.entity(id).car.nitrousControl(0,1,0,{fire:true,looking:false},false);
  w.markVehicleNoLongerNeeded(id);
 },id);
 const parked={...expected,nitro:{installed:true,boosts:9},paint:[11,3,6,7]};
 expect(await garage()).toMatchObject(parked);
 await stand(15);
 await expect.poll(garage,{timeout:15000}).toMatchObject({door:0,count:0,kept:{model:560,nitroBoosts:9,paintjob:1,colours:parked.paint}});
 console.log('stored',JSON.stringify(await garage()));
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 await page.reload();await start();
 await page.evaluate(async()=>{
  const binary='/src/assets/binary.ts',{WorldDownloadError}=await import(binary) as typeof import('../../src/assets/binary');
  const upgrades=(window as any).__game.fleet().catalog.upgrades,load=upgrades.partAsset.bind(upgrades);
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>release=resolve),probe={attempts:0,release};
  (window as any).__wheelProbe=probe;
  upgrades.partAsset=async(id:number,required?:boolean)=>{
   if(id===1025){
    if(++probe.attempts===1)throw new WorldDownloadError('Interrupted wheel download');
    await gate;
   }
   return load(id,required);
  };
 });
 await stand(3);
 await page.waitForFunction(()=>(window as any).__wheelProbe.attempts>=2);
 expect(await garage()).toMatchObject({count:0,kept:{model:560,flags:224,nitroBoosts:9}});
 await page.evaluate(()=>(window as any).__wheelProbe.release());
 await expect.poll(garage,{timeout:15000}).toMatchObject({door:1,worn:true,wheels:[1,1,1,1]});
 console.log('returned',JSON.stringify(await garage()));
 await page.evaluate(()=>{
  const camera=(window as any).__game.missionForProfiling().runtime.game.camera;
  camera.setCamPositionForFixedMode({x:2507.75,y:-1691.1,z:14.4},{x:0,y:0,z:0});
  camera.takeControlNoEntity({x:2505.5,y:-1695.2,z:13.35},1,2);
 });
 await page.waitForFunction(()=>Math.abs((window as any).__game.render().camera.position.x-2507.75)<.01);
 await page.screenshot({path:info.outputPath('sultan.png')});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.camera.restoreWithJumpCut(r.world.playerCameraState());
 });
 expect(await garage()).toMatchObject(parked);
 await page.evaluate(()=>{
  const f=(window as any).__game.fleet(),c=[...f.cars].find((v:any)=>v.modelId===560&&!v.disposed);
  c.car.nitrousControl(-1,0,0,undefined,false);
  f.setRemap(c,2);
 });
 const spent={...expected,nitro:{installed:false,boosts:0},job:2,paint:[1,3,6,7]};
 await expect.poll(garage).toMatchObject(spent);
 await stand(15);
 await expect.poll(garage,{timeout:15000}).toMatchObject({door:0,count:0,kept:{flags:96,nitroBoosts:0,paintjob:2}});
 await stand(3);
 await expect.poll(garage,{timeout:15000}).toMatchObject({...spent,door:1});
 console.log('spent',JSON.stringify(await garage()));
 // The open garage has no stored slots. A background save must snapshot the live car
 // without removing it, closing the door or duplicating it after a reload.
 const background=()=>page.evaluate(()=>{
  window.dispatchEvent(new Event('pagehide'));
  return JSON.parse(localStorage.getItem('web-gta.progress.v1')!).storedCars[0].filter(Boolean);
 });
 const open=await background();
 console.log('background',JSON.stringify(open));
 expect(open).toMatchObject([{model:560,mods:[1010,1086,1087,1025],nitroBoosts:0,paintjob:2,colours:spent.paint}]);
 expect(await garage()).toMatchObject({...spent,door:1});
 await page.reload();await start();await stand(3);
 await expect.poll(garage,{timeout:15000}).toMatchObject({...spent,door:1});
 await page.evaluate(()=>{
  const g=(window as any).__game,c=[...g.fleet().cars].find((v:any)=>v.modelId===560&&!v.disposed);
  g.placeFleetCar('handle:'+c.car.body.handle,2505.5,g.groundAt(2505.5,1684,20)+1.2,1684,0);
 });
 await expect.poll(garage).toMatchObject({door:1,count:0});
 expect(await background()).toEqual([]);
 expect(errors).toEqual([]);
});

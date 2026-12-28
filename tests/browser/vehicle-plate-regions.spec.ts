import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

for(const model of [461,400])test('Los Santos plateback on a '+(model===461?'script PCJ-600':'generator-parked Landstalker'),async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return g.fleet()?.upgradeTables()&&g.weather().region===1&&s.player.grounded&&!s.terrainHold&&!s.fadeAlpha;
 });
 const id=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  if(model===461){
   const handle=r.world.createCar(model,2497,-1680,-100);
   await m.vehicles.whenSettled(handle);
   return handle;
  }
  // Run the real generator on Grove Street, independent of the random parked-car cap.
  const pool=r.game.carGenerators,now=g.gameTimeMs();
  const slot=pool.create({position:[2497,-1680,13],angle:0,modelId:model,primaryColour:-1,secondaryColour:-1,
   forceSpawn:true,ignorePopulationLimit:true,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0},now);
  // Legacy saves kept underscore padding in special generator plates.
  pool.addPlate(slot,'_TEST___');
  pool.switch(slot,101,now);
  g.fleet().generateEvenIfClose();
  return slot;
 },model);
 if(model===400)await page.waitForFunction(slot=>[...(window as any).__game.fleet().generated.values()].includes('script:'+slot),id,{timeout:15000});
 const result=await page.evaluate(async({model,id})=>{
  const g=(window as any).__game,f=g.fleet(),m=g.missionForProfiling();
  const car=model===461?m.vehicles.entity(id):[...f.cars].find(c=>f.generated.get(c)==='script:'+id);
  const textures='/src/assets/modelTextures.ts',{decodeNamedTextures}=await import(/* @vite-ignore */ textures);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/vehicles/vehicle.txd')).arrayBuffer());
  const names=['plateback1','plateback2','plateback3'],backs=decodeNamedTextures(names,bytes);
  const pixels:number[]=[];
  car.car.root.traverse((mesh:any)=>{
   if(!mesh.isMesh)return;
   for(const material of [mesh.material].flat()){
    const map=material.map;if(map?.name!=='carpback')continue;
    const data=map.image.data;
    pixels.push(names.findIndex(name=>{
     const expected=backs.find((t:any)=>t.name===name).mips[0].data;
     return data.length===expected.length&&data.every((v:number,i:number)=>v===expected[i]);
    }));
   }
  });
  return {model:car.modelId,text:car.assets.plate?.text,region:g.weather().region,design:car.assets.plate?.design,pixels,faults:g.state().subsystemFaults};
 },{model,id});
 console.log('plateback',JSON.stringify(result));
 expect(result.pixels.length).toBeGreaterThan(0);
 expect(result).toEqual({model,text:model===400?' TEST   ':expect.stringMatching(/^[A-W]{2}[0-8]{2} [0-8][A-W]{2}$/),region:1,design:2,pixels:result.pixels.map(()=>2),faults:[]});
});

test('resident plates keep their region until the last model owner releases them',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.fleet()?.catalog);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,f=g.fleet(),catalog=f.catalog;
  // A mission and traffic can keep the same vehicle clump in memory across region changes.
  const before=f.plateWeatherRegion,model=424,a={},b={},requests=g.missionForProfiling().runtime.game.customPlates;
  const front=(asset:any)=>asset.textures.find((t:any)=>t.name==='carplate');
  try{
   let region=1;
   f.plateWeatherRegion=()=>region;
   const first=await catalog.retainModel(model,a);
   requests.set(model,{text:'TEST    ',design:1});
   region=3;
   await catalog.retainModel(model,b);
   catalog.releaseModel(model,a);
   const held=await catalog.load(model);
   const starter=await catalog.load(492);
   const keptRequest=requests.has(model);
   catalog.releaseModel(model,b);
   const [fresh,twin]=await Promise.all([catalog.load(model),catalog.load(model)]);
   return {held:held.plate.design,fresh:fresh.plate.design,starter:starter.plate.design,
    sameFront:front(first)===front(held),regenerated:front(held)!==front(fresh),shared:front(fresh)===front(twin),
    keptRequest,reset:!requests.has(model),
    oldBack:held.textures.find((t:any)=>t.name==='carpback')===catalog.plateBackground(1),
    newBack:fresh.textures.find((t:any)=>t.name==='carpback')===catalog.plateBackground(3)};
  }finally{
   f.plateWeatherRegion=before;
   catalog.releaseModel(model,a);catalog.releaseModel(model,b);
  }
 });
 expect(result).toEqual({held:2,fresh:1,starter:2,oldBack:true,newBack:true,sameFront:true,regenerated:true,shared:true,keptRequest:true,reset:true});
});

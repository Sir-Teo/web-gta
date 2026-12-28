import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const suspend of [false,true])for(const model of [492,522]){
 const ambient=model===492;
 test((suspend?'suspension':'mission autosave')+' remounts CJ on the '+(ambient?'unreferenced street car':'scripted motorcycle'),async({page})=>{
  test.setTimeout(110000);
  const faults:string[]=[];
  page.on('pageerror',e=>faults.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/Subsystem fault|Could not capture/.test(m.text()))faults.push(m.text());});
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
  await page.goto('/?campaign');
  for(const name of ['Start Game','New Game','Start new game'])await click(name);
  await endStoryMission(page);
  await stageGroveStreet(page);
  const saved=await page.evaluate(async({model,ambient,suspend})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,fleet=g.fleet();
   const x=2495,y=-1680,z=g.groundAt(x,-y,25);
   if(z==null)throw Error('No Grove Street road');
   let car;
   if(ambient){
    car=await fleet.spawnTrafficCar(model,{x,y:z,z:-y},Math.PI/2);
    if(!car||!m.world.warpPlayerIntoCar(car))throw Error('Failed to enter street car');
   }else{
    const handle=w.createCar(model,x,y,z);
    car=await m.vehicles.whenSettled(handle);
    w.warpPedIntoCar(1,handle);
   }
   if(!car.occupied)throw Error('CJ did not take the driver seat');
   car.health=751;
   const before=m.vehicles.handleOf(car),slot=fleet.vehicleSlot(car),next=m.vehicles.nextHandle;
   // Exercise the host callback synchronously before a script can ask for a
   // reference to the street car. The command guards are tested separately.
   if(suspend){
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document,'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
   }else r.onMissionAutosave('INTRO1');
   const data=JSON.parse(localStorage.getItem('web-gta.progress.v1.'+(suspend?'slot9':'autosave'))!);
   const vehicles=data?.savedLocation.campaign.vehicles;
   return {source:data?.quick?.script??data?.auto?.script,before,after:m.vehicles.handleOf(car),slot,next,expected:before??next,driver:vehicles?.driver,
    world:vehicles?.driverWorldOwned??false,row:vehicles?.rows.find((v:any)=>v.handle===vehicles.driver)};
  },{model,ambient,suspend});
  console.log('saved driver',JSON.stringify(saved));
  expect(saved.source).toBe(suspend?'SUSPEND':'INTRO1');
  if(ambient)expect(saved.before).toBeUndefined();else expect(saved.before).toBeGreaterThan(1);
  expect(saved.after).toBe(saved.before);
  expect(saved.driver).toBe(saved.expected);
  expect(saved.world).toBe(ambient);
  expect(saved.row).toMatchObject({slot:saved.slot,model,health:751});
  await page.reload();
  await click('Resume');
  await page.waitForFunction(handle=>{
   const g=(window as any).__game,m=g?.missionForProfiling();
   return m?.vehicles.entity(handle)?.occupied&&m.playerControl&&!g.state().terrainHold&&!g.state().fadeAlpha;
  },saved.driver,{timeout:45000});
  const live=await page.evaluate(handle=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const car=m.vehicles.entity(handle),fleet=g.fleet();
   return {vehicle:w.pedVehicle(1),driver:w.vehicleDriver(handle),model:car.modelId,health:w.vehicleHealth(handle),
    occupied:[...fleet.cars,...fleet.bikes].filter(c=>c.occupied).length,
    scriptOwned:m.vehicles.scriptOwned(handle),slot:fleet.vehicleSlot(car),position:w.vehiclePosition(handle)};
  },saved.driver);
  console.log('restored driver',JSON.stringify(live));
  expect(live).toMatchObject({vehicle:saved.driver,driver:1,model,health:751,occupied:1,scriptOwned:!ambient,slot:saved.slot});
  const a=live.position,b=saved.row.position;
  expect(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)).toBeLessThan(1);
  expect(faults).toEqual([]);
 });
}

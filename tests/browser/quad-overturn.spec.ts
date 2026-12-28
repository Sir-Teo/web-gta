import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('Overturned quad uses the car event and the world-space crawl, respecting passenger opt-out',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const h=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const car=m.vehicles.create(471,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(car);
  const bike=m.vehicles.entity(car);
  w.freezeVehiclePosition(car,true);w.setUpsideDownVehicleNotDamaged(car,true);
  await g.bikeMount().clips.load(bike.assets.animGroup);
  const driver=m.peds.createInCar(4,'MALE01',car,'driver'),rear=m.peds.createInCar(4,'MALE01',car,0);
  return {driver,rear,car};
 });
 await page.waitForFunction(({driver,rear})=>{
  const m=(window as any).__game.missionForProfiling();
  return [driver,rear].every(p=>m.peds.entity(p)?.rider);
 },h);
 const start=await page.evaluate(({driver,rear,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const body=m.vehicles.entity(car).body,p=m.vehicles.positionOf(car);
  for(const who of [driver,rear])w.setPedCanBeKnockedOffBike(who,1);
  w.setPedFlag(rear,'getOutUpsideDownCar',false);
  m.runtime.game.camera.setCamPositionForFixedMode({x:p.x-3,y:p.y-4,z:p.z+1.8},{x:0,y:0,z:0});
  w.pointCameraAtVehicle(car,15,2);
  // Rest the top of the collision box on the road. A rotation
  // about the axle alone buries the exit probes under the surface.
  const {x,z}=body.translation(),y=g.groundAt(x,z,30)+m.vehicles.entity(car).nativeBody.boundsMax.z;
  body.setTranslation({x,y,z},true);body.setNextKinematicTranslation({x,y,z});
  const q={x:0,y:0,z:1,w:0};
  body.setRotation(q,true);body.setNextKinematicRotation(q);
  return g.gameTimeMs();
 },h);
 const sample=()=>page.evaluate(({driver,rear,car})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),bike=m.vehicles.entity(car);
  const rider=m.peds.entity(driver),exit=rider?.bikeExit,frame=exit?.pose();
  const view=g.occupants().views.get('script:'+bike.body.handle+':driver')?.view;
  return {now:g.gameTimeMs(),inverted:bike.upsideDownForCheck(),front:!!m.peds.rideOf(driver),rear:!!m.peds.rideOf(rear),
   clip:view?.snapshot().vehicleClip,above:!!frame?.crawl&&view?.headPosition()?.y>frame.crawl.position.y+.1,
   elapsed:exit?.time,head:view?.headPosition()?.y,origin:frame?.crawl?.position.y,health:[driver,rear].map(p=>m.peds.healthOf(p))};
 },h);
 await expect.poll(sample,{timeout:10000,intervals:[50]}).toMatchObject({
  inverted:true,front:true,rear:true,above:true,clip:'car_crawloutrhs',health:[100,100]});
 const during=await sample();
 console.log('Quad crawl',JSON.stringify({...during,ms:during.now-start}));
 expect(during.now-start).toBeGreaterThan(2000);
 await page.screenshot({path:info.outputPath('quad-crawl.png')});
 await expect.poll(sample,{timeout:10000}).toMatchObject({front:false,rear:true,health:[100,100]});
 await page.evaluate(({rear})=>(window as any).__game.missionForProfiling().runtime.world.setPedFlag(rear,'getOutUpsideDownCar',true),h);
 await expect.poll(sample,{timeout:10000}).toMatchObject({front:false,rear:false,health:[100,100]});
 expect(errors).toEqual([]);
});

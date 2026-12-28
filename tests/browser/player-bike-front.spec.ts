import {expect,test} from '@playwright/test';
import {stageTraffic} from './ambientDriver';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const protectedRider of [false,true])
test('05CB running directly at the nose of a ridden PCJ-600 uses the kick mount'+(protectedRider?' despite 039E':''),async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>{
  const pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await stageTraffic(page,461);
 const result=await page.evaluate(async protectedRider=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const bike=g.scanVehicle,ref=g.scanDriver,seat=ref.body,crowd=g.pedestrians(),cj=g.sim.player;
  const frame=()=>new Promise(requestAnimationFrame);
  // Turn the traffic bike west toward CJ, eight metres ahead on Grove Street.
  bike.body.setRotation({x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  const axes=navigator.getGamepads()[0]!.axes as number[];
  axes[2]=.5;await frame();await frame();axes[2]=0;
  const start=g.gameFrame();
  while(!cj.grounded||!mount.ready(bike)||g.gameFrame()-start<10){
   if(g.gameFrame()-start>300)throw Error('Bike clips or player ground unavailable');
   await frame();
  }
  const car=m.vehicles.handleFor(bike,bike.modelId),at=bike.body.translation();
  const driver=w.vehicleDriver(car);
  if(!(driver>1)||m.peds.entity(driver)!==seat)throw Error('Expected the scanned motorcyclist');
  w.setPedHealth(driver,61);m.peds.setArmour(driver,24);
  // Door 18 starts 826 directly, bypassing the side elbow's 039E check.
  if(protectedRider)w.setPedCantBeDraggedOut(driver,true);
  const ready={dx:at.x-cj.position.x,dz:at.z-cj.position.z,still:bike.canStepOut(),occupied:bike.ambientRider,protected:!!seat.cantBeDraggedOut};
  w.setPlayerControl(0,false);
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:car,time:-1},0x05cb);
  const begin=g.gameTimeMs(),trace:unknown[]=[],clips=new Set<string>();
  let previous='',run=0,front=false,jacked=false,fall:string|undefined,early=false,nextSample=0;
  // Check the first render without a seated rider, before the asynchronous
  // handle handoff can hide a one-frame gap from a requestAnimationFrame poll.
  const render=crowd.render;
  let firstFoot:{alpha:number;renderAlpha:number;visible:boolean}|null|undefined;
  crowd.render=function(...args:unknown[]){
   render.apply(this,args);
   if(bike.ambientRider||firstFoot!==undefined)return;
   const ped=crowd.people.find((p:any)=>p.lastVehicle===bike);
   firstFoot=ped?{alpha:ped.alpha,renderAlpha:ped.view.alpha,visible:ped.view.root.visible}:null;
  };
  while(g.gameTimeMs()-begin<9000){
   await frame();
   const t=g.gameTimeMs()-begin,dx=at.x-cj.position.x,dz=at.z-cj.position.z;
   const clip=mount.bike===bike?mount.pose()?.clip:undefined;
   if(clip)clips.add(clip);
   // Sprint selection precedes the slowdown into door 18, three metres ahead of the bike.
   if(g.bikeApproach()&&dx>3&&Math.abs(dz)<.5)run=Math.max(run,cj.moveBlend);
   if(cj.grounded&&dx>2.5&&dx<3.5&&Math.abs(dz)<.5)front=true;
   if(seat.bikeExit?.phase==='jacked'&&bike.ambientRider){
    if(!!seat.cantBeDraggedOut!==protectedRider)throw Error('039E changed before release');
    jacked=true;
   }
   if(ref.body!==seat&&crowd.hasPed(ref.body)){
    const ped=ref.body;
    if(ped.down>0)fall??=ped.fallClip;
   }
   if(bike.occupied&&bike.ambientRider)early=true;
   const status=w.scriptTaskStatus(1,0x05cb),state={status,phase:mount.phase,clip,jacked,fall,rider:bike.ambientRider,occupied:bike.occupied,front};
   const key=JSON.stringify(state);
   if(key!==previous||clip&&t>=nextSample){
    trace.push({...state,t,dx,dz,height:cj.position.y,heading:cj.heading,blend:cj.moveBlend});
    previous=key;nextSample=t+200;
   }
   if(status===7&&bike.occupied)break;
  }
  crowd.render=render;
  return {ready,run,front,jacked,fall,firstFoot,clips:[...clips],early,trace,status:w.scriptTaskStatus(1,0x05cb),
   former:{retained:m.peds.entity(driver)===ref.body,ride:w.pedVehicle(driver)??null,health:m.peds.healthOf(driver),armour:m.peds.armourOf(driver)},
   driver:bike.occupied&&w.pedVehicle(1)===car&&w.vehicleDriver(car)===1,
   same:ref.body!==seat&&crowd.hasPed(ref.body)&&ref.body.lastVehicle===bike&&m.world.scriptPedCarried(ref.body)?.driveScan===ref,
   errors:[...m.snapshot().skipped,...m.gaveUp,...g.state().subsystemFaults]};
 },protectedRider);
 console.log('CJ front 05CB',JSON.stringify(result));
 expect(result.ready).toMatchObject({still:true,occupied:true,protected:protectedRider});
 expect(result.ready.dx).toBeCloseTo(8,1);
 expect(Math.abs(result.ready.dz)).toBeLessThan(.1);
 expect(result.run).toBeGreaterThan(1.5);
 expect(result.firstFoot).toEqual({alpha:255,renderAlpha:1,visible:true});
 expect(result.former).toEqual({retained:true,ride:null,health:61,armour:24});
 expect(result).toMatchObject({front:true,clips:['bikes_kick'],early:false,jacked:true,fall:'bike_fallr',same:true,status:7,driver:true,errors:[]});
});

test('05CB also kicks a 039E-protected script driver off the front of a quad',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount();
  const frame=()=>new Promise(requestAnimationFrame);
  const id=m.vehicles.create(471,{x:2503,y:-1680,z:-100},90);
  await m.vehicles.whenSettled(id);
  const quad=m.vehicles.entity(id),driver=m.peds.createInCar(4,'MALE01',id,'driver');
  g.placePlayer(2495,g.groundAt(2495,1680,25)+.025,1680);
  const until=g.gameTimeMs()+12000;
  while(!quad.body.isEnabled()||!quad.canStepOut()||!m.peds.entity(driver)||!g.sim.player.grounded||!mount.ready(quad)){
   if(g.gameTimeMs()>until)throw Error('Quad and driver did not settle');
   await frame();
  }
  w.freezeVehiclePosition(id,true);
  w.setPedCantBeDraggedOut(driver,true);
  w.setPlayerControl(0,false);
  const seat=m.peds.entity(driver),clips=new Set<string>();
  w.givePedScriptedTask(1,{kind:'enterCarAsDriver',vehicle:id,time:-1},0x05cb);
  let jacked=false,fall:string|undefined;
  while(g.gameTimeMs()<until){
   await frame();
   if(mount.bike===quad&&mount.pose()?.clip)clips.add(mount.pose().clip);
   if(seat.cantBeDraggedOut&&seat.bikeExit?.phase==='jacked'&&w.vehicleDriver(id)===driver)jacked=true;
   const foot=m.peds.entity(driver);
   if(foot?.down>0)fall??=foot.fallClip;
   if(quad.occupied&&fall&&w.scriptTaskStatus(1,0x05cb)===7)break;
  }
  return {clips:[...clips],jacked,fall,driver:quad.occupied&&w.vehicleDriver(id)===1,
   status:w.scriptTaskStatus(1,0x05cb),faults:g.state().subsystemFaults};
 });
 console.log('039E front quad',result);
 expect(result).toEqual({clips:['quad_kick'],jacked:true,fall:'bike_fallr',driver:true,status:7,faults:[]});
});

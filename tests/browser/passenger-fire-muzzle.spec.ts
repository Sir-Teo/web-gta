import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('switching passenger associations applies a fixed torso correction only once',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,view=g.render().nativeCharacter;
  const bank=await g.carEntry().clips.block('bike_dbz'),source=bank.get('pass_driveby_rhs');
  if(!source)throw Error('Missing right pillion clip');
  // Isolate the clip-name transition. Neither the authored pose nor
  // the camera's correction changes as the new association blends in.
  view.installVehicleClips({first:source,second:source});
  const frame={position:{...g.sim.player.position},heading:0};
  const correction={heading:0,side:true,yaw:.31,pitch:-.16};
  const sample=(clip:string,blend:number,aim=true)=>{
   if(!view.updateVehicle(frame,{clip,seconds:.3,blend,passengerTorso:aim?correction:undefined}))throw Error('Missing pose binding');
   const torso=view.hand(3),rotation=torso.quaternion.clone();
   torso.matrix.decompose(torso.position.clone(),rotation,torso.scale.clone());
   return rotation;
  };
  const base=sample('first',1,false),aimed=sample('first',1);
  const changes=[sample('first',1).angleTo(aimed)];
  for(const clip of ['second','first','second','first'])changes.push(sample(clip,.25).angleTo(aimed));
  const reset=sample('first',1,false).angleTo(base);
  view.endVehicle();
  return {correction:aimed.angleTo(base),changes,reset};
 });
 console.log('Passenger torso',JSON.stringify(result));
 expect(result.correction).toBeGreaterThan(.25);
 expect(result.reset).toBeLessThan(.00001);
 for(const error of result.changes)expect(error).toBeLessThan(.00001);
});

test('522 then 471 use the right-hand firing point and their own pillion animation on the move',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 for(const model of [522,471]){
  const ride=await page.evaluate(async model=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,render=g.render(),cj=render.nativeCharacter,gun=g.weapons();
   const frame=()=>new Promise(requestAnimationFrame);
   const id=m.vehicles.create(model,{x:2501,y:-1680,z:-100},90);
   await m.vehicles.whenSettled(id);
   const bike=m.vehicles.entity(id),body=bike.body,driver=m.peds.createInCar(4,'MALE01',id,'driver');
   const until=g.gameTimeMs()+8000;
   while(!body.isEnabled()||!bike.canStepOut()||!g.occupants().views.get(`script:${body.handle}:driver`)?.view.root.visible){
    if(g.gameTimeMs()>until)throw Error('Missing bike or driver');
    await frame();
   }
   w.freezeVehiclePosition(id,true);
   w.setPlayerControl(0,true);
   if(model===522){
    w.givePedWeapon(1,28,300);
    w.setPedCurrentWeapon(1,28);
    g.pillionCharacter=cj;
   }
   if(g.pillionCharacter!==cj)throw Error('The player changed between rides');
   w.warpPedIntoCarAsPassenger(1,id,0);
   w.givePedScriptedTask(1,{kind:'driveBy',targetPed:-1,targetVehicle:-1,x:0,y:0,z:0,radius:300,type:8,rightHandCarSeat:true,fireRate:100},0x0713);
   const q=body.rotation();
   render.yaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y))-Math.PI*.55;
   render.pitch=.29;
   const clip='pass_driveby_rhs',key=model===471?'quad_dbz:'+clip:clip;
   const hand=cj.hand(24);
   const heldMuzzle=()=>{
    let muzzle:any;
    hand.traverseVisible((o:any)=>{if(o.name.toLowerCase()==='gunflash')muzzle=o;});
    return muzzle;
   };
   while(cj.snapshot().vehicleClip!==key||!gun.ready||!heldMuzzle()){
    if(g.gameTimeMs()>until)throw Error('Missing held SMG or clip '+key+' on '+cj.snapshot().vehicleClip);
    await frame();
   }
   // Both IFP files call this clip Pass_Driveby_RHS. Sample the cached
   // association at its fire marker and compare it to the loaded source.
   const source=g.carEntry().clips.peek(model===471?'quad_dbz':'bike_dbz',clip);
   const bikeClip=g.carEntry().clips.peek('bike_dbz',clip);
   const path='/src/animation/sample.ts',{sampleTrack}=await import(path);
   let matched=0,error=0,bikeDifference=0;
   cj.vehicleBindings.get(key).visitPose(.3,false,(bone:any,rotation:any)=>{
    const track=source.tracks.find((t:any)=>t.boneId>=0&&cj.hand(t.boneId)===bone);
    if(!track)return;
    const pose={rotation:rotation.clone(),translation:null};
    sampleTrack(track,.3,pose);
    error=Math.max(error,rotation.angleTo(pose.rotation));
    const previous=bikeClip.tracks.find((t:any)=>t.boneId===track.boneId);
    if(previous){
     sampleTrack(previous,.3,pose);
     bikeDifference=Math.max(bikeDifference,rotation.angleTo(pose.rotation));
    }
    matched++;
   });
   // The weapon model's flash dummy does not coincide with the weapon.dat
   // firing offset. Measure their separation in local hand coordinates.
   const localFlash=hand.worldToLocal(heldMuzzle().getWorldPosition(hand.position.clone()));
   const flashGap=localFlash.distanceTo(hand.position.clone().fromArray(gun.inventory.info().fireOffset));
   w.freezeVehiclePosition(id,false);
   w.givePedScriptedTask(driver,{kind:'carDriveToCoord',vehicle:id,x:2456,y:-1680,z:13,speed:8,driveStyle:0,model:-1,drivingStyle:2},0x05d1);
   while(Math.hypot(body.linvel().x,body.linvel().z)<3){
    if(g.gameTimeMs()>until)throw Error('Script driver failed to pull away');
    await frame();
   }
   const trace=gun.onTrace,shots:any[]=[],start=body.translation();
   g.pillionProbe={trace,shots};
   gun.onTrace=(from:any,to:any,owner:string)=>{
    if(owner==='player'){
     // Read the actual rendered hand, independent of the firing helper.
     const offset=gun.inventory.info().fireOffset;
     const muzzle=hand.localToWorld(hand.position.clone().fromArray(offset));
     const flash=heldMuzzle()?.getWorldPosition(hand.position.clone());
     const p=body.translation(),v=body.linvel();
     const oldWindow=hand.position.clone().set((bike.assets.collision.bounds.max[0]+.5),0,0).applyQuaternion(body.rotation()).add(p);
     oldWindow.y+=1.2;
     shots.push({ammo:w.pedWeaponAmmo(1,28),clip:cj.snapshot().vehicleClip,error:muzzle.distanceTo(from),
      flashGap:flash?.distanceTo(from),oldGap:oldWindow.distanceTo(from),speed:Math.hypot(v.x,v.z),
      travel:Math.hypot(p.x-start.x,p.z-start.z),origin:[from.x,from.y,from.z]});
    }
    trace?.(from,to,owner);
   };
   return {id,driver,key,matched,error,bikeDifference,flashGap,ammo:w.pedWeaponAmmo(1,28)};
  },model);
  // The on-foot hint must already be gone by the time CJ can aim.
  expect(await page.locator('.onboarding').isVisible()).toBe(false);
  await page.keyboard.down('ControlLeft');
  await page.waitForFunction(()=>(window as any).__game.pillionProbe.shots.length>=4,undefined,{timeout:6000});
  await page.screenshot({path:info.outputPath(`passenger-${model}.png`)});
  await page.keyboard.up('ControlLeft');
  const result=await page.evaluate(id=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const {trace,shots}=g.pillionProbe;
   g.weapons().onTrace=trace;
   const state={shots,driver:w.vehicleDriver(id),passenger:w.pedInPassengerSeat(id,0),ammo:w.pedWeaponAmmo(1,28),faults:g.state().subsystemFaults};
   w.clearPedTasks(1);
   w.warpPedFromCarToCoord(1,2497,-1680,g.groundAt(2497,1680,25)+.05);
   w.deleteVehicle(id);
   return state;
  },ride.id);
  console.log(model,JSON.stringify({ride,...result}));
  expect(errors).toEqual([]);
  expect(ride.matched).toBeGreaterThan(4);
  expect(ride.error).toBeLessThan(.00001);
  if(model===471)expect(ride.bikeDifference).toBeGreaterThan(.01);
  expect(result).toMatchObject({driver:ride.driver,passenger:1,ammo:ride.ammo-result.shots.length,faults:[]});
  for(const [i,shot] of result.shots.entries()){
   expect(shot).toMatchObject({clip:ride.key,ammo:ride.ammo-i-1});
   expect(shot.error).toBeLessThan(.001);
   expect(shot.flashGap).toBeCloseTo(ride.flashGap,4);
   expect(shot.oldGap).toBeGreaterThan(.1);
  }
  expect(result.shots[0].speed).toBeGreaterThan(1);
  expect(result.shots.at(-1).travel).toBeGreaterThan(1);
 }
});

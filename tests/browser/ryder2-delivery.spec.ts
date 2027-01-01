import {loadRyderCargo} from './ryder2Loading';
import {expect,test} from '@playwright/test';
import {endStoryMission,stopDrawing} from './freeRoam';

const fullLoad=process.env.RYDER2_FULL_LOAD==='1';
const route=fullLoad?[75,82,66,68,67,69]:[66,68];
test(fullLoad?'RYDER2 accepts six physical deliveries with one forklift':
 'RYDER2 accepts two warehouse crates on consecutive trips by the same forklift',async({page})=>{
 test.setTimeout(fullLoad?300000:120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await stopDrawing(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),game=m.runtime.game;
  game.carDensityMultiplier=0;game.pedDensityMultiplier=0;
  m.runtime.world.setPedCoordinates(1,2782,-2418,13.8);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return s.player.grounded&&!s.terrainHold&&s.following?.pending===null&&g.groundAt(2797,2417,13)>12;
 },undefined,{timeout:35000});
 await page.evaluate(async full=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const path='/src/assets/carRecordings.ts',rot='/src/simulation/recordingBody.ts';
  const {readCarRecording,readCarRecordingIndex,findRecording}=await import(/* @vite-ignore */ path);
  const {rotationFromNativeRows}=await import(/* @vite-ignore */ rot);
  const playback='/src/engine/carRecordingPlayback.ts';
  const {lerpMatrix,restoreInfoForMatrix}=await import(/* @vite-ignore */ playback);
  // RYDER2 stops recording 524 after timer 32 passes 10600 (823130).
  // Use the playback clock observed at that stop in the dock replay.
  const img=await(await fetch('/play/world/files/data/paths/carrec.img')).blob();
  const frames=await readCarRecording(img,findRecording(await readCarRecordingIndex(img),524)),stop=10733.25;
  const i=frames.findIndex((f:{time:number})=>f.time>=stop),a=frames[i-1],b=frames[i];
  const parked=lerpMatrix(restoreInfoForMatrix(a),restoreInfoForMatrix(b),Math.fround((stop-a.time)/(b.time-a.time)));
  // Stage the empty forklift once. The full route starts outside the warehouse.
  const start=full?{x:2759.54,y:-2401.94,z:13.3}:{x:2792.9,y:-2417.14,z:13.3};
  const [x,y,z]=parked.position,van=m.vehicles.create(414,{x,y,z}),fork=m.vehicles.create(530,start,270);
  await Promise.all([m.vehicles.whenSettled(van),m.vehicles.whenSettled(fork)]);
  const truck=m.vehicles.entity(van),body=truck.body;
  const q=rotationFromNativeRows(parked.right,parked.forward);
  body.setRotation(q,true);body.setTranslation({x,y:z,z:-y},true);
  w.freezeVehiclePosition(van,true);
  // Ryder has left the stopped van. The original collision swap needs him alive and on foot.
  r.game.specialCharacters.load(1,'RYDER2');
  const ryder=m.peds.create(4,290,{x:x+3*parked.right[0]+5.5*parked.forward[0],y:y+3*parked.right[1]+5.5*parked.forward[1],z});
  r.globals.setInt32(528,ryder,true);
  // Preserve original mission-relative branches and all cargo commands.
  // Link the six-crate objective, spawn and mass loop, collision setup and
  // van setup to the original timer, loading cutaway and completion check.
  // Omit the earlier drive, gunfight, Ryder dialogue and reinforcement AI.
  const base=809308,space=r.scriptArchive.slice(base,851584),link=(at:number,to:number)=>{
   const p=at-base;space.set([2,0,1],p);new DataView(space.buffer,space.byteOffset).setInt32(p+3,base-to,true);
  };
  link(811187,816602);link(817350,820804);link(820945,823711);link(823740,823884);link(823891,809406);
  link(809602,844975);link(845385,825863);link(826553,826922);link(827044,809406);
  const t=r.start(811180-base,[],{space,mission:true}).thread;
  t.name='RYDER2';t.usesMissionCleanup=false;
  for(const [i,v] of [[95,van],[99,fork],[328,-1]])t.locals.setInt32(i*4,v,true);
  g.ryderDelivery={t,van,fork,ryder};
 },fullLoad);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{t,fork,ryder}=g.ryderDelivery;
  const id=t.locals.getInt32(66*4,true);
  return t.ip<500&&id>0&&!!g.scriptObjectViews().bodyOf(id)&&m.vehicles.entity(fork).wheelsOnGround>=3&&!!m.peds.entity(ryder);
 },undefined,{timeout:12000});
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.warpPedIntoCar(1,g.ryderDelivery.fork);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,{t}=g.ryderDelivery,id=t.locals.getInt32(93*4,true);
  return t.locals.getInt32(196*4,true)===1&&id>0&&!!g.scriptObjectViews().bodyOf(id);
 },undefined,{timeout:7000});
 const result=await page.evaluate(loadRyderCargo,{full:fullLoad,route});
 console.log('RYDER2 delivery',JSON.stringify(result));
 expect(result.collision.toUpperCase()).toBe('FAKE_MULE_COL');
 expect(result.target.x).toBeCloseTo(2770.84334,3);
 expect(result.target.y).toBeCloseTo(-2417.69463,3);
 expect(result.target.z).toBeCloseTo(14.78355,3);
 expect(result).toMatchObject({count:route.length,required:6,faults:[]});
 if(fullLoad)expect(result.step).toBe(99);
 expect(result.delivered.map(d=>d.index)).toEqual(route.map(slot=>slot-62));
 for(const [i,delivery] of result.delivered.entries()){
  expect(delivery.before).toMatchObject({loaded:i,attached:false});
  expect(delivery.lifted.attached).toBe(true);
  expect(delivery.lifted.crate.z-delivery.before.crate.z).toBeGreaterThan(.7);
  expect(delivery.turn.attached).toBe(true);
  expect(delivery).toMatchObject({count:i+1,inRange:true,removed:true,freed:true,seated:true});
 }
 // RYDER2 unfreezes the Mule at 828616 while CJ is still in the
 // forklift. The replacement collision model survives until he gets out.
 const handoff=await page.evaluate(async()=>{
  const g=(window as any).__game,{t,van}=g.ryderDelivery,m=g.missionForProfiling(),w=m.runtime.world;
  const mule=m.vehicles.entity(van),body=mule.body,at=body.translation().y;
  const shell=t.locals.getInt32(93*4,true),objects=m.runtime.game.objects;
  const ready=()=>objects.exists(shell)&&!body.collider(0).isEnabled()&&!mule.frozen;
  w.freezeVehiclePosition(van,false);
  const start=g.gameTimeMs();
  let rise=0,contacts=0;
  do{
   await new Promise(requestAnimationFrame);
   if(!ready())throw Error('Lost the replacement collision during the handoff');
   rise=Math.max(rise,Math.abs(body.translation().y-at));
   contacts=Math.max(contacts,mule.wheelsOnGround);
  }while(g.gameTimeMs()-start<1800);
  w.warpPedFromCarToCoord(1,2774.8,-2420,12.7);
  const end=g.gameTimeMs()+3000;
  while(g.gameTimeMs()<end){
   await new Promise(requestAnimationFrame);
   if(!objects.exists(shell)&&body.collider(0).isEnabled()&&mule.wheelsOnGround===4)break;
  }
  return {rise,contacts,removed:!objects.exists(shell),restored:body.collider(0).isEnabled(),
   wheels:mule.wheelsOnGround,height:body.translation().y,faults:g.state().subsystemFaults};
 });
 expect(handoff).toMatchObject({contacts:0,removed:true,restored:true,wheels:4,faults:[]});
 expect(handoff.rise).toBeLessThan(.01);
 expect(handoff.height).toBeCloseTo(13.71,0);
 expect(errors).toEqual([]);
});

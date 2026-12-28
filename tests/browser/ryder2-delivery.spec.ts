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
 const result=await page.evaluate(async({full,route})=>{
  const g=(window as any).__game,{t,van,fork}=g.ryderDelivery,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const local=(i:number)=>t.locals.getInt32(i*4,true),objects=r.game.objects;
  const loader=m.vehicles.entity(fork),body=loader.body,truck=w.vehicleMatrix(van);
  const offset=(axis:'x'|'y'|'z')=>truck.position[axis]-2.61*truck.forward[axis]+1.04*truck.up[axis];
  const target={x:offset('x'),y:offset('y'),z:offset('z')};
  const collision=objects.at(local(93)).model;
  const originals=route.map(slot=>{
   const id=local(slot);
   return {slot,id,position:{...objects.at(id).position}};
  });
  let box=originals[0].id,load=objects.at(box),carryingAt:number|undefined;
  const sample=()=>{
   const p=body.translation(),u=body.linvel();
   return {x:p.x,y:-p.z,heading:w.vehicleHeading(fork),speed:Math.hypot(u.x,u.z),yaw:body.angvel().y,
    lift:loader.movingComponentOffset(),crate:{...load.position},attached:objects.exists(box)&&w.objectIsAttached(box),
    loaded:local(127),cutaway:local(271)};
  };
  type State=ReturnType<typeof sample>;
  const keys=new Set<string>();
  const press=(...codes:(string|undefined)[])=>{
   const wanted=new Set(codes.filter((code):code is string=>!!code));
   for(const code of new Set([...wanted,...keys])){
    const down=wanted.has(code);
    if(keys.has(code)===down)continue;
    document.body.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
    if(down)keys.add(code);else keys.delete(code);
   }
  };
  const until=async(label:string,done:(s:State)=>boolean,ms=full?5000:6000)=>{
   const end=g.gameTimeMs()+ms;
   for(;;){
    const state=sample();
    if(carryingAt===state.loaded&&!state.attached)throw Error('Lost crate '+box+' while '+label+' '+JSON.stringify(state));
    if(done(state))return;
    await new Promise(requestAnimationFrame);
    if(g.gameTimeMs()>end)throw Error(label+' for crate '+box+': '+JSON.stringify(sample()));
   }
  };
  const stop=async()=>{
   press('Space');
   await until('braking',s=>s.speed<(full?.12:.17));
  };
  // Steer toward a point in native XY, compensating for the current yaw rate.
  const direction=(error:number,threshold:number)=>error>threshold?'KeyA':error< -threshold?'KeyD':undefined;
  const aim=(s:State,x:number,y:number,stack=false)=>{
   const dest=Math.atan2(s.x-x,y-s.y)*180/Math.PI;
   return direction((dest-s.heading+540)%360-180-s.yaw*(stack?10:9),stack?3:2);
  };
  const backAim=(s:State,x:number,y:number)=>{
   const dest=Math.atan2(x-s.x,s.y-y)*180/Math.PI;
   return direction(-((dest-s.heading+540)%360-180-s.yaw*12),2);
  };
  const raise=async(height:number)=>{
   press('Space','Numpad2');
   await until('lifting',s=>s.lift>height);
   const lifted=sample();
   if(!lifted.attached)throw Error('Load missed the forks '+JSON.stringify(lifted));
   carryingAt=lifted.loaded;
   return lifted;
  };
  const turnInAisle=async()=>{
   press('KeyW','KeyA');await until('turning north',s=>s.heading>330||s.heading<60);await stop();
   // A diagonal pickup backs closer to the south wall. Leave three metres
   // for the reversing arc before steering the counterweight toward it.
   if(sample().y< -2417.8){
    press('KeyW');await until('clearing the south wall',s=>s.y>= -2417.55);await stop();
   }
   press('KeyS','KeyD');await until('turning west',s=>s.heading<120&&s.heading>23);await stop();
  };
  // Take the first outdoor box around the corner and turn in the warehouse aisle.
  const firstOutdoor=async()=>{
   press('KeyW');await until('inserting forks',s=>s.crate.x-s.x<2.35);await stop();
   const lifted=await raise(.98);
   press('KeyW');await until('clearing the stack',s=>s.x>2766.35);
   press('KeyD','KeyW');await until('turning south',s=>s.heading<211);await stop();
   await until('passing the corner',s=>{
    press('KeyW',aim(s,2773,-2415.3));
    return s.y< -2411.4;
   });
   press('KeyA','KeyW');await until('turning east',s=>s.heading>246);await stop();
   await until('entering the aisle',s=>{
    press('KeyW',aim(s,2789,-2417.15));
    return s.x>2785.8;
   },8000);
   await stop();
   await turnInAisle();
   return lifted;
  };
  // Approach the second outdoor box from the east and reverse back into the aisle.
  const secondOutdoor=async()=>{
   press('KeyS','Numpad8');await until('clearing van',s=>s.x>2776.25);await stop();
   press('Space','Numpad8');await until('lowering',s=>!s.lift);
   press('KeyW','KeyD');await until('turning north',s=>s.heading<23||s.heading>300);await stop();
   await until('north road',s=>{
    press(s.speed>6?'Space':'KeyW',aim(s,2772.3,-2400.72));
    return s.y> -2405.6;
   });
   press('KeyW','KeyA');await until('turning west',s=>s.heading>60&&s.heading<130);await stop();
   await until('approaching second crate',s=>{
    press(s.speed>4?'Space':'KeyW',aim(s,s.crate.x,s.crate.y));
    return s.x<s.crate.x+2.15+s.speed*s.speed/50;
   });
   await stop();
   const lifted=await raise(.98);
   press();
   press('KeyS');await until('reversing',s=>s.x>2767.65);
   press('KeyS','KeyA');
   await until('turning back',s=>{
    press(s.speed>6.1?'Space':'KeyS','KeyA');
    return s.heading<24||s.heading>310;
   });
   await stop();
   await until('reversing along road',s=>{
    press(s.speed>6?'Space':'KeyS',backAim(s,2773.2,-2417));
    return s.y< -2414.1;
   });
   press('KeyS','KeyD');await until('reversing into aisle',s=>s.heading>59&&s.heading<145);await stop();
   await until('making room to turn',s=>{
    press('KeyS',backAim(s,2785,-2417.24));
    return s.x>2783.5;
   });
   await stop();
   return lifted;
  };
  const warehouse=async(first:boolean)=>{
   if(first){
    // The shorter test starts facing the first warehouse box.
    press('KeyW');await until('inserting forks',s=>s.crate.x-s.x<2.84);
   }else{
    press('KeyS','Numpad8');await until('leaving van',s=>s.x>2780);await stop();
    press('Space','Numpad8');await until('lowering',s=>!s.lift);
    press('KeyS','KeyD');await until('turning south',s=>s.heading>151);await stop();
    await until('returning to stack',s=>{
     const dx=s.crate.x-s.x;
     press(dx>6||s.speed<4?'KeyW':'Space',dx<4.5?undefined:aim(s,s.crate.x,s.crate.y,true));
     return dx<2.21+s.speed*s.speed/50;
    },9000);
   }
   await stop();
   const lifted=await raise(.97);
   press('KeyS');await until('backing clear',s=>s.x<2790);await stop();
   await turnInAisle();
   return lifted;
  };
  try{
   const delivered=[];
   for(const [i,original] of originals.entries()){
    const {slot,id}=original;
    box=local(slot);load=objects.at(box);
    const before=sample();
    if(!w.pedIsSittingInCar(1,fork)||before.attached||box!==id)throw Error('Unexpected starting state for slot '+slot);
    const lifted=await (slot===75?firstOutdoor():slot===82?secondOutdoor():warehouse(i===0));
    const turn=sample();
    if(!turn.attached)throw Error('Lost crate on turn '+slot);
    let inRange=false;
    await until('van loading',s=>{
     if(s.loaded>i)return true;
     const {x,y,z}=s.crate;
     if(Math.abs(x-target.x)<.71&&Math.abs(y-target.y)<1&&Math.abs(z-target.z)<1.12)inRange=true;
     const straight=full?s.x<2774:s.x<target.x+3.3;
     press('KeyW',straight?undefined:aim(s,target.x,target.y,!full));
     return false;
    },full?10000:9000);
    carryingAt=undefined;
    const count=local(127),index=local(272),removed=!objects.exists(box);
    if(!inRange||index!==slot-62||!removed||count!==i+1)throw Error('Unexpected acceptance for slot '+slot+' '+JSON.stringify(sample()));
    const accepted=sample();
    press();
    await until('end of loading cutaway',s=>s.cutaway===0&&m.playerControl);
    delivered.push({original,before,lifted,turn,accepted,inRange,count,index,removed,
     freed:!g.scriptObjectViews().bodyOf(box),seated:w.pedIsSittingInCar(1,fork)});
   }
   if(full)await until('six-crate completion',()=>local(35)===99);
   return {delivered,collision,target,count:local(127),step:local(35),required:local(200),faults:g.state().subsystemFaults};
  }finally{press();}
 },{full:fullLoad,route});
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
 expect(errors).toEqual([]);
});

import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function approachUnity(page:Page,occupied:boolean,clockwise:boolean){
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state();
  return !s.terrainHold&&!s.fadeAlpha&&s.player.grounded&&g.missionForProfiling().playerControl;
 });
 await page.evaluate(async clockwise=>{
  const g=(window as any).__game,f=g.fleet(),r=g.missionForProfiling().runtime;
  r.game.disableRandomTrains=true;
  // Keep the four staged civilians as the only candidates. An ambient
  // dealer at Unity can legitimately interrupt boarding with TASK_PLAY_ANIM.
  r.game.pedDensityMultiplier=0;
  // Select Unity, the Streak's direction and its top speed roll. Two passengers
  // out and two in at each eligible carriage, with the normal platform AI.
  let i=0;f.trainPopulation.randomInt=()=>[330,Number(clockwise),29][i++%3];
  f.trainPassengerRandom=()=>1;
  await f.trainTracks();
  // Approach from the west on the return trip. Node 332 lies over 220 m
  // from x=1725, and its predecessor is inside the 60 m spawn exclusion.
  g.placePlayer(clockwise?1725:1700,24,1932);
 },clockwise);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.state(),[x,,z]=s.camera.position;
  return s.player.grounded&&!s.terrainHold&&Math.hypot(x-1725,z-1954)<45&&g.pedestrians()?.catalog;
 },undefined,{timeout:55000});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.disableRandomTrains=false;r.world.setTimeScale(4);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,head=[...g.fleet().trains].find((t:any)=>t.carriage.isFront)?.carriage;
  return head&&!head.stoppedAtStation&&Math.abs(head.speed)<.019&&Math.abs(head.speed)>.01&&
   Math.abs(head.next.next.position[0]-1720)<15;
 },undefined,{timeout:100000});
 const setup=await page.evaluate(occupied=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,f=g.fleet(),crowd=g.pedestrians();
  const head=[...f.trains].find((t:any)=>t.carriage.isFront).carriage;
  w.setTimeScale(1);
  const cars=[f.trainFor(head.next),f.trainFor(head.next.next)],handles=cars.map(t=>m.vehicles.handleFor(t,t.modelId));
  // Let CJ stand between the two cars so the waiting pedestrians stay
  // inside the normal ambient culling distance even with the camera turned.
  const [x,,z]=cars[0].carriage.position;
  const px=occupied?x:head.clockwise?1710:1723,pz=occupied?-cars[0].carriage.position[1]-2.65:1945;
  g.placePlayer(px,g.groundAt(px,pz,z+1)+.05,pz);
  const walkers:any[]=[];
  // The normal clockwise run approaches the platform lip from below.
  // In the scripted control, wait up top on CJ's side of the door. People
  // getting off can push a walker on the far side past the 25 m cull range.
  const platform=occupied?[1697,1702,1717,1719]:head.clockwise?[1697,1702,1718,1723]:[1731,1736,1710,1715];
  for(const [i,x] of platform.entries()){
   const z=occupied&&i>=2?1951:1949,y=g.groundAt(x,z,16);
   const made=crowd.spawnParkedDriver(i%3,{x,y,z},0,undefined,undefined,(p:any)=>{p.loiter=true;walkers.push(p);});
   if(!made)throw Error('Could not place civilian on platform');
  }
  const guest=occupied?w.createCharInsideCar(handles[1],4,147,1):undefined;
  // Keep pre-existing SCM references on one coach. This should not promote
  // the actors to mission ownership or replace their handles on boarding.
  const refs=head.clockwise&&!occupied?walkers.slice(0,2).map(p=>m.referenceStreetPed(p,4,
   crowd.modelNameForRef(p.modelRef),m.world.scriptPedPosition(p),p.actor.player.heading,p.health)):[];
  g.unityStop={head,cars,handles,walkers,guest,refs};
  return {consist:[head,head.next,head.next.next].map(c=>c.model.model),open:head.passengersCanEnterAndLeave,clockwise:head.clockwise,
   ambient:cars.every(t=>!t.missionCar),walkers:walkers.filter(p=>!p.mission&&p.health>0).length};
 },occupied);
 expect(setup).toEqual({consist:[538,570,570],open:false,ambient:true,walkers:4,clockwise});
 if(occupied){
  await page.waitForFunction(()=>{
   const g=(window as any).__game,u=g.unityStop;
   return g.sim.player.grounded&&g.fleet().trainForEntry()===u.cars[0]&&g.missionForProfiling().peds.entity(u.guest);
  },undefined,{timeout:5000});
  await page.keyboard.press('KeyF');
  await page.waitForFunction(()=>{const g=(window as any).__game;return g.fleet().occupiedTrain===g.unityStop.cars[0];},undefined,{timeout:5000});
 }
}

for(const [clockwise,occupied] of [[true,false],[false,false],[true,true]] as const)
test(occupied?'CJ blocks turnover on his 570 while a scripted passenger keeps a different seat on the other':
 'both Unity coaches release pedestrians and take different waiting passengers aboard on the '+(clockwise?'right':'left'),async({page})=>{
 test.setTimeout(185000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await approachUnity(page,occupied,clockwise);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,f=g.fleet(),crowd=g.pedestrians();
  const {head,cars,handles,walkers,guest,refs}=g.unityStop,frame=()=>new Promise(requestAnimationFrame);
  // CTrain::OpenDoor moves a single 570 panel along native Y. The untouched
  // side keeps its authored DFF translation (slightly different from .25).
  const traces=[0,1].map(i=>{
   const panel=(side:string)=>cars[i].root.getObjectByName('door_'+side+'f_dummy').matrix.elements;
   const active=panel(head.clockwise?'r':'l'),other=panel(head.clockwise?'l':'r');
   return {out:new Set<any>(),released:new Set<any>(),incoming:new Set<any>(),clips:new Set<string>(),states:[] as string[],
    active,other,original:other[13],door:{sliding:false,exitY:0,closed:false,entryOpen:true,oppositeMoved:false}};
  });
  const script=guest&&m.peds.entity(guest);
  // The last walker posts the close sound just before being replaced by
  // a seated body. Run 0855 in the next script pass, before the world sweep.
  const probe:{sound?:DataView}={};
  const doorSound=crowd.onDoorSound;
  if(refs.length)crowd.onDoorSound=(p:any,level:number,origin:any)=>{
   doorSound(p,level,origin);
   const id=refs[walkers.indexOf(p)];
   if(!id||level!==120||cars[0].turnover.phase!==4)return;
   const sample=(source:number,out:number)=>[0x55,8,3,source,0,3,1,0,3,2,0,3,3,0,3,out,0];
   const {thread}=m.runtime.start(0,[id],{space:Uint8Array.from([
    0xc0,3,3,0,0,3,4,0, // 03C0 confirms the retained handle is already aboard
    ...sample(0,5),...sample(6,7),1,0,4,0,...sample(0,8),0x4e,0,
   ])});
   const sound=probe.sound=thread.locals as DataView;
   [origin.x,-origin.z,origin.y].forEach((v,i)=>thread.locals.setFloat32(4*(i+1),v,true));
   sound.setInt32(24,-1,true);sound.setFloat32(32,-1,true);
  };
  let intact=true,opened=false;
  const approach:number[]=[];
  w.setTimeScale(2);
  // Allow accepted entries to finish after the 20s window closes, but
  // require them seated before the train starts moving at +28s.
  while(!head.timeWhenStoppedAtStation||g.gameTimeMs()-head.timeWhenStoppedAtStation<26000){
   opened||=cars.every((t:any)=>t.carriage.passengersCanEnterAndLeave);
   const walker=walkers[2],phase=walker.trainBoarding?.phase;
   if(!approach.length&&phase==='door'||approach.length===1&&phase==='getIn')approach.push(walker.actor.player.position.y);
   if(script)intact&&=m.peds.entity(guest)===script&&w.pedVehicle(guest)===handles[1]&&w.pedInPassengerSeat(handles[1],1)===guest&&
    f.occupiedTrain===cars[0]&&w.vehicleDriver(handles[0])===1&&!g.sim.playerCollider.isEnabled();
   for(const [i,t] of cars.entries()){
    const s=t.turnover,a=s?.current?.actor,h=traces[i];
    const y=h.active[13];
    h.door.oppositeMoved||=h.other[13]!==h.original;
    const id=[s?.phase,s?.remaining,s?.assigned,s?.target,s?.current?.kind,a?.trainBoarding?.phase,w.vehiclePassengerCount(handles[i])].join('/');
    if(h.states.at(-1)!==id)h.states.push(id);
    if(s?.current?.kind==='alight'&&a?.rider){
     h.out.add(a);
     const view=g.occupants().views.get('script:'+t.body.handle+':'+a.seat)?.view;
     if(view?.root.visible&&view.inVehiclePose){
      const clip=view.snapshot().vehicleClip;
      h.clips.add(clip);
      if(clip?.startsWith('coach_out')){
       h.door.sliding||=y>.25&&y<1.25;
       h.door.exitY=Math.max(h.door.exitY,y);
      }
      if(clip?.startsWith('car_close_'))h.door.closed||=y===.25;
     }
    }
    for(const p of crowd.people)if(p.lastVehicle===t&&p.health>0&&!p.mission&&p.trainAlighter)h.released.add(p);
    if(s?.current?.kind==='board'&&a?.actor){
     h.incoming.add(a);
     const clip=a.view.snapshot().vehicleClip??a.view.reactionName;
     if(clip&&a.view.root.visible){
      h.clips.add(clip);
      // Group 21 skips both door animations on entry, applying their
      // end positions immediately around the full COACH_in clip.
      if(clip.startsWith('coach_in'))h.door.entryOpen&&=y===1.25;
     }
    }
   }
   await frame();
  }
  w.setTimeScale(1);
  crowd.onDoorSound=doorSound;
  const {sound}=probe;
  const close=sound&&{id:sound.getInt32(0,true),aboard:sound.getInt32(16,true)===handles[0],
   own:sound.getFloat32(20,true),all:sound.getFloat32(28,true),after:sound.getFloat32(32,true)};
  const coaches=cars.map((t:any,i:number)=>{
   const h=traces[i],car=handles[i],s=t.turnover;
   const seats=g.weapons().seatedPeds(false,t.body.handle),target=seats.find((p:any)=>p.seat===(head.clockwise?1:0));
   const model=(r:any)=>r&&crowd.modelNameForRef(r.model??r.modelRef);
   const incoming=[...h.incoming],out=[...h.released];
   const count=w.vehiclePassengerCount(car),lookup=()=>head.clockwise?w.pedInPassengerSeat(car,0):w.vehicleDriver(car),id=lookup();
   return {states:h.states,open:t.carriage.passengersCanEnterAndLeave,phase:s?.phase,target:s?.target,assigned:s?.assigned,
    alight:[...h.out].map(model),released:out.map(model),incoming:incoming.map(p=>walkers.indexOf(p)),clips:[...h.clips],
    door:{...h.door,finalY:h.active[13]},
    alightersReused:out.some(p=>h.incoming.has(p)),presentOnFoot:incoming.filter(p=>crowd.people.includes(p)).length,
    count,after:w.vehiclePassengerCount(car),free:w.vehiclePassengerSeatIsFree(car,0),heads:seats.filter((p:any)=>p.head).length,
    borrowed:id>1&&lookup()===id&&w.pedVehicle(id)===car&&m.peds.entity(id)===target?.rider,
    id,original:refs[walkers.indexOf(incoming.at(-1))],retired:!m.peds.exists(refs[walkers.indexOf(incoming[0])]),
    lastRider:!!target&&target.rider===s?.current?.actor&&target.rider.health>0&&model(target.rider)===model(incoming.at(-1))};
  });
  return {coaches,intact,opened,approach,close,errors:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('Unity turnover',JSON.stringify(result));
 expect(result.intact).toBe(true);expect(result.opened).toBe(true);
 expect(result.errors).toEqual([]);expect(errors).toEqual([]);
 if(clockwise&&!occupied){
  expect(result.coaches[0].id).toBe(result.coaches[0].original);
  expect(result.coaches[0].retired).toBe(true);
  expect(result.close?.all).toBeGreaterThanOrEqual(Math.fround(119.99));
  expect(result.close).toMatchObject({id:result.coaches[0].id,aboard:true,own:Math.fround(119.99),after:0});
  expect(result.approach[0]).toBeLessThan(12.85);
  expect(result.approach[1]).toBeGreaterThan(13.05);
 }
 if(occupied)expect(result.coaches[0]).toMatchObject({open:false,count:0,free:true,alight:[],released:[],incoming:[]});
 const riders:number[]=[];
 for(const [i,c] of result.coaches.entries()){
  if(occupied&&i===0)continue;
  expect(c.alight).toHaveLength(2);expect(c.released).toEqual(c.alight);
  expect(c.incoming).toHaveLength(2);expect(c.incoming).not.toContain(-1);
  riders.push(...c.incoming);
  expect(c.clips).toContain(clockwise?'coach_outr':'coach_outl');
  expect(c.clips).toContain(clockwise?'car_close_rhs':'car_close_lhs');
  expect(c.clips).toContain(clockwise?'coach_inr':'coach_inl');
  expect(c.door).toEqual({sliding:true,exitY:1.25,closed:true,entryOpen:true,oppositeMoved:false,finalY:.25});
  const count=occupied?2:clockwise?1:0;
  expect(c).toMatchObject({phase:4,assigned:2,target:2,alightersReused:false,presentOnFoot:0,borrowed:true,
   count,after:count,free:!clockwise,heads:occupied?2:1,lastRider:true,open:false});
 }
 expect(new Set(riders).size).toBe(riders.length);
 if(!clockwise){
  const id=result.coaches[0].id;
  await page.evaluate(()=>{
   const g=(window as any).__game,t=g.unityStop.cars[0],c=t.carriage;
   const [x,y,z]=c.position,px=x-c.right[0]*2.65,pz=-y+c.right[1]*2.65;
   g.placePlayer(px,g.groundAt(px,pz,z+1)+.05,pz);
  });
  await page.waitForFunction(()=>{const g=(window as any).__game;return g.sim.player.grounded&&g.fleet().trainForEntry()===g.unityStop.cars[0];});
  await page.keyboard.press('KeyF');
  const foot=()=>page.evaluate(id=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=m.peds.entity(id);
   const {cars,handles}=g.unityStop;
   return {aboard:g.fleet().occupiedTrain===cars[0],driver:w.vehicleDriver(handles[0]),pedCar:w.pedVehicle(id),
    walker:g.pedestrians().people.includes(p)&&p.health>0&&p.lastVehicle===cars[0],otherDriver:w.vehicleDriver(handles[1]),faults:g.state().subsystemFaults};
  },id);
  await expect.poll(foot,{timeout:8000}).toMatchObject({aboard:true,driver:1,pedCar:undefined,walker:true,otherDriver:result.coaches[1].id,faults:[]});
  console.log('Streak driver replacement',JSON.stringify(await foot()));
 }
});

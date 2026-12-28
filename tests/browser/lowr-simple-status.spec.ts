import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('LOWR releases the seven parked show cars through its status 2 loop',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 // Stand near the competition but outside the entry marker. LOWR itself
 // creates the seven cars, seats five drivers and controls the hydraulics.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1793,-1933,-100));
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold&&Math.abs(g.sim.player.position.x-1793)<1;
 });
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(9));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const t=m.runtime.active.find(({thread}:any)=>thread.name==='LOWR')?.thread;
  return t?.locals.getInt32(128*4,true)===1;
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.active.find(({thread}:any)=>thread.name==='LOWR').thread,local=(i:number)=>t.locals.getInt32(i*4,true);
  const ids=Array.from({length:7},(_,i)=>local(69+i));
  const drivers=[local(96),local(93),local(94),local(97),local(95),-1,-1];
  const cars=ids.map(id=>m.vehicles.entity(id)),frame=()=>new Promise(requestAnimationFrame);
  const start=g.gameTimeMs();
  while(!cars.every((v,i)=>v.body.isEnabled()&&w.vehicleDriver(ids[i])===drivers[i])){
   if(g.gameTimeMs()-start>5000)throw Error('LOWR setup '+JSON.stringify({drivers,ids,current:ids.map(id=>w.vehicleDriver(id)),ip:t.ip-t.base}));
   await frame();
  }
  while(g.gameTimeMs()-start<1000)await frame();
  const actors=drivers.map(id=>id>0?m.peds.entity(id):undefined);
  const crowd=g.pedestrians(),strike=crowd.carStrikesPed;
  const contacts:{i:number;frame:number;distance:number;fixed:boolean}[]=[];
  const sample=(v:any,i:number)=>{
   const p=v.body.translation(),q=v.body.rotation(),speed=v.body.linvel();
   const driver=w.vehicleDriver(ids[i]);
   return {i,model:v.modelId,status:v.scriptStatus,mission:v.missionCar,kit:v.hydraulicsInstalled,driver,
    sameActor:driver===-1?drivers[i]===-1:m.peds.entity(driver)===actors[i],
    frozen:v.frozen,scripted:v.scriptDriven,order:g.scriptCars().mission(v)??null,auto:!!v.autopilot,
    active:v.body.isEnabled(),physics:v.input.tires.vehicleGrip.physicsStatus,gas:v.gasPedal,brake:v.audio.brakePedal,
    handbrake:v.audio.handbrake,speed:Math.hypot(speed.x,speed.z),x:p.x,y:p.y,z:p.z,rotation:[q.x,q.y,q.z,q.w],
    vx:speed.x,vz:speed.z,promoted:contacts.some(c=>c.i===i)};
  };
  const before=cars.map(sample),events:{i:number;op:number;frame:number;status:number;mission:boolean;kit:boolean}[]=[];
  const driversAtRelease:{i:number;keep:boolean}[]=[];
  const released:ReturnType<typeof sample>[]=[];
  const hooks=new Map<string,Function>();
  const release=m.world.releaseScriptPed;
  try{
   // The invitation cars aren't frozen by 0519. If a spectator wakes
   // one, independently measure the distance from the three ped sphere
   // centres to its hull at the instant of the 2 -> 3 transition.
   crowd.carStrikesPed=function(vehicle:any,ped:any,...args:any[]){
    const i=cars.indexOf(vehicle.car);
    if(i<0||!released[i]||vehicle.car.scriptStatus!==2)return strike.call(this,vehicle,ped,...args);
    const {x,y,z}=ped.actor.player.position;
    const out=strike.call(this,vehicle,ped,...args);
    if(vehicle.car.scriptStatus===3){
     const body=vehicle.body;
     let distance=Infinity;
     for(let j=0;j<body.numColliders();j++)for(const height of [.8,1.2,1.6]){
      const centre=Math.fround(y+height);
      const p=body.collider(j).projectPoint({x,y:centre,z},true).point;
      distance=Math.min(distance,Math.hypot(p.x-x,p.y-centre,p.z-z));
     }
     contacts.push({i,frame:g.gameFrame(),distance,fixed:vehicle.car.fixedPedCollision});
    }
    return out;
   };
   m.world.releaseScriptPed=(ped:unknown,keep:boolean)=>{
    const i=actors.indexOf(ped);
    if(i>=0)driversAtRelease.push({i,keep});
    return release(ped,keep);
   };
   for(const method of ['controlVehicleHydraulics','setVehicleStatus','setVehicleHydraulics','markVehicleNoLongerNeeded']){
    const fn=w[method];hooks.set(method,fn);
    w[method]=(id:number,...args:unknown[])=>{
     const value=fn(id,...args),i=ids.indexOf(id),op=t.currentInstruction.offset-t.base;
     if(i>=0&&op>=27507){
      const v=cars[i];events.push({i,op,frame:g.gameFrame(),status:v.scriptStatus,mission:v.missionCar,kit:v.hydraulicsInstalled});
      if(op===27558)released[i]=sample(v,i);
     }
     return value;
    };
   }
   // Advance only the outdoor invitation timer to the 120 s boundary.
   // The original comparison at 434339 drives failure and the cleanup call.
   r.globals.setInt32(25884,120000,true);
   while(!t.terminated){
    if(g.gameTimeMs()-start>8000)throw Error('LOWR cleanup stalled at '+(t.ip-t.base));
    await frame();
   }
   const frameAtEnd=g.gameFrame();
   while(g.gameFrame()<=frameAtEnd)await frame();
   const next=cars.map(sample),until=g.gameTimeMs()+1000;
   while(g.gameTimeMs()<until)await frame();
   const later=cars.map(sample);
   return {before,drivers,driversAtRelease,events,released,next,later,contacts,frame:g.gameFrame(),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
  }finally{crowd.carStrikesPed=strike;m.world.releaseScriptPed=release;for(const [key,fn] of hooks)w[key]=fn;}
 });
 expect(errors).toEqual([]);
 expect(result.faults).toEqual([]);
 const {before,drivers,driversAtRelease,events,released,next,later}=result;
 const travel=later.map((v,i)=>Math.hypot(v.x-released[i].x,v.z-released[i].z));
 console.log('LOWR cleanup',JSON.stringify({frame:events[0]?.frame,contacts:result.contacts,
  status:[released,next,later].map(rows=>rows.map(v=>v.status)),drivers:later.map(v=>v.driver),travel}));
 expect(before.map(v=>v.model)).toEqual([534,567,567,567,534,567,534]);
 expect(before.map(v=>v.driver)).toEqual(drivers);
 expect(before.map(v=>v.status)).toEqual([3,3,3,3,3,4,4]);
 expect(driversAtRelease.map(d=>d.i).sort()).toEqual([0,1,2,3,4]);
 expect(driversAtRelease.every(d=>!d.keep)).toBe(true);
 expect(new Set(events.map(e=>e.frame)).size).toBe(1);
 expect(events.filter(e=>e.op===27507).map(e=>e.i)).toEqual([0,3,4]);
 expect(events.filter(e=>e.op===27536).map(e=>e.status)).toEqual(Array(7).fill(2));
 for(const [i,v] of released.entries()){
  expect(events.filter(e=>e.i===i).slice(-3).map(e=>e.op)).toEqual([27536,27547,27558]);
  expect(v).toMatchObject({sameActor:true,status:2,mission:false,kit:false,frozen:false,scripted:false});
 }
 expect(result.contacts.some(c=>c.i>=5)).toBe(true);
 for(const contact of result.contacts){
  expect(contact.fixed).toBeFalsy();
  expect(contact.distance).toBeLessThanOrEqual(.3501);
  expect(contact.frame).toBeGreaterThanOrEqual(events[0].frame);
 }
 // Until a physical contact, the driverless cars keep the same pose,
 // pedals and velocity. A pedestrian reaching the hull enables physics.
 for(const i of [5,6]){
  const v=released[i];
  expect(v).toMatchObject({driver:-1,order:null,handbrake:false,gas:0,promoted:false});
  expect(v.brake).toBeCloseTo(.2,5);
  for(const state of [next[i],later[i]]){
   expect(state).toMatchObject({driver:-1,status:state.promoted?3:2,order:null,kit:false});
   if(state.promoted)continue;
   expect(state).toMatchObject({gas:v.gas,brake:v.brake,handbrake:v.handbrake});
   for(const key of ['x','y','z'] as const)expect(state[key]).toBeCloseTo(v[key],4);
   state.rotation.forEach((q,j)=>expect(q).toBeCloseTo(v.rotation[j],4));
   expect(state.vx).toBeCloseTo(v.vx,4);
   expect(state.vz).toBeCloseTo(v.vz,4);
  }
 }
 // These drivers relinquish their scripted tasks. A real collision can
 // promote a departing vehicle to physics without changing the driver.
 for(const i of [0,1,2,3,4]){
  expect(later[i]).toMatchObject({driver:drivers[i],sameActor:true,mission:false,order:'cruise'});
  expect([2,3]).toContain(later[i].status);
 }
 expect(Math.max(...travel.slice(0,5))).toBeGreaterThan(.25);
});

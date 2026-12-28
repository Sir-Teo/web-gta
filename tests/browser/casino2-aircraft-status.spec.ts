import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('CASINO2 accepts a Dodo at the quarry and repeats 03A2 / 0477 before handing CJ back on foot',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.loadAndLaunchMission(85));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  if(r.game.cutscene.running)g.skipCutscene?.();
  return r.active.some(({thread}:any)=>thread.name==='CASINO2'&&thread.ip-thread.base===1238)&&m.playerControl&&!g.state().terrainHold;
 },undefined,{timeout:85000});
 // Stage CJ near the quarry and stream the ground before taking the controls.
 // The aircraft starts east of the marker and must actually cross its boundary.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,835,840,-100));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return p.grounded&&!g.state().terrainHold&&Math.abs(p.position.x-835)<1;
 });
 const id=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling();
  const id=m.vehicles.create(593,{x:821,y:844,z:12},90);
  await m.vehicles.whenSettled(id);
  return id as number;
 });
 await page.keyboard.down('KeyW');
 try{
  const result=await page.evaluate(async id=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,v=m.vehicles.entity(id);
   const t=r.active.find(({thread}:any)=>thread.name==='CASINO2').thread;
   const sample=()=>{
    const p=v.body.translation(),velocity=v.body.linvel(),pilot=v.planePilot;
    return {ip:t.ip-t.base,op:t.currentInstruction.offset-t.base,ms:g.gameTimeMs(),x:p.x,y:-p.z,z:p.y,health:v.health,
     selected:g.fleet().controlledPlane===v,occupied:v.occupied,status:v.scriptStatus,control:m.playerControl,
     speed:Math.hypot(velocity.x,velocity.y,velocity.z),throttle:v.throttle,steer:v.steerAngle,brake:v.inputs.brake,mission:pilot?.mission,temp:pilot?.tempAction,
     remaining:pilot?.tempActionFinish===undefined?undefined:pilot.tempActionFinish-v.planeClockMs,
     driver:w.pedVehicle(1),stored:t.locals.getInt32(83*4,true),ped:w.pedPosition(1),collision:g.sim.playerCollider.isEnabled()};
   };
   const events:(ReturnType<typeof sample>&{method:string;args:unknown[]})[]=[];
   const hooks=new Map<string,Function>();
   try{
    for(const method of ['setPlayerControl','setVehicleStatus','setVehicleTempAction','warpPedFromCarToCoord']){
     const original=w[method];hooks.set(method,original);
     w[method]=(...args:unknown[])=>{
      const result=original(...args);
      events.push({method,args,...sample()});
      return result;
     };
    }
    w.setCarCoordinatesNoOffset(id,821,844,12.5);
    w.setVehicleHeading(id,90);
    w.warpPedIntoCar(1,id);
    w.planeStartsInAir(id);w.setVehicleForwardSpeed(id,17);
    const before=sample(),frame=()=>new Promise(requestAnimationFrame);
    let braking;
    while(!t.terminated&&g.gameTimeMs()-before.ms<15000){
     await frame();
     // Capture the first physics step we observe after the handbrake
     // command. Loading quarry models can outlast the 1500 ms deadline.
     if(!braking&&v.scriptStatus===3&&v.planePilot?.tempActionFinish-v.planeClockMs<1499)braking=sample();
     if(!v.occupied&&events.some(e=>e.method==='warpPedFromCarToCoord'))break;
    }
    const after=sample();
    return {before,braking,events,after,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
   }finally{for(const [key,fn] of hooks)w[key]=fn;}
  },id);
  console.log('CASINO2 aircraft',JSON.stringify(result));
  expect(errors).toEqual([]);
  expect(result.faults).toEqual([]);
  const {before,braking,events,after}=result;
  expect(before).toMatchObject({selected:true,occupied:true,status:0,driver:id,collision:false});
  expect(before.x).toBeGreaterThan(815.182);
  const entry=events.find(e=>e.op===1315)!;
  expect(entry).toMatchObject({method:'setPlayerControl',args:[0,false],selected:true,status:0,driver:id,brake:false});
  expect(entry.throttle).toBeGreaterThan(0);
  expect(entry.speed).toBeGreaterThan(15);
  expect(Math.abs(entry.x-811.1817)).toBeLessThan(4);
  expect(Math.abs(entry.y-843.9733)).toBeLessThan(4);
  expect(Math.abs(entry.z-8.9859)).toBeLessThan(4);
  const statuses=events.filter(e=>e.method==='setVehicleStatus'),actions=events.filter(e=>e.method==='setVehicleTempAction');
  expect(statuses.map(e=>e.op)).toEqual([1382,4754]);
  expect(actions.map(e=>e.op)).toEqual([1389,4761]);
  for(const e of statuses)expect(e).toMatchObject({args:[id,3],status:3,stored:id,selected:false,occupied:true,driver:id,control:false});
  for(const e of actions){
   expect(e).toMatchObject({args:[id,5,1500],mission:0,temp:5});
   expect(e.remaining).toBeCloseTo(1500,5);
  }
  // The pad is already off during the fade. Both 0477s run with W held.
  expect(statuses[0]).toMatchObject({throttle:0,brake:true});
  expect(statuses[0].speed).toBeLessThan(14.5);
  expect(braking).toMatchObject({throttle:statuses[0].throttle,steer:-1,brake:true,temp:5,selected:false,driver:id});
  expect(braking!.ms).toBeLessThanOrEqual(statuses[1].ms);
  const out=events.find(e=>e.op===4840)!;
  expect(out).toMatchObject({method:'warpPedFromCarToCoord',status:4,occupied:false,collision:true});
  expect(out.x).toBeCloseTo(777.958,2);
  expect(out.ped.x).toBeCloseTo(774.317,2);
  expect(after).toMatchObject({selected:false,occupied:false,status:4,collision:true,control:false});
 }finally{await page.keyboard.up('KeyW');}
});

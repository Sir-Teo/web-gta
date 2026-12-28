import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstruction,readScmHeader} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

const main=readFileSync('public/play/world/files/scripts/main.scm');
const {start}=readScmHeader(main).missions[103];

for(const pursuit of [true,false])test('MANSIO2 gives driverless Hydras status 3 for '+(pursuit?'the carrier pursuit':'the flyby'),async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 for(const offset of pursuit?[18430,18611,18792]:[46410])
  expect(decodeScmInstruction(main,start+offset).name).toBe('SET_CAR_STATUS');
 const sample=await page.evaluate(async({pursuit,bytes})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const read=(slot:number)=>r.missionLocals.getInt32(4*slot,true);
  const write=(slot:number,value:number)=>r.missionLocals.setInt32(4*slot,value,true);
  const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  // Retain mission-relative branch destinations and the real g12 player reference.
  const run=async(from:number,to:number)=>{
   const space=Uint8Array.from(bytes);
   space.set([0x4e,0],to);
   const t=r.start(from,[],{mission:true,space}).thread;
   t.usesMissionCleanup=false;
   t.run(g.gameTimeMs(),150,1);
   while(!t.terminated){
    if(m.gaveUp.length)throw Error(JSON.stringify(m.gaveUp));
    await frame();
   }
  };
  if(pursuit){
   // Two carrier jets remain unoccupied after the deck phase. Copy their
   // original handles to the pursuit array and let the script add the third.
   await run(9064,9182);
   await Promise.all([141,143].map(i=>m.vehicles.whenSettled(read(i))));
   write(50,0);
   for(const i of [0,2]){write(48,i);await run(16219,16253);}
   write(241,0);
  }else write(191,0);
  const starts:{id:number;x:number;y:number;speed:number;status:number;engine:boolean;accel:number}[]=[];
  const before=w.planeStartsInAir;
  w.planeStartsInAir=(id:number)=>{
   const jet=m.vehicles.entity(id),v=jet.body.linvel(),{x,y}=w.vehiclePosition(id);
   starts.push({id,x,y,speed:Math.hypot(v.x,v.y,v.z),status:jet.scriptStatus,engine:jet.engineRunning,accel:jet.planePilot.ai.accelPrev});
   before(id);
  };
  try{
   if(pursuit)await run(18223,18886);
   else await run(46199,46505);
  }finally{w.planeStartsInAir=before;}
  const ids=(pursuit?[146,147,148]:[142]).map(read);
  const state=()=>ids.map(id=>{
   const jet=m.vehicles.entity(id),p=w.vehiclePosition(id),pilot=jet.planePilot;
   return {id,model:jet.modelId,status:jet.scriptStatus,driver:w.vehicleDriver(id),engine:jet.engineRunning,on:jet.engineOn,
    mission:pilot?.mission,min:pilot?.ai.minAltitude,max:pilot?.ai.maxAltitude,heading:pilot?.ai.heading,
    target:pilot?.target?.(),inAir:jet.startedInAir,nozzle:jet.nozzle,controls:{...jet.inputs},
    throttle:jet.throttle,prop:jet.propSpeed,x:p.x,y:p.y,z:p.z};
  });
  const initial=state(),time=g.gameTimeMs();
  while(g.gameTimeMs()-time<1000)await frame();
  const cj=w.pedPosition(1);
  return {starts,initial,later:state(),cj:[cj.x,cj.y,cj.z],elapsed:g.gameTimeMs()-time,faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },{pursuit,bytes:[...main.subarray(start,start+46507)]});
 console.log('MANSIO2 aircraft',JSON.stringify(sample));
 expect(sample.faults).toEqual([]);
 expect(sample.starts.map(s=>s.id)).toEqual(sample.initial.map(j=>j.id));
 expect(new Set(sample.starts.map(s=>s.id)).size).toBe(pursuit?3:1);
 for(const [i,jet] of sample.initial.entries()){
  const launch=sample.starts[i],later=sample.later[i];
  // 03A2, 04BA and 0742 do not start the engine. Only 0710 does.
  expect(launch).toMatchObject({status:3,accel:1.5,engine:false});
  expect(launch.speed).toBeCloseTo((pursuit?30:70)*50/60,3);
  expect(launch.x).toBeCloseTo(pursuit?-1293.86+i*20:-84.0771,3);
  expect(launch.y).toBeCloseTo(pursuit?481.91:418.3652,3);
  const expected={model:520,status:3,driver:-1,mission:pursuit?37:36,min:pursuit?70:20,inAir:true,nozzle:0,engine:pursuit,on:pursuit};
  expect(jet).toMatchObject(expected);
  expect(later).toMatchObject(expected);
  if(pursuit){
   expect(later.target).toEqual(sample.cj);
   expect(later.throttle).toBeGreaterThan(0);
   expect(later.y-jet.y).toBeGreaterThan(15);
  }else{
   expect(jet.max).toBe(30);
   expect(jet.heading).toBeCloseTo(190*Math.PI/180,4);
   expect(later.throttle).toBe(0);
   expect(jet.x-later.x).toBeGreaterThan(30);
  }
  expect(later.controls.throttle).toBeGreaterThan(0);
  expect(later.prop).toBeGreaterThan(0);
 }
});

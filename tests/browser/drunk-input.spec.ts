import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('TRUTH2 delays both halves of a Camper steering frame and releases steering at cleanup',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 const car=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(483,{x:2470,y:-1664,z:-100},0));
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h)?.wheelsOnGround===4,car);
 const rows=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,c=m.vehicles.entity(h);
  const path='/src/input/Input.ts',{Input}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const command=(start:number,end:number)=>{
   // Keep the original mission-relative branches and the globals they read.
   const space=new Uint8Array(end+2);
   space.set(bytes.subarray(1335419+start,1335419+end),start);space[end]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
   // Nine plants remaining takes the original four increments from zero.
   const remaining=t.globals.getInt32(28044,true),old=t.locals.getBigInt64(144*4,true);
   t.globals.setInt32(28044,9,true);t.locals.setBigInt64(144*4,0n,true);
   try{t.run(g.gameTimeMs(),80,0);}
   finally{t.globals.setInt32(28044,remaining,true);t.locals.setBigInt64(144*4,old,true);}
  };
  const pad=r.game.pads,step=c.beforeStep,begin=Input.prototype.frameStart;
  const samples:{frame:number;input:number;axis:number;delay:number}[]=[];
  r.world.warpPedIntoCar(1,h);
  // Use the on-screen steering button's press/release path. Put one short
  // tap in each physics phase, then two different controller samples.
  let raw=0;
  Input.prototype.frameStart=function(ms:number){
   const i=samples.length;
   if(i===3||i===14||i===29){
    const key=i===14?'KeyA':'KeyD';
    this.hold(key,'touch',true,ms-1);
    this.releaseAfterFrame(key,'touch',undefined,ms-.5);
   }
   if(i===16||i===17){this.stickFromPad=true;this.stick={x:i===16?.375:-.625,y:0};}
   if(i===18){this.stick=undefined;this.stickFromPad=false;}
   begin.call(this,ms);
   raw=this.vehicleSteering();
  };
  c.beforeStep=function(...args:any[]){
   const result=step.apply(this,args);
   samples.push({frame:g.gameFrame(),input:raw,axis:this.input.steering.steeringAxis,delay:pad.drunkInputDelay[0]});
   if(samples.length===26)command(12169,12176);
   return result;
  };
  const rows=[];
  try{
   for(const scale of [1,.5]){
    samples.length=0;
    r.world.setTimeScale(scale);
    command(14665,14873);
    // Let the immediate pulse leave the four-frame history before the next case.
    while(samples.length<40)await new Promise(requestAnimationFrame);
    rows.push({scale,samples:samples.slice()});
   }
  }finally{
   c.beforeStep=step;Input.prototype.frameStart=begin;
   r.world.setTimeScale(1);
  }
  return rows;
 },car);
 for(const {scale,samples} of rows){
  const pulses=samples.map((s,i)=>({i,...s})).filter(s=>s.input||s.axis);
  console.log('TRUTH2',scale,JSON.stringify(pulses));
  expect(samples[0].delay).toBe(4);
  expect(samples[29].delay).toBe(0);
  expect(pulses.filter(s=>s.input).map(s=>[s.i,s.input])).toEqual([[3,1],[14,-1],[16,.375],[17,-.625],[29,1]]);
  expect.soft(pulses.filter(s=>s.axis).map(s=>[s.i,s.axis])).toEqual([[11,128],[22,-128],[24,48],[25,-80],[29,128]]);
  for(const i of [3,14,16,17])expect(samples[i+8].frame-samples[i].frame).toBe(4);
 }
});

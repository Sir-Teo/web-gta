import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const main=readFileSync('public/play/world/files/scripts/main.scm');
for(const index of [0,4])test('ZERO1 launches RC Baron '+index+' with 03A2 '+(index?'before':'after')+' the speed command',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-2214.4363,123.9208,56.4219));
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.position.x<-2100&&!g.state().terrainHold&&g.sim.player.grounded;
 });
 // Use ZERO1's coordinate tables and ADD/REMOVE blip pair for this index.
 // Keep the dispatch clause's relative labels intact. Stop just after 0742.
 const base=1856518,start=index?2612:2078,end=index?3112:2526;
 const space=Buffer.alloc(end+7);
 main.copy(space,525,base+525,base+840);
 main.copy(space,840,base+1896,base+1929);
 space.set([2,0,1],873);
 space.writeInt32LE(-start,876);
 main.copy(space,start,base+start,base+end);
 space.set([1,0,1,0x60,0xea,0,0],end);
 const result=await page.evaluate(async({index,code})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.start(525,[],{mission:true,space:Uint8Array.from(code)}).thread;
  t.locals.setInt32(328*4,index,true);
  t.locals.setInt32(329*4,0,true);
  const frame=()=>new Promise(requestAnimationFrame);
  const wait=async(ms:number)=>{
   const start=g.gameTimeMs();
   while(g.gameTimeMs()-start<ms)await frame();
  };
  const original=new Map<string,Function>();
  const events:{offset:number;clock:number;status:number;speed:number;mission?:number;throttle?:number}[]=[];
  const speed=(plane:any)=>{const v=plane.body.linvel();return Math.hypot(v.x,v.y,v.z);};
  try{
   for(const method of ['planeStartsInAir','setVehicleForwardSpeed','setVehicleStatus','planeGotoCoords','setPlaneThrottle']){
    const fn=w[method];original.set(method,fn);
    w[method]=(id:number,...args:unknown[])=>{
     const result=fn(id,...args),plane=m.vehicles.entity(id);
     if(id===t.locals.getInt32((35+index)*4,true)&&plane)events.push({offset:t.currentInstruction.offset,
      clock:g.gameTimeMs(),status:plane.scriptStatus,speed:speed(plane),mission:plane.planePilot?.mission,throttle:plane.planePilot?.ai.accelPrev});
     return result;
    };
   }
   const start=g.gameTimeMs();
   while(t.ip!==code.length){
    if(t.terminated||g.gameTimeMs()>start+10000)throw Error('ZERO1 launch failed '+JSON.stringify({ip:t.ip,events,faults:m.snapshot().skipped}));
    await frame();
   }
  }finally{for(const [method,fn] of original)w[method]=fn;}
  const id=t.locals.getInt32((35+index)*4,true),plane=m.vehicles.entity(id);
  const bomb=m.scriptObjects().find((o:any)=>o.handle===t.locals.getInt32((188+index)*4,true));
  const state=()=>{
   const p=plane.body.translation(),pilot=plane.planePilot;
   return {status:plane.scriptStatus,health:plane.health,engine:plane.engineRunning,mission:pilot?.mission,rc:pilot?.rc,
    destination:pilot?.destination,min:pilot?.ai.minAltitude,max:pilot?.ai.maxAltitude,gear:plane.gearStatus,enabled:plane.body.isEnabled(),
    airborne:plane.startedInAir,speed:speed(plane),controls:{...plane.inputs},x:p.x,y:-p.z,z:p.y,gap:Math.hypot(p.x+2237.24,p.z+143.33)};
  };
  const initial=state();
  await wait(1000);
  const flying=state();
  let abandoned,resumed;
  if(!index){
   w.setVehicleStatus(id,4);
   await wait(250);
   abandoned=state();
   w.planeGotoCoords(id,...initial.destination,-1,13.5);
   await wait(250);
   resumed=state();
  }
  return {id,model:plane.modelId,events,initial,flying,abandoned,resumed,bomb:bomb?.attachedTo,
   faults:[...g.state().subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 },{code:[...space],index});
 console.log('ZERO1 launch',JSON.stringify(result));
 expect(errors).toEqual([]);
 const {events,initial,flying,abandoned,resumed}=result;
 expect(result).toMatchObject({model:464,faults:[],bomb:{kind:'vehicle',handle:result.id}});
 expect(events.map(e=>e.offset)).toEqual(index?[2829,2854,2863,3062,3098]:[2198,2207,2311,2476,2512]);
 expect(new Set(events.map(e=>e.clock)).size).toBe(1);
 expect(events[index?2:1].speed).toBeCloseTo(14*50/60,3);
 expect(events[index?0:2].status).toBe(3);
 expect(events[3]).toMatchObject({status:3,mission:22});
 expect(events[4].throttle).toBeCloseTo(-.8,5);
 expect(initial).toMatchObject({status:3,rc:true,mission:22,airborne:true,min:-1,max:index?69.5:67.5,
  destination:[Math.fround(-2237.24),Math.fround(143.33),67.5]});
 expect(flying).toMatchObject({status:3,engine:true,mission:22,health:260,enabled:true,gear:1});
 expect(flying.gap).toBeLessThan(initial.gap-5);
 if(!index){
  expect(abandoned).toMatchObject({status:4,mission:22,controls:{throttle:0,pitch:0,roll:0,rudder:0}});
  expect(resumed).toMatchObject({status:3,mission:22,engine:true,enabled:true});
 }
});

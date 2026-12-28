import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {installTerrainReplyGate} from './terrainReplyGate';

const main=readFileSync('public/play/world/files/scripts/main.scm');
for(const low of [false,true])test('0587 on a remote mission bike '+(low?'keeps the low-Z placement pending':'releases the explicit-height wait in HEIST4'),async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await installTerrainReplyGate(page,{watchCollision:true});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.state().following?.pending===null&&!g.sceneForProfiling().installingScene;
 });
 // HEIST4 uses a Freeway at an explicit height, then sets its heading
 // and turns collision loading off. The control changes just the Z float.
 const create=Buffer.from(main.subarray(2349190,2349230));
 expect(create.readUInt16LE(3)).toBe(463);
 expect(create.readFloatLE(16)).toBeCloseTo(9.6797,4);
 if(low)create.writeFloatLE(-100,16);
 const waiting=[0xf1,4,3,92,0],pause=[1,0,1,0x60,0xea,0,0];
 const enable=[...create.subarray(33,-1),1];
 await page.evaluate(code=>{
  const win=window as any,g=win.__game,r=g.missionForProfiling().runtime;
  win.terrainReplyGate.holdCollision=true;
  win.bikeThread=r.start(0,[],{mission:true,space:Uint8Array.from(code)}).thread;
 },[...create,...waiting,...pause,...enable,...waiting,...pause]);
 const snapshot=()=>page.evaluate(()=>{
  const win=window as any,g=win.__game,m=g.missionForProfiling(),t=win.bikeThread,gate=win.terrainReplyGate;
  if(!t.wakeTime)return;
  const handle=t.locals.getInt32(92*4,true),bike=m.vehicles.entity(handle),state=g.state();
  if(!bike)return;
  const p=bike.body.translation();
  return {model:bike.modelId,clock:g.gameTimeMs(),ip:t.ip,condition:t.condition,waiting:m.runtime.world.vehicleIsWaitingForWorldCollision(handle),
   requests:gate.collisionRequests.length,replies:gate.replies.length,point:gate.collisionRequests[0]?.point,loaded:g.sim.collisionLoaded(p.x,p.z),
   held:state.terrainHold,x:p.x,y:-p.z,z:p.y,ground:g.groundAt(p.x,p.z,17),faults:[...state.subsystemFaults,...m.gaveUp,...m.snapshot().skipped]};
 });
 await expect.poll(snapshot,{timeout:20000}).toBeDefined();
 const initial=(await snapshot())!;
 await expect.poll(async()=>(await snapshot())?.clock).toBeGreaterThan(initial.clock+500);
 const off=(await snapshot())!;
 // Resume the same mission thread so 0587 true takes the cleanup branch.
 await page.evaluate(()=>{(window as any).bikeThread.wakeTime=0;});
 await expect.poll(async()=>(await snapshot())?.replies,{timeout:15000}).toBe(1);
 const on=(await snapshot())!;
 const floors=await page.evaluate(async()=>{
  const win=window as any,g=win.__game,fleet=g.fleet(),ready=fleet.scriptGroundReady;
  // Sample both floors while the remote colliders are live. The original
  // point is under a roof, and the -100 lookup starts above the whole map.
  let surfaces:{road:number;roof:number}|undefined;
  try{
   fleet.scriptGroundReady=(x:number,z:number)=>{
    const loaded=ready(x,z);
    if(loaded&&Math.hypot(x-2634.011,z+2343.212)<.1)surfaces={road:g.groundAt(x,z,13),roof:g.groundAt(x,z,1000)};
    return loaded;
   };
   win.terrainReplyGate.release();
   const start=g.gameTimeMs();
   while(!surfaces&&g.gameTimeMs()-start<5000)await new Promise(requestAnimationFrame);
   if(!surfaces)throw Error('Missing remote bike terrain');
   return surfaces;
  }finally{fleet.scriptGroundReady=ready;}
 });
 // An unattended bike releases its collision region as soon as it settles.
 await expect.poll(snapshot,{timeout:20000}).toMatchObject({loaded:false,waiting:false,ground:null});
 const settled=(await snapshot())!;
 console.log('Bike collision',JSON.stringify({low,off,on,floors,settled}));
 expect(errors).toEqual([]);
 expect(off).toMatchObject({model:463,condition:low,waiting:low,requests:0,loaded:false,held:false,ground:null,faults:[]});
 expect(on).toMatchObject({condition:true,waiting:true,requests:1,loaded:false,held:false,faults:[]});
 expect(on.point.x).toBeCloseTo(2634.011,2);
 expect(on.point.y).toBeCloseTo(2343.212,2);
 expect(settled).toMatchObject({held:false,faults:[],requests:1});
 expect(floors.roof-floors.road).toBeGreaterThan(5);
 expect(Math.abs(settled.z-(low?floors.roof:floors.road))).toBeLessThan(1);
});

import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a Maverick clips the east wall of towerlan2, emits sparks and spins back up after clearing it',async({page},info)=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 // LAn2.ipl model 4585. In lan2_3.col, triangles 79 and 174 form a
 // vertical plane 20.015625 m east of the tower's placement.
 const wall={x:1451.9921875+20.015625,y:110,z:1067.3984375};
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1530,-1039,24));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return Math.abs(p.position.x-1530)<2&&p.grounded&&g.worldFx().effects?.statics.prt_spark;
 },undefined,{timeout:40000});
 const state=await page.evaluateHandle(wall=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const handle=m.vehicles.create(487,{x:wall.x+7,y:-wall.z,z:wall.y},0);
  const heli=()=>m.vehicles.entity(handle);
  return {g,w,handle,heli,wall};
 },wall);
 await page.waitForFunction(({heli})=>heli(),state);
 const probe=await state.evaluateHandle(({g,w,handle,heli,wall})=>{
  const h=heli();
  w.freezeVehiclePosition(handle,true);
  w.warpPedIntoCar(1,handle);w.setHeliBladesFullSpeed(handle);
  const place=(distance:number)=>{
   h.body.setTranslation({...wall,x:wall.x+distance},true);
   h.body.setRotation({x:0,y:0,z:0,w:1},true);
  };
  place(7);
  const spark=g.worldFx().effects.statics.prt_spark;
  const particles=()=>spark.emitters.reduce((n:number,e:any)=>n+e.prim.particles.length,0);
  const frames:{frame:number;speed:number;sparks:number;hits:{model:string;kind:string;x:number;y:number;z:number;nx:number;depth:number}[]}[]=[];
  const hit=h.hitRotorSolids;
  h.hitRotorSolids=function(disk:any,contacts:any[],...rest:unknown[]){
   const before=particles();
   const result=hit.call(this,disk,contacts,...rest);
   const hits=contacts.map(c=>{
    const source=g.terrainForProfiling().sources.get(c.collider.handle);
    return {model:source?.modelName,kind:source?.entityKind,x:c.point.x,y:c.point.y,z:c.point.z,nx:c.normal.x,depth:c.depth};
   });
   frames.push({frame:g.gameFrame(),speed:h.rotorSpeed,sparks:particles()-before,hits});
   return result;
  };
  return {frames,place,restore:()=>{h.hitRotorSolids=hit;}};
 });
 try{
  await page.waitForFunction(({frames})=>frames.length>=4,probe);
  const initial=await probe.evaluate(({frames,place})=>{place(5);return frames.slice();});
  expect(initial.every(f=>!f.hits.length&&!f.sparks)).toBe(true);
  expect(initial.at(-1)!.speed).toBeCloseTo(.22,5);
  await expect.poll(()=>probe.evaluate(({frames})=>frames.length)).toBeGreaterThanOrEqual(initial.length+6);
  const crossing=await probe.evaluate(({frames},from)=>frames.slice(from),initial.length);
  expect(crossing.some(f=>f.sparks>0)).toBe(true);
  expect(new Set(crossing.map(f=>f.frame)).size).toBe(crossing.length);
  for(const frame of crossing){
   expect(frame.hits).toHaveLength(1);
   const hit=frame.hits[0];
   expect(hit).toMatchObject({model:'towerlan2',kind:'building'});
   expect(hit.x).toBeCloseTo(wall.x,3);
   expect(hit.y).toBeCloseTo(wall.y+2.54979,3);
   expect(hit.z).toBeCloseTo(wall.z,3);
   expect(hit.nx).toBeCloseTo(1,4);
   expect(hit.depth).toBeCloseTo(5.71754-5,4);
   expect(frame.speed).toBeCloseTo(.15,5);
  }
  await page.screenshot({path:info.outputPath('tower-contact.png')});
  const exit=await probe.evaluate(({frames,place})=>{place(7);return frames.length;});
  await expect.poll(()=>probe.evaluate(({frames})=>frames.length)).toBeGreaterThanOrEqual(exit+8);
  const cleared=await probe.evaluate(({frames},from)=>frames.slice(from),exit);
  expect(cleared.every(f=>!f.hits.length&&!f.sparks)).toBe(true);
  expect(cleared.at(-1)!.speed).toBeGreaterThan(.155);
  expect(errors).toEqual([]);
 }finally{
  const trace=await probe.evaluate(({frames,restore})=>{restore();return frames;});
  await info.attach('rotor-wall.json',{body:JSON.stringify({trace,errors}),contentType:'application/json'});
 }
});

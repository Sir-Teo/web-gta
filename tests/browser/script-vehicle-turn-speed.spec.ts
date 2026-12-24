import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('script turn speed uses local axes, command timing and the frozen body lifecycle',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 const handle=await page.evaluate(async()=>{
  const {runtime,vehicles}=(window as any).__game.missionForProfiling();
  const p=runtime.world.pedPosition(1);
  const car=vehicles.create(400,{x:p.x+12,y:p.y,z:p.z+3},90);
  if(!await vehicles.whenSettled(car))throw new Error('Test vehicle could not spawn.');
  return car;
 });
 const sample=await page.evaluate(({handle,setOpcode,addOpcode})=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),{runtime,vehicles}=mission,{world}=runtime;
  const body=vehicles.entity(handle).body;
  const run=(opcode:number,values:number[],timeStep:number)=>{
   const code=new Uint8Array(24),view=new DataView(code.buffer);
   view.setUint16(0,opcode,true);code[2]=1;view.setInt32(3,handle,true);
   for(const [index,value] of values.entries()){const at=7+index*5;code[at]=6;view.setFloat32(at+1,value,true);}
   view.setUint16(22,0x4e,true);
   runtime.start(0,[],{space:code}).thread.run(game.gameTimeMs(),100,timeStep);
  };
  const speed=()=>{const {x,y,z}=body.angvel();return [x,y,z];};
  world.setVehicleHeading(handle,90);
  run(setOpcode,[2,4,6],.5);
  const replaced=speed();
  run(addOpcode,[1,2,3],2.5);
  const accumulated=speed();
  run(setOpcode,[2,4,6],0);
  const paused=speed();

  world.setVehicleQuaternion(handle,.5,0,0,1);
  run(setOpcode,[0,4,0],1);
  const raw=speed();

  world.setVehicleHeading(handle,90);
  world.freezeVehiclePosition(handle,true);
  run(setOpcode,[2,4,6],.5);run(addOpcode,[1,2,3],2.5);
  const held=speed();
  world.freezeVehiclePosition(handle,false);
  const released=speed();

  world.freezeVehiclePosition(handle,true);
  run(addOpcode,[1,2,3],1);
  return {replaced,accumulated,paused,raw,held,released,rotation:{...body.rotation()},time:game.gameTimeMs(),
   gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 },{handle,setOpcode:scmOpcode('SET_CAR_ROTATION_VELOCITY'),addOpcode:scmOpcode('ADD_TO_CAR_ROTATION_VELOCITY')});
 const expectRate=(actual:number[],expected:number[])=>{
  for(const [index,value] of expected.entries())expect(actual[index]).toBeCloseTo(value,5);
 };
 expectRate(sample.replaced,[-2,3,-1]);
 expectRate(sample.accumulated,[-4,6,-2]);
 expectRate(sample.paused,[0,0,0]);
 expectRate(sample.raw,[0,4,-2]);
 expectRate(sample.held,[0,0,0]);
 expectRate(sample.released,[-4,6,-2]);
 expect(sample.gaveUp).toEqual([]);
 expect(sample.skipped).toEqual([]);

 await page.waitForFunction(time=>(window as any).__game.gameTimeMs()>time,sample.time);
 const later=await page.evaluate(handle=>{
  const {runtime,vehicles}=(window as any).__game.missionForProfiling(),body=vehicles.entity(handle).body;
  const rotation={...body.rotation()};
  runtime.world.freezeVehiclePosition(handle,false);
  const {x,y,z}=body.angvel();
  return {rotation,released:[x,y,z]};
 },handle);
 expect(later.rotation).toEqual(sample.rotation);
 expectRate(later.released,[0,0,0]);
 expect(errors).toEqual([]);
});

test('SET_CAR_HEADING turns a moving vehicle in place and preserves the motorcycle contacts',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 const handles=await page.evaluate(async()=>{
  const {runtime,vehicles}=(window as any).__game.missionForProfiling(),p=runtime.world.pedPosition(1);
  const car=vehicles.create(400,{x:p.x+8,y:p.y,z:p.z},0);
  const bike=vehicles.create(523,{x:p.x+3,y:p.y,z:p.z},0);
  for(const h of [car,bike])if(!await vehicles.whenSettled(h))throw Error('Vehicle did not spawn');
  runtime.world.warpPedIntoCar(1,bike);
  return {car,bike};
 });
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().vehicles.entity(h).wheelSuspensionRatios.some((v:number)=>v<1),handles.bike);
 const result=await page.evaluate(({car,bike,opcode})=>{
  const g=(window as any).__game,{runtime,vehicles}=g.missionForProfiling(),w=runtime.world;
  return [car,bike,1].map(handle=>{
   const vehicle=vehicles.entity(handle===1?bike:handle),{body}=vehicle;
   body.setLinvel({x:6,y:-1,z:2},true);body.setAngvel({x:.4,y:.1,z:-.3},true);
   const read=()=>({position:{...body.translation()},velocity:{...body.linvel()},turn:{...body.angvel()},
    contacts:handle===car?[]:[...vehicle.wheelSuspensionRatios]});
   const before=read(),heading=handle===1?180:90;
   const data=new Uint8Array(14),view=new DataView(data.buffer);
   view.setUint16(0,opcode,true);data[2]=1;view.setInt32(3,handle,true);
   data[7]=6;view.setFloat32(8,heading,true);data[12]=0x4e;
   runtime.start(0,[],{space:data}).thread.run(g.gameTimeMs(),100,1);
   return {before,after:read(),heading,actual:w.vehicleHeading(handle)};
  });
 },{...handles,opcode:scmOpcode('SET_CAR_HEADING')});
 for(const sample of result){
  expect(sample.actual).toBeCloseTo(sample.heading,3);
  expect.soft(sample.after).toEqual(sample.before);
 }
});

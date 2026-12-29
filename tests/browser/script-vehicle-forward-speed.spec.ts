import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission} from './freeRoam';

test('script forward speed follows the full vehicle matrix and starts the helicopter rotor',async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:45000});
 await endStoryMission(page);
 const handles=await page.evaluate(async()=>{
  const {runtime,vehicles}=(window as any).__game.missionForProfiling();
  const p=runtime.world.pedPosition(1);
  const plane=vehicles.create(519,{x:p.x+35,y:p.y,z:p.z+20},0);
  const helicopter=vehicles.create(487,{x:p.x-25,y:p.y,z:p.z+20},0);
  if(!await vehicles.whenSettled(plane)||!await vehicles.whenSettled(helicopter))throw new Error('Test aircraft could not spawn.');
  const boat=vehicles.create(473,{x:p.x+5,y:p.y,z:p.z+60},0);
  if(!await vehicles.whenSettled(boat))throw new Error('Test boat could not spawn.');
  return {plane,helicopter,boat};
 });
 const sample=await page.evaluate(({handles,opcode})=>{
  const game=(window as any).__game,mission=game.missionForProfiling(),{runtime,vehicles}=mission;
  const plane=vehicles.entity(handles.plane),heli=vehicles.entity(handles.helicopter);
  const setSpeed=(handle:number,speed:number)=>{
   const code=new Uint8Array(14),view=new DataView(code.buffer);
   view.setUint16(0,opcode,true);code[2]=1;view.setInt32(3,handle,true);
   code[7]=6;view.setFloat32(8,speed,true);view.setUint16(12,0x4e,true);
   runtime.start(0,[],{space:code}).thread.run(game.gameTimeMs(),100,0);
  };
  const angular={x:.125,y:-.25,z:.5};
  plane.body.setRotation({x:Math.sin(Math.PI/12),y:0,z:0,w:Math.cos(Math.PI/12)},true);
  plane.body.setLinvel({x:5,y:3,z:1},true);
  plane.body.setAngvel(angular,true);
  setSpeed(handles.plane,28);
  const pitched={...plane.body.linvel()},afterAngular={...plane.body.angvel()},speedReading=runtime.world.vehicleSpeed(handles.plane);

  // The native quaternion command preserves this non-unit matrix until the next physics step.
  runtime.world.setVehicleQuaternion(handles.plane,.5,0,0,1);
  const w=runtime.world,p=w.pedPosition(1);
  w.setCarCoordinatesNoOffset(handles.plane,p.x+30,p.y,p.z+80);
  setSpeed(handles.plane,-12);
  const reversed={...plane.body.linvel()};
  setSpeed(handles.plane,0);
  const stopped={...plane.body.linvel()};

  w.setVehicleQuaternion(handles.boat,.5,0,0,1);
  const tilted=w.vehicleMatrix(handles.boat);
  w.setVehicleCoordinates(handles.boat,p.x+5,p.y,p.z+80);
  const moved=w.vehicleMatrix(handles.boat);
  w.setVehicleHeading(handles.boat,90);
  const turned=w.vehicleMatrix(handles.boat);
  heli.rotorSpeed=0;
  setSpeed(handles.helicopter,16);
  return {tilted,moved,turned,pitched,afterAngular,speedReading,reversed,stopped,heliSpeed:{...heli.body.linvel()},rotor:heli.rotorSpeed,
   gaveUp:mission.snapshot().gaveUp,skipped:mission.snapshot().skipped};
 },{handles,opcode:scmOpcode('SET_CAR_FORWARD_SPEED')});
 expect(sample.tilted.forward.z).toBe(1);
 expect(sample.moved.forward).toEqual(sample.tilted.forward);
 expect(sample.turned.forward.z).toBeCloseTo(0,6);
 expect(sample.pitched.x).toBeCloseTo(0,5);
 expect(sample.pitched.y).toBeCloseTo(35/3,5);
 expect(sample.pitched.z).toBeCloseTo(-(70/3)*Math.cos(Math.PI/6),5);
 expect(sample.speedReading).toBeCloseTo(70/3,5);
 expect(sample.afterAngular).toEqual({x:.125,y:-.25,z:.5});
 expect(sample.reversed.x).toBeCloseTo(0,5);
 expect(sample.reversed.y).toBeCloseTo(-10,5);
 expect(sample.reversed.z).toBeCloseTo(5,5);
 expect(Math.hypot(sample.stopped.x,sample.stopped.y,sample.stopped.z)).toBe(0);
 expect(Math.hypot(sample.heliSpeed.x,sample.heliSpeed.y,sample.heliSpeed.z)).toBeCloseTo(40/3,5);
 expect(sample.rotor).toBeCloseTo(.22,6);
 expect(sample.gaveUp).toEqual([]);
 expect(sample.skipped).toEqual([]);
 expect(errors).toEqual([]);
});

import { expect, test } from 'vitest';
import { worldPlaneAudioInput } from '../src/audio/native/worldVehicleAudio';
import { WorldPlane } from '../src/simulation/WorldPlane';

const stub = (over: Partial<WorldPlane>, type='heli') => Object.assign(Object.create(WorldPlane.prototype), {
  assets: { vehicle: { type } },
  health: 800, occupied: false, policeHeli: false, autopilot: undefined, throttle: 0, rotorSpeed: 0, propSpeed: 0,
  body: { translation: () => ({ x: 0, y: 30, z: 0 }), linvel: () => ({ x: 0, y: 0, z: 0 }), rotation: () => ({ x: 0, y: 0, z: 0, w: 1 }) },
  ...over,
}) as WorldPlane;

test('a scripted police airframe runs its engine off the autopilot collective', () => {
  const pad = { accelerate: 0, brake: 0 };
  expect(worldPlaneAudioInput(stub({}), true, pad).engineOn).toBe(false);
  expect(worldPlaneAudioInput(stub({ occupied: true, throttle: 0.6 }), true, pad).engineOn).toBe(true);
  expect(worldPlaneAudioInput(stub({ policeHeli: true, autopilot: { throttle: 0.5, pitch: 0, roll: 0, rudder: 0, brake: false }, throttle: 0.5 }), true, pad).engineOn).toBe(true);
  expect(worldPlaneAudioInput(stub({ policeHeli: true, throttle: 0 }), true, pad).engineOn).toBe(false);
  expect(worldPlaneAudioInput(stub({ policeHeli: true, autopilot: { throttle: 0.5, pitch: 0, roll: 0, rudder: 0, brake: false }, throttle: 0.5, health: 0 }), true, pad).engineOn).toBe(false);
  const heli=stub({policeHeli:true,autopilot:{throttle:.5,pitch:0,roll:0,rudder:0,brake:false}});
  expect(worldPlaneAudioInput(heli,true,pad).status).toBe('physics');
  heli.autopilot=undefined;
  expect(worldPlaneAudioInput(heli,true,pad).status).toBe('abandoned');
});

test('fixed-wing audio tracks status while the pilot, engine and orders change independently', () => {
  const plane=stub({},'plane');
  const frame=()=>worldPlaneAudioInput(plane,true,{accelerate:1,brake:0});
  plane.setScriptDriverPresent(true);
  expect(frame()).toMatchObject({status:'physics',engineOn:true,playerDriver:false,padAccelerate:0});
  plane.autopilot={throttle:.5,pitch:0,roll:0,rudder:0,brake:false};
  plane.scriptStatus=4;
  expect(frame()).toMatchObject({status:'abandoned',engineOn:true});
  plane.scriptStatus=2;
  expect(frame().status).toBe('simple');
  plane.scriptStatus=3;
  plane.health=0;
  expect(frame().status).toBe('physics');
  plane.scriptStatus=5;
  expect(frame().status).toBe('wrecked');
});

test('a fixed-wing control handoff keeps the seat and only takes pad input under player control', () => {
  const plane=stub({occupied:true},'plane');
  const frame=()=>worldPlaneAudioInput(plane,true,{accelerate:1,brake:.5});
  expect(frame()).toMatchObject({status:'player',playerDriver:true,padAccelerate:1,padBrake:.5});
  plane.scriptStatus=3;
  expect(frame()).toMatchObject({status:'physics',playerDriver:true,playerInVehicle:true,padAccelerate:0,padBrake:0});
  plane.scriptStatus=4;
  expect(frame()).toMatchObject({status:'abandoned',playerDriver:true,padAccelerate:0,padBrake:0});
  plane.scriptStatus=0;
  expect(frame()).toMatchObject({status:'player',playerDriver:true,padAccelerate:1,padBrake:.5});
  plane.controlsDisabled=true;
  expect(frame()).toMatchObject({status:'player',playerDriver:true,padAccelerate:0,padBrake:0});
  plane.controlsDisabled=false;
  plane.occupied=false;
  plane.playerPassengerSeat=1;
  plane.scriptStatus=3;
  expect(frame()).toMatchObject({status:'physics',playerDriver:false,playerInVehicle:true,padAccelerate:0,padBrake:0});
  plane.playerPassengerSeat=0;
  plane.remoteControlled=true;
  plane.scriptStatus=8;
  expect(frame()).toMatchObject({status:'player',playerDriver:false,playerInVehicle:false,padAccelerate:0,padBrake:0});
});

test('the audio adapter preserves the separate engine and rotor or propeller speeds', () => {
  const plane=stub({occupied:true,throttle:1,rotorSpeed:.04,propSpeed:.21});
  const frame=()=>worldPlaneAudioInput(plane,true,{accelerate:1,brake:0});
  expect(frame()).toMatchObject({engineOn:true,rotorSpeed:.04,propSpeed:.21});
  plane.engineRunning=false;
  expect(frame()).toMatchObject({engineOn:false,rotorSpeed:.04,propSpeed:.21});
  plane.engineBroken=true;plane.engineRunning=true;
  expect(frame().engineOn).toBe(false);
});

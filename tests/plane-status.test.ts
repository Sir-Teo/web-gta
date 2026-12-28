import {expect,test} from 'vitest';
import {aircraft} from './worldPlaneFixture';

const idle={pitch:0,roll:0,rudder:0,brake:false,throttle:0};

test('aircraft orders have distinct effects on a stationary mission plane',async()=>{
 const p=await aircraft(520);
 // CreateCarForScript leaves an aircraft in STATUS_ABANDONED with the engine off.
 p.scriptStatus=4;p.engineRunning=false;
 p.setPlaneThrottle(1.5);p.startsInAir();p.tellPlaneToFlyInDirection(190,20,30);
 expect(p).toMatchObject({scriptStatus:4,engineOn:false,planePilot:{mission:36,ai:{accelPrev:1.5}}});
 p.tellPlaneToAttackPlayer(30);
 expect(p).toMatchObject({scriptStatus:4,engineOn:false,planePilot:{mission:35}});
 p.tellPlaneToDogFightPlayer(30);
 expect(p).toMatchObject({scriptStatus:4,engineOn:false,planePilot:{mission:63}});
 p.tellPlaneToFollowEntity(()=>[0,0,0],70);
 expect(p).toMatchObject({scriptStatus:4,engineOn:true,planePilot:{mission:37}});
 p.beforeStep(.02,idle);
 expect(p).toMatchObject({throttle:0,propSpeed:0,engineOn:false});
 p.tellPlaneToGoToCoors(100,20,100,5,50);
 expect(p).toMatchObject({scriptStatus:3,engineOn:true,planePilot:{mission:22}});
 p.beforeStep(.02,idle);
 expect(p.propSpeed).toBeGreaterThan(0);
});

test.each([464,476,520])('status 4 spins down model %i before clearing the engine',async model=>{
 const p=await aircraft(model);
 p.startsInAir();
 p.scriptStatus=4;p.engineRunning=true;p.propSpeed=.181;
 p.beforeStep(.02,idle);
 expect(p.propSpeed).toBeCloseTo(.178,7);
 expect(p.engineRunning).toBe(true);
 p.propSpeed=.0015;
 p.beforeStep(.02,idle);
 expect(p.propSpeed).toBeCloseTo(.0005,7);
 expect(p.engineRunning).toBe(true);
 p.beforeStep(.02,idle);
 expect(p.propSpeed).toBe(0);
 expect(p.engineRunning).toBe(false);
});

test.each([464,476])('model %i applies its own flight threshold immediately after starting from rest',async model=>{
 const p=await aircraft(model);
 p.remoteControlled=true;
 expect(p.scriptStatus).toBe(8);
 p.engineRunning=true;
 p.beforeStep(.02,{...idle,throttle:1});
 expect(p.grounded).toBe(false);
 expect(p.propSpeed).toBeLessThan(.05);
 const v=p.body.linvel();
 // The RC Baron carries half its own weight and accelerates immediately.
 // The Rustler needs propeller or air speed before flight forces apply.
 if(model===464){
  expect(-v.z).toBeGreaterThan(.01);
  expect(v.y).toBeCloseTo(-.2,2);
 }else{
  expect(v.z).toBe(0);
  expect(v.y).toBeCloseTo(-.4,2);
 }
});

test('an assigned pilot starts a sound engine and cannot restart a broken one',async()=>{
 const plane=await aircraft(519);
 plane.scriptStatus=4;plane.engineRunning=false;
 plane.setScriptDriverPresent(true);
 expect(plane).toMatchObject({scriptStatus:3,engineRunning:true});
 plane.setScriptDriverPresent(false);
 expect(plane).toMatchObject({scriptStatus:4,engineRunning:false});
 plane.engineBroken=true;plane.setScriptDriverPresent(true);
 expect(plane).toMatchObject({scriptStatus:3,engineRunning:false});
 plane.tellPlaneToGoToCoors(100,20,100,5,50);
 expect(plane).toMatchObject({scriptStatus:3,engineRunning:true,engineOn:false});
});

test('0477 holds flight axes through a handbrake turn and the first tick past its deadline',async()=>{
 const p=await aircraft(593);
 p.finishEnter();
 p.startsInAir();
 p.beforeStep(.02,{...idle,roll:1,pitch:-.8,rudder:.5,throttle:.75});
 const axes={...p['planeInput']};
 expect(axes.roll).toBeGreaterThan(0);
 expect(axes.accel).toBe(.75);
 p.scriptStatus=4;
 p.beforeStep(.02,idle);
 expect(p['inputs']).toMatchObject({throttle:0,roll:0});
 expect(p['planeInput']).toEqual(axes);
 p.scriptStatus=3;
 const turn=p.setPlaneTempAction(5,.04)!;
 for(let i=0;i<3;i++){
  p.beforeStep(.02,idle);
  expect(p['planeInput']).toEqual(axes);
  expect(p).toMatchObject({steerAngle:-1,throttle:.75});
  expect(p['inputs'].brake).toBe(true);
  expect(turn.running()).toBe(i<2);
 }
 p.beforeStep(.02,idle);
 expect(p.steerAngle).toBe(0);
 expect(p['inputs'].brake).toBe(true);
 expect(p['planeInput']).toEqual(axes);
});

test('replacing a handbrake turn preserves the flight mission and its new timer across a hold',async()=>{
 const p=await aircraft(520);
 p.startsInAir();
 p.tellPlaneToFlyInDirection(90,20,30);
 p.scriptStatus=3;
 const prior=p.setPlaneTempAction(5,1.5)!;
 p.beforeStep(.02,idle);
 expect(p.engineRunning).toBe(false);
 const replacement=p.setPlaneTempAction(5,.04)!;
 prior.cancel();
 expect(replacement.running()).toBe(true);
 p.frozen=true;
 for(let i=0;i<4;i++)p.beforeStep(.02,idle);
 p.frozen=false;
 p.beforeStep(.02,idle);
 expect(p.steerAngle).toBe(-1);
 expect(replacement.running()).toBe(false);
 p.beforeStep(.02,idle);
 expect(p.planePilot?.mission).toBe(36);
 expect(p['inputs'].brake).toBe(false);
 expect(p['planeInput'].accel).toBe(1);
});

test.each([0,8])('disabled pad caps all three velocity components in status %i only',async status=>{
 const p=await aircraft(520);
 if(status===0)p.finishEnter();else p.remoteControlled=true;
 p.startsInAir();
 p.engineRunning=false; // Isolate speed limiting, drag and gravity.
 const gas={...idle,throttle:1,roll:.5};
 const speed=()=>{const v=p.body.linvel();return Math.hypot(v.x,v.y,v.z);};
 const launch=()=>p.body.setLinvel({x:12,y:12,z:-24},true);
 launch();p.beforeStep(.02,idle);
 expect(speed()).toBeGreaterThan(28);
 launch();p.controlsDisabled=true;
 p.nozzle=1000;
 const nozzle=p.nozzle;
 p.beforeStep(.02,gas);
 expect(p['inputs']).toMatchObject({brake:true,roll:0});
 expect(p['planeInput'].accel).toBe(0);
 expect(p.nozzle).toBe(nozzle);
 const v=p.body.linvel();
 expect(speed()).toBeCloseTo(13.83,1);
 expect(v.x).toBeCloseTo(-v.z/2,4);
 expect(v.y).toBeCloseTo(v.x-.4,2);
 p.scriptStatus=3;launch();p.beforeStep(.02,gas);
 expect(speed()).toBeGreaterThan(28);
});

test('a remote link cannot substitute for the pilot required by status 0',async()=>{
 const p=await aircraft(464);
 p.remoteControlled=true;p.scriptStatus=0;
 expect(p.playerFlightControl).toBe(false);
 p.scriptStatus=8;
 expect(p.playerFlightControl).toBe(true);
});

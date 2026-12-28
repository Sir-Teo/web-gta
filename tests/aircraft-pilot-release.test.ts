import {expect,test} from 'vitest';
import {aircraft} from './worldPlaneFixture';

test('releasing a helicopter pilot redirects the flight without resetting cruise speed',async()=>{
 const p=await aircraft(487);
 p.tellHeliToFollowEntity(()=>[0,20,30],55);
 const pilot=p.heliPilot!;
 pilot.cruiseSpeed=43;
 p.releaseScriptPilot();
 expect(p.heliPilot).toBe(pilot);
 expect(pilot).toMatchObject({mission:20,destination:[10000,-10000,1000],cruiseSpeed:43,
  ai:{minAltitude:1000,maxAltitude:1000}});
});

test('releasing a fixed-wing pilot changes destination without restarting an abandoned plane',async()=>{
 const p=await aircraft(520);
 p.scriptStatus=4;p.engineRunning=false;
 p.tellPlaneToFlyInDirection(120,40,60);
 p.setPlaneThrottle(.6);
 p.releaseScriptPilot();
 expect(p).toMatchObject({scriptStatus:4,engineRunning:false,planePilot:{
  mission:22,destination:[10000,10000,1000],ai:{minAltitude:1000,maxAltitude:1000,accelPrev:.6}}});
});

test.each([[476,57,10000],[487,58,-10000]])('releasing the pilot keeps model %i in crash mission %i',async(model,mission,y)=>{
 const p=await aircraft(model);
 p.scriptStatus=3;
 p.damage(p.health);
 const pilot=p.planePilot??p.heliPilot;
 expect(pilot?.mission).toBe(mission);
 p.releaseScriptPilot();
 expect(p.crashing).toBe(true);
 expect(pilot).toMatchObject({mission,destination:[10000,y,1000],ai:{minAltitude:1000,maxAltitude:1000}});
});

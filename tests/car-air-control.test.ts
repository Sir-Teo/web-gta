import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {nativeCarAirControlModifier} from '../src/simulation/nativeDrivingTraining';
import {parkedCarEntry} from './carEntryFixture';

test('air control uses driving skill and fat, capped at normal strength',()=>{
 expect(nativeCarAirControlModifier(0,0)).toBe(.875);
 expect(nativeCarAirControlModifier(125,0)).toBe(.9375);
 expect(nativeCarAirControlModifier(0,100)).toBe(.9375);
 expect(nativeCarAirControlModifier(125,100)).toBe(1);
 expect(nativeCarAirControlModifier(1000,1000)).toBe(1);
});

test.each([429,444])('pitch, roll and handbrake yaw read current stats except on monster trucks (%i)',async id=>{
 const {sim,car}=await parkedCarEntry(id,30);
 car.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 car.setPedInAsDriver();car.pad.steerUpDown=1;
 let skill=0,fat=0;
 sim.playerCarAirControlModifier=()=>nativeCarAirControlModifier(skill,fat);
 const step=(handbrake=false)=>{
  car.body.setAngvel({x:0,y:0,z:0},true);
  car['airControl'](.02,1,handbrake);
  return car.body.angvel();
 };
 const full=(id===444?.0025:.0007)*50*Math.min(1,3000/car['turnMass']);
 const initial=id===444?full:full*.875;
 expect(step().x).toBeCloseTo(initial,7);
 expect(step().z).toBeCloseTo(-initial,7);
 expect(step(true).y).toBeCloseTo(-initial,7);
 skill=125;fat=100;
 expect(step().x).toBeCloseTo(full,7);
 car.pad.accelerate=true;
 expect(step()).toMatchObject({x:0,y:0,z:0});
});

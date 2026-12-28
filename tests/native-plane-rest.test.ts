import {expect,test} from 'vitest';
import {stepPlaneRest,type PlaneRestState} from '../src/simulation/nativePlaneRest';

const zero={x:0,y:0,z:0};
const sample={position:zero,linear:zero,angular:zero,timeStep:50/30};
const x=(value:number)=>({...zero,x:value});
function settled(){
 let state:PlaneRestState|undefined;
 for(let i=0;i<11;i++)state=stepPlaneRest(state,sample);
 return state!;
}

test('the eleventh quiet control frame sleeps and caps the counter at ten',()=>{
 let state:PlaneRestState|undefined;
 for(let i=1;i<=12;i++){
  state=stepPlaneRest(state,sample);
  expect(state.frames).toBe(Math.min(i,10));
  expect(state.skip).toBe(i>10);
 }
});

test('motion is averaged with the preceding value, retaining the averages after wake-up',()=>{
 const hit=stepPlaneRest(settled(),{...sample,linear:x(2),angular:x(-1)});
 expect(hit).toMatchObject({frames:0,skip:false,force:x(Math.fround(.02)),torque:x(Math.fround(-.01))});
 const next=stepPlaneRest(hit,sample);
 expect(next).toMatchObject({frames:1,skip:false,force:x(Math.fround(.01)),torque:x(Math.fround(-.005))});
 expect(hit.frames).toBe(0);
});

test.each([
 {kind:'linear',vehicleHit:false,limit:.9},
 {kind:'linear',vehicleHit:true,limit:.3},
 {kind:'angular',vehicleHit:false,limit:.3},
] as const)('inclusive $kind bound with a vehicle hit = $vehicleHit scales by the timestep',({kind,vehicleHit,limit})=>{
 // The first sample from zero gets half weight. The limit in m/s is
 // therefore 2 × 50 × the native threshold for a 1.0 timestep.
 const probe=(speed:number,timeStep=1)=>stepPlaneRest(settled(),{...sample,[kind]:x(speed),vehicleHit,timeStep});
 expect(probe(limit).skip).toBe(true);
 expect(probe(limit+.0001).skip).toBe(false);
 expect(probe(limit+.0001,1.1).skip).toBe(true);
});

test('the force and torque gates use the full 3D squared magnitude',()=>{
 expect(stepPlaneRest(settled(),{...sample,linear:{x:1,y:1,z:1}}).frames).toBe(0);
 expect(stepPlaneRest(settled(),{...sample,angular:{x:.3,y:.3,z:.3}}).frames).toBe(0);
});

test('displacement is strict even at zero velocity and samples retain their own position',()=>{
 const position=x(.099);
 const p=stepPlaneRest(settled(),{...sample,position});
 expect(p.skip).toBe(true);position.x=1;
 expect(p.position.x).toBe(Math.fround(.099));
 expect(stepPlaneRest(settled(),{...sample,position:x(.1)}).frames).toBe(0);
 expect(stepPlaneRest(settled(),{...sample,position:{x:.06,y:.06,z:.06}}).frames).toBe(0);
});

test('a pedestrian impact and resting on a physical entity both wake the plane',()=>{
 expect(stepPlaneRest(settled(),{...sample,pedHit:true})).toMatchObject({frames:0,skip:false});
 expect(stepPlaneRest(settled(),{...sample,restingOnPhysical:true})).toMatchObject({frames:0,skip:false});
});

test('an unprocessed idle wheel can skip immediately only at zero move speed on stationary support',()=>{
 const idle={...sample,idle:true};
 expect(stepPlaneRest(undefined,idle)).toMatchObject({frames:1,skip:true});
 expect(stepPlaneRest(undefined,{...idle,linear:x(.01)}).skip).toBe(false);
 expect(stepPlaneRest(undefined,{...idle,restingOnPhysical:true})).toMatchObject({frames:0,skip:false});
});

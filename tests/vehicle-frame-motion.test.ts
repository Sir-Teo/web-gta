import {expect,test} from 'vitest';
import {VehicleFrameMotion,stoppedByTravel} from '../src/simulation/vehicleFrameMotion';

function setup(){
 const motion=new VehicleFrameMotion();
 let position={x:0,y:0,z:0},enabled=true;
 const body={translation:()=>({...position}),isEnabled:()=>enabled};
 const step=(x:number,y=0,z=0,status?:number)=>{
  motion.capture(body,status);
  position.x+=x;position.y+=y;position.z+=z;
  motion.endStep();
 };
 return {motion,body,step,warp:()=>{position={x:1000,y:-300,z:800};},disable:()=>{enabled=false;}};
}

test('stop threshold is inclusive, using the shorter timer step only for vehicles',()=>{
 // These adjacent float32s straddle .01f * (50.f / 30.f).
 expect(stoppedByTravel(.01666666567325592)).toBe(true);
 expect(stoppedByTravel(.01666666753590107)).toBe(false);
 expect(stoppedByTravel(.51/30)).toBe(false);
 expect(stoppedByTravel(.015,false,2,1)).toBe(false);
 expect(stoppedByTravel(.015,true,2,1)).toBe(true);
 expect(stoppedByTravel(.015,true,1,2)).toBe(false);
 expect(stoppedByTravel(.015,false,1,2)).toBe(false);
});

test('only publishes completed 3D displacement and omits corrections outside physics',()=>{
 const {motion,body,step,warp}=setup();
 expect(motion.distance(body)).toBe(0);
 step(2,0,-6);
 warp();
 step(1,4,6);
 expect(motion.distance(body)).toBe(0);
 motion.finishFrame();
 expect(motion.distance(body)).toBe(5);
 step(-1);
 expect(motion.distance(body)).toBe(5);
 step(1);
 motion.finishFrame();
 expect(motion.distance(body)).toBe(0);
});

test.each([0,1,2])('vertical and horizontal travel both affect the stop threshold on axis %i',axis=>{
 for(const speed of [.49,.51]){
  const {motion,body,step}=setup();
  const v=[0,0,0];v[axis]=speed/60;
  for(let i=0;i<2;i++)step(v[0],v[1],v[2]);
  motion.finishFrame();
  expect(stoppedByTravel(motion.distance(body))).toBe(speed===.49);
 }
});

test.each([2,12,'disabled'] as const)('status %s clears travel even if the script changes position',status=>{
 const {motion,body,step,disable}=setup();
 step(.2);motion.finishFrame();
 if(status==='disabled')disable();
 step(5,1,2,status==='disabled'?undefined:status);
 expect(motion.distance(body)).toBeCloseTo(.2);
 motion.finishFrame();
 expect(motion.distance(body)).toBe(0);
});

test('the playback collision check clears published and pending travel, including half a frame',()=>{
 const {motion,body,step}=setup();
 step(1);motion.finishFrame();
 step(2);
 expect(motion.distance(body)).toBe(1);
 motion.clear(body);
 expect(motion.distance(body)).toBe(0);
 step(0);motion.finishFrame();
 expect(motion.distance(body)).toBe(0);
 step(3);motion.finishFrame();
 expect(motion.distance(body)).toBe(3);
});

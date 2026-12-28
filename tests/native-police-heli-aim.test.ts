import {expect,test,vi} from 'vitest';
import {NativePoliceHeliAim,type PoliceHeliAimInput} from '../src/simulation/nativePoliceHeliAim';

const origin={x:0,y:0,z:0};
const frame=(nowMs:number,overrides:Partial<PoliceHeliAimInput>={}):PoliceHeliAimInput=>({
 nowMs,previousMs:nowMs-1,position:{x:0,y:-3.5,z:31},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1},
 target:origin,velocity:origin,wanted:6,inVehicle:false,blocked:()=>false,...overrides,
});
const neutral=()=>.5+128/0x80000000;

test('spotlight samples the player entity every second and interpolates older XY predictions with live Z',()=>{
 const aim=new NativePoliceHeliAim(100);
 const sample=(now:number,x:number,z:number)=>aim.update(frame(now,{target:{x,y:20,z},velocity:{x:2,y:-1,z:7}}),neutral)!.target;
 expect(sample(1100,99,8)).toEqual({x:0,y:0,z:8});
 expect(sample(1101,10,7)).toEqual({x:0,y:0,z:7});
 expect(sample(2100,99,5)).toEqual({x:0,y:0,z:5});
 expect(sample(2600,20,4)).toEqual({x:7,y:9,z:4});
 expect(sample(3600,50,2)).toEqual({x:19,y:18,z:2});
 expect(sample(16101,40,1)).toEqual({x:44,y:18,z:1});
});

test('the light fades horizontally from 40 to 60 metres and the firing gate includes exactly 42',()=>{
 for(const [x,intensity] of [[40,1],[42,.9],[42.01,.8995],[50,.5],[60,0],[65,0]]){
  const aim=new NativePoliceHeliAim(0);
  const result=aim.update(frame(2001,{position:{x,y:0,z:100}}),neutral)!;
  expect(result.intensity).toBeCloseTo(intensity,5);
  expect(!!result.shot).toBe(x<=42);
 }
});

for(const [wanted,delay] of [[3,10000],[4,5000],[5,3500],[6,2000]])test(`the ${wanted}-star gun waits strictly past ${delay} ms`,()=>{
 for(const noPolice of [false,true])for(const inVehicle of [false,true]){
  const aim=new NativePoliceHeliAim(0),deadline=inVehicle?5000:noPolice?delay/2:delay;
  const state={wanted,noPolice,inVehicle};
  expect(aim.update(frame(deadline,state),neutral)?.shot).toBeUndefined();
  expect(aim.update(frame(deadline+1,state),neutral)?.shot?.intensity).toBe(20);
 }
});

test('LOS is tested against the live target at the deadline crossing and restarts the full delay when blocked',()=>{
 const aim=new NativePoliceHeliAim(0),blocked=vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
 const state={target:{x:7,y:0,z:2},blocked};
 expect(aim.update(frame(2000,state),neutral)?.shot).toBeUndefined();
 expect(blocked).not.toHaveBeenCalled();
 expect(aim.update(frame(2001,state),neutral)?.shot).toBeUndefined();
 expect(blocked).toHaveBeenCalledWith({x:0,y:0,z:30},state.target);
 expect(aim.update(frame(4001,state),neutral)?.shot).toBeUndefined();
 expect(aim.update(frame(4002,state),neutral)?.shot).toBeDefined();
 expect(aim.update(frame(4153,state),neutral)?.shot).toBeDefined();
 expect(blocked).toHaveBeenCalledTimes(2);
});

test('excess tracking error and police back-off reset the timers but preserve a lit beam',()=>{
 for(const state of [{target:{x:7.01,y:0,z:0}},{backOff:true}]){
  const aim=new NativePoliceHeliAim(0);
  aim.update(frame(2001),neutral);
  const beam=aim.update(frame(2200,state),neutral)!;
  expect(beam.intensity).toBe(1);
  expect(beam.shot).toBeUndefined();
  expect(aim.update(frame(4200),neutral)?.shot).toBeUndefined();
  expect(aim.update(frame(4201),neutral)?.shot).toBeDefined();
 }
});

test('news, player aircraft, no-rain zones and a disabled airframe suppress the beam and shot',()=>{
 const aim=new NativePoliceHeliAim(0);
 for(const gate of ['news','playerAircraft','playerNoRain','disabled']){
  expect(aim.update(frame(5000,{[gate]:true}),neutral)).toBeUndefined();
 }
});

test('shot starts three metres along the sightline and extends past the target with horizontal spread',()=>{
 const aim=new NativePoliceHeliAim(0);
 const inputs=[0,0,255/0x80000000,.15];
 const shot=aim.update(frame(2001),()=>inputs.shift()!)!.shot!;
 expect(shot.from).toEqual({x:0,y:0,z:27});
 expect(shot.to.x).toBeCloseTo(-2.56);
 expect(shot.to.y).toBeCloseTo(2.54);
 expect(shot.to.z).toBe(-3);
 expect(aim.update(frame(2151),neutral)?.shot).toBeUndefined();
 expect(aim.update(frame(2152),()=>.149)?.shot).toBeDefined();
 expect(aim.update(frame(2552),neutral)?.shot).toBeUndefined();
 expect(aim.update(frame(2553),neutral)?.shot).toBeDefined();
});

import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmStats} from '../src/engine/ScmGameState';
import {NativeCyclingTraining} from '../src/simulation/nativeCyclingTraining';
import {NativeDrivingTraining} from '../src/simulation/nativeDrivingTraining';
import {NativeMotorbikeTraining} from '../src/simulation/nativeMotorbikeTraining';
import {readActionReactionStats} from '../src/simulation/nativeStatReactions';
import {NativeFlyingTraining,nativeSpeedSquared,trainingVelocity} from '../src/simulation/nativeVehicleTraining';

const values=readActionReactionStats(readFileSync('public/play/world/files/data/ar_stats.dat','utf8'));
const frame={grounded:false,upZ:1,velocity:[0,.8,0] as const,skill:150};
test.each([
 [.5,1,false,0],[.50001,1,false,16],[1.3,1,false,16],[1.30001,1,false,49],
 [.2,0,false,0],[.2,-.001,false,49],[2,-1,true,0],
])('flight skill at speed %f, up %f, ground %s', (v,upZ,grounded,expected)=>{
 const training=new NativeFlyingTraining(values);
 training.step(50/30,{...frame,grounded:!!grounded,velocity:[0,Number(v),0],upZ:Number(upZ)});
 expect(training.counter).toBe(expected);
});

test('flight time survives a landing and pays out on the next moving frame after 300 seconds',()=>{
 const training=new NativeFlyingTraining(values);
 training.counter=300000;
 const taxi={...frame,grounded:true};
 expect(training.step(50/30,taxi).skill).toBe(150);
 expect(training.counter).toBe(300000);
 expect(training.step(50/30,frame).skill).toBe(150);
 expect(training.counter).toBe(300016);
 expect(training.step(50/30,taxi)).toEqual({skill:200,messages:[{increase:true,stat:223,value:50,max:1000}]});
 expect(training.counter).toBe(0);
 training.counter=300001;
 expect(training.step(50/30,{...frame,skill:975})).toEqual({skill:1000,messages:[]});
 training.counter=300001;
 expect(training.step(50/30,frame,false)).toEqual({skill:200,messages:[]});
});

test('diagonal speed at the single-precision limit does not advance a training clock',()=>{
 const velocity=trainingVelocity({x:1.99,y:0,z:-9.79999527335167});
 expect(Math.fround(Math.sqrt(nativeSpeedSquared(velocity)))).toBe(Math.fround(.2));
 const drive=new NativeDrivingTraining(values),motorbike=new NativeMotorbikeTraining(values);
 const input={velocity,automobile:true,skill:0,contactWheels:4};
 drive.step(50/30,input);motorbike.step(50/30,input);
 const cycle=new NativeCyclingTraining(values);
 cycle.step(50/30,{...input,gas:0,boost:false,velocity:[.128,.15367498993873596,0]},new ScmStats());
 expect([drive.counter,motorbike.counter,cycle.skillCounter]).toEqual([0,0,0]);
});

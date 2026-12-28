import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {NativeTrainCarriage,setTrainCruiseSpeed} from '../src/simulation/nativeTrain';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

function fixture(){
 const train=new NativeTrainCarriage({model:537,boxLength:18,boxMinZ:-1.2,suspensionLowerLimit:-.1});
 let alive=true;
 const remove=vi.fn(()=>{alive=false;});
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{
  scriptVehiclePosition:()=>({x:0,y:0,z:0}),scriptVehicleHeading:()=>0,scriptVehicleAlive:()=>alive,
  removeScriptMissionTrain:remove,setScriptTrainCruiseSpeed:setTrainCruiseSpeed,
 } as unknown as ScmMissionWorld);
 const handle=mission.vehicles.handleFor(train,537);
 function original(offset:number,end:number){
  const space=new Uint8Array(end-offset+2);
  space.set(script.subarray(offset,end));space.set([0x4e,0],space.length-2);
  const {thread}=mission.runtime.start(0,[],{space,mission:true});
  thread.usesMissionCleanup=false;
  return thread;
 }
 return {handle,train,remove,original};
}

test.each(['missing','retired','live'])('SMOKE3 07BD continues to stage 3 with a %s train',state=>{
 const {handle,remove,original}=fixture();
 const target=state==='missing'?-1:handle;
 // A second cleanup runs after the earlier removal retired the borrowed handle.
 for(let attempt=0;attempt<(state==='retired'?2:1);attempt++){
  const thread=original(907370,907382);
  thread.locals.setInt32(41*4,target,true);
  thread.locals.setInt32(91*4,2,true);
  expect(thread.run(0,5,1)).toBe('terminated');
  expect(thread.locals.getInt32(91*4,true)).toBe(3);
  expect(thread.locals.getInt32(41*4,true)).toBe(target);
 }
 expect(remove).toHaveBeenCalledTimes(state==='missing'?0:1);
});

test.each([[-1.5,0],[0,0],[34.875,34],[255,255],[256,255],[300.5,255]])(
 'QUARRY 06DD truncates and saturates %f to cruise speed %i',(speed,expected)=>{
  const {train,handle,original}=fixture();
  train.speed=.25;
  train.cruiseSpeed=60;
  const thread=original(2802183,2802191);
  thread.locals.setInt32(90*4,handle,true);
  thread.locals.setFloat32(75*4,speed,true);
  expect(thread.run(0,5,1)).toBe('terminated');
  expect(train.cruiseSpeed).toBe(expected);
  expect(train.speed).toBe(.25);
 });

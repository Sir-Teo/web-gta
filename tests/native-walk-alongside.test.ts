import {expect,test} from 'vitest';
import {NativeWalkAlongside} from '../src/simulation/nativeWalkAlongside';
import {PlayerScriptTasks} from '../src/simulation/playerScriptTasks';

const at=(x:number,z=0)=>({x,y:0,z});
const seek=()=>new NativeWalkAlongside(.5);
const pair={leaderGoTo:true,leaderWalking:true,followerWalking:true,frameDue:true};

test('0859 measures the planar gap, walks under five, runs from five and gives up strictly beyond ten',()=>{
 expect(seek().update(0,at(0),at(.499),0)).toBeNull();
 for(const [x,moveState] of [[.5,4],[3,4],[4.999,4],[5,6],[9.99,6],[10,7]]){
  expect(seek().update(0,at(0),{...at(x),y:20},0)).toMatchObject({moveState});
 }
 expect(seek().update(0,at(0),at(6,8),0)?.moveState).toBe(7);
 expect(seek().update(0,at(0),at(6,8.001),0)).toBeUndefined();
});

test('the node seek samples once per second and switches to direct below two and back above four',()=>{
 const task=seek();
 expect(task.update(0,at(0),at(3),0)).toMatchObject({nodes:true,point:at(3)});
 expect(task.update(.75,at(0),at(1),0)?.point).toEqual(at(3));
 expect(task.update(.25,at(0),at(2),0)).toMatchObject({nodes:true,point:at(2)});
 expect(task.update(1,at(0),at(1.99),0)?.nodes).toBe(false);
 expect(task.update(.25,at(0),at(2.5),0)).toMatchObject({nodes:false,point:at(2.5)});
 expect(task.update(.75,at(0),at(4),0)?.nodes).toBe(false);
 expect(task.update(1,at(0),at(4.01),0)?.nodes).toBe(true);
});

test('ending a leg resamples the live point at three metres and standing never finishes the parent',()=>{
 for(const [distance,nodes] of [[3,false],[3.01,true]] as const){
  const task=seek();
  task.update(0,at(0),at(2),0);
  expect(task.update(.1,at(2),at(2+distance),0)?.nodes).toBe(nodes);
 }
 const waiting=seek();
 expect(waiting.update(0,at(0),at(.1),0)).toBeNull();
 expect(waiting.update(.09,at(0),at(5),0)).toBeNull();
 expect(waiting.update(.03,at(0),at(5),0)?.moveState).toBe(6);
 expect(waiting.update(50,at(0),at(5),0)).toBeNull();
 expect(waiting.update(.02,at(0),at(6),0)?.point).toEqual(at(6));
});

test('direct pursuit leads a moving go-to by two only behind it, with paired walk rates',()=>{
 const task=seek();
 const step=(z:number,leaderGoTo=true)=>task.update(1/30,at(0),at(0,z),0,{...pair,leaderGoTo});
 task.update(0,at(0),at(0,1),0);
 expect(task.update(1,at(0),at(0,1),0,pair)?.point).toEqual(at(0,3));
 expect(task.followerRate).toBeCloseTo(1.0125);
 expect(task.leaderRate).toBeCloseTo(.9875);
 expect(step(1.42)?.point).toEqual(at(0,1.42));
 for(let i=0;i<30;i++)step(1);
 expect(task.followerRate).toBe(1.25);expect(task.leaderRate).toBeCloseTo(.85);
 expect(step(.25)?.point).toEqual(at(0,2.25));
 expect(task.followerRate).toBeCloseTo(1.2375);
 for(let i=0;i<40;i++)step(.2);
 expect(task.followerRate).toBeCloseTo(.85);expect(task.leaderRate).toBe(1.25);
 expect(step(-1)?.point).toEqual(at(0,-1));
 expect(step(1,false)?.point).toEqual(at(0,1));
 expect(task.followerRate).toBe(1);expect(task.leaderRate).toBe(1);
});

test('a walk association is needed for each rate, and a frame with two physics ticks changes it once',()=>{
 const task=seek(),leader=at(0,1);
 task.update(0,at(0),leader,0);
 expect(task.update(1,at(0),leader,0,{...pair,followerWalking:false})?.point).toEqual(leader);
 expect(task.followerRate).toBe(1);
 expect(task.update(.016,at(0),leader,0,{...pair,leaderWalking:false})?.point).toEqual(at(0,3));
 expect(task.followerRate).toBeCloseTo(1.0125,6);
 expect(task.leaderRate).toBe(1);
 task.update(.016,at(0),leader,0,{...pair,frameDue:false});
 expect(task.followerRate).toBeCloseTo(1.0125,6);
 expect(task.leaderRate).toBe(1);
});

test('static contact includes the first hit and four missed frames, resetting at a quarter unit of displacement',()=>{
 const task=seek();
 task.stepContact(at(0),true,true);
 expect(task.contact?.frames).toBe(1);
 for(let i=0;i<4;i++)task.stepContact(at(.125),true,false);
 expect(task.contact?.frames).toBe(5);
 task.stepContact(at(.125),true,false);
 expect(task.contact).toBeUndefined();
 task.stepContact(at(0),true,true);
 task.stepContact({...at(0),y:.25},true,true);
 expect(task.contact?.frames).toBe(0);
 task.stepContact(at(0),false,true);
 expect(task.contact).toBeUndefined();
});

test('nine static frames strictly inside two metres capture a displacement, then the direct task rotates it',()=>{
 const task=seek();
 task.update(0,at(0),at(2),0);
 for(let i=0;i<9;i++)task.stepContact(at(0),true,i%5===0);
 expect(task.update(.01,at(0),at(2),0)?.point).toEqual(at(2));
 task.stepContact(at(0),false,false);
 for(let i=0;i<8;i++)task.stepContact(at(0),true,i%5===0);
 expect(task.update(.01,at(0),at(.75),0)?.point).toEqual(at(2));
 task.stepContact(at(0),true,false);
 expect(task.update(.01,at(0),at(.75),0)).toBeNull();
 expect(task.contact).toBeUndefined();
 expect(task.update(.02,at(0),at(.75),0)?.point).toEqual(at(1.5));
 const rotated=task.update(1,at(0),at(.75),Math.PI/2);
 expect(rotated?.point.x).toBeCloseTo(.75);
 expect(rotated?.point.z).toBeCloseTo(.75);
});

test('a scripted player follows the same gait and range thresholds, resuming his sequence on target loss',()=>{
 const body={position:at(0),heading:0,speed:0,onFoot:true};
 let leader:ReturnType<typeof at>|undefined=at(2);
 const tasks=new PlayerScriptTasks({animation:async()=>undefined,placeOnGround:()=>{},pedPoint:()=>leader,
  planNodeRoute:(_,target)=>({points:[at(0,1),target],nodes:[],lastIsTarget:true,resumeAt:0,pointRadius:.5})});
 const order={kind:'gotoPed',target:7,radius:.5,seconds:Infinity,alongside:true} as const;
 tasks.giveSequence([order,{kind:'standStill',seconds:1}],false,body);
 expect(tasks.step(.01,body)).toMatchObject({kind:'move',yaw:0,walk:true,sprint:false});
 body.position=at(0,1);leader=at(0,11);
 expect(tasks.step(1,body)).toMatchObject({kind:'move',walk:false,sprint:true});
 expect(tasks.progress).toBe(0);
 leader=at(0,11.01);
 expect(tasks.step(.01,body)).toEqual({kind:'hold'});expect(tasks.progress).toBe(1);
 tasks.give(order,body);
 leader=undefined;
 tasks.step(.01,body);expect(tasks.active).toBe(false);
});

test('scripted walking is visible to a partner only during the active go-to',()=>{
 const b={position:at(0),heading:0,speed:1,onFoot:true};
 const tasks=new PlayerScriptTasks({animation:async()=>undefined,placeOnGround:()=>{}});
 expect(tasks.onGoTo).toBe(false);
 tasks.giveSequence([{kind:'standStill',seconds:.1},{kind:'goToPoint',x:8,y:0,z:0,seconds:8,moveState:4,radius:.5,moveStateRadius:2}],false,b);
 expect(tasks.onGoTo).toBe(false);
 tasks.step(.2,b);
 expect(tasks.onGoTo).toBe(true);
 tasks.clear(b);
 expect(tasks.onGoTo).toBe(false);
});

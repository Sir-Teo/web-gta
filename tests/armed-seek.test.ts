import {expect,test} from 'vitest';
import {stepArmedSeek,type ArmedSeek} from '../src/simulation/armedSeek';

function chase(distance=10,radius=6,point?:{x:number;y:number;z:number}){
 const state:ArmedSeek={radius,startedMs:4000,point},actor={x:0,y:0,z:0},target={x:0,y:0,z:distance};
 const tick=(ms:number,final=true,heading=0,step=0)=>stepArmedSeek(state,4000+ms,actor,target,heading,8,1/50,final,step);
 return {state,actor,target,tick};
}

test('already inside the horizontal radius, turn at half the ped rate then stand for 100 ms',()=>{
 const {tick,target}=chase(5.999);
 target.y=20;
 const turn=tick(0,false,Math.PI/2);
 expect(turn.heading).toBeCloseTo(Math.PI/2-4*Math.PI/180);
 expect(turn.moveState).toBe(1);
 expect(tick(20,false,.2).heading).toBeDefined();
 expect(tick(40,false,.199).finished).toBe(false);
 expect(tick(139).finished).toBe(false);
 expect(tick(140).finished).toBe(true);
});

test('coincident positions face east before the initial wait, including the native angle bias',()=>{
 const {tick,state}=chase(0);
 expect(tick(0,false).heading).toBeCloseTo(4*Math.PI/180);
 expect(state.travel?.phase).toBe('initialTurn');
 // 0.2 radians short of due east is within tolerance of atan2(1, 0.0001).
 expect(tick(20,false,Math.PI/2-.2).heading).toBeUndefined();
 expect(state.travel?.phase).toBe('wait');
 expect(tick(119).finished).toBe(false);
 expect(tick(120).finished).toBe(true);
});

test('a target directly above or below leaves a zero horizontal projection, facing browser +Z',()=>{
 for(const height of [-3,3]){
  const {tick,target}=chase(0);
  target.y=height;
  expect(tick(0,false,Math.PI/2).heading).toBeCloseTo(Math.PI/2-4*Math.PI/180);
  expect(tick(20,false,0).heading).toBeUndefined();
  expect(tick(120).finished).toBe(true);
 }
});

test('at equality the seek runs a node route, respecting earlier legs and final height',()=>{
 const {tick,actor}=chase(6);
 expect(tick(0)).toMatchObject({moveState:6,replan:true});
 actor.z=5;
 expect(tick(10,false).moveState).toBe(6);
 actor.y=2;
 expect(tick(20).moveState).toBe(4);
 actor.y=1.999;
 expect(tick(30)).toMatchObject({moveState:1,finished:false});
 expect(tick(31).finished).toBe(true);
});

test('the target snapshot refreshes each full second, with no early two-metre replan',()=>{
 const {tick,target}=chase();
 const initial=tick(0);
 target.x=15;
 expect(initial.destination.x).toBe(0);
 expect(tick(999).destination.x).toBe(0);
 expect(tick(1011)).toMatchObject({destination:{x:15},replan:true});
 expect(tick(2011).replan).toBeFalsy();
 target.y=.001;
 expect(tick(3010).destination.y).toBe(0);
 expect(tick(3011)).toMatchObject({destination:{y:.001},replan:true});
});

test('arrival rechecks the live target immediately, accepting equality and facing it before completion',()=>{
 const {actor,target,tick}=chase();
 tick(0);
 actor.z=5;target.z=12;
 expect(tick(100).moveState).toBe(1);
 expect(tick(101)).toMatchObject({replan:true,moveState:6,destination:{z:12}});
 actor.z=7;target.z=13;
 expect(tick(200).moveState).toBe(1);
 expect(tick(201,true,-1).heading).toBeGreaterThan(-1);
 expect(tick(250).finished).toBe(true);
});

test('50 second route timeout enters one second of tired recovery before completing',()=>{
 const {tick}=chase();
 tick(0);
 expect(tick(49999).moveState).toBe(6);
 expect(tick(50000)).toMatchObject({moveState:1,tired:true,finished:false});
 expect(tick(50999)).toMatchObject({tired:true,finished:false});
 expect(tick(51000).finished).toBe(true);
});

test('a fixed sidestep bypasses the route and timer, walks below 2 m and stops without turning',()=>{
 const {tick,actor,target}=chase(3,.5,{x:2,y:0,z:0});
 expect(tick(0,false).moveState).toBe(6);
 target.x=-50;
 actor.x=.01;
 expect(tick(50000,false)).toMatchObject({moveState:4,destination:{x:2}});
 actor.x=1.5;
 expect(tick(50010,false).moveState).toBe(4);
 actor.x=1.51;
 expect(tick(50020,false).moveState).toBe(1);
 expect(tick(50021,false).finished).toBe(true);
});

test('GoToPoint recognizes a projected overshoot or a circuit around the fixed point',()=>{
 const crossing=chase(3,.5,{x:.8,y:3,z:0});
 expect(crossing.tick(0,false,0,.8).moveState).toBe(1);
 const circle=chase(3,.5,{x:1,y:0,z:1});
 expect(circle.tick(0).moveState).toBe(4);
 circle.actor.x=circle.actor.z=2;
 expect(circle.tick(40).moveState).toBe(1);
});

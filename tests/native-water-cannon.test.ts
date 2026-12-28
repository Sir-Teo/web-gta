import {expect,test,vi} from 'vitest';
import {stepFireTruckAim,cannonDirection,cannonEmission,waterCannonContact,waterCannonPedSpeed,WaterCannon,initialCannonAim} from '../src/simulation/nativeWaterCannon';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
const rad=(d:number)=>d*Math.PI/180;
test('the nozzle follows the camera at a twentieth of a step in yaw and a second in pitch, lifted 15° (22° S.W.A.T.) and clamped',()=>{
 let t=initialCannonAim();
 t=stepFireTruckAim(t,{x:-1,y:0,z:0},1,false);expect(t.yaw).toBeCloseTo(.05,9);expect(t.pitch).toBeCloseTo(.02,9);
 for(let i=0;i<40;i++)t=stepFireTruckAim(t,{x:-1,y:0,z:0},1,false);
 expect(Math.abs(t.yaw-Math.PI/2)).toBeLessThan(.051);
 for(let i=0;i<40;i++)t=stepFireTruckAim(t,{x:0,y:1,z:0},1,false);expect(Math.abs(t.pitch-rad(15))).toBeLessThan(.021);
 for(let i=0;i<60;i++)t=stepFireTruckAim(t,{x:0,y:1,z:3},1,false);expect(t.pitch).toBeCloseTo(rad(20),9);
 for(let i=0;i<120;i++)t=stepFireTruckAim(t,{x:0,y:1,z:-3},1,false);expect(t.pitch).toBeCloseTo(rad(-20),9);
 let s=initialCannonAim();for(let i=0;i<80;i++)s=stepFireTruckAim(s,{x:0,y:1,z:3},1,true);expect(s.pitch).toBeCloseTo(rad(35),9);
 for(let i=0;i<120;i++)s=stepFireTruckAim(s,{x:0,y:1,z:-3},1,true);expect(s.pitch).toBeCloseTo(rad(-10),9);
 // Yaw wraps through ±π when the camera swings behind.
 let w={yaw:3.1,pitch:0};w=stepFireTruckAim(w,{x:0.01,y:-1,z:0},1,false);expect(w.yaw).toBeLessThan(-3.05);
 const d=cannonDirection({yaw:Math.PI/2,pitch:.3});expect(d.x).toBeCloseTo(-Math.cos(.3),9);expect(d.y).toBeCloseTo(0,9);expect(d.z).toBeCloseTo(Math.sin(.3),9);
});
test('a small camera adjustment within one step reaches its target without a dead zone',()=>{
 const front=cannonDirection({yaw:.01,pitch:.005-rad(15)});
 const aim=stepFireTruckAim(initialCannonAim(),front,1,false);
 expect(aim.yaw).toBeCloseTo(.01,9);expect(aim.pitch).toBeCloseTo(.005,9);
});
test('a section leaves 1.2 units past the misc_a node carried by the node speed, at the car speed plus half the direction',()=>{
 const e=cannonEmission({direction:{x:0,y:1,z:0},nozzle:{x:0,y:3,z:2},fromNode:true,carPosition:{x:0,y:0,z:0},moveSpeed:{x:0,y:.2,z:.1},turnSpeed:{x:0,y:0,z:.1},timeStep:1,swat:false,randomInt:15});
 // Start: node + 1.2 forward = (0, 4.2, 2); the turn speed (0,0,0.1) × offset (0,4.2,2) adds (−0.42, 0, 0) to (0,0.2,0.1).
 expect(e.start.x).toBeCloseTo(-.42,9);expect(e.start.y).toBeCloseTo(4.4,9);expect(e.start.z).toBeCloseTo(2.1,9);
 expect(e.end.x).toBeCloseTo(0,9);expect(e.end.y).toBeCloseTo(.2+.5,9);expect(e.end.z).toBeCloseTo(.03+.015*.5,9);
 const s=cannonEmission({direction:{x:0,y:1,z:0},nozzle:{x:0,y:1.5,z:1.8},fromNode:false,carPosition:{x:0,y:0,z:0},moveSpeed:{x:0,y:0,z:0},turnSpeed:{x:0,y:0,z:0},timeStep:1,swat:true,randomInt:0});
 expect(s.start).toEqual({x:0,y:1.5,z:1.8});expect(s.end.y).toBeCloseTo(.4,9);
});
test('the ring advances after 150 ms, sections fall at 1/250 a step and put out fires, peds push every fourth frame, and the cannon frees itself',()=>{
 const c=new WaterCannon();
 c.newInput(7,1000,{x:0,y:0,z:5},{x:0,y:1,z:0});
 expect(c.id).toBe(7);expect(c.sectionsCount).toBe(0);
 const put:number[]=[];
 expect(c.update(1100,1,0,0,p=>put.push(p.y))).toBe(true);
 expect(c.sectionsCount).toBe(0);expect(c.points[0]).toEqual({x:0,y:1,z:5-1/250});expect(put).toEqual([1]);
 expect(c.update(1200,1,1,0)).toBe(false);
 expect(c.sectionsCount).toBe(1);expect(c.used[1]).toBe(false);expect(c.points[0].y).toBeCloseTo(2,9);
 c.newInput(7,1200,{x:0,y:0,z:5},{x:0,y:1,z:0});expect(c.used[1]).toBe(true);
 expect(c.update(1300,1,2,2)).toBe(true);
 for(let i=0;i<40;i++)c.update(1300+i*20,1,3+i,0);
 expect(c.id).toBe(0);
 // A new vehicle id starts a fresh ring.
 c.newInput(9,5000,{x:1,y:1,z:1},{x:0,y:0,z:0});expect(c.id).toBe(9);expect(c.creationTime).toBe(5000);expect(c.sectionsCount).toBe(0);
});
test('the 150 ms hold uses integer game time, then each frame clears one slot before the extinguish pass',()=>{
 const c=new WaterCannon(),velocity={x:1,y:0,z:0};
 c.newInput(1,100.2,{x:0,y:0,z:0},velocity);
 c.update(250.9,1,4,0);
 expect(c.sectionsCount).toBe(0);
 c.update(251,1,5,0);
 expect(c.sectionsCount).toBe(1);
 c.newInput(1,251,{x:10,y:0,z:0},velocity);
 const positions:number[]=[];
 c.update(284,1,6,0,()=>positions.push(c.points[1].x));
 expect(positions).toEqual([11,11]);
 for(let i=1;i<=30;i++)c.update(284+i*33,1,6+i,0);
 expect(c.sections().map(s=>s.point.x)).toEqual([41]);
 c.update(1307,1,37,0);expect(c.id).toBe(0);
});
test('PushPeds requires strict interior on all axes and takes the first point below squared distance five',()=>{
 const section=(x:number,y:number,z:number)=>({point:{x,y,z},speed:{x:0,y:1,z:0}});
 const first=section(0,0,0),last=section(4,4,4),nearer=section(1,1,1);
 const contact=waterCannonContact([first,nearer,last]);
 expect(contact(nearer.point)).toBe(first);
 for(const point of [{x:0,y:1,z:1},{x:1,y:0,z:1},{x:1,y:1,z:0},{x:4,y:3,z:3}])expect(contact(point)).toBeUndefined();
 expect(waterCannonContact([first])(first.point)).toBeUndefined();
 const separated=waterCannonContact([first,section(-4,-4,-4),last]);
 expect(separated({x:1,y:2,z:0})).toBeUndefined();
 expect(separated({x:1,y:1.99,z:0})).toBe(first);
});
test('PushPeds adds a same-direction correction to the current ped speed before the capped response',()=>{
 const r=waterCannonPedSpeed({x:0,y:0},{x:0,y:.5,z:0});
 expect(r.direct.y).toBeCloseTo(.005,9);
 expect(r.x).toBeCloseTo(0,9);expect(r.y).toBeCloseTo(.1525,9);
 const g=waterCannonPedSpeed({x:.1,y:0},{x:-.1,y:0,z:0});
 expect(g.direct.x).toBeCloseTo(.089,9);expect(g.x).toBeCloseTo(.0145,9);
 const fast=waterCannonPedSpeed({x:.2,y:.2},{x:.6,y:.8,z:0});
 expect(fast.direct).toEqual({x:.2,y:.2});expect(Math.hypot(fast.x,fast.y)).toBeCloseTo(.2,9);
});
test('the first push starts a fall with no lie delay, repeated contacts add only the direct force',()=>{
 const view={reactionDuration:()=>1,playReaction:vi.fn()};
 const ped={actor:{player:{position:{x:2,y:0,z:-3},heading:0,speed:0}},health:100,down:0,officer:true,
  impulse:{x:0,z:0},air:undefined as {vz:number}|undefined,view,
  body:{isEnabled:()=>true,setTranslation:vi.fn(),setNextKinematicTranslation:vi.fn()},
  collider:{isEnabled:()=>true,setShape:vi.fn(),setTranslation:vi.fn()}};
 const smoke=vi.fn(),crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people:[ped],hits:0,onWaterCannonSmoke:smoke});
 const sections=[{point:{x:1,y:2,z:0},speed:{x:0,y:.5,z:0}},{point:{x:3,y:4,z:2},speed:{x:.5,y:0,z:0}}];
 crowd.waterCannonPush(sections,1);
 expect(ped.down).toBe(2);
 expect(ped.impulse.z).toBeCloseTo(-.1525*50);
 expect(ped.air?.vz).toBeCloseTo(3*50/70);
 expect(smoke.mock.calls[0][0]).toEqual({x:2,y:3,z:1});
 expect(smoke.mock.calls[0][1].y).toBeCloseTo(.005*.3,9);
 expect(smoke.mock.calls[1][1].z).toBeCloseTo(.5-.3/70,9);
 ped.down=1.4;ped.impulse.z=0;
 crowd.waterCannonPush(sections,1);
 expect(ped.impulse.z).toBeCloseTo(-.005*50);
 expect(ped.air?.vz).toBeCloseTo(4*50/70);
 expect(ped.down).toBe(1.4);
 expect(view.playReaction).toHaveBeenCalledTimes(1);
});
test('render geometry draws three crossed quads per close pair with fading alpha and stops at a blocked pair',()=>{
 const c=new WaterCannon();
 for(let i=0;i<4;i++){c.newInput(1,0,{x:0,y:i,z:2},{x:0,y:0,z:0});c.update(200,0,i,0);}
 const g=c.renderGeometry({cameraForward:{x:1,y:0,z:0},random:()=>.5,lineOfSight:()=>undefined});
 // Four sections, three consecutive pairs: 18 vertices each.
 expect(g.positions.length).toBe(3*18*3);expect(g.colors.length).toBe(3*18*4);
 // The write slot (4) is empty. First live pair (3,2) has index 1.
 expect(g.colors.slice(0,4)).toEqual([200,200,255,62]);expect(g.colors[18*4+3]).toBe(60);
 expect(g.splash).toBeUndefined();
 const blocked=c.renderGeometry({cameraForward:{x:1,y:0,z:0},random:()=>.5,lineOfSight:(a,b)=>b.y<=1?{point:b,normal:{x:0,y:0,z:1}}:undefined});
 expect(blocked.positions.length).toBe(2*18*3);expect(blocked.splash?.point.y).toBe(1);
 expect(c.sections()).toHaveLength(4);
});
test('a wrapped stream tests every pair from newer to older once, drawing through the first contact',()=>{
 const c=new WaterCannon(),speed={x:0,y:0,z:0};
 for(let i=0;i<35;i++){
  c.newInput(7,0,{x:0,y:i,z:2},speed);
  if(i!==34)c.update(200,0,i,0);
 }
 const pairs:number[][]=[];
 const input={cameraForward:{x:1,y:0,z:0},random:()=>.5};
 const full=c.renderGeometry({...input,lineOfSight:(a,b)=>{pairs.push([a.y,b.y]);return undefined;}});
 expect(pairs).toEqual(Array.from({length:31},(_,i)=>[34-i,33-i]));
 expect(full.positions).toHaveLength(31*18*3);
 const blocked=c.renderGeometry({...input,lineOfSight:(a,b)=>({point:b,normal:speed})});
 expect(blocked.splash?.point.y).toBe(33);
 expect(blocked.positions).toHaveLength(18*3);
});

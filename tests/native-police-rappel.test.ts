import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import type {Vec3} from '../src/core/math';
import {ScmObjects} from '../src/engine/ScmObjects';
import {NativeRopes} from '../src/render/NativeRopes';
import {PoliceRappel,PoliceRappelLine,type PoliceRappelDrop} from '../src/simulation/nativePoliceRappel';
import {ScmRopes} from '../src/simulation/ScmRopes';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

beforeAll(async()=>{await RAPIER.init();});
function aircraft(){
 const at={x:10,y:31,z:-16},speed={x:0,y:0,z:0};
 const waterLevel=vi.fn((_x:number,_y:number,_z:number):number|undefined=>undefined);
 const heli={health:1000,occupied:false,disposed:false,inWater:false,heliPilot:{mission:40},
  body:{translation:()=>at,linvel:()=>speed,isValid:()=>true},
  worldPoint:({x,y,z}:Vec3)=>({x:at.x+x,y:at.y+z,z:at.z-y}),waterLevel};
 return {heli,at,speed,waterLevel};
}
const player={x:10,y:1,z:-16},zero=()=>0;

test('only a dry, unoccupied pursuit helicopter passing the draw, speed and site checks can send an officer',()=>{
 const {heli,at,speed,waterLevel}=aircraft(),state=new PoliceRappel();
 const deploy=vi.fn(()=>true),roll=vi.fn(()=>0);
 const attempt=(ground:number|undefined=0)=>state.tryDeploy(heli,player,()=>ground,deploy,roll);
 for(const mission of [41,42,58]){heli.heliPilot.mission=mission;expect(attempt()).toBe(false);}
 heli.heliPilot.mission=40;heli.inWater=true;expect(attempt()).toBe(false);
 heli.inWater=false;heli.occupied=true;expect(attempt()).toBe(false);
 heli.occupied=false;heli.health=0;expect(attempt()).toBe(false);heli.health=1000;
 expect(roll).not.toHaveBeenCalled();
 roll.mockReturnValueOnce(1/128);expect(attempt()).toBe(false);
 at.x+=40.01;expect(attempt()).toBe(false);
 at.x=50; // exactly 50 away in 3D, and exactly 5 units per second
 speed.x=3;speed.y=4.01;expect(attempt()).toBe(false);speed.y=4;
 expect(attempt(3.5)).toBe(false);expect(attempt(-1.5)).toBe(false);
 expect(state.tryDeploy(heli,player,()=>undefined,deploy,zero)).toBe(false);
 waterLevel.mockReturnValue(0);expect(attempt()).toBe(false);
 expect(waterLevel).toHaveBeenCalledWith(51.2,17,30.5);
 expect(deploy).not.toHaveBeenCalled();
 waterLevel.mockReturnValue(-.1);roll.mockReturnValueOnce(.999/128);
 expect(attempt()).toBe(true);
 expect(state.remaining(heli)).toBe(3);
});

test('each airframe has four independent seats in reverse slot order, with no cooldown or minimum height',()=>{
 const {heli,at}=aircraft(),state=new PoliceRappel(),drops:PoliceRappelDrop[]=[];
 at.y=5;
 const send=()=>state.tryDeploy(heli,player,zero,d=>{drops.push(d);return true;},zero);
 for(let i=0;i<4;i++)expect(send()).toBe(true);
 expect(send()).toBe(false);
 expect(drops.map(d=>[d.slot,d.top.x,d.top.y,d.top.z])).toEqual([
  [3,11.2,4.5,-17],[2,8.8,4.5,-17],[1,11.2,4.5,-15],[0,8.8,4.5,-15],
 ]);
 expect(state.remaining(heli)).toBe(0);
 expect(state.remaining(aircraft().heli)).toBe(4);
});

test('pending, failed or rejected officer creation leaves the same seat available',async()=>{
 const {heli}=aircraft(),state=new PoliceRappel();
 let release!:(ok:boolean)=>void;
 const pending=state.tryDeploy(heli,player,zero,()=>new Promise<boolean>(resolve=>{release=resolve;}),zero);
 expect(state.tryDeploy(heli,player,zero,()=>true,zero)).toBe(false);
 release(false);expect(await pending).toBe(false);
 await expect(state.tryDeploy(heli,player,zero,async()=>{throw Error('asset');},zero)).rejects.toThrow('asset');
 expect(state.remaining(heli)).toBe(4);
 expect(await state.tryDeploy(heli,player,zero,async()=>true,zero)).toBe(true);
 expect(state.remaining(heli)).toBe(3);
});

test('a pilot hit empties just the struck helicopter, including a seat still loading',async()=>{
 const {heli}=aircraft(),other=aircraft().heli,state=new PoliceRappel();
 const pending=state.tryDeploy(heli,player,zero,async()=>true,zero);
 state.empty(heli);
 expect(state.remaining(heli)).toBe(0);
 expect(await pending).toBe(false);
 expect(state.remaining(heli)).toBe(0);
 expect(state.tryDeploy(heli,player,zero,()=>true,zero)).toBe(false);
 expect(state.tryDeploy(other,player,zero,()=>true,zero)).toBe(true);
 state.empty(other);
 expect(state.remaining(other)).toBe(0);
});

const step=(ropes:ScmRopes,frame:number)=>ropes.step(1/30,frame*1000/30,{playerControlsCrane:0,raise:0,lower:0,release:0});
test('rope follows the moving helicopter for 170 frames before being kicked out of the door',()=>{
 const {heli,at}=aircraft(),ropes=new ScmRopes(new ScmObjects(),{});
 const line=PoliceRappelLine.create(ropes,{heli,slot:3,top:at,ground:0})!;
 for(let i=1;i<=169;i++){line.update(false,1/60);line.update(true,1/60);step(ropes,i);}
 expect(line.rope!.speeds[0]).toEqual({x:0,y:0,z:0});
 at.x+=3;line.update(true,1/30);step(ropes,170);
 expect(line.point(0)).toEqual({x:14.2,y:30.5,z:-17});
 expect(line.rope!.speeds[0].x).toBeCloseTo(.06);
 expect(line.rope!.speeds[0].y).toBeCloseTo(.05);
 expect(line.rope!.speeds[0].z).toBe(0);
 at.x+=10;line.update(true,1/30);step(ropes,171);
 expect(line.point(0).x).toBeCloseTo(14.3);
 expect(line.point(0).y).toBeLessThan(30.5);
});

// Keep the officer spawn, abseil task and shared mission rope pool. Stub the assets and rendered ped.
function fixture(cameraPosition?:()=>Vec3){
 const sim=new Simulation(),scene=new Scene(),renderer=new NativeRopes(scene),ropes=new ScmRopes(new ScmObjects(),{cameraPosition});
 const {heli,at}=aircraft(),state=new PoliceRappel();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(80,.5,80).setTranslation(0,-.5,0));
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
 const collider=sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body);sim.world.step();
 const view={reactionName:'',hasReaction:()=>true,playReaction(name:string){this.reactionName=name;},clearReaction(){this.reactionName='';}};
 const ped={id:0,actor:{player:{heading:0,position:{...at}}},view,body,collider,order:undefined as any};
 const createPed=vi.fn(({position}:{position:Vec3})=>{ped.actor.player.position=position;return ped;});
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim,scene,frameDue:true,rappelLines:new Set(),people:[],createPed,nearestNode:()=>undefined,
  catalog:{character:async()=>({}),armedWith:async()=>({}),characterStats:async()=>({}),characterSpeeds:async()=>({})},
 });
 onTestFinished(()=>{crowd.dispose();renderer.dispose();sim.dispose();});
 const deploy=()=>state.tryDeploy(heli,player,zero,d=>crowd.spawnRappelOfficer(d,ropes),zero);
 let frame=0;
 function tick(){
  crowd.stepSwatRopes(1/30);
  if(ped.order)crowd.stepAbseil(ped,1/30);
  sim.world.step();step(ropes,++frame);
  renderer.update(ropes.visible({x:10,y:16,z:1},120));
 }
 return {heli,ropes,ped,scene,createPed,crowd,state,deploy,tick};
}

test('a SWAT officer rides the rendered rope, releases near the ground and leaves a free slot',async()=>{
 const {deploy,ped,ropes,scene,createPed,tick}=fixture();
 expect(await deploy()).toBe(true);
 expect(createPed).toHaveBeenCalledWith(expect.objectContaining({modelRef:'swat',officer:true,gunAccuracy:68}));
 tick();
 expect(ped.view.reactionName).toBe('abseil');
 expect(ped.collider.isEnabled()).toBe(false);
 expect(scene.children).toHaveLength(1);
 expect(ropes.ropes[0]?.type).toBe(8);
 for(let i=1;i<150;i++)tick();
 expect(ped.order.kind).toBe('abseil');
 expect(ped.order.share).toBeCloseTo(.75);
 expect(ped.actor.player.position.y).toBeGreaterThan(10);
 expect(ped.actor.player.position.y).toBeLessThan(20);
 for(let i=150;i<400;i++)tick();
 expect(ped.order).toBeUndefined();
 expect(ped.view.reactionName).toBe('');
 expect(ped.actor.player.position.y).toBeLessThan(2);
 expect(ped.collider.isEnabled()).toBe(true);
 expect(ropes.ropes[0]?.type).toBe(0);
 expect(scene.children[0].visible).toBe(false);
});

test('a helicopter entering the crash mission immediately releases its officer',async()=>{
 const {deploy,ped,heli,ropes,tick,crowd}=fixture();
 const speak=crowd.onRappelSpeech=vi.fn();
 await deploy();tick();
 expect(speak).toHaveBeenCalledWith(ped);
 crowd.frameDue=false;tick();
 crowd.frameDue=true;tick();
 expect(speak).toHaveBeenCalledTimes(2);
 Object.assign(ped,{air:{vz:-1.5},impulse:{x:1,z:2}});
 heli.heliPilot.mission=58;tick();
 expect(ped.collider.isEnabled()).toBe(true);
 expect(ped).toMatchObject({air:undefined,impulse:{x:0,z:0},actor:{player:{speed:0}}});
 expect(speak).toHaveBeenCalledTimes(2);
 expect(ped.order).toBeUndefined();
 expect(ped.view.reactionName).toBe('');
 for(let i=0;i<240;i++)tick();
 expect(ropes.ropes[0]?.type).toBe(0);
});

test('a scripted death in midair restores the officer’s collision before switching to the fallen shape',async()=>{
 const {crowd,ped,deploy,tick}=fixture();
 await deploy();tick();
 expect(ped.collider.isEnabled()).toBe(false);
 crowd.people.push(ped);
 crowd.restoreDeadScriptPed(ped);
 crowd.people.pop();
 expect(ped.collider.isEnabled()).toBe(true);
 expect(ped).toMatchObject({health:0,order:undefined,air:{vz:0}});
 expect(ped.view.reactionName).toBe('ko_shot_front');
});

test('a culled line releases its slot even when the camera stays beyond the rope update range',async()=>{
 const {deploy,ropes,tick,crowd}=fixture(()=>({x:500,y:500,z:0}));
 await deploy();
 for(let i=0;i<180;i++)tick();
 expect(ropes.ropes[0]?.type).toBe(8);
 for(let i=0;i<210;i++)tick();
 expect(ropes.ropes[0]?.type).toBe(0);
 expect(crowd.rappelLines.size).toBe(0);
});

test('removing the aircraft releases the officer and frees its rope without accessing a stale body',async()=>{
 const {deploy,heli,ropes,ped,tick}=fixture();
 await deploy();tick();
 heli.disposed=true;
 heli.body.isValid=()=>{throw Error('removed body');};
 tick();
 expect(ped.order).toBeUndefined();
 expect(ropes.ropes[0]?.type).toBe(0);
});

test('a stale rider cannot pin or remove a new SWAT rope reusing its slot',async()=>{
 const {deploy,heli,ped,ropes,tick,crowd}=fixture();
 await deploy();tick();
 const old=ped.order.line;
 old.remove();
 const replacement=PoliceRappelLine.create(ropes,{heli,slot:1,top:player,ground:0})!;
 expect(ropes.ropes[0]).toBe(replacement.rope);
 old.remove();tick();
 expect(ped.order).toBeUndefined();
 expect(crowd.rappelLines.size).toBe(0);
 expect(replacement.ownsRope).toBe(true);
 expect(replacement.point(0)).toEqual(player);
});

test('a full shared pool still consumes the seat and releases the officer from the top on his first update',async()=>{
 const {heli,ropes,ped,deploy,state,createPed,crowd,tick}=fixture();
 const speak=crowd.onRappelSpeech=vi.fn();
 for(let i=0;i<8;i++)PoliceRappelLine.create(ropes,{heli:aircraft().heli,top:player,slot:0,ground:0});
 expect(await deploy()).toBe(true);
 expect(createPed).toHaveBeenCalledTimes(1);
 expect(state.remaining(heli)).toBe(3);
 expect(ped.order.line.pending).toBe(true);
 expect(ped.collider.isEnabled()).toBe(false);
 tick();
 expect(ped.order).toBeUndefined();
 expect(ped.actor.player.position).toEqual({x:11.2,y:29.5,z:-17});
 expect(ped.collider.isEnabled()).toBe(true);
 expect(speak).not.toHaveBeenCalled();
 expect(crowd.rappelLines.size).toBe(1);
});

test.each(['cleared','crashed'])('a helicopter %s during officer loading leaves no actor or rope',async reason=>{
 const {heli,ropes,deploy,state,createPed,crowd}=fixture();
 const pending=deploy();
 if(reason==='cleared')state.empty(heli);else heli.heliPilot.mission=58;
 expect(await pending).toBe(false);
 expect(createPed).not.toHaveBeenCalled();
 expect(crowd.rappelLines.size).toBe(0);
 expect(ropes.ropes[0]?.type).toBe(0);
 expect(state.remaining(heli)).toBe(reason==='cleared'?0:4);
});

test('a failed asset load creates no officer and leaks no rope',async()=>{
 const {heli,ropes,deploy,state,createPed,crowd}=fixture();
 crowd.catalog.character=async()=>{throw Error('missing SWAT');};
 await expect(deploy()).rejects.toThrow('missing SWAT');
 expect(ropes.ropes[0]?.type).toBe(0);
 expect(createPed).not.toHaveBeenCalled();
 expect(state.remaining(heli)).toBe(4);
});

import {expect,onTestFinished,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {EVENT} from '../src/ped/nativeDecisionMaker';
import {WALK_ROUND_ATTEMPTS,WalkRoundBuildingRoute,buildingCollisionFacing,type V3} from '../src/ped/nativeWalkRoundBuilding';

/** Walls as segments in the plane: the first hit along a line, or nothing. */
function walls(...segments:[number,number,number,number][]){
 return (a:V3,b:V3):V3|undefined=>{
  let best:number|undefined;
  for(const [x1,y1,x2,y2] of segments){
   const dx=b.x-a.x,dy=b.y-a.y,ex=x2-x1,ey=y2-y1,den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;
   const t=((x1-a.x)*ey-(y1-a.y)*ex)/den,u=((x1-a.x)*dy-(y1-a.y)*dx)/den;
   if(t>=0&&t<=1&&u>=0&&u<=1&&(best===undefined||t<best))best=t;
  }
  return best===undefined?undefined:{x:a.x+(b.x-a.x)*best,y:a.y+(b.y-a.y)*best,z:a.z+(b.z-a.z)*best};
 };
}
const middle=()=>.5;

test('a walker within half a metre of a corner waits for body clearance before cutting across it',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(.1,1.5,3.5).setTranslation(0,1.5,3.5));
 const other=world.createCollider(RAPIER.ColliderDesc.cuboid(.1,1.5,1).setTranslation(-1,1.5,0));
 world.step();
 const crowd=Object.create(WorldPedestrians.prototype);
 crowd.sim={world};
 const position={x:.45,y:0,z:-.24},corner={x:.45,y:.6,z:.5},goal={x:-2,y:.24,z:1};
 const task=()=>({collider:wall.handle,point:goal,route:{route:[corner]},at:0,
  phase:'follow',moveState:4,still:{x:position.x,z:position.z,seconds:0}});
 const p={health:100,actor:{player:{position}},order:{kind:'goToPoint',x:-2,z:-.24,moveState:4},
  walkSpeed:1.5,walkRound:task()};
 const step=()=>crowd.stepWalkRound(p,1/60);
 // The centre line clears the end of the wall at z=0 but the capsule clips it.
 expect(step()).toEqual({dx:0,dz:-.36,speed:1.5});
 expect(p.walkRound.at).toBe(0);
 position.z=-.44;
 expect(step()).toBeUndefined();
 expect(p.walkRound).toBeUndefined();
 // An unrelated collider along the next leg must not hold this corner.
 expect(other.isEnabled()).toBe(true);
 p.walkRound=task();position.z=-.59;goal.y=-2;
 expect(step()).toBeUndefined();
});

test('a clear first step along the wall lets the next probe reach its end',()=>{
 const hit=walls([-10,0,2,0]),route=new WalkRoundBuildingRoute({x:0,y:0,z:1},{x:0,y:1,z:0},false);
 const probe=()=>route.compute({x:0,y:.5,z:1},{x:3,y:-3,z:.5},hit,middle);
 probe();
 expect(route.routeHasPoints).toBe(false);expect(route.attempts).toBe(1);
 probe();
 expect(route.routeHasPoints).toBe(true);
 expect(route.route).toEqual([{x:2,y:.35,z:.5}]);
});

test('head on, the other side is tried when the target side is walled off',()=>{
 const hit=walls([-2,0,6,0]),route=new WalkRoundBuildingRoute({x:0,y:0,z:1},{x:0,y:1,z:0},true);
 // Three west is past the end, and two back toward the wall from there sees the target.
 for(let i=0;i<3;i++)route.compute({x:0,y:.5,z:1},{x:3,y:-1.6,z:.5},hit,middle);
 expect(route.routeHasPoints).toBe(true);
 expect(route.route).toHaveLength(2);
 expect(route.route[0].x).toBeCloseTo(-3,5);expect(route.route[0].y).toBeCloseTo(.35,5);
 expect(route.route[1].x).toBeCloseTo(-3,5);expect(route.route[1].y).toBeCloseTo(-1.65,5);
});

test('only blocked approaches on every available side force an early fallback',()=>{
 const hit=walls([-2,0,6,0],[.5,0,.5,2]);
 const side=new WalkRoundBuildingRoute({x:0,y:0,z:1},{x:0,y:1,z:0},false);
 side.compute({x:0,y:.5,z:1},{x:3,y:-3,z:.5},hit,middle);
 expect(side.routeHasPoints).toBe(false);expect(side.attempts).toBe(WALK_ROUND_ATTEMPTS);
 side.compute({x:0,y:.5,z:1},{x:3,y:-3,z:.5},hit,middle);
 expect(side.routeHasPoints).toBe(true);expect(side.route).toEqual(side.crap);
 expect(side.route[0].x).toBeCloseTo(0,5);expect(side.route[0].y).toBeCloseTo(2,5);
 const head=new WalkRoundBuildingRoute({x:0,y:0,z:1},{x:0,y:1,z:0},true);
 head.compute({x:0,y:.5,z:1},{x:3,y:-3,z:.5},hit,middle);
 expect(head.attempts).toBe(1);
});

test('a centered destination uses the walker’s right and the twentieth probe is the fallback',()=>{
 const route=new WalkRoundBuildingRoute({x:0,y:0,z:1},{x:0,y:1,z:0},true);
 const hit=walls([-50,0,50,0]);
 const right=route.moveDir({x:0,y:.5,z:1},{x:0,y:-3,z:.5},Math.PI/6);
 expect(right.x).toBeCloseTo(-Math.sqrt(.75));expect(right.y).toBeCloseTo(-.5);
 const probe=()=>route.compute({x:0,y:.5,z:1},{x:0,y:-3,z:.5},hit,middle);
 for(let i=1;i<WALK_ROUND_ATTEMPTS;i++)probe();
 expect(route.routeHasPoints).toBe(false);expect(route.attempts).toBe(19);
 probe();expect(route.routeHasPoints).toBe(true);expect(route.route).toEqual(route.crap);
});

test('the crap route stops 0.35 short of a wall behind the ped, and gives nothing closer than that',()=>{
 const behind=walls([-5,1.5,5,1.5]),route=new WalkRoundBuildingRoute({x:0,y:0,z:0},{x:0,y:1,z:0},false);
 route.computeCrapRoute({x:0,y:.5,z:1},behind,middle);
 expect(route.crap[0].y).toBeCloseTo(1.15,5);
 const tight=new WalkRoundBuildingRoute({x:0,y:0,z:0},{x:0,y:1,z:0},false);
 tight.computeCrapRoute({x:0,y:.5,z:1},walls([-5,.7,5,.7]),middle);
 expect(tight.crap).toEqual([]);expect(tight.crapHasPoints).toBe(false);
});

test('CEventBuildingCollision affects a ped walking into the wall, head on beyond cos 30°',()=>{
 expect(buildingCollisionFacing({x:0,y:1},{x:0,y:-1})).toEqual({affects:true,headOn:true});
 expect(buildingCollisionFacing({x:0,y:1},{x:Math.sin(.8),y:-Math.cos(.8)})).toEqual({affects:true,headOn:false});
 expect(buildingCollisionFacing({x:0,y:1},{x:1,y:0}).affects).toBe(false);
 const glancing=(dot:number)=>buildingCollisionFacing({x:0,y:1},{x:Math.sqrt(1-dot*dot),y:dot}).affects;
 expect(glancing(-.422)).toBe(true);
 expect(glancing(-.421)).toBe(false);
 const headOn=(dot:number)=>buildingCollisionFacing({x:0,y:1},{x:Math.sqrt(1-dot*dot),y:dot}).headOn;
 expect(headOn(-.866)).toBe(false);
 expect(headOn(-.867)).toBe(true);
});

test('a mission walker reports a glancing wall collision even without a route, between car and ped priorities',()=>{
 const crowd=Object.create(WorldPedestrians.prototype);
 crowd.isScriptObjectCollider=(handle:number)=>handle===2;
 const p={actor:{player:{heading:Math.acos(.45)}},highestEvent:undefined};
 const touch=(handle:number,y=0,z=-1)=>crowd.recordBuildingContact(p,{
  collider:{handle,parent:()=>({isFixed:()=>handle!==3})},normal1:{x:0,y,z}});
 touch(2);touch(3);touch(1,.8);touch(1,0,1);
 expect(p.highestEvent).toBeUndefined();
 crowd.noteEvent(p,EVENT.vehicleCollision);touch(1);
 expect(p.highestEvent).toEqual({type:6,priority:59});
 crowd.noteEvent(p,EVENT.pedCollision);touch(1);
 expect(p.highestEvent).toEqual({type:2,priority:60});
});

test('a downward-facing slope can trigger a detour, then a scrape on the same building needs a stronger angle',()=>{
 const crowd=Object.create(WorldPedestrians.prototype);
 const hit={normal:{x:0,y:.8,z:-.6},collider:{handle:4,parent:()=>null},timeOfImpact:.3};
 crowd.sim={world:{castRayAndGetNormal:()=>hit}};
 const p={actor:{player:{heading:0}},order:{kind:'goToPoint',x:0,z:8,y:1,moveState:4},
  body:{translation:()=>({x:0,y:1,z:0})},view:{hasReaction:()=>false},walkRound:undefined,highestEvent:undefined};
 const step=()=>crowd.buildingCollision(p,{x:0,z:1});
 step();expect(p.walkRound).toBeUndefined();
 hit.normal.y=-.8;step();expect(p.walkRound).toBeDefined();
 const touch=(handle:number)=>crowd.recordBuildingContact(p,{collider:{...hit.collider,handle},normal1:hit.normal});
 p.actor.player.heading=Math.acos(.45);
 touch(4);expect(p.highestEvent).toBeUndefined();
 touch(5);expect(p.highestEvent).toEqual({type:6,priority:59});
 p.highestEvent=undefined;p.actor.player.heading=Math.acos(.5);
 touch(4);expect(p.highestEvent).toEqual({type:6,priority:59});
});

test('a replacement walk or immediate clear drops the old building detour and only its own reaction',()=>{
 const crowd=Object.create(WorldPedestrians.prototype);
 const go=(x:number)=>({kind:'goToPoint',x,y:0,z:1,moveState:4,radius:.5,moveStateRadius:.5,seconds:10});
 for(const clear of [true,false]){
  const view={reactionName:clear?'hit_wall':'handscower',clearReaction(){this.reactionName='';}};
  const p={health:100,mission:true,view,walkRound:{clip:'hit_wall'},order:{kind:'goToPoint',x:-4}};
  if(clear)crowd.clearTasks(p,'immediate');else crowd.giveOrder(p,go(4));
  expect(p.walkRound).toBeUndefined();
  expect(view.reactionName).toBe(clear?'':'handscower');
  if(!clear)expect(p.order).toMatchObject({kind:'goToPoint',x:4});
 }
});

test('a detour follows a character up to four metres from its start, then pauses and releases the route',()=>{
 const crowd=Object.create(WorldPedestrians.prototype);
 const position={x:8,y:0,z:0},target={health:100,actor:{player:{position}}};
 crowd.people=[target];
 const route={route:[{x:2,y:1,z:0}]};
 const p={health:100,runSpeed:4,actor:{player:{position:{x:0,y:0,z:0}}},order:{kind:'gotoPed',target},
  walkRound:{target,point:crowd.nativeOrigin(target),route,phase:'follow',moveState:6,at:0,still:{x:0,z:0,seconds:0}}};
 const step=(dt=1/60)=>crowd.stepWalkRound(p,dt);
 position.x+=4;
 expect(step()).toEqual({dx:2,dz:-1,speed:4});
 position.x+=.01;
 expect(step()).toEqual({dx:0,dz:0,speed:0});
 expect(p.walkRound.phase).toBe('abort');
 expect(step(.95)).toEqual({dx:0,dz:0,speed:0});
 expect(step(.05)).toBeUndefined();
 expect(p.walkRound).toBeUndefined();
});

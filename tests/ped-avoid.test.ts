import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

const collidable=()=>({isEnabled:()=>true});
const ped=(x:number,z:number,heading=0)=>({actor:{player:{position:{x,y:0,z},heading,speed:1.5}},health:100,blocked:0,body:collidable(),collider:collidable()} as any);
const avoid=(self:any,people:any[],dir:{x:number;z:number},target:{x:number;z:number},scanned=people,decide=():number|undefined=>undefined)=>
 Object.assign(Object.create(WorldPedestrians.prototype),{people,decide,relationshipTo:()=>3})
  .avoidOtherPeds(Object.assign(self,{pedScanner:{entities:scanned}}),1/60,dir,target);

test('a wanderer steers round a ped ahead on its line and ignores one off to the side (CTaskComplexAvoidOtherPedWhileWandering)',()=>{
 const walker=ped(0,0),ahead=ped(0,2),aside=ped(3,2);
 // Walking along +z toward a target 10 ahead: the ped 2 ahead is in the way, one 3 to the side is not.
 const step=avoid(walker,[walker,ahead,aside],{x:0,z:1},{x:0,z:10});
 expect(step).toBeDefined();expect(Math.abs(step.x)).toBeGreaterThan(1);
 expect(walker.avoid.ped).toBe(ahead);
 expect(walker.highestEvent).toEqual({type:13,priority:28});
 // The detour clears the 1.05 sphere by another 1.05 across the line.
 expect(Math.abs(walker.avoid.detour.x)).toBeCloseTo(2.1,5);
 const free=ped(0,0);expect(avoid(free,[free,aside],{x:0,z:1},{x:0,z:10})).toBeUndefined();
});

test('a wandering pedestrian reports only collidable pedestrians intersecting the current path in the scanner',()=>{
 const walker=ped(0,0),ahead=ped(0,2),aside=ped(.71,2),above=ped(0,1);
 above.actor.player.position.y=1;
 const step=(scanned=[ahead,aside,above])=>avoid(walker,[walker,ahead,aside,above],{x:0,z:1},{x:0,z:10},scanned);
 expect(step([aside,above])).toBeUndefined();
 ahead.collider.isEnabled=()=>false;
 expect(step()).toBeUndefined();
 ahead.collider=collidable();walker.collider.isEnabled=()=>false;
 expect(step()).toBeUndefined();
 expect(walker.highestEvent).toBeUndefined();
 walker.collider=collidable();
 expect(step()).toBeDefined();
 expect(walker.highestEvent).toEqual({type:13,priority:28});
});

test('a wanderer checks the grade of the node route and uses the player relationship for CJ',()=>{
 const walker=ped(0,0),crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player:{position:{x:0,y:1,z:1},health:100},playerUsesCollision:true,
   playerCollider:{...collidable(),collisionGroups:()=>1},playerBody:collidable()},
  relationshipTo:vi.fn(()=>2),decide:()=>917,
 });
 walker.target={position:[0,-10,0],width:0};walker.seed=1;
 walker.pedScanner={entities:['player']};
 const step=()=>crowd.avoidOtherPeds(walker,1/60,{x:0,z:1},crowd.wanderPoint(walker));
 expect(step()).toBeUndefined();
 walker.target.position[2]=10;
 expect(step()).toBeDefined();
 expect(walker.avoid.ped).toBe('player');
 expect(crowd.relationshipTo).toHaveBeenCalledWith(walker,undefined);
});

test('a cluster in the way grows the avoid sphere, and the detour lasts one 200 ms timer',()=>{
 const walker=ped(0,0),a=ped(-.4,2),b=ped(.8,2.2);
 avoid(walker,[walker,a,b],{x:0,z:1},{x:0,z:10});
 // ComputeSphere: centred on the two, as wide as the farther of them from that centre (0.61), not the 1.05 of one.
 expect(Math.abs(walker.avoid.detour.x-.2)).toBeCloseTo(Math.hypot(.6,.1)+1.05,5);
 for(let i=0;i<11;i++)avoid(walker,[walker,a,b],{x:0,z:1},{x:0,z:10});
 expect(walker.avoid).toBeDefined();
 for(let i=0;i<2;i++)avoid(walker,[walker,a,b],{x:0,z:1},{x:0,z:10});
 expect(walker.avoid).toBeUndefined();
});

test('uncached, grouped, and vertically separated pedestrians do not enlarge a sidewalk detour',()=>{
 const walker=ped(0,0),blocker=ped(0,2),upper=ped(.6,2.1),friend=ped(-.5,1.7),uncached=ped(.8,2.2);
 walker.party=friend.party={leader:walker,members:[walker,friend]};
 upper.actor.player.position.y=2.2;
 const dir={x:0,z:1},target={x:0,z:10};
 avoid(walker,[walker,friend,upper,uncached,blocker],dir,target,[friend,upper,blocker]);
 const solo=ped(0,0);
 avoid(solo,[solo,blocker],dir,target);
 expect(walker.avoid.ped).toBe(blocker);
 expect(walker.avoid.detour).toEqual(solo.avoid.detour);
 walker.avoid=undefined;
 avoid(walker,[walker,friend,upper,uncached,blocker],dir,target,[friend,upper,blocker,uncached]);
 expect(walker.avoid.detour).not.toEqual(solo.avoid.detour);
});

test('the decision maker may leave the walker to walk on: a tough ped drawing no response does not sidestep (event 13)',()=>{
 const walker=ped(0,0),ahead=ped(0,2);
 const call=(task:number,self=walker)=>avoid(self,[self,ahead],{x:0,z:1},{x:0,z:10},[ahead],()=>task);
 // TASK_NONE (200): no detour, and the draw holds for this ped until another is met.
 expect(call(200)).toBeUndefined();
 expect(walker.highestEvent).toEqual({type:13,priority:28});
 walker.highestEvent=undefined;
 expect(call(917)).toBeUndefined();
 expect(walker.highestEvent).toBeUndefined();
 expect(call(917,ped(0,0))).toBeDefined();
});

test('a stalled detour waits, then recalculates for the same pedestrian without a fresh event',()=>{
 const walker=ped(0,0),ahead=ped(0,2),other=ped(0,1);
 const decide=vi.fn(()=>917);
 const step=(dt:number)=>(WorldPedestrians.prototype as any).avoidOtherPeds.call({noteEvent:WorldPedestrians.prototype.noteEvent,people:[walker,ahead,other],decide,relationshipTo:()=>3},walker,dt,{x:0,z:1},{x:0,z:10});
 walker.avoid={ped:ahead,detour:{x:2.1,z:2.5},time:.19,stand:0};
 walker.stuck={seconds:1.1};
 const random=vi.spyOn(Math,'random').mockReturnValue(.25);
 try{expect(step(.02)).toEqual({x:0,z:0});}finally{random.mockRestore();}
 expect(walker.avoid.stand).toBe(1);
 expect(step(.5)).toEqual({x:0,z:0});
 ahead.actor.player.position.x=1;
 expect(step(.5)).not.toEqual({x:0,z:0});
 expect(walker.avoid).toMatchObject({ped:ahead,time:0,stand:0});
 expect(walker.avoid.detour.x).not.toBe(2.1);
 expect(decide).not.toHaveBeenCalled();
});

test('a detour keeps its target until removal, even if the pedestrian dies during the wait',()=>{
 const walker=ped(0,0),ahead=ped(0,2),dir={x:0,z:1},target={x:0,z:10};
 avoid(walker,[walker,ahead],dir,target);
 walker.avoid.stand=1;
 ahead.health=0;
 expect(avoid(walker,[walker,ahead],dir,target)).toEqual({x:0,z:0});
 expect(avoid(walker,[walker],dir,target)).toBeUndefined();
 expect(walker.avoid).toBeUndefined();
});

test('the scripted go-to scanner tests the finite 3D segment and the front half-space within 2.5 m',()=>{
 const walker=ped(0,0),ahead=ped(.69,2),behind=ped(0,-1),up=ped(0,1),disabled=ped(0,1);
 up.actor.player.position.y=.8;
 disabled.collider.isEnabled=()=>false;
 const scan=(x:number,y:number,z:number)=>(WorldPedestrians.prototype as any).pedBlockingGoTo(walker,{x,y,z});
 walker.pedScanner={entities:[behind,disabled,up,ped(0,2.5),ped(.701,1),undefined]};
 expect(scan(0,1,10)).toBeUndefined();
 expect(scan(0,9,10)).toBe(up);
 walker.pedScanner.entities.push(ahead);
 expect(scan(0,1,1)).toBeUndefined();
 expect(scan(0,1,10)).toBe(ahead);
 walker.actor.player.heading=Math.PI;
 expect(scan(0,1,10)).toBeUndefined();
 expect(scan(0,1,-10)).toBe(behind);
});

test('a walker keeping pace takes precedence over a farther stationary blocker',()=>{
 const walker=ped(0,0),ahead=ped(0,1.5),farther=ped(0,2);
 walker.pedScanner={entities:[farther,ahead]};
 ahead.order={kind:'goToPoint'};
 const scan=()=>(WorldPedestrians.prototype as any).pedBlockingGoTo(walker,{x:0,z:10});
 expect(scan()).toBeUndefined();
 ahead.actor.player.speed=1;
 expect(scan()).toBe(ahead);
 ahead.actor.player.speed=1.5;ahead.actor.player.heading=Math.PI/2;
 expect(scan()).toBe(ahead);
 ahead.actor.player.heading=0;ahead.actor.player.position.z=1;
 expect(scan()).toBe(ahead);
});

test('a wanderer keeping pace can lead, while one stopped at a crossing still blocks the path',()=>{
 const walker=ped(0,0),leader=ped(0,2);
 Object.assign(leader,{target:{position:[0,-8,0]},down:0,retaliate:0,flee:0,scratch:0,stagger:0});
 walker.pedScanner={entities:[leader]};
 const scan=()=>(WorldPedestrians.prototype as any).pedBlockingGoTo(walker,{x:0,z:10});
 expect(scan()).toBeUndefined();
 leader.crossing={phase:'stand'};
 expect(scan()).toBe(leader);
 leader.crossing=undefined;leader.actor.player.speed=.5;
 expect(scan()).toBe(leader);
});

test('the player can block an active script walk, and replacing the waypoint drops the detour',()=>{
 const walker=ped(0,0),target={x:0,z:10};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim:{player:{position:{x:0,y:0,z:2},health:100},playerUsesCollision:true,
   playerCollider:{...collidable(),collisionGroups:()=>1},playerBody:collidable()},
  relationshipTo:vi.fn(()=>2),decide:()=>917,
 });
 walker.pedScanner={entities:['player']};
 const step=(at:{x:number;z:number})=>crowd.avoidOtherPeds(walker,1/60,{x:at.x,z:at.z},at,true);
 expect(step(target)).toBeDefined();
 expect(walker.avoid.ped).toBe('player');
 expect(walker.highestEvent).toEqual({type:13,priority:28});
 expect(crowd.relationshipTo).toHaveBeenCalledWith(walker,undefined);
 expect(step({x:10,z:0})).toBeUndefined();
 expect(walker.avoid).toBeUndefined();
 crowd.sim.playerUsesCollision=false;walker.highestEvent=undefined;
 expect(step(target)).toBeUndefined();
 expect(walker.highestEvent).toBeUndefined();
});

test('resetting a mission walker to -1 restores the normal obstacle responses without filling cleared rows',()=>{
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{scriptDecisionMaker:(slot:number)=>slot===10?new Map():undefined});
 const decide=(slot:number,event:number,mission=true)=>crowd.decide({mission,decisionMaker:slot},event,3,()=>.5);
 for(const [event,task] of [[13,917],[44,510],[46,514],[56,508]]){
  expect(decide(-1,event)).toBe(task);
  expect(decide(10,event)).toBe(200);
  expect(decide(-1,event,false)).toBeUndefined();
 }
});

test('a cleared warning lets a walk into a stationary neutral ped generate a separate collision',()=>{
 const walker=ped(0,0),other=ped(0,.67);
 const target={kind:'goToPoint',x:0,z:10,moveState:4};
 walker.order=target;other.order={kind:'standStill'};walker.walkSpeed=1.5;
 walker.pedScanner={entities:[other]};
 walker.controller=other.controller={offset:()=>.025};
 const contact=vi.fn(()=>({normal1:{x:0,z:.5}}));
 walker.collider.contactCollider=contact;
 const route=vi.fn(()=>true),relation=vi.fn(()=>3);
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  routePastObstacle:route,relationshipTo:relation,decide:()=>200,
 });
 const step=()=>{
  walker.highestEvent=undefined;
  return crowd.avoidOtherPeds(walker,1/60,{x:0,z:1},target,true);
 };
 expect(step()).toEqual({x:0,z:0});
 expect(contact).toHaveBeenCalledWith(other.collider,expect.closeTo(.075));
 expect(route).toHaveBeenCalledOnce();
 expect(walker.highestEvent).toEqual({type:2,priority:60});
 contact.mockReturnValueOnce({normal1:{x:0,z:.49}});
 expect(step()).toBeUndefined();
 expect(walker.highestEvent.type).toBe(13);
 relation.mockReturnValueOnce(1);
 expect(step()).toBeUndefined();
 expect(walker.highestEvent.type).toBe(13);
 other.order={kind:'goToPoint'};
 expect(step()).toBeUndefined();
 expect(walker.highestEvent.type).toBe(13);
 expect(route).toHaveBeenCalledOnce();
});

test('a wanderer whose decision was cached before contact still gets a collision on the arriving step',()=>{
 const walker=ped(0,0),other=ped(0,2),target={x:0,z:8};
 walker.wanderLeg={kind:'wander',moveState:4,target};
 walker.pedScanner={entities:[other]};other.order={kind:'standStill'};
 walker.controller=other.controller={offset:()=>.025};
 walker.collider.contactCollider=()=>({normal1:{x:0,z:1}});
 const route=vi.fn((..._args:unknown[])=>true),decide=vi.fn(()=>200);
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  routePastObstacle:route,relationshipTo:()=>3,decide,
 });
 const step=()=>crowd.avoidOtherPeds(walker,1/60,{x:0,z:1},target);
 expect(step()).toBeUndefined();
 expect(walker.highestEvent.type).toBe(13);
 expect(route).not.toHaveBeenCalled();
 walker.actor.player.position.z=1.33;
 expect(step()).toEqual({x:0,z:0});
 expect(walker.highestEvent).toEqual({type:2,priority:60});
 expect(route.mock.calls[0]?.[1]).toBe(walker.wanderLeg);
 expect(decide).toHaveBeenCalledOnce();
});

test('a wandering walker at contact turns before stepping and drops the detour on a new node',()=>{
 const walker=ped(0,0),node={position:[0,-8,0]};
 const position={x:0,y:0,z:1},rotation={x:0,y:0,z:0,w:1};
 const body={translation:()=>position,rotation:()=>rotation};
 const collider={isEnabled:()=>true,parent:()=>body};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{clock:1,sim:{world:{getCollider:()=>collider}}});
 Object.assign(walker,{target:node,down:0,flee:0,walkRoundObject:{
  order:{kind:'wander',node},collider:1,points:[{x:.3,z:0}],at:0,speed:1.5,turnFirst:true,until:8,position,rotation,
 }});
 const step=()=>crowd.stepWalkRoundObject(walker,1/60);
 expect(step()).toEqual({dx:0,dz:0,speed:0});
 expect(walker.actor.player.heading).toBeGreaterThan(0);
 for(let i=0;i<60;i++)step();
 expect(step()).toEqual({dx:.3,dz:0,speed:1.5});
 walker.target={position:[-8,0,0]};
 expect(step()).toBeUndefined();expect(walker.walkRoundObject).toBeUndefined();
});

test('frontal contact with stationary CJ records event 3 and a walk around his body',()=>{
 const walker=ped(0,0),target={kind:'goToPoint',moveState:4,x:0,z:8};
 walker.order=target;walker.walkSpeed=1.5;walker.pedScanner={entities:['player']};
 walker.controller={offset:()=>.025};
 walker.collider.contactCollider=vi.fn(()=>({normal1:{x:0,z:1}}));
 const player={position:{x:0,y:0,z:.67},heading:Math.PI,speed:0,health:100,grounded:true};
 const sim={player,playerBody:collidable(),playerCollider:{...collidable(),handle:7,collisionGroups:()=>1},
  playerUsesCollision:true,character:{offset:()=>.025},knockdown:0};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  sim,routePastObstacle:vi.fn(()=>true),relationshipTo:()=>3,decide:()=>200,
 });
 const step=()=>{walker.highestEvent=undefined;return crowd.avoidOtherPeds(walker,1/60,{x:0,z:1},target,true);};
 expect(step()).toEqual({x:0,z:0});
 expect(walker.highestEvent).toEqual({type:3,priority:60});
 expect(crowd.routePastObstacle).toHaveBeenCalledWith(walker,target,target,1.5,7,sim.playerBody,expect.anything(),true);
 player.speed=3;expect(step()).toBeUndefined();
 expect(walker.highestEvent.type).toBe(13);
 player.speed=0;sim.playerUsesCollision=false;expect(step()).toBeUndefined();
 expect(walker.highestEvent).toBeUndefined();
 expect(crowd.routePastObstacle).toHaveBeenCalledOnce();
});

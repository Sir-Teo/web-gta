import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.beforeEach(async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
});

test('a fixed shot takes its staged source and up on switch, while GET_CAMERA_FOV reads the live lens during a blend',async({page})=>{
 const shots=await page.evaluate(async()=>{
  const path='/src/engine/scmOpcodes.ts',{scmOpcode}=await import(path);
  const g=(window as any).__game,r=g.missionForProfiling().runtime,cam=g.render().camera;
  const op=(name:string)=>[scmOpcode(name)&255,scmOpcode(name)>>8];
  const float=(v:number)=>[6,...new Uint8Array(new Float32Array([v]).buffer)];
  const run=(...bytes:number[])=>{
   const space=new Uint8Array([...bytes,...op('TERMINATE_THIS_SCRIPT')]);
   const thread=r.start(0,[],{space}).thread;
   thread.run(g.gameTimeMs(),100,0);
   return thread;
  };
  const set=(x:number,upX=0,upY=0)=>[...op('SET_FIXED_CAMERA_POSITION'),...[x,-1680,21,upX,upY,0].flatMap(float)];
  const point=(x:number,mode:number)=>[...op('POINT_CAMERA_AT_POINT'),...[x,-1670,21].flatMap(float),4,mode];
  // A constant zoom on each leg isolates the change in lens at the switch.
  const lens=(fov:number)=>[...op('CAMERA_SET_LERP_FOV'),...float(fov),...float(fov),5,0x88,0x13,4,0]; // 5000 ms
  const sample=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<=until)await new Promise(requestAnimationFrame);
   const read=run(...op('GET_CAMERA_FOV'),3,0,0).locals.getFloat32(0,true);
   const basis=cam.matrixWorld.elements;
   // Recover the larger-axis angle from the actual projection, independently of the SCM query.
   const draw=360/Math.PI*Math.atan(Math.max(1,cam.aspect)/cam.projectionMatrix.elements[5]);
   return {x:Number(cam.position.x),up:[basis[4],basis[5],basis[6]] as number[],read:Number(read),draw};
  };
  run(...op('SWITCH_WIDESCREEN'),4,0,...set(2510),...point(2510,2),...lens(54));
  const first=await sample(200);
  run(...set(2520,.75,.25));
  const staged=await sample(250);
  run(...point(2520,2));
  const tilted=await sample(200);
  run(...set(2510),...point(2510,1),...lens(32));
  const blend=await sample(770),end=await sample(800);
  return {first,staged,tilted,blend,end};
 });
 console.log('Fixed camera state',shots);
 for(const shot of [shots.first,shots.staged,shots.tilted]){
  expect(shot.read).toBe(54);
  expect(shot.draw).toBeCloseTo(54,3);
 }
 for(const shot of [shots.first,shots.staged]){
  expect(shot.x).toBe(2510);
  for(const [axis,value] of [0,1,0].entries())expect(shot.up[axis]).toBeCloseTo(value,4);
 }
 expect(shots.tilted.x).toBe(2520);
 // The native forward component drops out of (.75, 1, -.25) when looking along renderer -Z.
 for(const [axis,value] of [.6,.8,0].entries())expect(shots.tilted.up[axis]).toBeCloseTo(value,4);
 expect(shots.blend.x).toBeGreaterThan(2511);
 expect(shots.blend.x).toBeLessThan(2519);
 expect(shots.blend.read).toBe(32);
 expect(shots.blend.draw).toBeCloseTo(54,3);
 expect(shots.end.x).toBe(2510);
 expect(shots.end.read).toBe(32);
 expect(shots.end.draw).toBeCloseTo(32,3);
});

test('fixed collision precedes vector move and track, and the switch keeps the original aim until the blend ends',async({page})=>{
 const shots=await page.evaluate(async()=>{
  const path='/src/engine/scmOpcodes.ts',{scmOpcode}=await import(path);
  const g=(window as any).__game,r=g.missionForProfiling().runtime,cam=g.render().camera;
  const world=g.sim.world,R=g.RAPIER,script=r.game.camera;
  const wall=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(2518.5,150,1680));
  world.createCollider(R.ColliderDesc.cuboid(.5,6,6),wall);
  const shot=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<=until)await new Promise(requestAnimationFrame);
   const front=cam.getWorldDirection(cam.position.clone());
   return {x:Number(cam.position.x),z:Number(cam.position.z),yaw:Math.atan2(front.z,-front.x),up:Number(cam.matrixWorld.elements[5])};
  };
  // Hold each authored vector steady so the switch is the only source of motion.
  const vector=(kind:'MOVE'|'TRACK',xyz:number[])=>{
   const code=scmOpcode('CAMERA_SET_VECTOR_'+kind);
   const points=[...xyz,...xyz].flatMap(v=>[6,...new Uint8Array(new Float32Array([v]).buffer)]);
   const space=new Uint8Array([code&255,code>>8,...points,5,0x88,0x13,4,0,0x4e,0]);
   r.start(0,[],{space}).thread.run(g.gameTimeMs(),100,0);
  };
  const aim={x:2510,y:-1680,z:150};
  script.allowFixedCameraCollision=true;
  script.setCamPositionForFixedMode({x:2525,y:-1680,z:150},{x:0,y:.75,z:0});
  script.takeControlNoEntity(aim,2,1);
  const fixed=await shot(160);
  vector('TRACK',[2510,-1660,150]);
  const tracked=await shot(160);
  vector('MOVE',[2530,-1680,150]);
  const moved=await shot(160);
  script.initialiseScriptableComponents();
  const reset=await shot(160);
  script.setParametersForScriptInterpolation(0,100,1200);
  script.takeControlNoEntity({...aim,y:-1685},1,1);
  vector('MOVE',[2530,-1680,150]);
  vector('TRACK',[2510,-1660,150]);
  const mid=await shot(600),end=await shot(800);
  return {fixed,tracked,moved,reset,mid,end};
 });
 console.log('Fixed camera vectors',shots);
 const {fixed,tracked,moved,reset,mid,end}=shots;
 // The wall clips the original ray at 15 × 8/17. TRACK then changes
 // the direction and rebuilds the basis from world up, without recasting.
 expect(Math.abs(fixed.x-2510-15*8/17)).toBeLessThan(.02);
 expect(fixed.up).toBeCloseTo(.8,4);
 expect(tracked.x).toBeCloseTo(fixed.x,3);
 expect(tracked.z).toBeCloseTo(1680,3);
 expect(tracked.yaw).toBeCloseTo(Math.atan2(-20,fixed.x-2510),4);
 expect(tracked.up).toBeCloseTo(1,4);
 for(const shot of [moved,end]){
  expect(shot.x).toBeCloseTo(2530,3);
  expect(shot.yaw).toBeCloseTo(-Math.PI/4,4);
  expect(shot.up).toBeCloseTo(1,4);
 }
 expect(reset.x).toBeCloseTo(fixed.x,3);
 expect(reset.yaw).toBeCloseTo(0,4);
 expect(mid.x).toBeGreaterThan(fixed.x+2);
 expect(mid.x).toBeLessThan(2528);
 // The destination's fixed aim moves five metres toward +Z, opposite
 // the live TRACK override. Source and target share the 0/1200 curve.
 const fraction=(mid.x-fixed.x)/(2530-fixed.x);
 expect(mid.yaw).toBeCloseTo(Math.atan2(5*fraction,mid.x-2510),3);
});

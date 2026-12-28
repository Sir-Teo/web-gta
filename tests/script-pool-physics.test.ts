import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Group,Scene} from 'three';
import {createPoolSettling} from './poolSettling';
import {ScmObjects} from '../src/engine/ScmObjects';
import {ScriptObjectViews} from '../src/simulation/ScriptObjectViews';
import {ScmMission} from '../src/simulation/ScmMission';
import {ScmGameState} from '../src/engine/ScmGameState';
import {ScmThread} from '../src/engine/ScmThread';
import {readScmHeader,decodeScmInstructions} from '../src/assets/scm';
import {readObjectData,indexObjectData} from '../src/assets/objectData';
import {SCRIPT_OBJECT_SOLVER_GROUPS} from '../src/simulation/solverGroups';
let world:RAPIER.World;beforeAll(async()=>{await RAPIER.init();});afterEach(()=>{world?.free();world=undefined as any;});
function fixture(){
 world=new RAPIER.World({x:0,y:-9.81,z:0});const objects=new ScmObjects();objects.objectInfo=()=>({mass:10,colDamageEffect:0,colDamageMultiplier:1,smashMultiplier:1,specialCollisionResponse:9});objects.setPoolTableCoords(-1,-.5,.7,1,.5,.7);
 const views=new ScriptObjectViews(new Scene(),'fixture',[],world),hits:{x:number;y:number;z:number}[]=[];views.poolTable=()=>objects.poolTable;views.physicsOf=()=>({turnMass:.003,elasticity:.75,damping:-50*Math.log(.992)});views.onPoolCushion=p=>hits.push(p);
 const create=(x:number,y:number)=>{const object=objects.create('k_poolballcue',{x,y,z:1},{external:false,missionCleanup:false}),body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,1,-y));world.createCollider(RAPIER.ColliderDesc.ball(.037),body);(views as any).views.set(object.handle,{model:object.model,group:new Group(),applied:new Float64Array(8),shown:true,physical:{body},collisionOn:true,materials:[],col:{bounds:{radius:.037}}});return{object,body};};
 const tick=(count=1)=>{for(let i=0;i<count;i++){views.update(objects.all,1/60);views.beforePhysics(objects.all,1/60);world.step();views.afterPhysics();}views.update(objects.all,0);};return{objects,views,hits,create,tick};
}
test('static pool balls retain a staged cue shot, stay on their plane and rebound from cushions',()=>{
 const {objects,create,tick,hits}=fixture(),{object,body}=create(.8,.2);tick();expect(body.isDynamic()).toBe(true);expect(body.isSleeping()).toBe(true);expect(body.gravityScale()).toBe(0);
 objects.setVelocity(object.handle,{x:2,y:0,z:0});body.wakeUp();tick(30);expect(object.velocity.x).toBe(.04);expect(object.position.x).toBeCloseTo(.8);expect(body.isSleeping()).toBe(true);
 objects.setDynamic(object.handle,true);tick(10);expect(object.velocity.x).toBeLessThan(0);expect(object.position.z).toBe(1);expect(object.poolBall!.applyGravity).toBe(false);expect(object.lastWeaponDamage).toBe(54);expect(hits.length).toBe(1);
});
test('a struck resting ball wakes and receives horizontal velocity without falling',()=>{
 const {objects,create,tick}=fixture(),a=create(-.3,.2),b=create(0,.2);tick();objects.setVelocity(a.object.handle,{x:2.5,y:0,z:0});objects.setDynamic(a.object.handle,true);tick(12);
 expect(b.object.position.x).toBeGreaterThan(.02);expect(b.object.velocity.x).toBeGreaterThan(0);expect(b.object.isStatic).toBe(false);expect(b.object.position.z).toBe(1);expect(b.body.isDynamic()).toBe(true);
});
test('the break scatters the rack and the original POOL2 loop stops all sixteen balls',()=>{
 // The layout POOL2 sets, from the cue ball: each ball touches the ones behind it.
 const {objects,create,tick}=fixture(),rack=[[-.028,-.691],[-.065,-.883],[.009,-.755],[.046,-.947],[.083,-.883],[-.176,-.947],[-.102,-.819],[-.028,-.819],[-.065,-.755],[.046,-.819],[-.139,-.883],[-.102,-.947],[-.028,-.947],[.12,-.947],[.009,-.883]];
 const cue=create(.7,.02),balls=rack.map(([x,y])=>create(.7+y,.02+x)),start=balls.map(b=>({...b.object.position}));tick(60);
 expect(balls.every((b,i)=>b.object.isStatic&&b.object.position.x===start[i].x&&b.object.position.y===start[i].y)).toBe(true);
 objects.setVelocity(cue.object.handle,{x:-2.4,y:-.09,z:0});objects.setDynamic(cue.object.handle,true);
 let fastest=0;for(let i=0;i<90;i++){tick();for(const b of balls)fastest=Math.max(fastest,Math.hypot(b.object.velocity.x,b.object.velocity.y)*50);}
 const travel=balls.map((b,i)=>Math.hypot(b.object.position.x-start[i].x,b.object.position.y-start[i].y));
 expect(travel.filter(d=>d>.02).length).toBeGreaterThan(9);expect(balls.every(b=>b.object.position.z<=1)).toBe(true);
 // Nothing is thrown harder than it was struck, and no two balls end up inside each other.
 expect(fastest).toBeLessThan(2.5);const all=[cue,...balls].filter(b=>!b.object.poolBall!.applyGravity);
 for(const a of all)for(const b of all)if(a!==b)expect(Math.hypot(a.object.position.x-b.object.position.x,a.object.position.y-b.object.position.y)).toBeGreaterThan(.07);
 // The 30 Hz script owns the final slowdown and the transition to scoring.
 const settle=createPoolSettling(objects),rackBalls=[cue,...balls],handles=rackBalls.map(b=>b.object.handle);
 let flags:number[]=[];
 for(let frame=90;frame<990;frame+=2){
  flags=settle(handles,frame*1000/60);
  tick(2);
  if(settle.stage()[0]===9)break;
 }
 expect(flags).toEqual(Array(16).fill(1));
 expect(settle.stage()).toEqual([9,0]);
 for(const {object,body} of rackBalls){
  expect(body.isSleeping()).toBe(true);
  expect(objects.speed(object.handle)).toBe(0);
  expect(Math.hypot(...Object.values(object.turnSpeed))).toBe(0);
 }
});
test('a side pocket enables gravity, clamps outward travel and stops at the script catch height',()=>{
 const {objects,create,tick,hits}=fixture(),{object,body}=create(0,.48);tick();objects.setVelocity(object.handle,{x:0,y:5,z:0});objects.setDynamic(object.handle,true);tick();expect(object.poolBall!.applyGravity).toBe(true);expect(object.velocity.y).toBeLessThanOrEqual(.036001);expect(hits.length).toBe(1);
 // Native gravity acts before drag and displacement, independently of the Rapier world's gravity.
 tick();expect(body.linvel().y).toBeCloseTo(-20/60*.992**(50/60),5);
 expect(object.position.z).toBeLessThan(1);tick(49);
 expect(object.position.z).toBeCloseTo(.7,6);expect(object.velocity).toEqual({x:0,y:0,z:0});expect(object.turnSpeed).toEqual({x:0,y:0,z:0});expect(body.isSleeping()).toBe(true);
 // Catching the ball clears its speeds without setting the script's static flag.
 expect(object.isStatic).toBe(false);
 // Native freeze/teleport do not clear bApplyGravity after a pocket.
 objects.freezePosition(object.handle,true);tick();objects.freezePosition(object.handle,false);object.position.z=1;tick();expect(object.poolBall!.applyGravity).toBe(true);
 expect(object.position.z).toBeLessThan(1);
 expect(body.linvel().y).toBeCloseTo(-20/60*.992**(50/60),5);
});
test('rolling balls ignore ordinary physical objects and pocketed balls regain those contacts',()=>{
 const {objects,create,tick}=fixture(),{object}=create(.3,.2),table=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(.5,1,-.2));world.createCollider(RAPIER.ColliderDesc.cuboid(.05,.2,.3).setSolverGroups(SCRIPT_OBJECT_SOLVER_GROUPS),table);
 tick();objects.setVelocity(object.handle,{x:2,y:0,z:0});objects.setDynamic(object.handle,true);tick(12);expect(object.position.x).toBeGreaterThan(.6);expect(object.velocity.x).toBeGreaterThan(0);
 objects.setDynamic(object.handle,false);object.position={x:.5,y:.2,z:1.5};object.poolBall!.applyGravity=true;objects.setVelocity(object.handle,{x:0,y:0,z:0});tick();objects.setDynamic(object.handle,true);tick(90);expect(object.position.z).toBeGreaterThan(1.23);expect(object.position.z).toBeLessThan(1.25);
});
test('cloth contact converts sliding speed into visible rolling rotation',()=>{
 const {objects,create,tick}=fixture(),{object,body}=create(0,.2);tick();objects.setVelocity(object.handle,{x:2,y:0,z:0});objects.setDynamic(object.handle,true);tick(6);
 expect(object.velocity.x).toBeLessThan(.04);expect(object.velocity.x).toBeGreaterThan(.03);expect(object.turnSpeed.y).toBeGreaterThan(.04);expect(body.angvel().z).toBeLessThan(-2);expect(Math.abs(object.matrix!.up.x)).toBeGreaterThan(.05);
});
test('a cushion queues tangential friction and applies its spin on the following control step',()=>{
 const {objects,create,tick}=fixture(),{object}=create(.98,.2);tick();objects.setVelocity(object.handle,{x:5,y:1,z:0});objects.setDynamic(object.handle,true);tick();expect(object.lastWeaponDamage).toBe(54);expect(object.turnSpeed.z).toBeCloseTo(0,8);const tangent=object.velocity.y;
 tick();expect(object.turnSpeed.z).toBeLessThan(-.1);expect(object.velocity.y).toBeLessThan(tangent);
});
test('the original POOL2 table instructions copy their corners unchanged and all 16 native ball definitions select pool physics',()=>{
 const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm')),header=readScmHeader(bytes),block=header.missions[8],instructions=decodeScmInstructions(bytes,block.start,block.end),m=new ScmMission(bytes,{infoLabels:['TEST'],population:[]}as any,{}as any);
 for(const offset of [368265,390614]){
  const site=instructions.find(i=>i.offset===offset)!,code=new Uint8Array(site.end-site.offset+2);code.set(bytes.subarray(site.offset,site.end));code.set([78,0],code.length-2);const slot=m.runtime.start(0,[],{space:code,mission:true});slot.thread.usesMissionCleanup=false;for(const [index,value]of [[98,3],[100,4],[99,-2],[101,-5]])slot.thread.locals.setFloat32(index*4,value,true);new DataView(m.runtime.scriptSpace.buffer,m.runtime.scriptSpace.byteOffset,m.runtime.scriptSpace.byteLength).setFloat32(300,.7,true);slot.thread.run(1000,100,1);expect(m.runtime.game.objects.poolTable).toEqual({min:{x:3,y:4,z:Math.fround(.7)},max:{x:-2,y:-5,z:Math.fround(.7)}});
 }
 const defs=indexObjectData(readObjectData(readFileSync('public/play/world/files/object.dat','utf8')));m.runtime.game.objects.objectInfo=model=>{const v=defs.get(String(model).toLowerCase())!.values;return{mass:v.mass!,colDamageEffect:0,colDamageMultiplier:1,smashMultiplier:1,specialCollisionResponse:v.specialCollisionResponse};};
 for(let i=105;i<=120;i++){const object=m.runtime.game.objects.create(header.objectNames[i],{x:0,y:0,z:1},{external:false,missionCleanup:false});expect(object.poolBall).toEqual({applyGravity:false});expect(object.mass).toBe(10);}
 expect(m.skipped.size).toBe(0);expect(m.gaveUp).toEqual([]);
});

test('POOL2 starts and clears the shared script co-op flag with its original instructions',()=>{
 const bytes=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const block=readScmHeader(bytes).missions[8];
 const sites=decodeScmInstructions(bytes,block.start,block.end).filter(site=>site.name==='SET_SCRIPT_COOP_GAME');
 expect(sites.map(site=>site.parameters[0].value)).toEqual([0,1,0]);
 const game=new ScmGameState();
 const run=(site:typeof sites[number])=>{
  const instruction=bytes.subarray(site.offset,site.end);
  const code=new Uint8Array(instruction.length+2);
  code.set(instruction);code.set([0x4e,0],instruction.length);
  const next=new ScmThread(code,0,0,undefined,{game,startScript:()=>{}});
  next.run(1000,100,1);
 };
 expect(game.scriptCoopGame).toBe(false);
 for(const clear of [sites[0],sites[2]]){
  run(sites[1]);
  expect(game.scriptCoopGame).toBe(true);
  run(clear);
  expect(game.scriptCoopGame).toBe(false);
 }
});

test('a slow roll crosses the last 4.5 mm of cloth into a side pocket before POOL2 can stop it',()=>{
 const {objects,create,tick}=fixture(),{object}=create(0,.4955);tick();
 objects.setVelocity(object.handle,{x:0,y:.008,z:0});
 objects.setTurnSpeed(object.handle,{x:-.008/.037,y:0,z:0});
 objects.setDynamic(object.handle,true);
 tick(24);
 expect(objects.speed(object.handle)).toBeGreaterThan(.006);
 expect(object.position.y).toBeLessThan(.5);
 tick(48);
 expect(object.poolBall!.applyGravity).toBe(true);
 expect(object.position.z).toBeCloseTo(.7,6);
});

test('a ball with only vertical spin keeps turning under cloth and air drag until the script stops it',()=>{
 const {objects,create,tick}=fixture(),{object,body}=create(.25,.25);tick();
 objects.setTurnSpeed(object.handle,{x:0,y:0,z:.2});
 objects.setDynamic(object.handle,true);
 tick(60);
 expect(body.angvel().y).toBeCloseTo(.2*(.98*.992)**50,5);
 expect(object.isStatic).toBe(false);
 const settle=createPoolSettling(objects);
 expect(settle([object.handle],2001)[0]).toBe(1);
 tick(2);
 expect(body.isSleeping()).toBe(true);
 expect(object.isStatic).toBe(false);
 // POOL2 cleared the speeds without making the ball script-static.
 objects.setVelocity(object.handle,{x:1,y:0,z:0});tick();
 expect(body.linvel().x).toBeGreaterThan(.9);
});

test('a ball resting after a soft hit accepts a fresh contact while another ball rolls',()=>{
 const {objects,create,tick}=fixture(),b=create(0,.2),a=create(-.35,.2);tick();
 objects.setDynamic(b.object.handle,true);
 objects.setTurnSpeed(b.object.handle,{x:0,y:0,z:.01});
 tick(24);
 const settle=createPoolSettling(objects);
 settle([b.object.handle],2001);tick(2);
 expect(b.body.isSleeping()).toBe(true);
 objects.setVelocity(a.object.handle,{x:.2,y:0,z:0});
 objects.setDynamic(a.object.handle,true);
 a.object.position.x=-.078;
 tick(10);
 expect(b.object.position.x).toBeGreaterThan(.005);
 expect(b.body.linvel().x).toBeGreaterThan(.05);
});

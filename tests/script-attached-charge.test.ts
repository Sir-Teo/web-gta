import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const zero={x:0,y:0,z:0};
function setup(model:number|string=363,parentModel:number|string=1230){
 const mission=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},
  {playerPed:()=>({position:zero,heading:0})} as ScmMissionWorld);
 const objects=mission.runtime.game.objects,options={external:false,missionCleanup:false};
 const parent=objects.create(parentModel,{x:3,y:4,z:5},options),child=objects.create(model,zero,options);
 parent.mass=10;child.mass=1250;
 // 069A, local offset (2,0,1), child rotation (0,0,90) degrees.
 const attach=()=>{
  const code=new Uint8Array(38),view=new DataView(code.buffer);
  code.set([0x9a,6,4,child.handle,4,parent.handle]);
  for(const [i,value] of [2,0,1,0,0,90].entries()){
   code[6+5*i]=6;view.setFloat32(7+5*i,value,true);
  }
  code.set([0x4e,0],36);
  const slot=mission.runtime.start(0,[],{space:code});slot.thread.usesMissionCleanup=false;
  slot.thread.run(0,20,1);
  expect(mission.snapshot().gaveUp).toEqual([]);
 };
 return {mission,objects,parent,child,attach};
}

test('069A positions a satchel before releasing it from a non-colliding object in the same script tick',()=>{
 const {parent,child,attach}=setup();
 parent.usesCollision=false;
 child.usesCollision=false;child.visible=false;child.proofs.bullet=true;
 child.velocity={x:1,y:2,z:3};child.turnSpeed={x:.1,y:0,z:0};
 attach();
 expect(child.position).toEqual({x:5,y:4,z:6});
 expect(child.heading).toBeCloseTo(Math.PI/2);
 expect(child.attachedTo).toBeUndefined();expect(child.ignoredAttachment).toBeUndefined();
 expect(child).toMatchObject({isStatic:false,attachedToEntity:false,usesCollision:true,visible:false,proofs:{bullet:true},
  velocity:{x:1,y:2,z:3},turnSpeed:{x:.1,y:0,z:0}});
});

test('an attached charge takes the last supported point speed but releases at the new pose',()=>{
 const {mission,objects,parent,child,attach}=setup('SATCHEL');
 parent.velocity={x:1,y:2,z:3};parent.turnSpeed={x:0,y:0,z:.5};parent.centreOfMass={x:1,y:0,z:0};
 attach();
 expect(objects.isAttached(child.handle)).toBe(true);
 expect(child.velocity).toEqual({x:1,y:2.5,z:3});
 parent.velocity.x=10;parent.turnSpeed.z=1;
 objects.setRotation(parent.handle,90,0,0);
 objects.setUsesCollision(parent.handle,false);
 mission.refreshAttachments();
 expect(child.position).toEqual({x:5,y:3,z:5});
 expect(objects.matrix(child.handle).right.z).toBeCloseTo(1);
 expect(objects.isAttached(child.handle)).toBe(false);
 expect(child.ignoredAttachment).toBeUndefined();
 expect(child.velocity).toEqual({x:1,y:2.5,z:3});
 expect(child.turnSpeed).toEqual({x:0,y:0,z:.5});
 parent.position.z=10;mission.refreshAttachments();
 expect(child.position.z).toBe(5);
});

test.each(['child','parent'])('a frozen %s disables force and zeroes both speeds on charge release',which=>{
 const {objects,mission,parent,child,attach}=setup();
 objects.freezePosition(which==='child'?child.handle:parent.handle,true);
 parent.velocity.x=1;parent.turnSpeed.y=.25;
 attach();
 expect(child.velocity.x).toBe(1.25);
 parent.usesCollision=false;mission.refreshAttachments();
 expect(child).toMatchObject({collisionForceDisabled:true,dontApplySpeed:which==='child',velocity:zero,turnSpeed:zero,usesCollision:true});
 expect(objects.isAttached(child.handle)).toBe(false);
});

test('disabling an object does not drop a detonator model or a similarly named prop',()=>{
 for(const model of [364,'satchel_case']){
  const {objects,mission,parent,child,attach}=setup(model);
  parent.usesCollision=false;attach();mission.refreshAttachments();
  expect(objects.isAttached(child.handle)).toBe(true);
 }
});

test('DESERT6 0681 fits an ammo capsule to the rolling Rustler immediately and on refresh',()=>{
 const plane={position:{x:10,y:20,z:30},right:{x:.8,y:0,z:-.6},forward:{x:0,y:1,z:0},up:{x:.6,y:0,z:.8}};
 const world:Partial<ScmMissionWorld>={
  scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>plane.position,scriptVehicleHeading:()=>0,
  scriptVehicleMatrix:()=>plane,scriptVehicleVelocity:()=>zero,
 };
 const mission=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},world as ScmMissionWorld);
 const objects=mission.runtime.game.objects,vehicle=mission.vehicles.handleFor({},476);
 const capsule=objects.create('AMMO_CAPSULE',zero,{external:false,missionCleanup:false});
 // The first DESERT6 capsule: offset (-.75,.3,-1.05), then 88 degrees about the aircraft's right axis.
 const space=Uint8Array.of(...script.subarray(1977081,1977119),1,0,4,0);
 const {thread}=mission.runtime.start(0,[],{mission:true,space});
 thread.locals.setInt32(128*4,capsule.handle,true);thread.locals.setInt32(125*4,vehicle,true);
 thread.run(0,8,1);
 const angle=88*Math.PI/180;
 const check=(x:number,z:number)=>{
  const frame=objects.matrix(capsule.handle);
  expect(frame.position.x).toBeCloseTo(x,5);expect(frame.position.y).toBeCloseTo(20.3,5);
  expect(frame.position.z).toBeCloseTo(z,5);
  expect(frame.right.z).toBeCloseTo(plane.right.z,5);
  expect(frame.forward.x).toBeCloseTo(plane.up.x*Math.sin(angle),5);
  expect(frame.forward.y).toBeCloseTo(Math.cos(angle),5);
  expect(frame.forward.z).toBeCloseTo(.8*Math.sin(angle),5);
 };
 check(8.77,29.61);
 plane.position.x=11;plane.right.z=.6;plane.up.x=-.6;
 mission.refreshAttachments();
 check(11.03,28.71);
});

test('CASINO2 keeps its dynamite bundle together despite 0382 on the parent',()=>{
 const {mission,objects,parent,child}=setup('DYNAMITE','DYNAMITE');
 // The shipped parent collision switch and the first child collision/attachment pair.
 const space=Uint8Array.of(...script.subarray(2104524,2104531),...script.subarray(2104554,2104561),
  ...script.subarray(2104591,2104629),1,0,4,0);
 const {thread}=mission.runtime.start(0,[],{mission:true,space});
 thread.locals.setInt32(228*4,parent.handle,true);thread.locals.setInt32(229*4,child.handle,true);
 thread.run(0,8,1);
 expect(parent.usesCollision).toBe(false);expect(child.usesCollision).toBe(false);
 expect(objects.isAttached(child.handle)).toBe(true);
 expect(objects.matrix(child.handle).right.z).toBeCloseTo(-1);
 expect(child.heading).toBeCloseTo(40*Math.PI/180);
});

async function gymScript(name:string){
 const archive=new Blob([new Uint8Array(readFileSync('public/play/world/files/scripts/script.img'))]);
 const entry=(await readImgIndex(archive)).find(e=>e.name.toLowerCase()===name+'.scm')!;
 return readImgEntry(archive,entry);
}

test('the shipped GYMBENCH 069A uses 90/180/270 degrees in the complete parent frame',async()=>{
 const {objects,mission,parent,child}=setup('barbell');
 const gym=await gymScript('gymbench');
 const {thread}=mission.runtime.startStreamed(Uint8Array.of(...gym.subarray(570,608),0x4e,0));
 thread.locals.setInt32(0,parent.handle,true);thread.locals.setInt32(30*4,child.handle,true);
 objects.setRotation(parent.handle,90,0,0);
 thread.run(0,8,1);
 expect(child.position.x).toBeCloseTo(2.55);expect(child.position.y).toBeCloseTo(3.1);expect(child.position.z).toBeCloseTo(5.45);
 const frame=objects.matrix(child.handle);
 expect(frame.right.z).toBeCloseTo(1);expect(frame.forward.y).toBeCloseTo(-1);expect(frame.up.x).toBeCloseTo(1);
 objects.setRotation(parent.handle,0,0,0);mission.refreshAttachments();
 expect(objects.matrix(child.handle).forward.z).toBeCloseTo(1);
 // Switching to a ped should no longer draw the previous object's full matrix.
 mission.runtime.world!.attachObjectToChar!(child.handle,1,0,0,0,0,0,0);
 expect(objects.matrix(child.handle).forward.y).toBeCloseTo(1);
 mission.refreshAttachments();
 expect(objects.matrix(child.handle).forward.y).toBeCloseTo(1);
});

test('GYMDUMB moves the same two streamed weights from rack to hands and back without saving them',async()=>{
 const mission=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  playerPed:()=>({position:zero,heading:0}),
  scriptPedBoneMatrix:(_ped:unknown,tag:number)=>({position:{x:tag,y:0,z:2},
   right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}}),
 } as ScmMissionWorld);
 const r=mission.runtime,objects=r.game.objects,gym=await gymScript('gymdumb');
 new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset).setInt32(12,1,true);
 const rack=objects.create('BEACHTOWEL04',zero,{external:true,missionCleanup:false});
 const {thread}=r.startStreamed(gym);
 thread.locals.setInt32(0,rack.handle,true);
 const run=(from:number,end:number)=>{
  gym.set([1,0,4,0],end); // WAIT 0 after each original command group.
  thread.ip=from;thread.run(0,12,1);expect(thread.ip).toBe(end+4);
  mission.refreshAttachments();
 };
 run(549,659); // CREATE_OBJECT and 069A on both weights.
 const weights=[25,26].map(i=>objects.at(thread.locals.getInt32(i*4,true)));
 expect(weights[0].matrix?.right.z).toBeCloseTo(-1);
 run(2772,2854); // 070A and TASK_PICK_UP_SECOND_OBJECT, no preceding DETACH_OBJECT.
 expect(weights.map(o=>o.position.x)).toEqual([24,34]);
 expect(weights.map(o=>o.matrix?.right.x)).toEqual([1,1]);
 run(7228,7318); // DROP_OBJECT, DROP_SECOND_OBJECT, and the two 069A commands.
 for(const [i,o] of weights.entries()){
  expect(o.heldBy).toBeUndefined();
  expect(o.position.y).toBeCloseTo(i===0?.2:-.2);
  expect(o.matrix?.right.z).toBeCloseTo(-1);
 }
 expect(objects.checkpoint().rows).toEqual([]);
});

test('a deleted object parent drops the reference without simulating collision loss',()=>{
 const {mission,objects,parent,child,attach}=setup();
 child.usesCollision=false;parent.velocity.y=.25;attach();
 objects.remove(parent.handle);mission.refreshAttachments();
 expect(objects.isAttached(child.handle)).toBe(false);
 expect(child).toMatchObject({usesCollision:false,position:{x:5,y:4,z:6},velocity:{x:0,y:.25,z:0}});
});

test('a hanging 069A child retains independent orientation on a fixed parent',()=>{
 const {objects,parent,child,attach}=setup('lamp');
 child.hanging=true;child.heading=.25;
 objects.freezePosition(parent.handle,true);
 objects.setRotation(parent.handle,90,0,0);
 attach();
 expect(child.position).toEqual({x:5,y:3,z:5});
 expect(child.heading).toBe(.25);
 expect(child.mass).toBe(1250);
 expect(child.collisionForceDisabled).toBeUndefined();
});

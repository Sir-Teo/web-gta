import {beforeAll,expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Matrix4,Quaternion,Vector3} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {GangDriveBy} from '../src/simulation/GangDriveBy';
import {newScriptDriveBy,stepScriptDriveBy,scriptDriveByCarClip,type ScriptDriveByWorld} from '../src/simulation/scriptDriveBy';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')),info=nativeWeaponInfo(data,28,1)!;
const pointOnly={entityTarget:()=>null,buildingSightClear:()=>true};
test('a side-window drive-by only shoots when the target is alongside',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const aim={x:0,y:.5,z:-12},world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>.5,
  entityTarget:()=>({position:aim,health:100})};
 const task=newScriptDriveBy({kind:'ped',handle:42,offset:{x:0,y:0,z:0}},40,100,true,4);
 const step=()=>stepScriptDriveBy(task,car,info,1,1/30,world);
 try{
  for(let i=0;i<120;i++)step();
  expect(task.shots).toBe(0);
  aim.z=0;aim.x=12;
  for(let i=0;i<120&&!task.shots;i++)step();
  expect(task.shots).toBe(1);
  aim.z=12;aim.x=0;
  for(let i=0;i<120;i++)step();
  expect(task.shots).toBe(1);
 }finally{sim.dispose();}
});

test('a live street shooter resolves the seat only at the firing marker and keeps the window as the start',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const task=newScriptDriveBy({kind:'live',position:()=>({x:12,y:0,z:0})},40,100,true,4);
 const riderPosition=vi.fn(()=>undefined),mountedPosition=vi.fn(()=>({x:.4,y:.2,z:-.1}));
 const onShot=vi.fn<NonNullable<ScriptDriveByWorld['onShot']>>();
 const world={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>.5,riderPosition,onShot};
 try{
  for(let i=0;i<120&&!task.shots;i++)stepScriptDriveBy(task,{car:{body}} as any,info,1,1/30,world,{mountedPosition});
  expect(riderPosition).toHaveBeenCalledOnce();expect(mountedPosition).toHaveBeenCalledOnce();
  expect(onShot.mock.calls[0][4]).toMatchObject({origin:{x:.4,y:.2,z:-.1},start:{x:1,y:.75,z:0},aim:{x:12,y:1,z:0}});
 }finally{sim.dispose();}
});

test('a low-frequency drive-by leaves a pause between bursts before it needs a reload',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const task=newScriptDriveBy({kind:'point',x:12,y:.5,z:0},40,40,true,4),weapon={...info,clip:10};
 const shotAt:number[]=[],world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>.39,
  onShot:()=>shotAt.push(task.seconds)};
 try{
  for(let i=0;i<240;i++)stepScriptDriveBy(task,car,weapon,1,1/30,world);
  expect(shotAt[0]).toBeGreaterThanOrEqual(2.45);
  expect(shotAt[1]-shotAt[0]).toBeCloseTo(1/6,3);
  expect(shotAt[2]-shotAt[1]).toBeCloseTo(1/6,3);
  expect(shotAt[3]-shotAt[2]).toBeGreaterThan(2.45);
 }finally{sim.dispose();}
});

test('removing a scripted shooter vehicle ends the drive-by without reading its body',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const car={car:{body}} as Parameters<typeof stepScriptDriveBy>[1];
 const task=newScriptDriveBy({kind:'point',x:1,y:.5,z:-12},40,100,true);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>.5};
 const step=()=>stepScriptDriveBy(task,car,info,1,1/30,world);
 try{
  for(let i=0;i<60&&!task.shots;i++)step();
  expect(task.shots).toBe(1);
  expect(task.shotThisStep).toBe(true);
  sim.world.removeRigidBody(body);
  const translation=vi.spyOn(body,'translation').mockReturnValue({x:0,y:0,z:0});
  const rotation=vi.spyOn(body,'rotation').mockReturnValue({x:0,y:0,z:0,w:1});
  step();
  expect(translation).not.toHaveBeenCalled();
  expect(rotation).not.toHaveBeenCalled();
  expect(task.shotThisStep).toBe(false);
  expect(task.finished).toBe(true);
  expect(task.shots).toBe(1);
 }finally{sim.dispose();}
});
test('a scripted rider may fire before entering abort range, but the task ends after leaving it',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const origin={x:1,y:.45,z:0},at={x:1,y:.45,z:-20},driveBy=newScriptDriveBy({kind:'ped',handle:42,offset:{x:0,y:0,z:0}},10,100,true);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],entityTarget:()=>({position:at,health:100}),riderPosition:()=>origin,hitPed:()=>false,bulletLine:()=>null,random:()=>.5};
 const step=()=>stepScriptDriveBy(driveBy,car,info,1,1/30,world);
 try{
  for(let i=0;i<60&&!driveBy.shots;i++)step();
  expect(driveBy.shots).toBe(1);
  at.z=-9;step();
  at.z=-10;step();expect(driveBy.finished).toBe(false);
  at.z=-10.1;step();expect(driveBy.finished).toBe(true);
  const shots=driveBy.shots;at.z=-9;
  for(let i=0;i<60;i++)step();
  expect(driveBy.shots).toBe(shots);
 }finally{sim.dispose();}
});
test('scripted drive-by sight is cached and a dead target ends the task without firing',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const origin={x:1,y:.5,z:0},target={position:{x:1,y:.5,z:-20},health:100};
 const driveBy=newScriptDriveBy({kind:'ped',handle:42,offset:{x:0,y:0,z:0}},40,100,true);
 let clear=false;
 const buildingSightClear=vi.fn<ScriptDriveByWorld['buildingSightClear']>(()=>clear);
 const world:ScriptDriveByWorld={sim,cars:()=>[],entityTarget:()=>target,riderPosition:()=>origin,buildingSightClear,hitPed:()=>false,bulletLine:()=>null,random:()=>.5};
 const step=()=>stepScriptDriveBy(driveBy,car,info,1,.02,world);
 try{
  for(let i=0;i<25;i++)step();
  expect(buildingSightClear).not.toHaveBeenCalled();expect(driveBy.shots).toBe(0);
  step();expect(buildingSightClear).toHaveBeenCalledExactlyOnceWith({x:1,y:1,z:0},target.position);
  clear=true;
  for(let i=0;i<99;i++)step();
  expect(buildingSightClear).toHaveBeenCalledOnce();expect(driveBy.shots).toBe(0);
  for(let i=0;i<50&&!driveBy.shots;i++)step();
  expect(buildingSightClear).toHaveBeenCalledTimes(2);expect(driveBy.shots).toBe(1);
  target.health=0;step();
  expect(driveBy.finished).toBe(true);expect(driveBy.shotThisStep).toBe(false);
 }finally{sim.dispose();}
});
test.each([0,.75])('ped aim keeps the script matrix for sight but only an explicit offset (%s) overrides the firing bone',offset=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:1+offset,y:.2,z:-20},spine={x:1,y:1.2,z:-20};
 const task=newScriptDriveBy({kind:'ped',handle:42,offset:{x:offset,y:0,z:0}},40,100,true);
 const pedShotPosition=vi.fn(()=>spine),buildingSightClear=vi.fn(()=>true);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const onShot=vi.fn<NonNullable<ScriptDriveByWorld['onShot']>>();
 const world={sim,cars:()=>[],entityTarget:()=>({position,health:100}),pedShotPosition,buildingSightClear,hitPed:()=>false,bulletLine,onShot,random:()=>.5};
 try{
  for(let i=0;i<60&&!task.shots;i++)stepScriptDriveBy(task,car,info,1,1/30,world,{accuracy:100});
  expect(task.shots).toBe(1);
  expect(buildingSightClear).toHaveBeenCalledExactlyOnceWith({x:0,y:.5,z:0},position);
  expect(task.aimPoint).toEqual(position);
  expect(task.carAim).toEqual(offset?position:spine);
  if(offset)expect(pedShotPosition).not.toHaveBeenCalled();
  else expect(pedShotPosition).toHaveBeenCalledWith(42);
  const [from,direction]=bulletLine.mock.calls[0],expected=offset?position:spine,t=(expected.z-from.z)/direction.z;
  expect(onShot.mock.calls[0][4]).toMatchObject({start:from,aim:expected});
  expect(from.x+t*direction.x).toBeCloseTo(expected.x,6);
  expect(from.y+t*direction.y).toBeCloseTo(expected.y,6);
 }finally{sim.dispose();}
});
test('an unqueried ped uses entity sight and spine aim and can change bodies without losing the drive-by',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:1,y:.2,z:-20},bone={x:1,y:1.2,z:-20};
 let pending=true,present=true,seated=true;
 const spine=vi.fn(()=>bone),entityTarget=vi.fn(()=>null),buildingSightClear=vi.fn(()=>true);
 const task=newScriptDriveBy({kind:'scannedPed',pending:()=>pending,spine,
  resolve:()=>!present||pending?undefined:{position,health:100,rayRangeMultiplier:seated?3:1}},40,100,true);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const world={sim,cars:()=>[],entityTarget,buildingSightClear,hitPed:()=>false,bulletLine,random:()=>.5};
 const step=()=>stepScriptDriveBy(task,car,info,1,1/30,world,{accuracy:100});
 try{
  for(const expected of [3,1]){
   const shots=task.shots;
   for(let i=0;i<40;i++)step();
   expect(task.shots).toBe(shots);expect(task.finished).toBe(false);
   pending=false;
   for(let i=0;i<120&&shots===task.shots;i++)step();
   expect(task.shots).toBe(shots+1);
   expect(buildingSightClear).toHaveBeenCalledWith({x:0,y:.5,z:0},position);
   expect(task.aimPoint).toEqual(position);
   const [from,direction,length]=bulletLine.mock.calls[shots];
   expect(length).toBeCloseTo(info.weaponRange*expected,5);
   expect(from.y+(bone.z-from.z)/direction.z*direction.y).toBeCloseTo(bone.y,6);
   pending=true;seated=false;
  }
  pending=false;present=false;step();
  expect(task.finished).toBe(true);
  expect(entityTarget).not.toHaveBeenCalled();expect(task.carAim).toEqual(bone);
 }finally{sim.dispose();}
});
test.each([1,3] as const)('a ped target can have %i× hitscan reach without extending the firing gate',rayRangeMultiplier=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const car={car:{body}} as Parameters<typeof stepScriptDriveBy>[1];
 const position={x:1,y:.75,z:-info.weaponRange};
 const task=newScriptDriveBy({kind:'ped',handle:42,offset:{x:0,y:0,z:0}},info.weaponRange*4,100,true);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const world:ScriptDriveByWorld={sim,cars:()=>[],entityTarget:()=>({position,health:100,rayRangeMultiplier}),
  riderPosition:()=>({x:1,y:.75,z:0}),buildingSightClear:()=>true,hitPed:()=>false,bulletLine,random:()=>.5};
 const step=()=>stepScriptDriveBy(task,car,info,1,1/30,world,{accuracy:70});
 try{
  for(let i=0;i<60;i++)step();
  expect(bulletLine).not.toHaveBeenCalled();
  position.z+=.25;
  for(let i=0;i<60&&!task.shots;i++)step();
  expect(bulletLine).toHaveBeenCalledOnce();
  const [from,direction,length]=bulletLine.mock.calls[0];
  expect(from.x).toBe(1);
  expect(direction.z).toBe(-1);
  expect(length).toBe(info.weaponRange*rayRangeMultiplier);
 }finally{sim.dispose();}
});
test.each([
 {clip:'pass_driveby_fwd',aim:{x:-9,y:5,z:20},start:[8,3.3,20]},
 {clip:'pass_driveby_lhs',aim:{x:11,y:3,z:40},start:[11,3,19.3]},
 {clip:'pass_driveby_rhs',aim:{x:-9,y:3,z:20},start:[11,3,20]},
] as const)('pillion $clip uses the hand for effects and the selected face for the world and rider traces',({clip,aim,start})=>{
 const sim=new Simulation(),quarterTurn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2);
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(10,2,20).setRotation(quarterTurn));
 const car={car:{body}} as Parameters<typeof stepScriptDriveBy>[1];
 const matrix=new Matrix4().makeRotationFromQuaternion(quarterTurn).setPosition(10.5,2.875,20.25);
 const weapon={...info,fireOffset:[.25,.125,.5] as typeof info.fireOffset};
 const task=newScriptDriveBy({kind:'point',...aim},40,100,true);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const hit=vi.fn(),seatedShot=vi.fn<NonNullable<ScriptDriveByWorld['seatedShot']>>(()=>({t:5,victim:'rider',hit}));
 const onShot=vi.fn<NonNullable<ScriptDriveByWorld['onShot']>>();
 const rider={x:10.1,y:2.2,z:20};
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine,seatedShot,onShot,random:()=>.5,riderPosition:()=>rider,
  pillionFirePose:()=>({clip,matrix,boundsMin:{x:-.5,y:-1.6,z:-.6},boundsMax:{x:.5,y:1.8,z:.5}})};
 try{
  for(let i=0;i<60&&!task.shots;i++)stepScriptDriveBy(task,car,weapon,1,1/30,world,{accuracy:100});
  expect(bulletLine).toHaveBeenCalledOnce();
  const [from,direction]=bulletLine.mock.calls[0];
  const [flash,impact,,,pose]=onShot.mock.calls[0];
  expect(pose).toMatchObject({origin:rider,right:{x:expect.closeTo(0,6),y:0,z:expect.closeTo(-1,6)},start:from,aim});
  expect(flash.toArray()).toEqual([11,3,20]);
  [from.x,from.y,from.z].forEach((value,i)=>expect(value).toBeCloseTo(start[i],6));
  expect(seatedShot.mock.calls[0].slice(0,2)).toEqual([from,direction]);
  expect(impact.toArray()).toEqual(new Vector3().copy(from).addScaledVector(direction,5).toArray());
  expect(hit).toHaveBeenCalledExactlyOnceWith(info.damage,info.type);
 }finally{sim.dispose();}
});
test('a pending entity waits, but a cleared reference uses the original point and strict 3D weapon range',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const origin={x:1,y:.5,z:-5},point={x:1,y:.5+info.weaponRange,z:-5};
 const driveBy=newScriptDriveBy({kind:'vehicle',handle:42,offset:{x:point.x,y:5,z:point.y}},100,100,true);
 let removed=false;
 const buildingSightClear=vi.fn(()=>false);
 const world:ScriptDriveByWorld={sim,cars:()=>[],entityTarget:()=>removed?null:undefined,riderPosition:()=>origin,buildingSightClear,hitPed:()=>false,bulletLine:()=>null,random:()=>.5};
 const step=()=>stepScriptDriveBy(driveBy,car,info,1,1/30,world);
 try{
  for(let i=0;i<60;i++)step();
  expect(driveBy.target.kind).toBe('vehicle');expect(driveBy.shots).toBe(0);
  removed=true;
  for(let i=0;i<60;i++)step();
  expect(driveBy.target).toEqual({kind:'point',...point});expect(driveBy.shots).toBe(0);
  origin.y+=.25;
  for(let i=0;i<60&&!driveBy.shots;i++)step();
  expect(driveBy.shots).toBe(1);expect(driveBy.aimPoint).toMatchObject(point);expect(buildingSightClear).not.toHaveBeenCalled();
 }finally{sim.dispose();}
});
test.each([2,25000])('a scripted Tec-9 drive-by honors the held ammo count %i',ammo=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),point={x:1,y:.75,z:-20};
 const weapon={ammo},d=newScriptDriveBy({kind:'point',...point},40,100,true),info=nativeWeaponInfo(data,32)!;
 const shots:number[]=[];
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,
  random:()=>.5,onShot:(_from,_to,type)=>shots.push(type)};
 try{
  for(let i=0;i<120;i++)stepScriptDriveBy(d,{car:{body}} as any,info,1,1/30,world,undefined,weapon);
  if(ammo===2){expect(shots).toEqual([32,32]);expect(weapon.ammo).toBe(0);expect(d.shotThisStep).toBe(false);}
  else{expect(shots.length).toBeGreaterThan(2);expect(shots.every(type=>type===32)).toBe(true);expect(weapon.ammo).toBe(ammo);}
 }finally{sim.dispose();}
});
test.each([90,100])('a drive-by uses accuracy %i from the riding ped',accuracy=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const point={x:1,y:.75,z:-20},driveBy=newScriptDriveBy({kind:'point',...point},100,100,true);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine,random:()=>.75};
 try{
  for(let i=0;i<90&&!driveBy.shots;i++)stepScriptDriveBy(driveBy,{car:{body}} as any,info,1,1/30,world,{accuracy});
  expect(bulletLine).toHaveBeenCalledOnce();
  const [origin,direction,length]=bulletLine.mock.calls[0];
  // At this fixed RNG draw lateral spread is a tenth of (100 - CPed accuracy) / weapon accuracy.
  expect(origin.x+direction.x*length).toBeCloseTo(point.x+.1*(100-accuracy)/info.accuracy,6);
 }finally{sim.dispose();}
});
test('INTRO1 style-4 drive-by fires from the side facing CJ, not the passenger seat side',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:-10,y:.75,z:0},driveBy=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},5000,40,true,4);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],entityTarget:()=>({position,health:100}),
  riderPosition:()=>({x:.6,y:.5,z:0}),hitPed:()=>false,bulletLine,random:()=>.5};
 const stepUntilShot=()=>{
  for(let i=0;i<240&&!bulletLine.mock.calls.length;i++)stepScriptDriveBy(driveBy,car,info,1,1/30,world);
  expect(bulletLine).toHaveBeenCalledOnce();
  const origin=bulletLine.mock.calls[0][0];bulletLine.mockClear();return origin.x;
 };
 try{
  expect(stepUntilShot()).toBeLessThan(0);
  position.x=10;
  expect(stepUntilShot()).toBeGreaterThan(0);
 }finally{sim.dispose();}
});
test('INTRO1 style-4 drive-by selects its first pose outside the firing arc, then retains it until the opposite side sector',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:0,y:0,z:0},driveBy=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},5000,40,true,4);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],entityTarget:()=>({position,health:100}),
  buildingSightClear:()=>true,hitPed:()=>false,bulletLine:()=>null,random:()=>.5};
 const aim=(degrees:number)=>{
  const angle=degrees*Math.PI/180;
  position.x=-10*Math.sin(angle);position.z=-10*Math.cos(angle);
  for(let i=0;i<30;i++)stepScriptDriveBy(driveBy,car,info,1,1/30,world);
 };
 try{
  aim(10);expect(driveBy.aimSide).toBeUndefined();
  aim(30);expect(driveBy.aimSide).toBe('left');expect(driveBy.shots).toBe(0);
  aim(-30);expect(driveBy.aimSide).toBe('left');expect(driveBy.shots).toBe(0);
  aim(-60);expect(driveBy.aimSide).toBe('right');
 }finally{sim.dispose();}
});
test('a cross-roof shot uses the animated hand and the opposite collision face',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:-10,y:.75,z:0},task=newScriptDriveBy({kind:'point',...position},100,100,true,4);
 const bulletLine=vi.fn<NonNullable<ScriptDriveByWorld['bulletLine']>>(()=>null);
 const onShot=vi.fn<NonNullable<ScriptDriveByWorld['onShot']>>();
 const weapon={...info,fireOffset:[0,0,0] as typeof info.fireOffset};
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine,onShot,random:()=>.5,
  carFirePose:(_shooter,clip)=>clip==='gang_drivebytop_rhs'?{
   matrix:new Matrix4().makeTranslation(-1.5,.75,0),boundsMin:{x:-1,y:-2,z:0},boundsMax:{x:1,y:2,z:1},
  }:undefined};
 try{
  for(let i=0;i<60&&!task.shots;i++)stepScriptDriveBy(task,car,weapon,1,1/30,world,{accuracy:100});
  expect(onShot.mock.calls[0][0].x).toBe(-1.5);
  expect(bulletLine.mock.calls[0][0].x).toBeCloseTo(-1.8,6);
 }finally{sim.dispose();}
});
test.each([false,true])('script drive-bys use the shared native trace and carry the piece to %s/player damage',player=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,0)),ped=sim.world.createCollider(RAPIER.ColliderDesc.ball(.2).setTranslation(0,1,-5));
 const collider=player?sim.playerCollider:ped,piece=player?7:5,hitPed=vi.fn((..._args:Parameters<ScriptDriveByWorld['hitPed']>)=>true),query=vi.fn((..._args:Parameters<NonNullable<ScriptDriveByWorld['bulletLine']>>)=>({collider,pedPiece:piece,timeOfImpact:5,normal:{x:0,y:0,z:1},featureType:RAPIER.FeatureType.Face,featureId:0}));
 const finish=vi.fn((accepted:boolean)=>{expect(accepted).toBe(true);if(player)expect(sim.damageEvents).toHaveLength(1);else expect(hitPed).toHaveBeenCalledOnce();}),prepare=vi.fn((..._args:Parameters<NonNullable<ScriptDriveByWorld['prepareBulletImpact']>>)=>finish);
 const shooter={pedType:'CIVMALE',scriptPedType:7},world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed,bulletLine:query,prepareBulletImpact:prepare,random:()=>.5},driveby=newScriptDriveBy({kind:'point',x:0,y:1,z:-10},100,100,true);
 try{
  for(let i=0;i<90&&!driveby.shots;i++)stepScriptDriveBy(driveby,{car:{body}} as any,info,1,1/30,world,shooter);
  expect(driveby.shots).toBe(1);expect(driveby.shotThisStep).toBe(true);
  stepScriptDriveBy(driveby,{car:{body}} as any,info,1,1/30,world,shooter);
  expect(driveby.shotThisStep).toBe(false);expect(query).toHaveBeenCalledOnce();expect(query.mock.calls[0][3]).toBe(body);expect(prepare).toHaveBeenCalledOnce();expect(prepare.mock.calls[0][4]).toBe(shooter);expect(finish).toHaveBeenCalledExactlyOnceWith(true);
  if(player){expect(hitPed).not.toHaveBeenCalled();expect(sim.damageEvents.at(-1)).toMatchObject({piece:7,weapon:28});}
  else{expect(hitPed).toHaveBeenCalledOnce();expect(hitPed.mock.calls[0][5]).toBe(5);expect(hitPed.mock.calls[0][6]).toBe(shooter);expect(sim.damageEvents).toEqual([]);}
 }finally{sim.dispose();}
});
test.each([false,true])('gang-car rounds propagate native collision pieces to an intervening ped or CJ (player=%s)',player=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.5,0)),ped=sim.world.createCollider(RAPIER.ColliderDesc.ball(.2).setTranslation(5,1,-5));
 sim.player.position={x:0,y:0,z:-10};sim.playerBody.setTranslation({x:0,y:.9,z:-10},true);sim.playerBody.setNextKinematicTranslation({x:0,y:.9,z:-10});sim.world.step();
 const collider=player?sim.playerCollider:ped,hitPed=vi.fn((..._args:Parameters<ScriptDriveByWorld['hitPed']>)=>true),query=vi.fn((..._args:Parameters<NonNullable<ScriptDriveByWorld['bulletLine']>>)=>({collider,pedPiece:player?7:5,timeOfImpact:5,normal:{x:0,y:0,z:1},featureType:RAPIER.FeatureType.Face,featureId:0}));
 const finish=vi.fn((accepted:boolean)=>{expect(accepted).toBe(true);if(player)expect(sim.damageEvents).toHaveLength(1);else expect(hitPed).toHaveBeenCalledOnce();}),prepare=vi.fn((..._args:Parameters<NonNullable<ScriptDriveByWorld['prepareBulletImpact']>>)=>finish);
 const host={sim,random:()=>.5,fleet:{cars:[]},gunCache:{info,reloadSeconds:1},bulletLine:query,hitPed,prepareBulletImpact:prepare},unit={gang:8,car:{car:{body}},shooter:{gunState:{time:0,burstLeft:0,rounds:info.clip,reload:0,active:false},side:'right',shots:0}};
 try{
  for(let i=0;i<90&&!unit.shooter.shots;i++)(GangDriveBy.prototype as any).stepShooter.call(host,unit,1/30,sim.player.position);
  expect(unit.shooter.shots).toBe(1);expect(query).toHaveBeenCalledOnce();expect(query.mock.calls[0][3]).toBe(body);expect(prepare).toHaveBeenCalledOnce();expect(prepare.mock.calls[0][4]).toMatchObject({pedType:'GANG9',damageSource:unit.shooter});expect(finish).toHaveBeenCalledExactlyOnceWith(true);
  if(player){expect(hitPed).not.toHaveBeenCalled();expect(sim.damageEvents.at(-1)).toMatchObject({piece:7,weapon:28});}
  else{expect(hitPed).toHaveBeenCalledOnce();expect(hitPed.mock.calls[0][5]).toBe(5);expect(hitPed.mock.calls[0][6]).toBe(prepare.mock.calls[0][4]);expect(sim.damageEvents).toEqual([]);}
 }finally{sim.dispose();}
});

test('script drive-by seat contacts retain the actual shooter and script type override',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),shooter={pedType:'CIVMALE',scriptPedType:7,follow:true},hit=vi.fn();
 const seatedShot=vi.fn<NonNullable<ScriptDriveByWorld['seatedShot']>>(()=>({t:4,victim:'seat',hit}));
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,seatedShot,random:()=>.5},d=newScriptDriveBy({kind:'point',x:0,y:1,z:-10},100,100,true);
 try{for(let i=0;i<90&&!d.shots;i++)stepScriptDriveBy(d,{car:{body}} as any,info,1,1/30,world,shooter);
  expect(d.shots).toBe(1);expect(seatedShot).toHaveBeenCalledOnce();expect(seatedShot.mock.calls[0][5]?.shooter).toBe(shooter);expect(hit).toHaveBeenCalledExactlyOnceWith(info.damage,info.type);
 }finally{sim.dispose();}
});

test.each([0,1,9])('gang %s seated gunner identifies its native gang on an intervening seat contact',gang=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.5,0));sim.player.position={x:0,y:0,z:-10};sim.playerBody.setTranslation({x:0,y:.9,z:-10},true);sim.playerBody.setNextKinematicTranslation({x:0,y:.9,z:-10});sim.world.step();
 const hit=vi.fn(),seatedShot=vi.fn<NonNullable<ScriptDriveByWorld['seatedShot']>>(()=>({t:4,victim:'seat',hit}));
 const unit={gang,car:{car:{body},seat:()=>({x:1,y:0,z:0}),worldPoint:(point:{x:number;y:number;z:number})=>({x:body.translation().x+point.x,y:point.y,z:point.z})},
  shooter:{gunState:{time:0,burstLeft:0,rounds:info.clip,reload:0,active:false},side:'right',shots:0},shooterGone:false,shooterHealth:100};
 const host={sim,random:()=>.5,fleet:{cars:[]},units:[unit],gunCache:{info,reloadSeconds:1},bulletLine:()=>null,seatedShot};
 try{for(let i=0;i<90&&!unit.shooter.shots;i++)(GangDriveBy.prototype as any).stepShooter.call(host,unit,1/30,sim.player.position);
  expect(unit.shooter.shots).toBe(1);expect(seatedShot).toHaveBeenCalledOnce();
  const shooter=seatedShot.mock.calls[0][5]?.shooter;
  expect(shooter?.pedType).toBe(`GANG${gang+1}`);expect(shooter?.damageSource).toBe(unit.shooter);expect(hit).toHaveBeenCalledExactlyOnceWith(info.damage,info.type);
  expect(shooter?.mountedPosition?.()).toEqual({x:1,y:0,z:0});
  body.setTranslation({x:5,y:.5,z:0},true);
  expect(shooter?.mountedPosition?.()).toEqual({x:6,y:0,z:0});
  unit.shooterGone=true;
  expect(shooter?.mountedPosition?.()).toBeUndefined();
 }finally{sim.dispose();}
});

test.each(['script','gang'])('the %s muzzle routes native Families and player-group acceptance before wounding CJ',async emitter=>{
 const {npcPedCanDamagePlayer}=await import('../src/ped/nativeNpcPlayerDamage');
 for(const mode of ['Families','group']){
  const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.5,0));sim.player.position={x:0,y:0,z:-10};sim.playerBody.setTranslation({x:0,y:.9,z:-10},true);sim.playerBody.setNextKinematicTranslation({x:0,y:.9,z:-10});sim.world.step();
  const shooter={pedType:mode==='Families'?'GANG2':'GANG1'},canDamagePlayer=vi.fn((source:any,weapon:number)=>npcPedCanDamagePlayer(source,weapon,{sameGroup:mode==='group'})),finish=vi.fn(),prepareBulletImpact=()=>finish,bulletLine=()=>({collider:sim.playerCollider,pedPiece:9,timeOfImpact:5,normal:{x:0,y:0,z:1},featureType:RAPIER.FeatureType.Face,featureId:0}),d=newScriptDriveBy({kind:'point',x:0,y:1,z:-10},100,100,true),unit={gang:mode==='Families'?1:0,car:{car:{body}},shooter:{gunState:{time:0,burstLeft:0,rounds:info.clip,reload:0,active:false},side:'right',shots:0}};
  try{const before=sim.player.health;for(let i=0;i<90&&!(emitter==='script'?d.shots:unit.shooter.shots);i++){
    if(emitter==='script')stepScriptDriveBy(d,unit.car as any,info,1,1/30,{...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine,canDamagePlayer,prepareBulletImpact,random:()=>.5},shooter);
    else (GangDriveBy.prototype as any).stepShooter.call({sim,random:()=>.5,fleet:{cars:[]},gunCache:{info,reloadSeconds:1},bulletLine,canDamagePlayer,prepareBulletImpact},unit,1/30,sim.player.position);
   }
   expect(canDamagePlayer).toHaveBeenCalledOnce();expect(canDamagePlayer.mock.calls[0][0]).toMatchObject(emitter==='script'?shooter:{...shooter,damageSource:unit.shooter});expect(canDamagePlayer.mock.calls[0][1]).toBe(info.type);expect(sim.player.health).toBe(before);expect(sim.damageEvents).toEqual([]);expect(finish).toHaveBeenCalledExactlyOnceWith(false);
  }finally{sim.dispose();}
 }
});

test.each([true,false])('all-direction fire tracks the target around both windows, right seat %s',right=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:0,y:.75,z:0},seat=right?'rhs':'lhs';
 const task=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},50,0,right,8);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],entityTarget:()=>({position,health:100}),
  hitPed:()=>false,bulletLine:()=>null,random:()=>0};
 try{
  for(const [x,z,clip] of [[0,-10,seat+'_fwd'],[10,0,right?seat:'top_'+seat],
   [0,10,seat+'_bwd'],[-10,0,right?'top_'+seat:seat]] as const){
   Object.assign(position,{x,z});
   for(let i=0;i<20;i++)stepScriptDriveBy(task,car,info,1,1/60,world);
   expect(scriptDriveByCarClip(task)).toBe('gang_driveby'+clip);
   expect(task.carAim).toEqual(position);
   expect(task.poseSeconds).toBeCloseTo(.2667,4);
   expect(task.shots).toBe(0);
  }
 }finally{sim.dispose();}
});

test.each([[2,1],[3,-1]] as const)('style %i aims from the specified window first, even with the target across the roof',(style,side)=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const task=newScriptDriveBy({kind:'point',x:side*10,y:.5,z:0},50,100,true,style);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>0};
 const tick=()=>stepScriptDriveBy(task,car,info,1,1/60,world);
 try{
  tick();
  expect(task.aimSide).toBe(style===2?'left':'right');
  expect(task.gun.toShot).toBeUndefined();
  tick();
  expect(task.aimSide).toBe(style===2?'right':'left');
  expect(task.gun.toShot).toBeGreaterThan(0);
 }finally{sim.dispose();}
});

test('a fixed rear clip uses the original inclusive OR test for an in-range target',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const task=newScriptDriveBy({kind:'point',x:0,y:.5,z:-10},50,100,true,6);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>0};
 try{
  for(let i=0;i<30;i++)stepScriptDriveBy(task,car,info,1,1/60,world);
  expect(task.aimSide).toBe('back');
  expect(task.shots).toBeGreaterThan(0);
 }finally{sim.dispose();}
});

test('a seated gunner follows the moving upper spine with the torso between shots',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const position={x:10,y:0,z:0},spine={x:10,y:2,z:-3};
 const task=newScriptDriveBy({kind:'ped',handle:42,offset:{x:0,y:0,z:0}},50,0,true,8);
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],entityTarget:()=>({position,health:100}),
  pedShotPosition:()=>spine,hitPed:()=>false,bulletLine:()=>null,random:()=>0};
 const tick=()=>stepScriptDriveBy(task,car,info,1,1/60,world);
 try{
  for(let i=0;i<7;i++)tick();
  expect(task.torso).toBeUndefined();
  for(let i=0;i<20;i++)tick();
  expect(task.torso).toMatchObject({side:true,pitch:0,yaw:expect.closeTo(Math.atan2(3,10),5)});
  spine.z=3;
  tick();
  expect(task.torso!.yaw).toBeGreaterThan(-Math.atan2(3,10));
  for(let i=0;i<20;i++)tick();
  expect(task.torso!.yaw).toBeCloseTo(-Math.atan2(3,10),5);
  expect(task.shots).toBe(0);
 }finally{sim.dispose();}
});

test('invalid drive-by shooters finish before resolving a target',()=>{
 const entityTarget=vi.fn(()=>undefined);
 const step=(group:number,seat:number|'driver',health=100,weapon=info)=>{
  const car={car:{body:{isValid:()=>true}},assets:{handling:{values:{animationGroup:group}}}} as any;
  const task=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},40,100,true);
  task.firing=true;
  stepScriptDriveBy(task,car,weapon,1,1/30,{entityTarget} as any,{seat,health});
  return task;
 };
 for(const group of [14,15,16,17,18])expect(step(group,0)).toMatchObject({finished:true,firing:false});
 expect(step(13,1).finished).toBe(true);
 expect(step(0,0,.99).finished).toBe(true);
 expect(step(0,0,100,{...info,fire:'melee'}).finished).toBe(true);
 expect(entityTarget).not.toHaveBeenCalled();
 expect(step(13,'driver').finished).toBe(false);
 expect(step(13,0,1).finished).toBe(false);
 expect(step(0,2).finished).toBe(false);
 expect(entityTarget).toHaveBeenCalledTimes(3);
});

test('an attached gunner uses the issue clock and can still attack at the exact deadline',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const car={car:{body}} as any;
 let now=12400;
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,random:()=>.5,
  gameTimeMs:()=>now,entityTarget:()=>({position:{x:13,y:4,z:5},health:100})};
 const attack=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},Infinity,90,false);
 attack.attachedSeconds=4;
 attack.attachedStartedMs=8400;
 const step=()=>stepScriptDriveBy(attack,car,info,1,1/30,world);
 try{
  step();expect(attack.finished).toBe(false);
  now++;step();expect(attack.finished).toBe(true);
 }finally{sim.dispose();}
});

test('a timed attached gunner fires from the attachment and stops when the script timer expires',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const car={car:{body}} as any,origins:number[][]=[];
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,random:()=>.5,
  riderPosition:()=>({x:3,y:4,z:5}),entityTarget:()=>({position:{x:13,y:4,z:5},health:100}),
  bulletLine:from=>{origins.push([from.x,from.y,from.z]);return null;}};
 const attack=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},Infinity,90,false);
 attack.attachedSeconds=4;
 const gun={ammo:60},step=()=>stepScriptDriveBy(attack,car,info,1,1/30,world,undefined,gun);
 try{
  for(let i=0;i<118;i++)step();
  expect(attack.finished).toBeFalsy();
  expect(origins[0]).toEqual([3,4.5,5]);
  expect(gun.ammo).toBeLessThan(60);
  for(let i=0;i<5;i++)step();
  expect(attack.finished).toBe(true);
  const left=gun.ammo;
  for(let i=0;i<90;i++)step();
  expect(gun.ammo).toBe(left);
 }finally{sim.dispose();}
});

test('an attached gunner fires on the weapon marker and uses the on-foot burst size',()=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const car={car:{body}} as any,gun=nativeWeaponInfo(data,29,1)!;
 const world:ScriptDriveByWorld={...pointOnly,sim,cars:()=>[],hitPed:()=>false,random:()=>0,
  riderPosition:()=>({x:3,y:4,z:5}),entityTarget:()=>({position:{x:13,y:4,z:5},health:100}),
  bulletLine:()=>null};
 try{
  for(const rate of [40,70]){
   const attack=newScriptDriveBy({kind:'ped',handle:1,offset:{x:0,y:0,z:0}},Infinity,rate,false);
   attack.attachedSeconds=Infinity;
   attack.sight={checkAfterMs:10000,clear:true};
   const step=(dt:number)=>stepScriptDriveBy(attack,car,gun,1,dt,world);
   step(gun.loop.fire);
   expect(attack.shotThisStep).toBe(false);
   step(.001);
   expect(attack.shotThisStep).toBe(true);
   expect(attack.gun.burstLeft).toBe(Math.trunc(4*rate/30)-1);
  }
 }finally{sim.dispose();}
});

test.each([30,50,60])('a drive-by at %i Hz waits for entry and re-aims when the firing window changes',hz=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()),car={car:{body}} as any;
 const task=newScriptDriveBy({kind:'ped',handle:42,offset:{x:0,y:0,z:0}},150,100,true,8);
 const position={x:0,y:.5,z:-10},times:number[]=[];
 // A near-maximum draw at frequency 100 leaves almost no attack delay.
 // The LOS gate stays closed for the first second, independent of the pose.
 const world:ScriptDriveByWorld={sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>.99999,
  entityTarget:()=>({position,health:100}),buildingSightClear:()=>true,onShot:()=>times.push(task.seconds)};
 const dt=1/hz,tick=()=>stepScriptDriveBy(task,car,info,1,dt,world);
 try{
  for(let i=0;i<hz-1;i++)tick();
  expect(task.aimSide).toBeUndefined();
  expect(task.poseSeconds).toBe(0);
  for(let i=0;i<hz&&!times.length;i++)tick();
  expect(task.aimSide).toBe('front');
  expect(times[0]).toBeGreaterThanOrEqual(1+.3-dt-1e-6);
  expect(times[0]).toBeLessThan(1+.3+2*dt);
  expect(task.gun.burstLeft).toBeGreaterThan(0);
  // Switch just before the next marker. The current burst cannot fire
  // straight through the new window. ManageAnim resets to the aim frame.
  for(let i=0;i<Math.floor(.11*hz);i++)tick();
  const changed=task.seconds;
  Object.assign(position,{x:10,z:0});tick();
  expect(task.gun.burstLeft).toBe(0);
  expect(task.aimSide).toBe('right');
  expect(task.poseSeconds).toBeCloseTo(.2667,4);
  for(let i=0;i<hz&&times.length<2;i++)tick();
  // The new clip blends at 4/s. ManageAnim must return true (>90%)
  // before ProcessPed can restart the animation, even with a 100ms timer.
  expect(times[1]-changed).toBeGreaterThanOrEqual(.9/4+1/30-1e-6);
  expect(times[1]-changed).toBeLessThan(.9/4+1/30+2*dt);
 }finally{sim.dispose();}
});

test.each([[25,15],[26,15],[27,8]])('a rider fires one shell of weapon %i and damages only the first victim with its %i pellets',(type,count)=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const task=newScriptDriveBy({kind:'point',x:12,y:.75,z:0},40,100,true,1);
 const gun=nativeWeaponInfo(data,type,1)!,weapon={ammo:1};
 const hitPed=vi.fn(()=>true),onShot=vi.fn(),lines=vi.fn((_from:unknown,_dir:unknown,_range:number,exclude:RAPIER.RigidBody)=>{
  expect(exclude).toBe(body);
  return {collider:{handle:lines.mock.calls.length===2?78:77,parent:()=>null},timeOfImpact:8,pedPiece:3} as any;
 });
 const world={...pointOnly,sim,cars:()=>[],hitPed,bulletLine:lines,onShot,random:()=>.5};
 try{
  for(let i=0;i<120&&!task.shots;i++)stepScriptDriveBy(task,{car:{body}} as any,gun,1,1/30,world,{seat:0},weapon);
  expect(onShot).toHaveBeenCalledOnce();expect(weapon.ammo).toBe(0);
  expect(lines).toHaveBeenCalledTimes(count);
  expect(hitPed).toHaveBeenCalledOnce();
  expect(hitPed).toHaveBeenCalledWith(77,(count-1)*gun.damage,type,expect.anything(),expect.anything(),3,expect.anything());
 }finally{sim.dispose();}
});

test.each([true,false])('a shotgun counts pellets on an exposed rider and keeps an occupant transfer single (direct %s)',direct=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const task=newScriptDriveBy({kind:'point',x:12,y:.75,z:0},40,100,true,1);
 const gun=nativeWeaponInfo(data,25,1)!,hit=vi.fn();
 let rays=0;
 const world={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>.5,
  seatedShot:()=>({t:8,direct,victim:++rays===2?2:1,hit})};
 try{
  for(let i=0;i<120&&!task.shots;i++)stepScriptDriveBy(task,{car:{body}} as any,gun,1,1/30,world,{seat:0});
  expect(hit).toHaveBeenCalledOnce();expect(hit).toHaveBeenCalledWith((direct?14:1)*gun.damage,25);
  expect(rays).toBe(direct?15:1);
 }finally{sim.dispose();}
});

test.each([[0,false,'right'],[1,true,'left'],[2,false,'right'],[3,false,'left'],[3,true,'right'],['driver',true,'right']] as const)(
 'a passenger in seat %s uses the vehicle door before the task side %s', (seat,fallback,side)=>{
  const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const d=newScriptDriveBy({kind:'point',x:12,y:.75,z:0},40,100,fallback);
  const world={...pointOnly,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>0};
  try{
   stepScriptDriveBy(d,{car:{body}} as any,info,1,1/30,world,{seat});
   expect(d.side).toBe(side);
   expect(d.aimSide).toBe('right');
  }finally{sim.dispose();}
 });

test.each([30,50,60])('a scripted passenger returns to the seat before releasing the task at %i Hz',hz=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const d=newScriptDriveBy({kind:'ped',handle:3,offset:{x:0,y:0,z:0}},20,100,true);
 const position={x:12,y:.75,z:0},target={position,health:100};
 const duration=vi.fn(()=>.8);
 const world={...pointOnly,entityTarget:()=>target,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>0,carClipDuration:duration};
 const step=()=>stepScriptDriveBy(d,{car:{body}} as any,info,1,1/hz,world,{seat:0});
 try{
  for(let i=0;i<2*hz&&!d.shots;i++)step();
  expect(d.shots).toBe(1);
  position.x=21;
  step();
  expect(d.finished).toBe(false);expect(duration).toHaveBeenCalledWith('gang_drivebyrhs');
  // Re-entering range cannot revive an ending command or restart the burst.
  position.x=10;
  let frames=1;
  while(!d.finished&&frames<2*hz){
   const before=d.poseSeconds;
   step();frames++;
   expect(d.poseSeconds).toBeGreaterThanOrEqual(before);
   if(d.poseBlend!<.99)expect(d.poseSeconds).toBeCloseTo(.8);
   expect(d.shotThisStep||d.firing).toBe(false);
  }
  expect(frames/hz).toBeGreaterThanOrEqual(.75-1/hz);
  expect(frames/hz).toBeLessThanOrEqual(.75+2/hz);
  expect(d.poseBlend).toBe(0);expect(d.finished).toBe(true);expect(d.shots).toBe(1);
 }finally{sim.dispose();}
});

test.each([false,true])('a rear passenger holds aim before firing and finishes the same clip on a quad=%s',quad=>{
 const sim=new Simulation(),body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const d=newScriptDriveBy({kind:'ped',handle:3,offset:{x:0,y:0,z:0}},20,100,true);
 const target={position:{x:12,y:1,z:-2},health:100};
 const duration=vi.fn(()=>.9);
 const world={...pointOnly,entityTarget:()=>target,sim,cars:()=>[],hitPed:()=>false,bulletLine:()=>null,random:()=>0,
  riderShoulderHeight:()=>1,pillionClipDuration:duration};
 const step=()=>stepScriptDriveBy(d,{car:{body},isBike:!quad,quad,lean:.3} as any,info,1,1/60,world,{seat:0});
 try{
  for(let i=0;i<14;i++)step();
  expect(d.shots).toBe(0);
  expect(d.aimSide).toBe('right');
  expect(d.torso?.yaw).toBeGreaterThan(0);
  if(quad)expect(d.torso?.pitch).toBe(0);
  else expect(d.torso!.pitch).toBeLessThan(-.05);
  target.health=0;step();
  expect(duration).toHaveBeenCalledWith(quad?'quad_dbz':'bike_dbz','pass_driveby_rhs');
  expect(d.finished).toBe(false);
  for(let i=0;i<70;i++)step();
  expect(d.finished).toBe(true);expect(d.shots).toBe(0);
  expect(d.poseSeconds).toBe(.9);expect(d.poseBlend).toBe(0);
 }finally{sim.dispose();}
});

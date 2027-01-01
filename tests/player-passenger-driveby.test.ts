import {expect,test} from 'vitest';
import {Quaternion,Vector3} from 'three';
import {PlayerPassengerDriveBy,driveByRightSeat,scriptDriveByCarClip,passengerAimClip,passengerCameraPoint,canLeanOut,stepPassengerTorso} from '../src/simulation/passengerDriveBy';

const q=new Quaternion(),forward={x:0,y:0,z:-1};
const front=passengerAimClip('bike_dbz',false,q,forward)!;
const side=passengerAimClip('bike_dbz',false,q,{x:1,y:0,z:0})!;

test('ordinary passenger windows stay with the seat while the target moves across the roof',()=>{
 for(const fallback of [false,true]){
  expect([0,1,2,3].map(seat=>driveByRightSeat(seat,fallback))).toEqual([true,false,true,fallback]);
 }
 const clips=(seat:number)=> (['left','right'] as const).map(aimSide=>scriptDriveByCarClip({side:driveByRightSeat(seat)?'right':'left',aimSide}));
 expect(clips(1)).toEqual(['gang_drivebylhs','gang_drivebytop_lhs']);
 expect(clips(2)).toEqual(['gang_drivebytop_rhs','gang_drivebyrhs']);
});

test('passenger camera projection uses the depth of each input point and the normalized sight line',()=>{
 const camera={origin:{x:-1,y:7,z:10},direction:{x:6,y:-8,z:0}};
 expect(passengerCameraPoint(camera,{x:5,y:-1,z:-22},0).distanceTo(new Vector3(5,-1,10))).toBeLessThan(1e-12);
 expect(passengerCameraPoint(camera,{x:5,y:-1,z:-22},20).distanceTo(new Vector3(17,-17,10))).toBeLessThan(1e-12);
 expect(passengerCameraPoint(camera,camera.origin,20).distanceTo(new Vector3(11,-9,10))).toBeLessThan(1e-12);
});

test('camera and vehicle can turn through the ±π seam while looking down at a bike passenger',()=>{
 const rot=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI-.001);
 const look=(offset:number)=>new Vector3(-Math.sin(offset),-4,-Math.cos(offset)).applyQuaternion(rot);
 const bank=(angle:number)=>passengerAimClip('quad_dbz',true,rot,look(angle));
 expect(bank(.01)).toEqual({block:'quad_dbz',key:'quad_dbz:pass_driveby_fwd',clip:'pass_driveby_fwd',face:'front'});
 expect(bank(Math.PI/4-.001)?.face).toBe('front');
 expect(bank(Math.PI/4+.001)?.face).toBe('left');
 expect(bank(-Math.PI/4-.001)?.face).toBe('right');
 expect(bank(Math.PI)?.face).toBe('back');
 expect(front.key).toBe('pass_driveby_fwd');
});

test('passenger seat restrictions match CanPedLeanOut, including rear van and coach seats',()=>{
 const car=(animationGroup:number)=>({assets:{handling:{values:{animationGroup}}}} as any);
 expect(canLeanOut(car(13),0)).toBe(true);
 expect(canLeanOut(car(13),1)).toBe(false);
 for(let i=14;i<=18;i++)expect(canLeanOut(car(i),0)).toBe(false);
 for(const i of [0,1,3,4,5,6,7,8,9,10,11,12,19])expect(canLeanOut(car(i),0)).toBe(true);
});

test.each([30,60])('held fire loops once per five native frames at %i Hz',hz=>{
 const task=new PlayerPassengerDriveBy('bike_dbz',false);
 const shots:number[]=[];
 for(let i=1;i<=hz*2;i++)if(task.step(1/hz,front,true,false))shots.push(i);
 expect(shots.length).toBe(11);
 // The first 30 Hz crossing is one tick past .3 exactly. After
 // rewinding to .2667 the very next 30 Hz step is already past .3.
 expect(shots.slice(0,2)).toEqual(hz===30?[10,14]:[18,28]);
 for(let i=2;i<shots.length;i++)expect(shots[i]-shots[i-1]).toBe(hz/6);
 expect(task.blend).toBe(1);
});
test('a turn changes clip and waits for its blend, discarding the previous pending marker',()=>{
 const task=new PlayerPassengerDriveBy('bike_dbz',false);
 for(let i=0;i<9;i++)expect(task.step(1/30,front,true,false)).toBe(false);
 for(let i=1;i<=7;i++){
  expect(task.step(1/30,side,true,false)).toBe(false);
  expect(task.seconds).toBe(Math.fround(.2667));
 }
 expect(task.pose).toEqual(side);
 expect(task.step(1/30,side,true,false)).toBe(true);
});
test('a touch during streaming persists for exactly one action, and a pad lock drops it',()=>{
 const run=(blocked:boolean)=>{
  const task=new PlayerPassengerDriveBy('bike_dbz',false);
  expect(task.step(1/60,undefined,false,true)).toBe(false);
  expect(task.pose).toBeUndefined();
  if(blocked)task.suppress();
  const markers=Array.from({length:60},()=>task.step(1/60,front,false,false)).filter(Boolean);
  expect(task.seconds).toBe(Math.fround(.2667));
  return markers.length;
 };
 expect(run(false)).toBe(1);
 expect(run(true)).toBe(0);
});
test('reloading at loop end finishes the gesture, fades it and creates the next association from zero',()=>{
 const task=new PlayerPassengerDriveBy('bike_dbz',false);
 const shots:number[]=[];
 let finished=0,removed=0;
 for(let i=1;i<=50;i++){
  if(task.step(1/30,front,true,false,i>10&&i<38))shots.push(i);
  if(!finished&&task.seconds>=50/60)finished=i;
  if(!removed&&!task.pose)removed=i;
  if(i===16){expect(task.returning).toBe(true);expect(task.seconds).toBeCloseTo(16/30);}
  if(i===29){expect(task.returning).toBe(true);expect(task.blend).toBeCloseTo(1-4*4/30);}
 }
 expect(finished).toBe(25);
 expect(removed).toBe(33);
 expect(shots).toEqual([10,43,47]);
});

test('the passenger torso tracks the residual angle inside the firing sector at 3° yaw and 5° pitch per game frame',()=>{
 const at={x:0,y:0,z:0},aim={x:18,y:20,z:6},rad=Math.PI/180;
 let pose=stepPassengerTorso(undefined,side,at,1,aim,q,0);
 expect(pose.side).toBe(true);
 expect(pose.yaw).toBeCloseTo(-3*rad);
 expect(pose.pitch).toBeCloseTo(-5*rad);
 for(let i=0;i<20;i++)pose=stepPassengerTorso(pose,side,at,1,aim,q,0);
 expect(pose.yaw).toBeCloseTo(-Math.atan(1/3));
 expect(pose.pitch).toBeCloseTo(-Math.atan2(19,Math.hypot(18,6)));
 const steep=stepPassengerTorso({...pose,pitch:-54*rad},side,at,1,{x:1,y:200,z:0},q,0);
 expect(steep.pitch).toBeCloseTo(-55*rad);
});

test('only a motorcycle adds grade and side lean to passenger elevation, with pitch reversed on left and back',()=>{
 const at={x:0,y:0,z:0},hill=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.05);
 const pitch=(block:'drivebys'|'bike_dbz'|'quad_dbz',x:number,z:number)=>{
  const aim={x,y:1,z},pose=passengerAimClip(block,true,hill,aim)!;
  return stepPassengerTorso(undefined,pose,at,1,aim,hill,.07).pitch;
 };
 expect(pitch('bike_dbz',0,-10)).toBeCloseTo(.05);
 expect(pitch('bike_dbz',0,10)).toBeCloseTo(.05);
 expect(pitch('bike_dbz',-10,0)).toBeCloseTo(-.07);
 expect(pitch('bike_dbz',10,0)).toBeCloseTo(-.07);
 for(const block of ['drivebys','quad_dbz'] as const)expect(pitch(block,-10,0)).toBeCloseTo(0);
});

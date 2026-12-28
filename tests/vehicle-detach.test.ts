import {expect,test} from 'vitest';
import {nativeVehicleDetach,type NativeVehicleDetachInput} from '../src/simulation/nativeVehicleDetach';

const identity={right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
const turned={right:identity.forward,forward:{x:-1,y:0,z:0},up:identity.up};
const zero={x:0,y:0,z:0},linear={x:2,y:-3,z:4},angular={x:.25,y:.5,z:-.125};
const base:NativeVehicleDetachInput={
 parent:identity,child:turned,linear,angular,centreOfMass:{x:.4,y:.2,z:-.3},turnMass:2000,
 x:0,y:0,push:2,turn:false,
};
function near(v:typeof zero,x:number,y:number,z:number){
 expect(v.x).toBeCloseTo(x,5);expect(v.y).toBeCloseTo(y,5);expect(v.z).toBeCloseTo(z,5);
}

test('zero-push 0684 inherits the parent translation and retains child spin, even with script angles',()=>{
 expect(nativeVehicleDetach({...base,x:Math.PI/9,y:-Math.PI,push:0})).toEqual({linear,angular});
});

test('the parent carries both signed 0684 rotations into world space before adding the push',()=>{
 const r=nativeVehicleDetach({...base,parent:turned,x:Math.PI/6,y:-Math.PI/3,push:1});
 near(r.linear,2-50*Math.sqrt(3)/4,-3+50*Math.sqrt(3)/2,4+12.5);
 expect(r.angular).toEqual(angular);
});

test('an ordinary tip launches forward on the inclined carrier at one native unit',()=>{
 const parent={right:identity.right,forward:{x:0,y:.6,z:.8},up:{x:0,y:-.8,z:.6}};
 const r=nativeVehicleDetach({...base,parent,push:1});
 near(r.linear,2,27,44);
 expect(r.angular).toEqual(angular);
});

test('turn force uses the rotated local centre, the child turn mass and the push alone',()=>{
 // World COM (-.2, .4, -.3), lever (.2, .6, .3), force (0, 2, 0).
 const r=nativeVehicleDetach({...base,turn:true});
 near(r.linear,2,97,4);
 near(r.angular,.25-.6*50/2000,.5,-.125+.4*50/2000);
 const centred=nativeVehicleDetach({...base,turn:true,centreOfMass:zero});
 near(centred.angular,.25,.5,-.125);
});

test.each([0x10,0x40])('turn-disabled or infinite-mass flag %i leaves the linear push intact',flags=>{
 const r=nativeVehicleDetach({...base,turn:true,flags});
 near(r.linear,2,97,4);
 expect(r.angular).toEqual(angular);
});

test('bit 5 suppresses the vertical component only in the lever and force',()=>{
 const r=nativeVehicleDetach({...base,turn:true,flags:0x20,x:Math.PI/6});
 near(r.linear,2,-3+50*Math.sqrt(3),54);
 near(r.angular,.25-.3*Math.sqrt(3)/40,.5,-.125+.2*Math.sqrt(3)/40);
});

test('only collision-force bit 2 stops both velocities on a vehicle release',()=>{
 expect(nativeVehicleDetach({...base,turn:true,flags:4})).toEqual({linear:zero,angular:zero});
 expect(nativeVehicleDetach({...base,turn:true,flags:0x2008})).toEqual(nativeVehicleDetach({...base,turn:true}));
});

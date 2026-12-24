import {expect,test} from 'vitest';
import {stepBikeLean,bikeRoadRight,bikeLeanDrop,bikeRiderLean,quadRiderLean} from '../src/simulation/nativeBikeLean';
import {knockOffForce,knocksOffRider,riderLosesBalance} from '../src/simulation/nativeBikeKnockOff';

import reference from './fixtures/bike-lean.json';

const vector=([x,y,z]:number[])=>({x,y,z});
test('CBike lean matches the mobile tyre, suspension, still and airborne frames',()=>{
 for(const {input,lean} of reference.frames){
  const {mode}=input;
  if(mode!=='ground'&&mode!=='air'&&mode!=='empty')throw Error('Invalid reference mode');
  expect(stepBikeLean({...input,mode,before:vector(input.before),after:vector(input.after),right:vector(input.right)}),
   JSON.stringify(input)).toBeCloseTo(lean,6);
 }
});

test('the projected right axis excludes acceleration along the slope or into the road',()=>{
 const axis=bikeRoadRight({x:0,y:.8,z:.6},{x:-.6,y:0,z:.8});
 expect(Math.hypot(axis.x,axis.y,axis.z)).toBeCloseTo(1);
 expect(axis.x).toBeGreaterThan(0);
 expect(.8*axis.y+.6*axis.z).toBeCloseTo(0);
 expect(-.6*axis.x+.8*axis.z).toBeCloseTo(0);
});

test('lean drops the body by (1-cos) and limits the rider pose',()=>{
 // (1-cos(48°)) * BMX min.y ≈ -.33 * -.94.
 expect(bikeLeanDrop(48*Math.PI/180,-.94)).toBeCloseTo((1-Math.cos(48*Math.PI/180))*-.94,10);
 expect(bikeLeanDrop(0,-.94)).toBeCloseTo(0,10);
 expect(bikeRiderLean(48*Math.PI/180,43)).toBe(1);
 expect(bikeRiderLean(0,43)).toBe(0);
});

test('knock-off force follows DamageKnockOffRider',()=>{
 const headOn={intensity:16,mass:100,player:true,skill:0,dir:{fwd:-1,up:0,right:0},upZ:1,sanchez:false,quad:false};
 // 16/100*800*.75 = 96; |fwd|*fwdWeight .6 → 57.6: a bump, not a knock-off.
 expect(knockOffForce(headOn)).toBeCloseTo(57.6,6);
 expect(knocksOffRider(knockOffForce(headOn))).toBe(false);
 // A 22 m/s wall stop clears 75.
 expect(knocksOffRider(knockOffForce({...headOn,intensity:22}))).toBe(true);
 // The Sanchez resists (.65 fwd weight); the early-out zeroes small hits.
 expect(knockOffForce({...headOn,intensity:22,sanchez:true})).toBeLessThan(knockOffForce({...headOn,intensity:22}));
 expect(knockOffForce({...headOn,intensity:1})).toBe(0);
 expect(knocksOffRider(75)).toBe(false);expect(knocksOffRider(75.01)).toBe(true);
 // Upside down (up.z<0) weights the impact at 5.
 expect(knockOffForce({...headOn,intensity:16,upZ:-1})).toBeCloseTo(96*5,6);
});

test('CQuadBike::ProcessAI eases the rider toward the full anim lean on the steered side, the body staying level',()=>{
 // QUAD's bike handling: full anim lean 43 degrees, desLean 0.88 (the value is kept each frame).
 const full=Math.fround(Math.fround(43)*Math.fround(Math.PI/180)),lock=35*Math.PI/180;
 let lean=0;for(let i=0;i<500;i++)lean=quadRiderLean(lean,-lock,35,full,.88,1);
 expect(lean).toBeCloseTo(43*Math.PI/180,6);
 // One frame from rest moves 12% of the way; steering left leans left.
 expect(quadRiderLean(0,lock,35,full,.88,1)).toBeCloseTo(-.12*43*Math.PI/180,6);
 // Hands off, it decays by 0.88 a frame.
 expect(quadRiderLean(.5,0,35,full,.88,1)).toBeCloseTo(.44,6);
});
test('a head-on impact coming steeply from above weights the forward axis by its world z (CBike::DamageKnockOffRider)',()=>{
 // A nose-down bike meeting the ground: the impact runs along the bike's forward axis but points nearly straight up.
 const steep={intensity:16,mass:100,player:true,skill:0,dir:{fwd:-.95,up:.3,right:0},upZ:.3,sanchez:false,quad:false};
 // 96 × (0.95 × 0.6 + 0.3 × 0.05) against 96 × (0.95 × (7 × 0.95² + 0.6) + 0.3 × 0.05).
 expect(knockOffForce(steep)).toBeCloseTo(96*(.95*.6+.3*.05),6);
 expect(knockOffForce({...steep,worldZ:.95})).toBeCloseTo(96*(.95*(7*.95*.95+.6)+.3*.05),6);
 expect(knocksOffRider(knockOffForce(steep))).toBe(false);
 expect(knocksOffRider(knockOffForce({...steep,worldZ:.95}))).toBe(true);
});

test('spin uses all three components and scales with skill even in midair',()=>{
 const air={turn:{x:.3,y:0,z:0},skill:0,forwardSpeed:0,maxReverseVelocity:-.1,upZ:-1,
  collisionAge:Infinity,quad:true,contactWheels:0,driveBy:false};
 expect(riderLosesBalance(air)).toBe(false);
 expect(riderLosesBalance({...air,turn:{x:.2,y:.2,z:.2}})).toBe(true);
 expect(riderLosesBalance({...air,turn:{x:.2,y:.2,z:.2},skill:1})).toBe(false);
});
test('fast reverse requires contact or a recent upside-down impact, with twice the limit on quads',()=>{
 const reversing={turn:{x:0,y:0,z:0},skill:0,forwardSpeed:-.36,maxReverseVelocity:-.1,upZ:1,
  collisionAge:Infinity,quad:false,contactWheels:1,driveBy:false};
 expect(riderLosesBalance(reversing)).toBe(true);
 expect(riderLosesBalance({...reversing,skill:1})).toBe(false);
 expect(riderLosesBalance({...reversing,quad:true})).toBe(false);
 expect(riderLosesBalance({...reversing,quad:true,forwardSpeed:-.71})).toBe(true);
 const air={...reversing,contactWheels:0,upZ:-.51,collisionAge:.099};
 expect(riderLosesBalance(air)).toBe(true);
 expect(riderLosesBalance({...air,collisionAge:.1})).toBe(false);
 expect(riderLosesBalance({...air,upZ:-.5})).toBe(false);
 expect(riderLosesBalance({...air,forwardSpeed:1})).toBe(false);
});
test('only NEVER protects the rider and EASY uses a strict lower threshold',()=>{
 const hit={intensity:24,mass:100,player:false,skill:1,dir:{fwd:-1,up:0,right:0},upZ:1,sanchez:false,quad:false};
 expect(knockOffForce(hit)).toBeCloseTo(46.08);
 expect(knockOffForce({...hit,mode:2})).toBeCloseTo(115.2);
 expect(knockOffForce({...hit,mode:2,player:true})).toEqual(knockOffForce({...hit,player:true}));
 expect(knocksOffRider(100,1)).toBe(false);
 expect(knocksOffRider(75,2)).toBe(false);
 expect(knocksOffRider(76,2)).toBe(true);
 expect(knocksOffRider(20,3)).toBe(false);
 expect(knocksOffRider(21,3)).toBe(true);
});

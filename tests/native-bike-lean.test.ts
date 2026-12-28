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
 // ARM64 6b59d0–6b5a48 uses raw intensity × 800 / mass, then 0x3ed70a3d for player status.
 expect(knockOffForce(headOn)).toBeCloseTo(32.256,4);
 expect(knockOffForce({...headOn,skill:1})).toBeCloseTo(16.128,4);
 expect(knockOffForce({...headOn,skill:1,dir:{fwd:1,up:0,right:0}})).toBeCloseTo(6.4512,4);
 expect(knocksOffRider(knockOffForce(headOn))).toBe(false);
 expect(knocksOffRider(knockOffForce({...headOn,intensity:22}))).toBe(false);
 expect(knocksOffRider(knockOffForce({...headOn,intensity:38}))).toBe(true);
 expect(knockOffForce({...headOn,sanchez:true})).toBeCloseTo(32.256*.65,4);
 expect(knockOffForce({...headOn,intensity:1})).toBe(0);
 expect(knocksOffRider(75)).toBe(false);expect(knocksOffRider(75.01)).toBe(true);
 // Upside down (up.z<0) weights the impact at 5.
 expect(knockOffForce({...headOn,upZ:-1})).toBeCloseTo(53.76*5,4);
});

test('ARM64 knock-off comparisons at 6b5a68, 6b5cc4 and 6b5ce8 are strict at the next float32 step',()=>{
 const force=(bits:number)=>knockOffForce({intensity:new Float32Array(new Uint32Array([bits]).buffer)[0],
  mass:100,player:true,skill:0,dir:{fwd:-1,up:0,right:0},upZ:1,sanchez:false,quad:false});
 // First compare unweighted force to 10, then compare the directional score to 75 or EASY's 20.
 expect(force(0x403e79e8)).toBe(0);
 expect(force(0x403e79e9)).toBeGreaterThan(6);
 for(const [bits,threshold,mode] of [[0x4214cf3d,75,0],[0x411ebaec,20,3]] as const){
  expect(force(bits)).toBe(threshold);
  expect(knocksOffRider(force(bits),mode)).toBe(false);
  expect(knocksOffRider(force(bits+1),mode)).toBe(true);
 }
});

test('angled impacts use separate right and signed up weights for motorcycle, Sanchez and quad',()=>{
 const hit={intensity:16,mass:100,player:false,skill:0,dir:{fwd:0,up:-.8,right:.6},upZ:1,sanchez:false,quad:false};
 expect(knockOffForce(hit)).toBeCloseTo(128*(.45*.6+1.5*.8),4);
 expect(knockOffForce({...hit,quad:true})).toBeCloseTo(128*(.45*.6+3*.8),4);
 const rising={...hit,dir:{fwd:-.6,up:.8,right:0}};
 expect(knockOffForce(rising)).toBeCloseTo(128*(.6*.6+.05*.8),4);
 for(const flags of [{sanchez:true},{quad:true}]){
  expect(knockOffForce({...rising,...flags})).toBeCloseTo(128*(.65*.6*.6+.0375*.8),4);
 }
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
 expect(knockOffForce(steep)).toBeCloseTo(53.76*(.95*.6+.3*.05),4);
 expect(knockOffForce({...steep,worldZ:.95})).toBeCloseTo(53.76*(.95*(7*.95*.95+.6)+.3*.05),4);
 expect(knockOffForce({...steep,worldZ:.849})).toBe(knockOffForce(steep));
 expect(knocksOffRider(knockOffForce({...steep,worldZ:.85}))).toBe(true);
 expect(knocksOffRider(knockOffForce({...steep,worldZ:.95,dir:{fwd:-.85,up:.3,right:.433}}))).toBe(false);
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

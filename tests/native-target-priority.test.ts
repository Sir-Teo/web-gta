import {describe, expect, it} from 'vitest';
import {nativeTargetHeading, nativeTargetPriority, nativeTargetScore} from '../src/input/nativeTargetPriority';

const f=Math.fround;
const origin={x:0,y:0,z:0};
const east={x:1,y:0,z:0};

describe('CPlayerPed::FindTargetPriority',()=>{
  it('applies mission, Families and seat weights in native order',()=>{
    expect(nativeTargetPriority({})).toBe(f(.1));
    expect(nativeTargetPriority({mission:true,pedType:7})).toBe(.25);
    expect(nativeTargetPriority({mission:true,pedType:8})).toBe(f(.06));
    const seat={mission:true,pedType:8,seated:true,vehicleBody:0};
    expect(nativeTargetPriority(seat)).toBe(f(.03));
    expect(nativeTargetPriority({...seat,inTrain:true})).toBe(f(.01));
    expect(nativeTargetPriority({...seat,attacking:true})).toBe(f(.8));
    expect(nativeTargetPriority({...seat,attacking:true,targetPriority:true})).toBe(1);
    expect(nativeTargetPriority({...seat,crew:true})).toBe(0);
  });

  it('uses the object type byte and keeps raw vehicle weights separate from ped flags',()=>{
    for(const objectType of [2,6])expect(nativeTargetPriority({objectBody:0,objectType})).toBe(f(.1));
    for(const objectType of [0,1,3,4,5,7,10,255])expect(nativeTargetPriority({objectBody:3,objectType})).toBe(f(.03));
    expect(nativeTargetPriority({vehicleBody:0,targetPriority:true})).toBe(f(.03));
  });
});

describe('CPlayerPed::EvaluateTarget',()=>{
  it('takes a renderer XZ forward and normalizes each bearing separately at the west seam',()=>{
    expect(nativeTargetHeading(east)).toBe(0);
    expect(nativeTargetHeading({x:0,z:-1})).toBe(f(Math.PI/2));
    const west={x:-1,y:0,z:0};
    const justNorth=nativeTargetHeading({x:-1,z:-.001});
    expect(nativeTargetHeading(west)).toBe(-f(Math.PI));
    expect(nativeTargetScore(origin,west,justNorth,1,30)).toBe(0);
    expect(nativeTargetScore(origin,west,nativeTargetHeading(west),1,30)).toBe(1);
  });

  it('gives full weight through one metre then scales by inverse fourth root of 3D distance',()=>{
    expect(nativeTargetScore(origin,{...east,x:.5},0,.25,1)).toBe(.25);
    expect(nativeTargetScore(origin,east,0,.25,1)).toBe(.25);
    expect(nativeTargetScore(origin,{...east,x:16},0,1,16)).toBe(.5);
    const above={x:3,y:12,z:-4};
    expect(nativeTargetScore(origin,above,Math.PI/2,.8,13)).toBe(.20837914943695068);
    expect(nativeTargetScore(origin,above,Math.PI/2,.8,12.999999)).toBe(0);
  });

  it('fuses 1 − π/4 × delta across the last two positive float32 angles',()=>{
    const limit=f(4/Math.PI), ulp=2**-23;
    expect(nativeTargetScore(origin,east,limit-ulp,.25,2)).toBe(2.6535321495657627e-8);
    expect(nativeTargetScore(origin,east,limit,.25,2)).toBe(3.1286315760326033e-9);
    expect(nativeTargetScore(origin,east,limit+ulp,.25,2)).toBe(0);
  });

  // Independent reference using float-rounded atan, sqrtf and fmaf in the ARM64 operation order.
  it.each([
    [{x:2059.581,y:13.625,z:1732.01},{x:2078.38,y:15.99,z:1712.278},.875,.03,.012444076128304005],
    [{x:208.359,y:144.287,z:772.741},{x:196.471,y:147.309,z:785.433},-2.27,.06,.02804264985024929],
    [{x:-13.625,y:4.625,z:-2.875},{x:-18.8,y:9.625,z:-28.411},1.09,.25,.05126003175973892],
  ] as const)('matches an off-axis world-space case %#',(p,q,bearing,priority,expected)=>{
    expect(nativeTargetScore(p,q,bearing,priority,45)).toBe(expected);
  });
});

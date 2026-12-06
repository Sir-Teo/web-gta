import {expect,test} from 'vitest';
import {motorcycleWheelBasis,stepMotorcycleTyre} from '../src/simulation/nativeMotorcycleTires';

const vec=(x:number,y:number,z:number)=>({x,y,z});
const flat={right:vec(1,0,0),forward:vec(0,1,0)};
const ordinary={
 chassis:flat,rear:false,gas:0,thrust:0,brake:0,coastBrake:Math.fround(.9/500),sideGrip:1,
 timeStep:.25,previousState:0 as const,skidding:false,mode:0 as const,mass:500,turnMass:160,
};

test('native front steering projects the signed wheel angle onto the road',()=>{
 const normal=vec(0,-.6,.8),basis=motorcycleWheelBasis(flat,normal,.25);
 expect(basis.forward.x).toBeLessThan(0);
 expect(basis.forward.y).toBeGreaterThan(0);
 expect(basis.forward.y*normal.y+basis.forward.z*normal.z).toBeCloseTo(0,6);
 expect(basis.right.x).toBeGreaterThan(0);
});

test('braking a steered front tyre matches the iOS ARM64 capture',()=>{
 const result=stepMotorcycleTyre({...ordinary,skidding:true,brake:.017000000923871994,
  forward:vec(.04997916892170906,.9987502694129944,0),right:vec(.9987502694129944,-.04997916892170906,0),
  relativeSpeed:vec(-.02726181596517563,.6444984078407288,.022334810346364975),adhesion:.01473812572658062,tractionLoss:.7397661209106445,
  point:vec(0,.699999988079071,-.35194161534309387),centerOfMass:vec(.014999999664723873,.05000000074505806,.10000000149011612),
  motion:{linear:vec(0,.10974045097827911,-.02405480481684208),angular:vec(.029014555737376213,-.011038287542760372,.0015938880387693644)},
 });
 expect(result).toEqual({state:3,skidding:true,motion:{
  linear:vec(.00011519175313878804,.10701719671487808,-.02405480481684208),
  angular:vec(.023479823023080826,-.011064188554883003,.001609229831956327),
 }});
});

test('rear thrust and sideways slip feed the native motion without the front axle pitch force during reverse',()=>{
 const result=stepMotorcycleTyre({...ordinary,rear:true,mode:1,timeStep:.8333333134651184,sideGrip:.550000011920929,
  gas:-.30000001192092896,thrust:-.0012000000569969416,previousState:1,
  forward:vec(0,.9553365111351013,.29552021622657776),right:vec(1,0,0),
  relativeSpeed:vec(.02995206043124199,.8230269551277161,.016030170023441315),adhesion:.030556323006749153,tractionLoss:.5208540558815002,
  point:vec(0,-1.100000023841858,-.49925461411476135),centerOfMass:vec(.014999999664723873,.05000000074505806,.10000000149011612),
  motion:{linear:vec(0,.1881665587425232,-.06659092754125595),angular:vec(-.020359966903924942,.012356736697256565,-.008416743017733097)},
 });
 expect(result).toEqual({state:2,skidding:true,motion:{
  linear:vec(-.007264875806868076,.1870248168706894,-.06694410741329193),
  angular:vec(-.020359966903924942,.012773919850587845,-.013214346021413803),
 }});
});

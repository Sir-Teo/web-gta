import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import type {Vec3} from '../src/core/math';
import {aircraftImpactIntensity,strongestAircraftVehicleImpact,type AircraftImpactMotion} from '../src/simulation/nativeAircraftImpact';

beforeAll(async()=>{await RAPIER.init();});

const zero={x:0,y:0,z:0},left={x:-1,y:0,z:0},right={x:1,y:0,z:0};
const heli:AircraftImpactMotion={mass:5000,turnMass:30000,center:left,move:{...zero,x:20},turn:zero};
const car:AircraftImpactMotion={mass:1500,turnMass:3000,center:right,move:{...zero,x:5},turn:zero};

test('common motion cancels, and reversing the participants reverses the contact normal',()=>{
 const hit=aircraftImpactIntensity(heli,car,zero,left)!;
 const expected=Math.fround((20-5)/50*1.05/(1/5000+1/1500));
 expect(hit).toEqual({intensity:expected,otherIntensity:expected});
 expect(aircraftImpactIntensity(car,heli,zero,right)).toEqual(hit);
 expect(aircraftImpactIntensity(heli,car,zero,right)).toBeUndefined();
 expect(aircraftImpactIntensity(heli,{...car,move:heli.move},zero,left)).toBeUndefined();
});

test.each([[false,false],[true,false],[false,true],[true,true]])(
 'both rotations contribute at the shared point, with heavy aircraft %s and heavy target %s',(heavyA,heavyB)=>{
 const a={...heli,center:{...left,y:-2},move:zero,turn:{...zero,z:-4},heavy:heavyA};
 const b={...car,center:{...right,z:-3},move:zero,turn:{...zero,y:-2},heavy:heavyB};
 // Although neither COM translates, the point closes at 8 + 6 m/s.
 // The perpendicular lever arms have lengths 2 and 3, respectively.
 const inverseA=(1/5000+4/30000)/(heavyA?2:1);
 const inverseB=(1/1500+9/3000)/(heavyB?2:1);
 const expected=Math.fround(14/50*1.05/(inverseA+inverseB));
 expect(aircraftImpactIntensity(a,b,zero,left)).toEqual({intensity:expected,otherIntensity:expected});
 expect(aircraftImpactIntensity({...a,turn:{...zero,z:4}},b,zero,left)).toBeUndefined();
});

test('a boat contributes .1 elasticity, with independent rebound suppression on each side',()=>{
 const boat={...car,elasticity:.1},base=15/50/(1/5000+1/1500);
 const rebound=Math.fround(base*1.075),inelastic=Math.fround(base);
 expect(aircraftImpactIntensity(heli,boat,zero,left)).toEqual({intensity:rebound,otherIntensity:rebound});
 const wall={...boat,hitWall:true};
 expect(aircraftImpactIntensity(heli,wall,zero,left)).toEqual({intensity:rebound,otherIntensity:inelastic});
 expect(aircraftImpactIntensity(wall,heli,zero,right)).toEqual({intensity:inelastic,otherIntensity:rebound});
});

function contacts(points:Vec3[],impulses:number[]){
 return {numSolverContacts:()=>points.length,solverContactPoint:(i:number)=>points[i],
  numContacts:()=>impulses.length,contactImpulse:(i:number)=>impulses[i]};
}

test('solver impulses confirm contact, but each point competes by native intensity and the first tie survives',()=>{
 const points=[{...zero,y:4},zero,{...zero,x:.1}];
 const best=strongestAircraftVehicleImpact(heli,car,contacts(points,[9000,0,0]),left,0)!;
 expect(best.point).toBe(zero);
 expect(best.intensity).toBe(Math.fround(.3*1.05/(1/5000+1/1500)));
 expect(strongestAircraftVehicleImpact(heli,car,contacts(points,[0,.01,0]),left,0)).toEqual(best);
 expect(strongestAircraftVehicleImpact(heli,car,contacts(points,[0,0,0]),left,0)).toBeUndefined();
 expect(strongestAircraftVehicleImpact(heli,car,contacts([],[1]),left,0)).toBeUndefined();
 expect(strongestAircraftVehicleImpact(heli,car,contacts(points,[1]),left,best.intensity)).toBeUndefined();
 expect(strongestAircraftVehicleImpact(heli,car,contacts(points,[1]),right,0)).toBeUndefined();
});

test('a real Rapier pair uses pre-solver speeds without applying the collision twice',()=>{
 const world=new RAPIER.World(zero);
 onTestFinished(()=>world.free());
 const install=({center,move,mass,turnMass}:AircraftImpactMotion)=>{
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(center.x,center.y,center.z)
   .setAdditionalMassProperties(mass,zero,{x:turnMass,y:turnMass,z:turnMass},{...zero,w:1}));
  const collider=world.createCollider(RAPIER.ColliderDesc.ball(1).setDensity(0),body);
  body.recomputeMassPropertiesFromColliders();
  body.setLinvel(move,true);
  return {body,collider};
 };
 const a=install(heli),b=install(car);
 world.step();
 const va=a.body.linvel(),vb=b.body.linvel();
 expect(va.x).toBeLessThan(heli.move.x);
 expect(vb.x).toBeGreaterThan(car.move.x);
 let best:ReturnType<typeof strongestAircraftVehicleImpact>;
 world.contactPair(a.collider,b.collider,(manifold,flipped)=>{
  const n=manifold.normal(),normal=flipped?n:{x:-n.x,y:-n.y,z:-n.z};
  best=strongestAircraftVehicleImpact(heli,car,manifold,normal,0);
 });
 expect(best!).toMatchObject(aircraftImpactIntensity(heli,car,zero,left)!);
 expect(a.body.linvel()).toEqual(va);
 expect(b.body.linvel()).toEqual(vb);
});

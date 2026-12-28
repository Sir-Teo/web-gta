import {readFileSync} from 'node:fs';
import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldBoat} from '../src/simulation/WorldBoat';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>{await RAPIER.init();});
const weaponsData=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const draws=[.75,.125,.875,0,.625,.25];
// Independent f32 replay of the two native 6fa960–9ec triples. The nearest
// target for each controlled barrel is (±7,24,0) from it in native XYZ.
const aimed=[
 [.3207949697971344,.02328350581228733,-.946862518787384],
 [-.32923704385757446,-.014525163918733597,-.9441355466842651],
];
const unaimed=[
 [.06571126729249954,.049283452332019806,-.9966208338737488],
 [-.1156737357378006,-.02891843393445015,-.9928661584854126],
];

function setup(modelId:520|425,controlled:boolean){
 const sim=new Simulation();
 sim.playerCollider.setEnabled(false);
 sim.player.position={x:0,y:99,z:-50};
 const body=(x:number,y:number,z:number)=>sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,y,z));
 const jet=modelId===520;
 const plane={body:jet?body(0,100,0):body(0,101.3,-.2),modelId,helicopter:!jet,occupied:controlled,
  scriptStatus:controlled?0:3,health:1000,armed:true,weaponSelection:0,planePilot:controlled?undefined:{mission:63},
  gunPosition:()=>[1,5,0],assets:{collision:{bounds:{radius:6}}}} as unknown as WorldPlane;
 // Include real bodies for the aim query but no blocking geometry. onTrace
 // then exposes the complete minigun range, even when the aim was adjusted.
 const boats=new Set((jet?[8,-8]:[7]).map(x=>({body:body(x,100,-29)} as WorldBoat)));
 const weapons=new WeaponSystem(sim,()=>undefined,()=>({cars:new Set(),boats,planes:new Set([plane])}));
 weapons.installNative(weaponsData);
 let index=0;
 const trace=vi.fn(),gunshot=vi.fn(),random=vi.fn(()=>draws[index++]);
 weapons.onTrace=trace;
 weapons.fx={ready:true,gunshot,explosion:vi.fn(),bulletHit:vi.fn(),areaEffect:vi.fn()};
 weapons.vehicleGunRandom=random;
 const check=(i:number,x:number)=>{
  const [dx,dy,dz]=(controlled?aimed:unaimed)[i];
  const from={x,y:100,z:-5};
  expect(trace.mock.calls[i][0]).toMatchObject(from);
  expect(trace.mock.calls[i][1]).toMatchObject({x:x+75*dx,y:100+75*dy,z:-5+75*dz});
  const [muzzle,forward,weapon]=gunshot.mock.calls[i];
  expect(muzzle).toMatchObject(from);
  expect(forward).toMatchObject({x:0,y:0,z:-1});
  expect(weapon).toBe(38);
 };
 return {weapons,plane,random,trace,gunshot,check,dispose(){weapons.dispose();sim.dispose();}};
}

test.each([true,false])('Hydra barrels aim and disperse independently, controlled=%s',controlled=>{
 const f=setup(520,controlled);
 try{
  f.weapons.tick(.02); // The dogfight task fires here for an AI pilot.
  if(controlled)expect(f.weapons.fireAircraft(f.plane)).toBe(true);
  expect(f.random).toHaveBeenCalledTimes(6);
  f.check(0,1);f.check(1,-1);
  expect(f.weapons.pointLights.map(l=>l.position)).toEqual([[1,5,100],[-1,5,100]]);
  f.weapons.tick(.017);
  if(controlled)expect(f.weapons.fireAircraft(f.plane)).toBe(false);
  expect(f.random).toHaveBeenCalledTimes(6);
  expect(f.trace).toHaveBeenCalledTimes(2);
  expect(f.gunshot).toHaveBeenCalledTimes(2);
 }finally{f.dispose();}
});

test.each([true,false])('0541 Hunter uses the same status-dependent spread and no draws at cooldown equality, controlled=%s',controlled=>{
 const f=setup(425,controlled);
 try{
  const matrix={position:{x:0,y:.2,z:101.3},right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
  const fire=(ms:number)=>f.weapons.fireHunterGun(f.plane,f.plane.body,matrix,ms,1,controlled);
  expect(fire(150)).toBe(false);
  expect(f.random).not.toHaveBeenCalled();
  expect(fire(151)).toBe(true);
  f.check(0,0);
  expect(fire(301)).toBe(false);
  expect(f.random).toHaveBeenCalledTimes(3);
  expect(f.trace).toHaveBeenCalledTimes(1);
  expect(f.gunshot).toHaveBeenCalledTimes(1);
 }finally{f.dispose();}
});

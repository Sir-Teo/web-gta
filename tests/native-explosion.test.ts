import {describe,expect,it,vi} from 'vitest';
import {EXPLOSION,explosionDirection,explosionFalloff,explosionOnObject,explosionOnPed,explosionOnVehicle,explosionParams,explosionUnfreezes} from '../src/combat/nativeExplosion';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

it.each([
 {type:'car',rotation:{x:0,y:0,z:0,w:1},draws:[0,32767,0],at:{x:8.5,y:19,z:27}},
 {type:'car',rotation:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},draws:[32767,0,32767],at:{x:11.5,y:14,z:30}},
 {type:'mtruck',rotation:{x:0,y:0,z:0,w:1},draws:[0,32767,0],at:{x:9.8,y:19,z:29.6}},
])('places a $type wreck explosion using its body axes and world height',({type,rotation,draws,at})=>{
 const car={modelId:412,pendingExplosion:true,assets:{vehicle:{type},collision:{bounds:{max:[2,4,2]}}},
  car:{body:{translation:()=>({x:10,y:20,z:30}),rotation:()=>rotation}}};
 const explode=vi.fn(),host=Object.assign(Object.create(WeaponSystem.prototype),{explode,fleet:()=>({cars:[car]})});
 const random=vi.spyOn(Math,'random');for(const draw of draws)random.mockReturnValueOnce(draw/32768);
 try{host.releaseExplosions();}finally{random.mockRestore();}
 expect(explode).toHaveBeenCalledOnce();
 const [position,kind,victim]=explode.mock.calls[0];
 expect([position.x,position.y,position.z]).toEqual([expect.closeTo(at.x,9),expect.closeTo(at.y,9),expect.closeTo(at.z,9)]);
 expect(kind).toBe(EXPLOSION.car);
 expect(victim).toBe(car);
});

describe('CExplosion::AddExplosion parameters',()=>{
 it('sets radius, force and damage share per type',()=>{
  expect(explosionParams(EXPLOSION.grenade)).toMatchObject({radius:9,force:300,damagePercentage:1});
  expect(explosionParams(EXPLOSION.car)).toMatchObject({radius:9,force:300,durationMs:4250});
  expect(explosionParams(EXPLOSION.aircraft)).toMatchObject({radius:25,force:600});
  expect(explosionParams(EXPLOSION.weakRocket)).toMatchObject({radius:10,force:200,damagePercentage:.2});
  expect(explosionParams(EXPLOSION.object)).toMatchObject({radius:10,force:150});
  expect(explosionParams(EXPLOSION.small)).toMatchObject({radius:3,force:90});
  // A molotov's blast has no force: TriggerExplosion never runs for it.
  expect(explosionParams(EXPLOSION.molotov).force).toBe(0);
 });
});

describe('CObject::Explode',()=>{
 function setup(){
  const weapons=new WeaponSystem({playerProofs:{explosion:true}} as ConstructorParameters<typeof WeaponSystem>[0],()=>undefined,()=>undefined);
  const blast=vi.fn(),sound=vi.fn(),fires=vi.fn();
  weapons.onExplosion=blast;weapons.onSound=sound;weapons['explosionFires']=fires;
  return {weapons,slots:weapons.explosionSlots,blast,sound,fires};
 }
 it('starts the sound and ignition now, then delivers the player blast once after 100 game ms at the original point',()=>{
  const {weapons,slots,blast,sound,fires}=setup();
  const prop={x:1,y:2,z:-3},at={x:1,y:2.5,z:-3},native={x:1,y:3,z:2.5};
  weapons.objectExplosion(prop);
  prop.x=500;
  expect(slots.inArea(EXPLOSION.object,native,native)).toBe(true);
  expect(sound).toHaveBeenCalledExactlyOnceWith('explosion',0,at);
  expect(fires).toHaveBeenCalledExactlyOnceWith(at,false,'player');
  expect(blast).not.toHaveBeenCalled();
  slots.update(100,1/30,true,3);
  slots.update(116,1/60,false,3);
  expect(blast).not.toHaveBeenCalled();
  slots.update(133,1/30,true,5);
  expect(blast).toHaveBeenCalledExactlyOnceWith(at,explosionParams(EXPLOSION.object),true);
  expect(slots.pointLights).toHaveLength(0);
  slots.update(849,1/30,true,7);
  expect(slots.count).toBe(1);
  expect(slots.pointLights).toHaveLength(1);
  slots.update(850,1/60,false);
  expect(slots.count).toBe(0);
  expect(blast).toHaveBeenCalledOnce();
 });
 it('arms a second barrel from the first blast with its own deadline',()=>{
  const {weapons,slots,blast,sound}=setup();
  const advance=(now:number)=>{weapons['nowMs']=now;slots.update(now,1/30);};
  blast.mockImplementationOnce(()=>weapons.objectExplosion({x:1,y:0,z:0}));
  weapons.objectExplosion({x:0,y:0,z:0});
  advance(133);
  expect(slots.count).toBe(2);
  expect(sound).toHaveBeenCalledTimes(2);
  expect(blast).toHaveBeenCalledOnce();
  advance(233);
  expect(blast).toHaveBeenCalledOnce();
  advance(266);
  expect(blast).toHaveBeenNthCalledWith(2,{x:1,y:.5,z:0},explosionParams(EXPLOSION.object),true);
  advance(1000);
  expect(blast).toHaveBeenCalledTimes(2);
 });
 it('cancels pending pushes with their slots and leaves script ADD_EXPLOSION type 9 immediate and unowned',()=>{
  const {weapons,slots,blast}=setup();
  const at={x:0,y:1,z:0};
  weapons.objectExplosion(at);
  slots.removeInArea({x:0,y:0,z:1.5},.1);
  expect(slots.count).toBe(0);
  weapons.objectExplosion(at);
  slots.clear();
  slots.update(150,1/30);
  expect(blast).not.toHaveBeenCalled();
  weapons.debugExplosion(at,EXPLOSION.object);
  expect(blast).toHaveBeenCalledExactlyOnceWith(at,explosionParams(EXPLOSION.object),false);
 });
});

describe('CWorld::TriggerExplosionSectorList',()=>{
 it('is at full strength inside half the radius and fades to nothing at its edge',()=>{
  expect(explosionFalloff(9,2)).toBe(1);expect(explosionFalloff(9,6.75)).toBeCloseTo(.5,9);expect(explosionFalloff(9,9)).toBe(0);
 });
 it('never pushes down',()=>{
  expect(explosionDirection({x:0,y:0,z:5},{x:3,y:0,z:1})).toMatchObject({z:0});
 });
 it('lifts a standing ped and deals up to 250 damage',()=>{
  const out=explosionOnPed({falloff:1,force:300,direction:{x:1,y:0,z:0},moveSpeed:{x:0,y:0,z:0},standing:true});
  // mass / 1400 x 300 = 15, under the mass / 4 = 17.5 cap.
  expect(out.impulse).toEqual({x:15,y:0,z:4});expect(out.damage).toBe(250);
  const edge=explosionOnPed({falloff:.2,force:300,direction:{x:1,y:0,z:0},moveSpeed:{x:0,y:0,z:0},standing:false});
  expect(edge.damage).toBeCloseTo(50,9);expect(edge.impulse.x).toBeCloseTo(3,9);expect(edge.impulse.z).toBeCloseTo(20*70/125,9);
 });
 it('caps the ped push and discounts a ped already flying away',()=>{
  expect(explosionOnPed({falloff:1,force:600,direction:{x:1,y:0,z:0},moveSpeed:{x:0,y:0,z:0},standing:false}).impulse.x).toBeCloseTo(17.5,9);
  expect(explosionOnPed({falloff:1,force:300,direction:{x:1,y:0,z:0},moveSpeed:{x:.5,y:0,z:0},standing:true}).impulse.x).toBe(0);
 });
 it('throws an unfrozen object up and spins it, and damages it 300 at the centre',()=>{
  const out=explosionOnObject({falloff:1,force:300,direction:{x:1,y:0,z:0},mass:200,turnMass:140,moveSpeed:{x:0,y:0,z:0},boundRadius:1});
  const factor=200/1400*300;
  expect(out.move!.x).toBeCloseTo(factor,9);expect(out.move!.z).toBeCloseTo(.2*factor,9);
  expect(out.turn!.impulse.x).toBeCloseTo(factor*.7,9);expect(out.turn!.arm).toEqual({x:0,y:0,z:.5});
  expect(out.damage).toBe(300);
  expect(explosionOnObject({falloff:1,force:300,direction:{x:1,y:0,z:0},mass:200,turnMass:140,moveSpeed:{x:0,y:0,z:0},boundRadius:1,disableCollisionForce:true}).move).toBeUndefined();
 });
 it('unfreezes static objects whose uproot limit is below the force',()=>{
  expect(explosionUnfreezes(300,240)).toBe(true);expect(explosionUnfreezes(150,240)).toBe(false);expect(explosionUnfreezes(300,9999)).toBe(false);
 });
 it('wrecks a car inside half the radius and spins it about the struck side',()=>{
  const identity=(v:{x:number;y:number;z:number})=>({...v});
  const out=explosionOnVehicle({falloff:1,force:300,damagePercentage:1,radius:9,mass:1500,local:{x:3,y:0,z:0},boundsMin:{x:-1,y:-2.5,z:-.5},boundsMax:{x:1,y:2.5,z:1},isVictim:false,toWorld:identity,speedAt:()=>({x:0,y:0,z:0})});
  expect(out.damage).toBe(1100);
  // Blast on the right: the struck point is the right side, pushed left, with a 0.2 lift added to a flat normal.
  expect(out.point).toEqual({x:1,y:0,z:0});
  const factor=Math.min(1,(9-2)/9*2)*(1500/3000)*300;
  expect(out.turnForce.x).toBeCloseTo(-factor,9);expect(out.turnForce.z).toBeCloseTo(0,9);
  const victim=explosionOnVehicle({falloff:1,force:300,damagePercentage:1,radius:9,mass:1500,local:{x:3,y:0,z:0},boundsMin:{x:-1,y:-2.5,z:-.5},boundsMax:{x:1,y:2.5,z:1},isVictim:true,toWorld:identity,speedAt:()=>({x:0,y:0,z:0})});
  expect(victim.turnForce.x).toBeCloseTo(-factor*.2,9);
 });
});

import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Euler,Quaternion} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldCar} from '../src/simulation/WorldCar';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const matrix={position:{x:5,y:-12,z:10},right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
let sim:Simulation,body:RAPIER.RigidBody,tiger:WorldCar,weapons:WeaponSystem;
const candidates:{position:{x:number;y:number;z:number};state:number}[]=[];
const gunshot=vi.fn(),sound=vi.fn(),trace=vi.fn(),crime=vi.fn(),damageCollider=vi.fn();
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{
 vi.clearAllMocks();candidates.length=0;
 sim=new Simulation();sim.playerCollider.setEnabled(false);
 body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setTranslation(5,10,12));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.4,.3,.6),body);
 tiger={car:{body},body,modelId:564,remoteControlled:true,health:1000,
  assets:{collision:{bounds:{center:[0,0,0],radius:1}}}} as unknown as WorldCar;
 const crowd={targets:()=>[],frighten:vi.fn(),driveByAimCandidates:()=>candidates,damageCollider};
 weapons=new WeaponSystem(sim,()=>crowd,()=>({cars:new Set([tiger]),boats:new Set()}));
 weapons.installNative(data);weapons.vehicleGunRandom=()=>.5;
 weapons.fx={ready:true,gunshot,explosion:vi.fn(),bulletHit:vi.fn(),areaEffect:vi.fn()};
 weapons.onTrace=trace;weapons.onSound=sound;weapons.onCrime=crime;
 sim.world.step();
});
afterEach(()=>{weapons.dispose();sim.dispose();});
const fire=(ms:number)=>weapons.fireTigerGun(tiger,ms,1/30);

test('RC Tiger advances its tilted muzzle one linear step and emits a shell even on the dark round',()=>{
 // Forward (-.8,.6,0), up (.6,.8,0). Native TIGER_GUN_POS is (0,.5,.2).
 body.setRotation(new Quaternion().setFromEuler(new Euler(Math.asin(.6),Math.PI/2,0,'YXZ')),true);
 body.setLinvel({x:3,y:1.5,z:-6},true);body.setAngvel({x:1,y:2,z:3},true);
 weapons.inventory.give(38,513);weapons.inventory.select(38);
 const ammo=[...weapons.inventory.ammo];
 expect(fire(60)).toBe(false);expect(fire(61)).toBe(true);
 expect(weapons.pointLights).toHaveLength(0);
 expect(fire(121)).toBe(false);expect(fire(122)).toBe(true);
 const from={x:expect.closeTo(4.82,4),y:expect.closeTo(10.51,4),z:expect.closeTo(11.8,4)};
 expect(trace).toHaveBeenCalledTimes(2);
 expect(trace).toHaveBeenCalledWith(expect.objectContaining(from),expect.objectContaining({
  x:expect.closeTo(4.82-60,3),y:expect.closeTo(10.51+45,3),z:expect.closeTo(11.8,3),
 }),'aircraft');
 expect(gunshot).toHaveBeenCalledTimes(2);
 for(const [index,args] of gunshot.mock.calls.entries()){
  expect(args.slice(2,4)).toEqual([38,true]);
  expect(args[4].hunter.body).toBe(body);expect(args[4].hunter.flash).toBe(index===1);
  expect(args[4].shell).toMatchObject({direction:[0,Math.fround(.1)],size:Math.fround(.025)});
 }
 expect(weapons.pointLights).toMatchObject([{position:[from.x,expect.closeTo(-11.8,4),from.y],radius:3,castExtraShadows:false}]);
 expect(sound).toHaveBeenCalledTimes(2);expect(sound).toHaveBeenCalledWith('fire',38,body.translation(),'vehicle',expect.anything());
 const owner=sound.mock.calls[0][4];expect(owner.id).toBe('vehicle:'+body.handle);
 body.setTranslation({x:15,y:10,z:12},true);expect(owner.position()).toEqual(body.translation());
 expect([...weapons.inventory.ammo]).toEqual(ammo);expect(crime).not.toHaveBeenCalled();
});

test('0541 shares the last-shot time on the same vehicle in both directions',()=>{
 const scripted=(ms:number)=>weapons.fireHunterGun(tiger,body,matrix,ms,1,false);
 expect(fire(100)).toBe(true);
 expect(scripted(250)).toBe(false);expect(scripted(251)).toBe(true);
 expect(fire(311)).toBe(false);expect(fire(312)).toBe(true);
 expect(trace).toHaveBeenCalledTimes(3);
});

test('a Tiger scores pedestrians by distance from CJ even when the car is far away',()=>{
 // Score = .2 lateral miss + .15 per metre from CJ. The threshold is tan(20°).
 candidates.push({position:{x:5.2,y:10.2,z:0},state:0});
 sim.player.position={x:5.2,y:9.2,z:-2};
 expect(fire(151)).toBe(true);expect(trace.mock.calls[0][1].x).toBeCloseTo(5,4);
 sim.player.position.z=-1;
 expect(fire(212)).toBe(true);
 expect(trace.mock.calls[1][1].x).toBeCloseTo(5+75*.2/Math.hypot(.2,11.5),4);
});

test('a remote minigun hit passes weapon.dat damage and remote attribution to the first victim',()=>{
 const target=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,1,.25).setTranslation(5,10,4));
 sim.world.step();damageCollider.mockReturnValueOnce({id:17,officer:false});
 expect(fire(151)).toBe(true);
 expect(damageCollider).toHaveBeenCalledExactlyOnceWith(target.handle,140,expect.anything(),'bullet',
  expect.objectContaining({weapon:38,byPlayer:true,creator:'remote'}));
 expect(crime).not.toHaveBeenCalled();
});

test('the remote branch leaves mission-controlled opponents and unavailable vehicles alone',()=>{
 for(const changed of [{remoteControlled:false},{modelId:441},{health:0},{wrecked:true},{disposed:true}]){
  const state={...tiger,...changed} as WorldCar;
  expect(weapons.fireTigerGun(state,151,1/30)).toBe(false);
 }
 expect(trace).not.toHaveBeenCalled();expect(gunshot).not.toHaveBeenCalled();expect(sound).not.toHaveBeenCalled();
});

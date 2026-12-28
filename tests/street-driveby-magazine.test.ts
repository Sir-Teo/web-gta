import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {CHEATS} from '../src/simulation/nativeCheats';
import {Simulation} from '../src/simulation/Simulation';
import {newScriptDriveBy,stepDriveByReload,stepScriptDriveBy,type ScriptDriveByWorld} from '../src/simulation/scriptDriveBy';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>RAPIER.init());
afterEach(()=>CHEATS.reset());
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const info=nativeWeaponInfo(data,28,1)!,dt=1/30;

function firingRange(weapon:{ammo:number;rounds?:number;reload?:number}){
 const sim=new Simulation();
 onTestFinished(()=>sim.dispose());
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const car={car:{body}} as Parameters<typeof stepScriptDriveBy>[1];
 const onShot=vi.fn();
 const world:ScriptDriveByWorld={sim,cars:()=>[],buildingSightClear:()=>true,entityTarget:()=>null,
  hitPed:()=>false,bulletLine:()=>null,random:()=>.5,onShot};
 const start=()=>newScriptDriveBy({kind:'point',x:12,y:.5,z:0},40,100,true,4);
 const tick=(task:ReturnType<typeof start>)=>stepScriptDriveBy(task,car,info,1,dt,world,{accuracy:100,seat:0},weapon);
 const shoot=(task:ReturnType<typeof start>)=>{
  const shots=task.shots;
  for(let i=0;i<120&&task.shots===shots;i++)tick(task);
  expect(task.shots).toBe(shots+1);
  expect(task.shotThisStep).toBe(true);
 };
 return {start,tick,shoot,onShot,world};
}

test('switching drive-by tasks keeps the last two rounds of a partly used magazine',()=>{
 const weapon={ammo:8,rounds:2,reload:0};
 const {start,tick,shoot}=firingRange(weapon);
 const first=start();
 tick(first);
 expect(first.gun.rounds).toBe(2);
 shoot(first);
 expect(weapon).toEqual({ammo:7,rounds:1,reload:0});
 const next=start();
 tick(next);
 expect(next.gun.rounds).toBe(1);
 shoot(next);
 expect(weapon).toMatchObject({ammo:6,rounds:0});
 expect(weapon.reload).toBeGreaterThan(0);
});

test('cancelling during reload and starting a new drive-by resumes the remaining delay',()=>{
 const weapon={ammo:6,rounds:1,reload:0};
 const {start,tick,shoot,onShot}=firingRange(weapon);
 const first=start();
 shoot(first);first.finished=true;
 const delay=weapon.reload;
 expect(delay).toBeGreaterThan(2*dt);
 stepDriveByReload(weapon,info.clip,delay/2);
 expect(weapon.reload).toBeCloseTo(delay/2);
 const next=start();
 tick(next);
 expect(next.gun.rounds).toBe(0);
 expect(weapon.reload).toBeCloseTo(delay/2-dt);
 for(let i=0;i<120&&weapon.reload>0;i++)tick(next);
 expect(onShot).toHaveBeenCalledOnce();
 expect(weapon).toEqual({ammo:5,rounds:5,reload:0});
 shoot(next);
 expect(weapon).toEqual({ammo:4,rounds:4,reload:0});
});

test('the final round produces one shot and no ammunition in a later task',()=>{
 const weapon={ammo:1,rounds:1,reload:0};
 const {start,tick,shoot,onShot}=firingRange(weapon);
 shoot(start());
 expect(weapon).toEqual({ammo:0,rounds:0,reload:0});
 const next=start();
 for(let i=0;i<120;i++)tick(next);
 expect(next.shots).toBe(0);
 expect(next.gun.rounds).toBe(0);
 expect(onShot).toHaveBeenCalledOnce();
 expect(weapon).toEqual({ammo:0,rounds:0,reload:0});
});

test('infinite ammo leaves the last round in the magazine and the total unchanged',()=>{
 CHEATS.enable('infiniteAmmo');
 const weapon={ammo:1,rounds:1,reload:0};
 const {start,shoot,onShot}=firingRange(weapon);
 const task=start();
 shoot(task);shoot(task);
 expect(onShot).toHaveBeenCalledTimes(2);
 expect(weapon).toEqual({ammo:1,rounds:1,reload:0});
 expect(task.gun.rounds).toBe(1);
});

test.each(['live','ped'] as const)('the reload and firing hold run while a %s target is unavailable',kind=>{
 const weapon={ammo:7,rounds:1,reload:0};
 const {start,tick,shoot,onShot,world}=firingRange(weapon);
 const task=start();
 shoot(task);
 expect(task.gun.hold).toBe(2);
 world.entityTarget=()=>undefined;
 task.target=kind==='live'?{kind,position:()=>undefined}:{kind,handle:8,offset:{x:0,y:0,z:0}};
 for(let i=0;i<32;i++)tick(task);
 expect(task.firing).toBe(false);
 expect(weapon).toEqual({ammo:6,rounds:6,reload:0});
 expect(task.gun.hold).toBeCloseTo(2-32*dt);
 for(let i=0;i<30;i++)tick(task);
 expect(task.gun.hold).toBe(0);
 expect(onShot).toHaveBeenCalledOnce();
});

test('a timed attached gunner carries an empty magazine and reload into the next task',()=>{
 const weapon={ammo:5,rounds:1,reload:0};
 const {tick,shoot,world,onShot}=firingRange(weapon);
 world.entityTarget=()=>({position:{x:12,y:.5,z:0},health:100});
 const attack=()=>{
  const task=newScriptDriveBy({kind:'ped',handle:8,offset:{x:0,y:0,z:0}},Infinity,90,true,4);
  task.attachedSeconds=10;
  task.sight={checkAfterMs:10000,clear:true};
  return task;
 };
 shoot(attack());
 expect(weapon).toEqual({ammo:4,rounds:0,reload:1});
 const next=attack();
 for(let i=0;i<31;i++)tick(next);
 expect(onShot).toHaveBeenCalledOnce();
 expect(weapon).toEqual({ammo:4,rounds:4,reload:0});
 shoot(next);
 expect(weapon).toEqual({ammo:3,rounds:3,reload:0});
});

test.each([0,3,25001])('idle reload is limited by magazine capacity and total ammo (%i)',ammo=>{
 const weapon={ammo,rounds:0,reload:.75};
 stepDriveByReload(weapon,info.clip,.25);
 expect(weapon).toEqual({ammo,rounds:0,reload:.5});
 stepDriveByReload(weapon,info.clip,.6);
 expect(weapon).toEqual({ammo,rounds:Math.min(info.clip,ammo),reload:0});
 if(weapon.rounds)weapon.rounds--;
 const remaining={...weapon};
 stepDriveByReload(weapon,info.clip,2);
 expect(weapon).toEqual(remaining);
});

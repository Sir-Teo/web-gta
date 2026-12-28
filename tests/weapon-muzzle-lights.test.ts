import {readFileSync} from 'node:fs';
import {afterEach,beforeAll,beforeEach,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Matrix4} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import type {WorldBike} from '../src/simulation/WorldBike';
import type {WorldBoat} from '../src/simulation/WorldBoat';
import type {WorldCar} from '../src/simulation/WorldCar';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {readWeaponData} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
let sim:Simulation,weapons:WeaponSystem,planes:Set<WorldPlane>,traces:number[][];
beforeAll(async()=>{await RAPIER.init();});
beforeEach(()=>{
 sim=new Simulation();sim.playerCollider.setEnabled(false);
 planes=new Set();traces=[];
 const fleet={planes,cars:new Set<WorldCar>(),boats:new Set<WorldBoat>()};
 weapons=new WeaponSystem(sim,()=>undefined,()=>fleet);
 weapons.installNative(data);weapons.tick(1);
 weapons.onTrace=from=>traces.push([from.x,-from.z,from.y]);
});
afterEach(()=>{weapons.dispose();sim.dispose();});

function expectFlashes(points:number[][],aircraft=false){
 const positions=points.map(p=>p.map(n=>expect.closeTo(n,4)));
 expect(traces).toEqual(positions);
 expect(weapons.pointLights).toEqual(positions.map(position=>expect.objectContaining({
  position,radius:3,castExtraShadows:false,color:aircraft?[.5,Math.fround(.4),0]:[.25,Math.fround(.22),0],
 })));
}

// FirePlaneGuns uses DoPlaneGunFireFX per barrel and disables the ordinary weapon light.
test.each([
 ['player',425,0,4.41,-1.27],['player',447,-.5,2.4,-.785],['remote',464,0,.45,0],
 ['player',476,2.19,1.5,-.58],['player',520,1.48,.44,-.52],
 ['AI',425,0,4.41,-1.27],['AI',476,2.19,1.5,-.58],
] as const)('%s aircraft %i lights each velocity-advanced muzzle once',(pilot,modelId,x,y,z)=>{
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(20,50,70));
 body.setLinvel({x:6,y:3,z:-9},true);
 sim.player.position={x:20,y:49+z,z:20};sim.player.previous={...sim.player.position};
 const plane={body,modelId,occupied:pilot==='player',remoteControlled:pilot==='remote',health:1000,armed:true,
  helicopter:modelId===425||modelId===447,weaponSelection:0,scriptStatus:3,assets:{collision:{bounds:{radius:6}}},
  ...(pilot==='AI'?(modelId===425?{heliPilot:{mission:23}}:{planePilot:{mission:63}}):{})} as unknown as WorldPlane;
 planes.add(plane);weapons.tick(.02);
 if(pilot!=='AI'){expect(weapons.fireAircraft(plane)).toBe(true);expect(weapons.fireAircraft(plane)).toBe(false);}
 expect(weapons.aircraftShots).toBe(1);
 const barrels=modelId===476||modelId===520?[x,-x]:[x];
 expectFlashes(barrels.map(dx=>[20.12+dx,-69.82+y,50.06+z]),true);
});

test('0541 shares minigun alternation with NPC shots and rejected pulls leave it untouched',()=>{
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(10,30,-20));
 const matrix={right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1},position:{x:10,y:20,z:30}};
 const owner={modelId:425,body,helicopter:true},fire=(ms:number)=>weapons.fireHunterGun(owner,body,matrix,ms,1.5,false);
 expect(fire(150)).toBe(false);expect(fire(151)).toBe(true);expect(fire(301)).toBe(false);
 expect(traces).toHaveLength(1);expect(weapons.pointLights).toHaveLength(0);
 weapons.tick(.2);traces.length=0;
 weapons.npcShot({x:2,y:4,z:6},{x:2,y:4,z:-20},38,false);
 expectFlashes([[2,-6,4]]);
 weapons.npcShot({x:1,y:4,z:6},{x:1,y:4,z:-20},38,false);
 expect(weapons.pointLights).toHaveLength(1);
 weapons.tick(.2);traces.length=0;
 body.setLinvel({x:-10,y:5,z:-20},true);
 expect(fire(302)).toBe(true);
 expectFlashes([[9.7,25.4,28.85]]);
});

test('NPC country rifle hit stays dark and silenced pistol miss lights the muzzle',()=>{
 weapons.npcShot({x:5,y:4,z:-6},{x:3,y:4,z:-20},33,true);
 expect(traces).toHaveLength(1);traces.length=0;
 weapons.npcShot({x:7,y:4,z:-6},{x:3,y:4,z:-20},23,false);
 expectFlashes([[7,6,4]]);
});

test('Predator fixed guns light both barrels when the strict timer admits a volley',()=>{
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 const boat={modelId:430,occupied:true,body,assets:{collision:{bounds:{radius:4}}}} as unknown as WorldBoat;
 expect(weapons.fireBoatFixedGuns(boat,true,true,false,150)).toBe(false);
 expect(weapons.fireBoatFixedGuns(boat,true,true,false,151)).toBe(true);
 expectFlashes([[2,2.5,1],[-2,2.5,1]]);
});

test('a police helicopter or scripted single bullet lights the supplied origin on a miss',()=>{
 weapons.fireInstantHitRound({x:3,y:4,z:5},{x:3,y:4,z:-30},20);
 expectFlashes([[3,-5,4]]);
});

function armDriver(){weapons.inventory.give(28,10);weapons.inventory.select(28);}
test('passenger drive-by uses the posed hand even when the camera ray starts elsewhere',()=>{
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,0,2));
 const car={car:{body},assets:{},playerPassengerSeat:1} as WorldCar;
 armDriver();const [x,y,z]=weapons.inventory.info()!.fireOffset;
 weapons.passengerFirePose=()=>({face:'right',matrix:new Matrix4().makeTranslation(.8-x,1-y,.6-z)});
 expect(weapons.firePassengerDriveby(car,{origin:{x:0,y:1,z:5},direction:{x:0,y:0,z:-1}})).toBe(true);
 expectFlashes([[.8,-.6,1]]);
});

test('bike driver lights the forward hand source once while looking elsewhere',()=>{
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,1,0));
 const bike={occupied:true,modelId:522,body,assets:{}} as unknown as WorldBike;
 armDriver();weapons.driveByRandom=()=>128;
 weapons.vehicleFirePose=()=>({handMatrix:[[1,0,0],[0,1,0],[0,0,1],[0,0,1]],owner:[0,0,1]});
 expect(weapons.fireDrivebyBike(bike,{origin:{x:0,y:3,z:0},direction:{x:0,y:1,z:0}},'forward')).toBe(true);
 expectFlashes([[.25,0,1.11]]);
});

test('boat drive-by fallback lights the gunwale once without a hand pose',()=>{
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(7,2,3));
 const boat={occupied:true,modelId:452,body,assets:{collision:{bounds:{max:[1.2,.6,1.2]}}}} as unknown as WorldBoat;
 armDriver();
 expect(weapons.fireDrivebyBoat(boat,{origin:{x:0,y:3,z:0},direction:{x:1,y:0,z:0}})).toBe(true);
 expectFlashes([[8.7,-3,3.2]]);
});

function armPlayer(id:number){
 const muzzle={x:.25,y:1.4,z:-.4},camera={origin:{x:0,y:1.7,z:2},direction:{x:0,y:0,z:-1}};
 sim.player.position={x:0,y:0,z:0};weapons.muzzle=()=>muzzle;weapons.aiming=true;
 weapons.inventory.give(id,50);weapons.inventory.select(id);
 const gunshot=vi.fn();
 weapons.fx={ready:true,gunshot,bulletHit:vi.fn(),areaEffect:vi.fn(),explosion:vi.fn()};
 return {gunshot,fire:()=>weapons.fire(camera)};
}

test.each([true,false])('shotgun pellets share one muzzle light and one particle event (contact %s)',contact=>{
 const {fire,gunshot}=armPlayer(25);
 if(contact)sim.world.createCollider(RAPIER.ColliderDesc.cuboid(8,8,.5).setTranslation(0,1,-5));
 sim.world.step();
 expect(fire()).toBe(true);
 expect(traces.length).toBeGreaterThan(1);
 expect(weapons.pointLights.map(l=>l.position)).toEqual([[.25,.4,1.4]]);
 expect(gunshot).toHaveBeenCalledOnce();
 expect(weapons.fx!.bulletHit).toHaveBeenCalledTimes(contact?1:0);
});

test.each([[31,'m16',0],[22,'heliCannon',0],[34,'sniper',0],[25,'heliCannon',1]] as const)(
 'weapon %i in %s follows the selected firing routine',(id,mode,count)=>{
  const {fire,gunshot}=armPlayer(id);weapons.firstPerson=mode;
  expect(fire()).toBe(true);
  expect(weapons.pointLights).toHaveLength(count);
  expect(gunshot).toHaveBeenCalledTimes(count);
 });

test('emptying the clip lights the muzzle even when reload suppresses the mesh flash',()=>{
 const {fire,gunshot}=armPlayer(22);
 weapons.inventory.ammo.get(22)!.clip=1;
 expect(fire()).toBe(true);
 expect(weapons.inventory.reloading).toBeGreaterThan(0);
 expect(weapons.gunFlash.right).toBe(0);
 expect(fire()).toBe(false);expect(gunshot).toHaveBeenCalledOnce();
 expectFlashes([[.25,.4,1.4]]);
 weapons.tick(1/60,undefined,undefined,true);expectFlashes([[.25,.4,1.4]]);
 weapons.tick(1/60,undefined,undefined,false);expect(weapons.pointLights).toHaveLength(0);
});

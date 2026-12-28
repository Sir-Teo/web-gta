import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {afterEach,beforeAll,expect,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';
import {PED_SOLVER_GROUPS,configureVehicleCollider} from '../src/simulation/solverGroups';
import {nativeWeaponInfo,readWeaponData} from '../src/weapons/weaponData';

beforeAll(async()=>{await RAPIER.init();});
const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const rifle={info:nativeWeaponInfo(data,31,1)!},pistol={info:nativeWeaponInfo(data,22,1)!};
const front={x:-.18,y:1.75,z:.5};
let sim:Simulation;
afterEach(()=>sim.dispose());

function setup(){
 sim=new Simulation();
 sim.respawn={x:0,y:0,z:10};
 sim.resetPlayer();
 const {world}=sim,people:Pedestrian[]=[];
 const crowd:WorldPedestrians=Object.assign(Object.create(WorldPedestrians.prototype),{sim,people});
 function person(x:number,z:number){
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,.9,z));
  const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setSolverGroups(PED_SOLVER_GROUPS),body);
  const p={body,collider,actor:{player:{position:{x,y:0,z},heading:0,crouched:false}},
   down:0,view:{reactionDuration:()=>2}} as unknown as Pedestrian;
  people.push(p);
  return p;
 }
 const guard=person(0,0);
 const blocked=(weapon=rifle)=>crowd['guardGunBlocked'](guard,weapon as NonNullable<Pedestrian['weapon']>);
 return {world,guard,blocked,person,crowd};
}

test('the left gun alone meets a side wall in either stance and ignores sensors and excluded contacts',()=>{
 const {world,guard,blocked,crowd}=setup();
 const left=()=>crowd['npcLeftGunBlocked'](guard);
 const wall=world.createCollider(RAPIER.ColliderDesc.ball(.02).setTranslation(.18,1.75,.5));
 world.step();
 expect(left()).toBe(true);
 expect(blocked()).toBe(false);
 guard.actor.player.crouched=true;
 expect(left()).toBe(true);
 expect(blocked()).toBe(false);
 guard.ignoredColliders=new Set([wall.handle]);
 expect(left()).toBe(false);
 guard.ignoredColliders=undefined;
 wall.setSensor(true);
 expect(left()).toBe(false);
});

test('the standing player checks only the right side for a two-handed gun',()=>{
 const {world,crowd}=setup(),feet=sim.player.position;
 world.createCollider(RAPIER.ColliderDesc.ball(.04).setTranslation(feet.x-.18,feet.y+1.75,feet.z+.35));
 world.step();
 expect(crowd.playerGunBlocked(feet,0,false,false)).toBe(true);
 expect(crowd.playerLeftGunBlocked(feet,0)).toBe(false);
 expect(crowd.playerGunBlocked(feet,0,false,true)).toBe(false);
 expect(crowd.playerGunBlocked(feet,0,true,false)).toBe(false);
 expect(crowd.playerGunBlocked(feet,Math.PI/2,false,false)).toBe(false);
 sim.playerCollider.setEnabled(false);
 expect(crowd.playerGunBlocked(feet,0,false,false)).toBe(false);
});

test('the crouched player checks the low central contact even for an arm-aimed gun',()=>{
 const {world,crowd}=setup(),feet=sim.player.position;
 const blocked=(arm:boolean)=>crowd.playerGunBlocked(feet,Math.PI/2,true,arm);
 world.createCollider(RAPIER.ColliderDesc.ball(.04).setTranslation(feet.x+.5,feet.y+1.45,feet.z));
 world.step();
 expect(blocked(true)).toBe(true);
 expect(blocked(false)).toBe(true);
 expect(crowd.playerGunBlocked(feet,0,true,true)).toBe(false);
 expect(crowd.playerGunBlocked(feet,Math.PI/2,false,false)).toBe(false);
 sim.setPlayerUsesCollision(false);
 expect(blocked(true)).toBe(false);
});

test('the player probe follows the supplied heading and excludes the shooter’s entire body',()=>{
 const {world,crowd}=setup(),feet=sim.player.position;
 const left=(heading=0)=>crowd.playerLeftGunBlocked(feet,heading);
 world.createCollider(RAPIER.ColliderDesc.ball(.04).setTranslation(.18,.85,.5),sim.playerBody);
 world.createCollider(RAPIER.ColliderDesc.ball(.04).setTranslation(feet.x+.35,feet.y+1.75,feet.z-.18));
 world.step();
 expect(left()).toBe(false);
 expect(left(Math.PI/2)).toBe(true);
 sim.setPlayerUsesCollision(false);
 expect(left(Math.PI/2)).toBe(false);
});

test('the player and NPC left markers reject standing blockers but ignore crouching and fallen ones',()=>{
 const {world,crowd,person,guard}=setup(),feet=sim.player.position;
 const other=person(feet.x+.18,feet.z+.95);
 const playerBlocked=()=>crowd.playerLeftGunBlocked(feet,0);
 world.step();
 expect(playerBlocked()).toBe(true);
 other.actor.player.crouched=true;
 expect(playerBlocked()).toBe(false);
 other.actor.player.crouched=false;
 other.down=1;
 expect(playerBlocked()).toBe(false);
 sim.respawn={x:.18,y:0,z:.95};
 sim.resetPlayer();
 world.step();
 expect(crowd['npcLeftGunBlocked'](guard)).toBe(true);
 sim.setCrouched(true);
 expect(crowd['npcLeftGunBlocked'](guard)).toBe(false);
});

test('an empty guard probe excludes the shooter and every shape on the same rigid body',()=>{
 const {world,guard,blocked}=setup();
 // This additional solid would meet the forward sphere if the query excluded only the walking capsule.
 world.createCollider(RAPIER.ColliderDesc.ball(.05).setTranslation(front.x,front.y-.9,front.z),guard.body);
 world.step();
 expect(blocked()).toBe(false);
 guard.actor.player.crouched=true;
 expect(blocked()).toBe(false);
});

test('a solid at rifle height blocks only an enabled shooter and colliding scenery',()=>{
 const {world,guard,blocked}=setup();
 const wall=world.createCollider(RAPIER.ColliderDesc.cuboid(.02,.02,.02).setTranslation(front.x,front.y,front.z));
 world.step();
 expect(blocked()).toBe(true);
 expect(blocked(pistol)).toBe(false);
 guard.actor.player.crouched=true;
 expect(blocked()).toBe(false);
 guard.actor.player.crouched=false;
 wall.setSensor(true);
 expect(blocked()).toBe(false);
 wall.setSensor(false);
 guard.ignoredColliders=new Set([wall.handle]);
 expect(blocked()).toBe(false);
 guard.ignoredColliders=undefined;
 wall.setCollisionGroups(0);
 expect(blocked()).toBe(false);
 wall.setCollisionGroups(0xffffffff);
 expect(blocked()).toBe(true);
 guard.collider.setEnabled(false);
 expect(blocked()).toBe(false);
 guard.collider.setEnabled(true);
 guard.collider.setCollisionGroups(0);
 expect(blocked()).toBe(false);
});

test('vehicle solver exclusions do not hide a lower contact with a crouching pistol',()=>{
 const {world,guard,blocked}=setup();
 const car=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setTranslation(0,1.45,.5));
 const panel=world.createCollider(RAPIER.ColliderDesc.cuboid(.04,.04,.04),car);
 configureVehicleCollider(panel);
 world.step();
 expect(blocked()).toBe(false);
 guard.actor.player.crouched=true;
 expect(blocked(pistol)).toBe(true);
 panel.setEnabled(false);
 world.step();
 expect(blocked(pistol)).toBe(false);
});

// Keep Rapier contacts and the real on-foot UseGun markers. Only the view
// and the impact following a successful discharge are replaced.
function gunner(type:number,officer=false){
 const {world,guard,crowd}=setup();
 const info=nativeWeaponInfo(data,type,2)!;
 const aim={x:0,y:1.45,z:10},eye={...aim,z:0},shot=vi.fn();
 const weapon={info,reloadSeconds:2} as NonNullable<Pedestrian['weapon']>;
 guard.weapon=weapon;guard.officer=officer;
 if(!officer)guard.order={kind:'gunAt',fire:true,player:false,point:aim,remaining:10};
 guard.totalAmmo=100;guard.shootingRate=100;guard.gunAccuracy=100;
 guard.gunState={time:0,rounds:info.clip,reload:0,active:false};
 const view={reactionName:'',hasReaction:()=>true,hand:()=>undefined,update:()=>{},
  setWeaponAim:()=>{},setWeaponPose:()=>{},playReaction(name:string){this.reactionName=name;},clearReaction(){this.reactionName='';}};
 Object.assign(guard,{view});
 Object.assign(crowd,{clock:1,onShot:shot,bulletLine:()=>undefined,gunShot:()=>{}});
 const step=(dt=1/60,command?:{shotsLeft:number})=>crowd['stepPedGun'](guard,weapon,eye,aim,[],dt,true,command,false,officer?'player':'point');
 return {world,guard,view,gun:guard.gunState,step,shot};
}

// A cop's pistol would use colt_cop. Expert Micro Uzis retain their twin row.
test.each([[false,22,34],[true,28,100]] as const)('a low contact stops both crouched guns and keeps the burst delay (officer=%s, type %i)',(officer,type,clip)=>{
 const {world,guard,view,gun,step,shot}=gunner(type,officer);
 guard.actor.player.crouched=true;
 const panel=world.createCollider(RAPIER.ColliderDesc.ball(.03).setTranslation(0,1.45,.5));
 world.step();
 expect(gun.rounds).toBe(clip);
 step();
 expect(gun).toMatchObject({active:false,interruptedBurst:true,fireFlags:0});
 expect(view.reactionName).toBe('');
 for(let i=0;i<60;i++)step();
 expect(shot).not.toHaveBeenCalled();
 expect(guard.totalAmmo).toBe(100);
 expect(gun.rounds).toBe(clip);
 panel.setEnabled(false);world.step();
 for(let i=0;i<90&&shot.mock.calls.length<2;i++)step();
 expect(shot).toHaveBeenCalledTimes(2);
 expect(gun.rounds).toBe(clip-2);
 expect(guard.totalAmmo).toBe(98);
});

test('a piece 8 contact between markers interrupts the remaining hand on a scripted burst',()=>{
 const {world,guard,view,gun,step,shot}=gunner(22);
 guard.actor.player.crouched=true;
 gun.burstLeft=1;
 step(.22);
 expect(gun).toMatchObject({active:true,burstLeft:0,rounds:33,fireFlags:1});
 expect(view.reactionName).toBe('police_crouch_fire');
 world.createCollider(RAPIER.ColliderDesc.ball(.03).setTranslation(0,1.45,.5));
 world.step();
 step(.2);
 expect(gun).toMatchObject({active:false,interruptedBurst:true,rounds:33,fireFlags:0});
 expect(view.reactionName).toBe('');
 expect(shot).toHaveBeenCalledTimes(1);
});

test('a blocked direct FIREBURST loses its last marker without imposing a GunControl pause',()=>{
 const {world,guard,gun,step,shot}=gunner(22);
 const command={shotsLeft:1};
 guard.actor.player.crouched=true;
 step(.22,command);
 expect(command.shotsLeft).toBe(0);
 expect(gun.fireFlags).toBe(1);
 world.createCollider(RAPIER.ColliderDesc.ball(.03).setTranslation(0,1.45,.5));
 world.step();
 step(.2,command);
 expect(gun).toMatchObject({active:false,rounds:33,fireFlags:0});
 expect(gun.interruptedBurst).toBeFalsy();
 expect(gun.pause).toBeFalsy();
 expect(shot).toHaveBeenCalledTimes(1);
});

test('a low obstruction lets an outstanding reload finish before suppressing the next burst',()=>{
 const {world,guard,gun,step,shot}=gunner(22);
 guard.actor.player.crouched=true;
 world.createCollider(RAPIER.ColliderDesc.ball(.03).setTranslation(0,1.45,.5));
 world.step();
 gun.reload=.25;gun.rounds=0;
 step(.25);
 expect(gun).toMatchObject({rounds:34,reload:0});
 expect(gun.interruptedBurst).toBeFalsy();
 step(.25);
 expect(gun.interruptedBurst).toBe(true);
 expect(shot).not.toHaveBeenCalled();
});

test.each([[31,0],[22,2]])('a standing piece 6 obstruction respects bAimWithArm on type %i', (type,count)=>{
 const {world,step,shot}=gunner(type);
 world.createCollider(RAPIER.ColliderDesc.ball(.03).setTranslation(front.x,front.y,front.z));
 world.step();
 for(let i=0;i<30;i++)step();
 expect(shot).toHaveBeenCalledTimes(count);
});

test('another ped can obstruct the guard even beyond the walking capsule',()=>{
 const {world,guard,blocked,person}=setup();
 const other=person(front.x-.455,front.z);
 world.step();
 expect(other.collider.intersectsShape(new RAPIER.Ball(.13),front,{x:0,y:0,z:0,w:1})).toBe(false);
 expect(blocked()).toBe(true);
 guard.ignoredColliders=new Set([other.collider.handle]);
 expect(blocked()).toBe(false);
 guard.ignoredColliders=undefined;
 other.collider.setCollisionGroups(0);
 expect(blocked()).toBe(false);
 other.collider.setCollisionGroups(0xffffffff);
 expect(blocked()).toBe(true);
 other.body.setEnabled(false);
 expect(blocked()).toBe(false);
});

test('a ducking ped only blocks low shots and a fallen ped stays clear through most of get-up',()=>{
 const {world,guard,blocked,person}=setup();
 const other=person(0,.7);
 world.step();
 expect(blocked()).toBe(true);
 other.actor.player.crouched=true;
 expect(blocked()).toBe(false);
 guard.actor.player.crouched=true;
 expect(blocked()).toBe(true);
 other.down=.51;
 expect(blocked()).toBe(false);
 other.down=.49;
 expect(blocked()).toBe(true);
});

test('CJ stops obstructing with SET_CHAR_COLLISION disabled, when ignored, or while down',()=>{
 const {world,guard,blocked}=setup();
 sim.respawn={x:0,y:0,z:.7};
 sim.resetPlayer();
 world.step();
 expect(blocked()).toBe(true);
 sim.setPlayerUsesCollision(false);
 expect(sim.playerCollider.isEnabled()).toBe(true);
 expect(sim.playerCollider.collisionGroups()).toBe(0);
 expect(blocked()).toBe(false);
 sim.setPlayerUsesCollision(true);
 expect(blocked()).toBe(true);
 guard.ignoredColliders=new Set([sim.playerCollider.handle]);
 expect(blocked()).toBe(false);
 guard.ignoredColliders=undefined;
 sim.knockdownGetUp=1;
 sim.knockdown=.26;
 expect(blocked()).toBe(false);
 sim.knockdown=.24;
 expect(blocked()).toBe(true);
 sim.setCrouched(true);
 expect(blocked()).toBe(false);
 guard.actor.player.crouched=true;
 expect(blocked()).toBe(true);
 sim.playerCollider.setEnabled(false);
 world.step();
 expect(blocked()).toBe(false);
});

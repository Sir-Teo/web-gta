import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Scene,Vector3} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readBikeHandling} from '../src/assets/bikeHandling';
import {resolveBikeWheelFrames} from '../src/assets/bikeWheelFrames';
import {readDff} from '../src/assets/dff';
import {FIXED_BIKE_HANDLING_IDS} from '../src/assets/fixedWorldBike';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {readIfp} from '../src/assets/ifp';
import {readVehicleAnimGroups,vehicleAnimation} from '../src/assets/vehicleAnimGroups';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {BikeMount} from '../src/simulation/BikeMount';
import {prepareHandling} from '../src/simulation/nativeHandling';
import {Simulation} from '../src/simulation/Simulation';
import {WorldBike} from '../src/simulation/WorldBike';
import {publishedArchiveEntry} from './publishedArchiveEntry';

beforeAll(async()=>{await RAPIER.init();});
const data=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
const definitions=readVehicleIde(data('vehicles.ide')).records,cfg=readHandling(data('handling.cfg'));
const groups=readVehicleAnimGroups(cfg.supplements),bikes=readBikeHandling(cfg.supplements);

// Exercise the shipped frame hierarchy, wheel geometry and lower-case
// clip lookup with a real Rapier world and no renderer or HTTP requests.
async function setup(id=522,height=.6){
 const vehicle=definitions.find(v=>v.id===id)!;
 const model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'));
 const row=handlingForWorldVehicle(cfg.records.find(r=>r.name===vehicle.handling)!);
 const handling=prepareHandling(row,FIXED_BIKE_HANDLING_IDS[row.name]);
 const animGroup=groups.get(handling.values.animationGroup)!;
 const file=vehicleAnimation(animGroup,24)!.file;
 const pack=readIfp(await publishedArchiveEntry(file+'.ifp'));
 const clips=new VehicleAnimationLibrary('');
 clips['blocks'].set('ped',new Map());
 clips['blocks'].set(file,new Map(pack.animations.map(c=>[c.name.toLowerCase(),c])));
 const sim=new Simulation(),{world}=sim;
 const bike=new WorldBike(sim,new Scene(),{vehicle,model,collision:model.embeddedCollisions![0],
  wheelFrames:resolveBikeWheelFrames(model),handling,bike:bikes.get(row.name)!,animGroup},{x:0,y:height,z:0});
 onTestFinished(()=>{if(!bike.disposed)bike.dispose();sim.dispose();});
 world.createCollider(RAPIER.ColliderDesc.cuboid(10,.2,10).setTranslation(0,-.2,0));
 const {body}=bike;
 body.setGravityScale(0,true);
 bike.ambientRider=true;bike.throttle=.8;bike.brake=false;
 bike.setPlayerInAsPassenger(1);
 world.step();
 const mount=new BikeMount(sim,clips),release=vi.fn();
 const wall=(x:number)=>world.createCollider(RAPIER.ColliderDesc.cuboid(.1,3,.6).setTranslation(x,1,.4));
 return {sim,bike,mount,release,body,wall,world};
}

test.each([[522,'bikes_getoffrhs',-.897461,.469056,66],[471,'quad_getoff_lhs',-1.129688,.314461,40]] as const)(
 'model %i uses the rear dummy and its authored exit on the nominal left',async(id,clip,x,z,ticks)=>{
  const {mount,bike,release,sim}=await setup(id);
  const door=mount.passengerDoorPoint(bike,'left')!;
  expect(door.x).toBeCloseTo(x,5);expect(door.z).toBeCloseTo(z,5);
  expect(mount.dismountPassenger(bike,false,release)).toBe(true);
  expect(mount.pose()?.clip).toBe(clip);
  const duration=mount.clipFor()!.clip.duration;
  expect(duration).toBeCloseTo(ticks/60);
  for(let i=0;i<ticks-1;i++)mount.step(1/60);
  expect(release).not.toHaveBeenCalled();expect(bike.playerPassengerSeat).toBe(1);
  mount.step(1/60);
  expect(release).toHaveBeenCalledTimes(1);expect(mount.active).toBe(false);
  expect(sim.player.position.x).toBeCloseTo(x,5);expect(sim.player.position.z).toBeCloseTo(z,5);
  expect(bike.throttle).toBe(.8);expect(bike.brake).toBe(false);expect(bike.hasDriver).toBe(true);
 });

test('a low rear dismount blends from road height without a second visual lean',async()=>{
 const {mount,bike,body,release}=await setup(522,.26);
 body.setRotation(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),.15),true);
 bike.lean=.35;bike.update(1);
 expect(mount.dismountPassenger(bike,false,release)).toBe(true);
 mount.step(33/60);
 const pose=mount.pose()!,local=pose.local!;
 const position=bike.root.localToWorld(new Vector3(local.x,local.z,-local.y));
 expect(position.y).toBeCloseTo((body.translation().y-bike.frontRideHeight+1+1.03)/2,5);
 const world=bike.root.quaternion.clone().multiply(pose.localRotation!);
 expect(world.angleTo(new Quaternion())).toBeCloseTo(.075,5);
});

test('a newly obstructed left landing retries the right door before the bounds sweep',async()=>{
 const {mount,bike,world,wall,sim,release}=await setup();
 mount.dismountPassenger(bike,false,release);mount.step(.5);
 wall(-.9);world.step();mount.step(.7);
 expect(release).toHaveBeenCalledTimes(1);
 expect(sim.player.position.x).toBeCloseTo(.897461,5);
 expect(sim.player.position.z).toBeCloseTo(.469056,5);
});

test.each([522,471])('both sides blocked on %i retains the tandem reservation until the driver leaves',async id=>{
 const {mount,bike,world,wall,sim,release}=await setup(id);
 const left=wall(-1);wall(1);world.step();
 expect(mount.dismountPassenger(bike,false,release)).toBe(true);
 expect(mount.phase).toBe('forceOut');expect(mount.pose()).toBeUndefined();
 left.setEnabled(false);world.step();mount.step(.5);
 expect(release).not.toHaveBeenCalled();expect(sim.playerCollider.isEnabled()).toBe(false);
 bike.ambientRider=false;mount.step(.01);
 expect(release).toHaveBeenCalledTimes(1);expect(sim.playerCollider.isEnabled()).toBe(true);
 expect(sim.player.position.x).toBeCloseTo(mount.passengerDoorPoint(bike,'left')!.x,5);
});

test.each([[522,'bikes_getoffback',146],[471,'quad_getoff_b',98]] as const)(
 'model %i leaves the leaned saddle strictly after .35 seconds and finishes the original clip',async(id,key,ticks)=>{
  const {mount,bike,body,release,sim}=await setup(id,10);
  const speed={x:2,y:-4,z:-20};
  body.setLinvel(speed,true);bike.lean=.4;bike.update(1);
  const seat=bike.backSeat()!,at=bike.root.localToWorld(new Vector3(seat.x,seat.z,-seat.y));
  expect(mount.dismountPassenger(bike,true,release)).toBe(true);
  expect(mount.extractedClips).toEqual([key]);
  expect(mount.clipFor()!.clip.duration).toBeCloseTo(ticks/60);
  for(let i=0;i<21;i++)mount.step(1/60);
  expect(mount.pose()?.clip).toBe(key);expect(mount.pinned).toBe(true);
  expect(sim.playerCollider.isEnabled()).toBe(false);expect(release).not.toHaveBeenCalled();
  mount.step(1/60);
  expect(release).toHaveBeenCalledTimes(1);expect(mount.rolling).toBe(true);
  expect(sim.playerCollider.isEnabled()).toBe(true);expect(sim.cameraExcludedBody).toBeUndefined();
  expect(sim.player.position.x).toBeCloseTo(at.x,5);expect(sim.player.position.z).toBeCloseTo(at.z,5);
  expect(sim.player.position.y).toBeCloseTo(at.y-1,5);
  expect(sim.player.jumpMomentum).toEqual({x:2,z:-20});expect(sim.player.verticalSpeed).toBe(-4);
  expect(sim.ignoredBodyPairs.size).toBe(1);expect(bike.throttle).toBe(.8);expect(bike.brake).toBe(false);
  bike.dispose();
  expect(mount.pose()).toMatchObject({world:true,clip:key});
  for(let i=22;i<ticks;i++)mount.step(1/60);
  expect(mount.active).toBe(false);expect(release).toHaveBeenCalledTimes(1);
 });

test('an inverted vehicle reverses the jump heading without reversing world velocity',async()=>{
 const {mount,bike,body,release,sim}=await setup(522,10);
 body.setRotation({x:0,y:0,z:1,w:0},true);body.setLinvel({x:0,y:4,z:-18},true);
 mount.dismountPassenger(bike,true,release);mount.step(.36);
 expect(sim.player.heading).toBeCloseTo(bike.heading()+Math.PI);
 expect(sim.player.jumpMomentum.z).toBe(-18);expect(sim.player.verticalSpeed).toBe(4);
});

test.each(['arrest','ejection','deletion'])('a pre-marker %s cannot release a later passenger',async cause=>{
 const {mount,bike,release}=await setup();
 mount.dismountPassenger(bike,true,release);mount.step(.34);
 if(cause==='deletion')bike.dispose();
 if(cause==='ejection')bike.setPlayerOutAsPassenger({x:20,y:5,z:10});
 mount.step(.02,cause==='arrest');
 expect(mount.active).toBe(false);expect(mount.passengerExiting).toBe(false);
 mount.step(2);expect(release).not.toHaveBeenCalled();
});

test('only eligible failed type 9 queries damp all six velocity components by 10 percent per call',async()=>{
 const {bike,body}=await setup();
 body.setLinvel({x:5,y:2,z:3},true);body.setAngvel({x:1,y:2,z:3},true);
 expect(bike.canJumpOut(.1)).toBe(false);
 for(const [vector,expected] of [[body.linvel(),[4.5,1.8,2.7]],[body.angvel(),[.9,1.8,2.7]]] as const){
  for(const [i,k] of (['x','y','z'] as const).entries())expect(vector[k]).toBeCloseTo(expected[i]);
 }
 bike.occupied=true;bike.playerPassengerSeat=0;bike.pillion={modelRef:29};
 expect(bike.canJumpOut(1/60)).toBe(false);
 expect(body.linvel().x).toBeCloseTo(4.5);expect(body.angvel().z).toBeCloseTo(2.7);
});

test('release takes the last seated height correction before SetPedOut',async()=>{
 const {mount,bike,sim,release}=await setup(522,.25);
 const seatY=bike.worldPoint(bike.backSeat()!).y;
 expect(seatY).toBeLessThan(1);
 mount.dismountPassenger(bike,true,release);
 for(let i=0;i<22;i++)mount.step(1/60);
 expect(sim.player.position.y).toBeCloseTo(seatY+(1-seatY)*.35/.27-1,5);
});

test('aborting a quad exit keeps the current lateral offset, even before it reaches the full .2 m',async()=>{
 const {mount,bike,sim,release}=await setup(471);
 mount.dismountPassenger(bike,false,release);mount.step(10/60);
 const at=mount.passengerDoorPoint(bike,'left',.25)!;
 expect(mount.flushExit(bike)).toBe(true);
 expect(sim.player.position.x).toBeCloseTo(at.x,5);
 expect(sim.player.position.x).toBeCloseTo(-.979688,5);
 expect(mount.flushExit(bike)).toBe(false);expect(release).toHaveBeenCalledTimes(1);
});

test('a new obstacle at the saddle moves the jumper outside before inheriting corrected velocity',async()=>{
 const {mount,bike,body,release,sim,world}=await setup();
 mount.dismountPassenger(bike,true,release);mount.step(.35);
 const seat=bike.worldPoint(bike.backSeat()!);
 world.createCollider(RAPIER.ColliderDesc.ball(.095).setTranslation(seat.x+.32,seat.y+.2,seat.z));
 world.step();body.setLinvel({x:0,y:0,z:-20},true);
 mount.step(1/60);
 expect(mount.rolling).toBe(true);expect(release).toHaveBeenCalledTimes(1);
 expect(sim.player.position.x).toBeCloseTo(-.897461,5);
 expect(sim.player.jumpMomentum.z).toBeCloseTo(0);
 expect(sim.player.verticalSpeed).toBeCloseTo(-2.5);
});

test('a scripted driver and CJ on the back share clips but never the release callback or controls',async()=>{
 const {mount,bike,sim,release}=await setup(522);
 const driver=new BikeMount(sim,mount.clips);
 const place=vi.fn(),finish=vi.fn();
 expect(driver.dismountScripted(bike,false,{rear:false,stillSeated:()=>true,place,finish})).toBe(true);
 driver.step(.3);
 expect(mount.dismountPassenger(bike,false,release)).toBe(true);
 expect(mount.pose()?.local).not.toEqual(driver.pose()?.local);
 const at={...sim.player.position};
 for(let tick=0;tick<48;tick++){
  driver.step(1/60,true);mount.step(1/60);
 }
 expect(place).toHaveBeenCalledOnce();expect(finish).toHaveBeenCalledOnce();
 expect(sim.player.position).toEqual(at);
 expect(sim.playerCollider.isEnabled()).toBe(false);
 expect(bike.playerPassengerSeat).toBe(1);
 expect(bike.brake).toBe(false);expect(bike.throttle).toBe(.8);
 expect(release).not.toHaveBeenCalled();mount.step(.3);
 expect(release).toHaveBeenCalledOnce();
});

test('losing a scripted seat during IFP streaming cannot eject its replacement',async()=>{
 const {mount,bike}=await setup();
 let seated=true,loaded=false,complete!:()=>void;
 const pending=new Promise<void>(resolve=>{complete=resolve;});
 const place=vi.fn(),finish=vi.fn();
 vi.spyOn(mount.clips,'loaded').mockImplementation(()=>loaded);
 const load=vi.spyOn(mount.clips,'load').mockImplementation(()=>pending);
 expect(mount.dismountScripted(bike,false,{rear:true,stillSeated:()=>seated,place,finish})).toBe(true);
 for(let i=0;i<60;i++)mount.step(1/60);
 expect(mount.phase).toBe('waitClips');expect(load).toHaveBeenCalledOnce();
 seated=false;mount.step(1/60);
 loaded=true;complete();await pending;mount.step(2);
 expect(place).not.toHaveBeenCalled();expect(finish).toHaveBeenCalledOnce();
 expect(mount.active).toBe(false);
});

test.each([[522,146],[471,98]])('scripted model %i completes the jump clip after vehicle deletion with CJ incapacitated',async(id,ticks)=>{
 const {mount,bike,sim,body}=await setup(id,10);
 sim.player.health=0;sim.knockdown=2;sim.player.heading=.4;
 const at={...sim.player.position},v={x:3,y:-4,z:5};
 body.setLinvel(v,true);
 const place=vi.fn(),finish=vi.fn();
 expect(mount.dismountScripted(bike,true,{rear:true,stillSeated:()=>!place.mock.calls.length,place,finish})).toBe(true);
 for(let i=0;i<21;i++)mount.step(1/60);
 expect(place).not.toHaveBeenCalled();
 mount.step(1/60);
 expect(place).toHaveBeenCalledWith(expect.anything(),bike.heading(),expect.objectContaining(v));
 expect(mount.rolling).toBe(true);expect(finish).not.toHaveBeenCalled();
 expect(mount.reservesExit(bike,0)).toBe(true);expect(mount.reservesExit(bike,'driver')).toBe(false);
 expect(sim.player.heading).toBe(.4);expect(sim.player.position).toEqual(at);
 bike.dispose();
 for(let i=22;i<ticks-1;i++)mount.step(1/60,false,1);
 expect(mount.rolling).toBe(true);
 mount.step(1/60,false,1);
 expect(mount.active).toBe(false);
 expect(place).toHaveBeenCalledTimes(1);expect(finish).toHaveBeenCalledOnce();
 expect(mount.reservesExit(bike,0)).toBe(false);
});

const pedClips=readIfp(new Uint8Array(readFileSync('public/play/world/files/animations/ped.ifp'))).animations;
async function takeover(id:number,side:'left'|'right'){
 const {bike,mount,sim}=await setup(id);
 mount.clips['blocks'].set('ped',new Map(pedClips.map(clip=>[clip.name.toLowerCase(),clip])));
 const at=mount.passengerDoorPoint(bike,side)!;
 bike.setPlayerOutAsPassenger({x:at.x+.2,y:0,z:at.z-.1});
 const board=vi.fn(()=>bike.setPlayerInAsPassenger(1));
 let opener:()=>number|undefined=()=>undefined;
 const pull=vi.fn((sample:()=>number|undefined)=>{opener=sample;return true;});
 expect(mount.mountPassenger(bike,side,board,{pull})).toBe('started');
 return {bike,mount,sim,at,board,pull,elapsed:()=>opener()};
}

test.each([[522,'left','bike_elbowl','bikes_jumponr',54],[471,'right','bike_elbowr','quad_geton_rhs',44]] as const)(
 'a named rear pull on %i uses the same lineup and reservation through both clips',async(id,side,elbow,jump,frames)=>{
  const {mount,bike,sim,board,at,pull,elapsed}=await takeover(id,side);
  expect(pull).toHaveBeenCalledOnce();
  expect(mount.pose()).toMatchObject({clip:elbow,world:true,blend:1});
  expect(mount.requiredClips()[elbow].duration).toBeCloseTo(58/60);
  expect(mount.reservesEntry(bike,0)).toBe(true);
  expect(mount.reservesEntry(bike,'driver')).toBe(false);
  const inward=bike.heading()+(side==='left'?-Math.PI/2:Math.PI/2);
  mount.checkPulloutInput(0,-1,inward,false);
  mount.checkPulloutInput(0,.75,inward,false);
  for(let i=0;i<18;i++)mount.step(1/60);
  expect(elapsed()).toBeCloseTo(.3,6);
  expect(sim.player.position.x).toBeCloseTo(at.x+.1,5);
  for(let i=18;i<57;i++)mount.step(1/60);
  expect(mount.phase).toBe('pullout');
  expect(sim.player.position.x).toBeCloseTo(at.x,5);
  mount.step(1/60);
  expect(elapsed()).toBeUndefined();
  expect(mount.phase).toBe('mount');
  expect(mount.pose()).toMatchObject({clip:jump,seconds:0});
  expect(sim.player.position.x).toBeCloseTo(at.x,5);
  expect(mount.reservesEntry(bike,0)).toBe(true);
  expect(sim.playerCollider.isEnabled()).toBe(false);
  for(let i=0;i<frames-1;i++)mount.step(1/60);
  expect(board).not.toHaveBeenCalled();
  mount.step(1/60);
  expect(board).toHaveBeenCalledOnce();
  expect(mount.active||mount.reservesEntry(bike,0)).toBe(false);
  expect(bike.playerPassengerSeat).toBe(1);
  expect(bike.hasDriver).toBe(true);
 });

test.each(['left','right'] as const)('steering away on the first %s elbow frame latches quit until frame 58',async side=>{
 const {bike,mount,sim,board,elapsed}=await takeover(522,side);
 const inward=bike.heading()+(side==='left'?-Math.PI/2:Math.PI/2);
 mount.checkPulloutInput(0,.76,inward,false);
 mount.checkPulloutInput(0,-1,inward,false);
 mount.step(57/60);
 expect(mount.phase).toBe('pullout');
 expect(sim.playerCollider.isEnabled()).toBe(false);
 mount.step(1/60);
 expect(mount.active).toBe(false);
 expect(elapsed()).toBeUndefined();
 expect(board).not.toHaveBeenCalled();
 expect(sim.playerCollider.isEnabled()).toBe(true);
 expect(bike.hasDriver).toBe(true);
});

import {expect,test,vi} from 'vitest';
import {WeaponSystem} from '../src/weapons/WeaponSystem';
import {WorldPlane} from '../src/simulation/WorldPlane';
import {CRIME} from '../src/simulation/nativeWanted';
import {EXPLOSION,explosionParams} from '../src/combat/nativeExplosion';
import type {Simulation} from '../src/simulation/Simulation';

// Level flight at (0,30,0) facing -z. The pilot sits at (-0.43,31.5,-1.49) in renderer coordinates.
const from={x:-50,y:31.5,z:-1.49},to={x:50,y:31.5,z:-1.49};
function setup(modelId=497){
 const body={handle:7,rotation:()=>({x:0,y:0,z:0,w:1}),translation:()=>({x:0,y:30,z:0}),numColliders:()=>1,collider:()=>({handle:17})};
 const heli=Object.assign(Object.create(WorldPlane.prototype),{
  health:1000,body,modelId,assets:{vehicle:{type:modelId===464||modelId===520?'plane':'heli'}},heliPilot:{mission:40},
  canBeDamaged:true,occupied:false,playerPassengerSeat:0,bombTimerMs:0,
 }) as WorldPlane;
 const crime=vi.fn(),blast=vi.fn(),pilot=vi.fn((h:WorldPlane,balance:number)=>({health:h.health,balance}));
 const weapons=Object.assign(Object.create(WeaponSystem.prototype),{
  hits:0,pedestrians:()=>undefined,fleet:()=>({planes:[heli]}),policeHelis:()=>[heli],
  sim:{playerProofs:{explosion:true}},onCrime:crime,explode:blast,onHeliPilotHit:pilot
 }) as WeaponSystem;
 const sniper=(a=from,b=to)=>weapons['testSniperCollision'](a,b);
 const shot=(byPlayer=true)=>weapons['damage'](17,3000,{x:1,y:0,z:0},false,'bullet',{byPlayer,weapon:31});
 const rocket=()=>weapons['blast'](body.translation(),explosionParams(EXPLOSION.rocket),undefined,true);
 return {heli,body,crime,blast,pilot,sniper,shot,rocket};
}

test('a pilot hit starts a crash and clears SWAT without a destruction crime or an immediate explosion',()=>{
 const {heli,sniper,blast,crime,pilot,body}=setup();
 const rand=vi.spyOn(Math,'random').mockReturnValueOnce(0).mockReturnValue(1/32768);
 try{
  sniper();
  expect(heli.health).toBe(0);expect(heli.heliPilot?.mission).toBe(58);expect(heli.wrecked).toBe(false);
  expect(blast).not.toHaveBeenCalled();expect(crime).not.toHaveBeenCalled();
  expect(pilot).toHaveReturnedWith({health:0,balance:Math.fround(-.05)});
  // The second direct BlowUpCar call reaches an aircraft already in mission 58.
  sniper();
  expect(heli.wrecked).toBe(true);expect(blast).toHaveBeenCalledTimes(1);expect(crime).not.toHaveBeenCalled();
  expect(pilot).toHaveLastReturnedWith({health:0,balance:Math.fround(.05)});
  expect(blast).toHaveBeenCalledWith(body.translation(),EXPLOSION.aircraft,undefined,true,true,-1,expect.any(Function));
  const follow=blast.mock.calls[0][6];body.translation=()=>({x:1,y:20,z:30});
  expect(follow()).toEqual({x:1,y:20,z:30});
  sniper();expect(blast).toHaveBeenCalledTimes(1);expect(pilot).toHaveBeenCalledTimes(2);
  heli.disposed=true;expect(follow()).toBeUndefined();
 }finally{rand.mockRestore();}
});

test('a bulletproof airframe prevents the pilot hit, while the vehicle damage switch gates only BlowUpCar',()=>{
 const {heli,sniper,blast,pilot}=setup();
 heli.proofs={bullet:true,fire:false,explosion:false,collision:false,melee:false};sniper();
 expect(heli.health).toBe(1000);expect(pilot).not.toHaveBeenCalled();
 heli.proofs.bullet=false;heli.canBeDamaged=false;sniper();
 expect(heli.health).toBe(1000);expect(pilot).toHaveBeenCalledTimes(1);expect(blast).not.toHaveBeenCalled();
});

test('a bullet over 0.8 off the seat, or rising more steeply than 30 degrees, misses the pilot',()=>{
 const {heli,sniper,pilot}=setup();
 sniper({...from,z:-2.3},{...to,z:-2.3});
 sniper({x:-.43,y:0,z:-1.49},{x:-.43,y:60,z:-1.49});
 expect(heli.health).toBe(1000);expect(pilot).not.toHaveBeenCalled();
});

test.each([true,false])('ordinary lethal gunfire reports the crash once, only for player damage (%s)',byPlayer=>{
 const {heli,shot,blast,crime,pilot}=setup();
 expect(shot(byPlayer)).toBe(true);
 expect(heli.health).toBe(0);expect(heli.heliPilot?.mission).toBe(58);expect(heli.wrecked).toBe(false);
 expect(shot(byPlayer)).toBe(false);expect(blast).not.toHaveBeenCalled();expect(pilot).not.toHaveBeenCalled();
 expect(crime).toHaveBeenCalledTimes(byPlayer?1:0);
 if(byPlayer)expect(crime).toHaveBeenCalledWith(CRIME.destroyHeli,'plane:7');
});

test.each([497,501])('a lethal blast reports the crime for model %i while the bomb timer is still armed',model=>{
 const {heli,rocket,blast,crime}=setup(model);
 rocket();expect(heli.bombTimerMs).toBeGreaterThan(0);
 expect(heli.wrecked).toBe(false);expect(blast).not.toHaveBeenCalled();
 expect(crime).toHaveBeenCalledExactlyOnceWith(model===497?CRIME.destroyHeli:CRIME.destroyVehicle,'plane:7');
});

test('a Hydra reports its destruction crime on the lethal hit and explodes only after mission 57',()=>{
 const {heli:plane,shot,blast,crime}=setup(520);
 plane.heliPilot=undefined;
 plane.planePilot={mission:22} as NonNullable<WorldPlane['planePilot']>;
 expect(shot()).toBe(true);
 expect(plane).toMatchObject({crashing:true,wrecked:false,planePilot:{mission:57}});
 expect(blast).not.toHaveBeenCalled();
 expect(shot()).toBe(false);
 expect(crime).toHaveBeenCalledExactlyOnceWith(CRIME.destroyPlane,'plane:7');
 expect(plane.damage(0)).toBe(true);
 expect(plane).toMatchObject({wrecked:true,explosionByPlayer:true});
});

test.each([464,465,501,520])('immediate aircraft destruction uses the native crime and explosion types for model %i',model=>{
 const {heli,shot,blast,crime}=setup(model);
 // A player-piloted Hydra bypasses the AI crash mission.
 if(model===520){
  heli.occupied=true;
  heli['sim']={playerCollider:{setEnabled:vi.fn()},vehicleOccupantDied:vi.fn()} as unknown as Simulation;
 }
 shot();expect(heli.wrecked).toBe(true);expect(blast).toHaveBeenCalledTimes(1);
 expect(crime).toHaveBeenCalledExactlyOnceWith(model===520?CRIME.destroyPlane:CRIME.destroyVehicle,'plane:7');
 expect(blast.mock.calls[0][1]).toBe(model===520?EXPLOSION.aircraft:EXPLOSION.rcVehicle);
});

test.each([464,465,501])('the RC blast for model %i lasts 750 ms and does not follow the wreck',model=>{
 const {heli}=setup(model),follow=vi.fn(()=>heli.body.translation());
 const sim={playerProofs:{explosion:true}} as unknown as Simulation;
 const weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const explosion=vi.fn();weapons.onExplosion=explosion;
 const at={x:0,y:0,z:30};
 weapons.aircraftExplosion(heli,false,follow);
 expect(explosion).toHaveBeenCalledExactlyOnceWith(heli.body.translation(),expect.objectContaining({radius:3,force:90}),false);
 expect(weapons.explosionSlots.inArea(EXPLOSION.rcVehicle,at,at)).toBe(true);
 weapons.explosionSlots.update(749, .749);
 expect(follow).not.toHaveBeenCalled();expect(weapons.explosionSlots.count).toBe(1);
 weapons.explosionSlots.update(750,.001);expect(weapons.explosionSlots.count).toBe(0);
});

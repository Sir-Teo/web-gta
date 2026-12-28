import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {SimulationWorld} from '../src/simulation/SimulationWorld';
import {NativeMovingComponent} from '../src/simulation/nativeMovingComponent';
import {WorldCar} from '../src/simulation/WorldCar';
import {LEVEL_WHEELS} from '../src/simulation/specialVehicleCollision';

beforeAll(async()=>{await RAPIER.init();});

const script={angle:1,mission:true,player:false,timeStep:1,pad:0};
const player={angle:-1,mission:false,player:true,timeStep:1,pad:0};
const pulse={frontLeft:1,rearLeft:.75,frontRight:.5,rearRight:.25};
function fixture(){
 const world=new SimulationWorld({x:0,y:0,z:0}),pool=world.specialCollision;
 const make=()=>world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
 return {world,pool,make};
}

test('first free slot follows body identity across deletion, stale references and world cleanup',()=>{
 const {world,pool,make}=fixture();
 const cars=Array.from({length:5},make);
 try{
  expect(cars.map(body=>pool.acquire(body)?.index)).toEqual([0,1,2,3,undefined]);
  expect(pool.setWheels(cars[1],pulse)).toBe(true);
  expect(pool.acquire(cars[1])?.wheels).toEqual(pulse);
  expect(pool.setWheels(cars[4],pulse)).toBe(false);
  world.removeRigidBody(cars[3]);world.removeRigidBody(cars[1]);
  expect(pool.acquire(cars[1])).toBeUndefined();
  const admitted=pool.acquire(cars[4]);
  expect(admitted).toMatchObject({index:1,wheels:LEVEL_WHEELS});
  expect(pool.release(cars[1])).toBe(false);
  expect(pool.acquire(cars[4])).toBe(admitted);
  expect(pool.acquire(make())?.index).toBe(3);
 }finally{world.free();}
 expect(pool.get(cars[4])).toBeUndefined();
});

test('model and driver gates precede allocation, while the dead zone and zero command follow it',()=>{
 const {world,pool,make}=fixture();
 try{
  const component=(model:number)=>{
   const body=make();
   return {body,state:new NativeMovingComponent(model,()=>!!pool.acquire(body))};
  };
  const first=component(530),ordinary=component(492);
  for(const input of [{...player,playing:false},{...player,player:false},{...script,mission:false}]){
   expect(first.state.update(input)).toBe(false);
   expect(pool.get(first.body)).toBeUndefined();
  }
  expect(ordinary.state.automatic).toBe(false);
  expect(ordinary.state.update(script)).toBe(false);
  expect(pool.get(ordinary.body)).toBeUndefined();
  for(const model of [524,544]){
   const {state,body}=component(model);
   expect(state.automatic).toBe(model===524);
   state.update(script);expect(state.angle).toBe(2500);expect(pool.get(body)).toBeUndefined();
  }
  expect(first.state.update({...player,pad:-10})).toBe(false);
  expect(pool.get(first.body)?.index).toBe(0);
  const second=component(406);
  second.state.update({...script,angle:0});
  expect(pool.get(second.body)?.index).toBe(1);
  ordinary.state.update({...script,player:true});
  expect(pool.get(ordinary.body)?.index).toBe(2);
  pool.setWheels(make(),pulse);
  const waiting=component(592);
  expect(waiting.state.update(script)).toBe(false);
  expect(waiting.state.angle).toBe(0);
  expect(first.state.update({...player,pad:128})).toBe(true);
  expect(first.state.angle).toBe(10);
  world.removeRigidBody(second.body);
  expect(waiting.state.update(script)).toBe(true);
  expect(pool.get(waiting.body)?.index).toBe(1);
 }finally{world.free();}
});

function hydraulicCar(world:SimulationWorld,body:RAPIER.RigidBody){
 const step=vi.fn((_input:unknown)=>({sounds:[]}));
 const restore=vi.fn();
 const movingComponent=new NativeMovingComponent(492);
 movingComponent.angle=500;
 const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
  sim:{world,gamePlaying:()=>true},car:{body,restoreSuspensionLines:restore},
  modelId:492,movingComponent,gasPedal:0,prevSpeed:0,hydraulicClock:0,missionCar:true,driverless:false,
  pad:{hornJustDown:false},hydraulics:{get angle(){return movingComponent.angle;},step},
 });
 return {car,step,restore,tick:()=>car['hydraulicControl'](1/30)};
}

test('the mission hydraulic step requires a reserved slot, consumes all corners once and preserves a pending reset',()=>{
 const {world,pool,make}=fixture();
 try{
  const body=make(),{car,tick,step,restore}=hydraulicCar(world,body);
  tick();expect(step).not.toHaveBeenCalled();expect(pool.get(body)).toBeUndefined();
  pool.setWheels(body,pulse);
  car.driverless=true;tick();expect(step).not.toHaveBeenCalled();
  car.resetHydraulics();
  expect(car.hydraulics!.angle).toBe(0);expect(car.hydraulicWheels).toEqual(pulse);
  car.driverless=false;tick();tick();
  expect(step.mock.calls.map(([input])=>(input as {scripted:unknown}).scripted)).toEqual([pulse,LEVEL_WHEELS]);
  body.setLinvel({x:2,y:-3,z:4},true);
  car.removeHydraulics();
  expect(restore).toHaveBeenCalledTimes(1);
  expect(body.linvel()).toMatchObject({x:2,y:1,z:4});
  expect(pool.get(body)).toBeUndefined();
  expect(pool.setWheels(body,pulse)).toBe(true);
  car.removeHydraulics();
  expect(car.hydraulicWheels).toEqual(pulse);
 }finally{world.free();}
});

test('player hydraulics acquire on an idle frame while playing, clear pending script changes and retry after exhaustion',()=>{
 const {world,pool,make}=fixture();
 try{
  const body=make(),{car,tick,step}=hydraulicCar(world,body);
  car.occupied=true;
  const playing=vi.fn(()=>false);
  car['sim'].gamePlaying=playing;
  tick();expect(pool.get(body)).toBeUndefined();
  const owners=Array.from({length:4},make);
  owners.forEach(owner=>pool.acquire(owner));
  playing.mockReturnValue(true);tick();expect(step).not.toHaveBeenCalled();
  world.removeRigidBody(owners[2]);tick();
  expect(pool.get(body)?.index).toBe(2);
  pool.setWheels(body,pulse);tick();
  expect(step).toHaveBeenLastCalledWith(expect.objectContaining({player:true,scripted:undefined}));
  expect(car.hydraulicWheels).toEqual(LEVEL_WHEELS);
  car.occupied=false;car.driverless=true;tick();
  expect(pool.get(body)?.index).toBe(2);
 }finally{world.free();}
});

test('03A2 routes a seated player between pad and script hydraulics without changing seats',()=>{
 const {world,pool,make}=fixture();
 try{
  const body=make(),{car,tick,step}=hydraulicCar(world,body);
  car.occupied=true;
  const stick={leftRight:90,upDown:0};
  Object.assign(car.pad,{hornJustDown:true,hydraulicJump:true,stick});
  // HydraulicControl 0x6a1fe8–2054 selects the controller before looking for CJ.
  car.scriptStatus=3;tick();
  expect(pool.get(body)).toBeUndefined();
  pool.setWheels(body,pulse);
  for(const status of [2,4]){
   car.scriptStatus=status;tick();
   expect(step).not.toHaveBeenCalled();
   expect(car.hydraulicWheels).toEqual(pulse);
  }
  car.scriptStatus=3;tick();
  expect(step).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
   player:false,scripted:pulse,hornJustDown:false,jump:false,stick:{leftRight:0,upDown:0},
  }));
  expect(car.hydraulicWheels).toEqual(LEVEL_WHEELS);
  car.scriptStatus=0;tick();
  expect(step).toHaveBeenLastCalledWith(expect.objectContaining({player:true,scripted:undefined,hornJustDown:true,jump:true,stick}));
  expect(car.occupied).toBe(true);
 }finally{world.free();}
});

test('STATUS_PLAYER without a pad keeps the default four raised corners and ignores script and horn',()=>{
 const {world,pool,make}=fixture();
 try{
  const body=make(),{car,tick,step}=hydraulicCar(world,body);
  car.occupied=false;car.scriptStatus=0;
  Object.assign(car.pad,{hornJustDown:true,stick:{leftRight:90,upDown:0}});
  pool.setWheels(body,pulse);
  car['hydraulicControl'](1/90);
  expect(step).not.toHaveBeenCalled();
  tick();
  expect(step).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({player:true,jump:true,scripted:undefined,hornJustDown:false}));
  expect(car.hydraulicWheels).toEqual(LEVEL_WHEELS);
 }finally{world.free();}
});

test('STATUS_PHYSICS consumes queued wheels on an empty mission car only',()=>{
 const {world,pool,make}=fixture();
 try{
  const body=make(),{car,tick,step}=hydraulicCar(world,body);
  car.occupied=false;car.driverless=true;car.driverOut=true;car.missionCar=false;
  car.scriptStatus=3;
  pool.setWheels(body,pulse);tick();
  expect(step).not.toHaveBeenCalled();
  expect(car.hydraulicWheels).toEqual(pulse);
  car.missionCar=true;tick();
  expect(step).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({player:false,scripted:pulse}));
  expect(car.hydraulicWheels).toEqual(LEVEL_WHEELS);
  expect(car.driverOut).toBe(true);
 }finally{world.free();}
});

test('hydraulic roll damping checks status and the strict half-height threshold on both corners',()=>{
 const {world,pool,make}=fixture();
 try{
  const body=make(),{car}=hydraulicCar(world,body);
  car.occupied=true;
  car.pad.stick={leftRight:90,upDown:0};
  // ProcessControl 0x6a907c–90fc reads the current pair, independent of input consumption.
  const roll=(status:number)=>{
   car.scriptStatus=status;
   body.setAngvel({x:0,y:0,z:2},true);
   car['hydraulicSettle'](1/50);
   return body.angvel().z;
  };
  expect(roll(0)).toBeLessThan(2);
  pool.setWheels(body,{...pulse,rearLeft:.5});
  expect(roll(3)).toBe(2);
  pool.setWheels(body,pulse);
  expect(roll(2)).toBe(2);
  expect(roll(4)).toBe(2);
  expect(roll(3)).toBeLessThan(2);
  body.setLinvel({x:10,y:0,z:0},true);
  expect(roll(3)).toBe(2);
 }finally{world.free();}
});

test('a raised dumper uses the current collision box for pickups, range checks and immersion',()=>{
 const {world,make}=fixture();
 try{
  const body=make(),bounds={min:[-1,-2,-1],max:[1,2,1]},raised={min:[-1,-2,-1],max:[1,2,4]};
  const car:WorldCar=Object.assign(Object.create(WorldCar.prototype),{
   modelId:406,car:{body},waterLevel:()=>0,water:{touching:false,buoyancy:10},
   wheelGround:[true,true,true,true],splashClock:0,input:{suspension:{makeMassTwiceAsBig:false}},
   assets:{collision:{bounds},handling:{buoyancy:10,values:{mass:1000,turnMass:1500,centerOfMassX:0,centerOfMassY:0,centerOfMassZ:0}}},
  });
  const point={x:0,y:3,z:0};
  expect(car.sphereTouches(point,.1)).toBe(false);
  car['movingBounds']=raised;
  expect(car.sphereTouches(point,.1)).toBe(true);
  expect(car.boundRadius).toBeCloseTo(Math.sqrt(21));
  car['floatOnWater'](1/50);
  // A metre below water in a five-metre box. Impulse is 10 * 1/5 in
  // native units, converted to metres per second on a 1000 kg body.
  expect(body.linvel().y).toBeCloseTo(.1,5);
 }finally{world.free();}
});

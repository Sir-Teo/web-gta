import {readFileSync} from 'node:fs';
import {describe,expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {ScmMission} from '../src/simulation/ScmMission';
import {scmOpcode} from '../src/engine/scmOpcodes';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const position={x:100,y:200,z:3},door={x:102,y:200,z:3};
type Body={seat?:number;position:typeof position;health:number;gone:boolean};
async function setup(random:boolean,capacity=3,playerSeat?:number){
 const car={position},streetSeats=new Set<number>();
 const rider=async(_car:unknown,seat:number):Promise<Body>=>({seat,position,health:100,gone:false});
 const host={
  spawnScriptVehicle:async()=>car,scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>position,
  scriptVehicleMaximumPassengers:()=>capacity,scriptVehicleSeatDoor:()=>door,
  scriptPassengerIndex:vi.fn((_vehicle:unknown,seat:number)=>seat),
  scriptPassengerSeatTaken:(vehicle:unknown,seat:number)=>vehicle===car&&streetSeats.has(seat),
  playerPassengerExiting:vi.fn(()=>false),
  playerVehicleEntity:()=>playerSeat===undefined?undefined:car,
  playerPed:()=>({health:100,position,vehicle:playerSeat===undefined?undefined:{passenger:true,passengerSeat:playerSeat}}),
  clearPlayerTasks:vi.fn(),warpPlayerFromCarToCoord:vi.fn((_at:typeof position)=>{playerSeat=undefined;return true;}),
  spawnScriptPedInCar:(_type:number,_model:number,vehicle:unknown,seat:number)=>rider(vehicle,seat),
  spawnScriptRandomPedInCar:rider,
  spawnScriptPed:async(_type:number,_model:number,at:typeof position)=>({position:at,health:100,gone:false}),
  notifyScriptPedTeleport:vi.fn(),placeScriptPed:vi.fn(),scriptPedHeading:()=>0,
  warpScriptPedToCoord:vi.fn((ped:Body,at:typeof position)=>{ped.position=at;}),
  scriptPedAlive:(p:Body)=>!p.gone,removeScriptPed:(p:Body)=>{p.gone=true;},clearScriptPedTasks:()=>{},
  scriptPedHealth:(p:Body)=>p.health,setScriptPedHealth:(p:Body,value:number)=>{p.health=value;},
  scriptPedPosition:(p:Body)=>p.position,scriptPedArea:()=>0,setScriptPedArea:()=>{},
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any),w=m.runtime.world!;
 const vehicle=m.vehicles.create(492,position);
 await m.vehicles.whenSettled(vehicle);
 const create=(seat:number)=>random?w.createRandomCharInCar!(vehicle,seat):w.createCharInsideCar!(vehicle,4,7,seat);
 const verifyRide=async(handle:number,seat:number)=>{
  expect(handle).toBeGreaterThan(1);
  expect(w.pedVehicle!(handle)).toBe(vehicle);
  expect(m.peds.rideOf(handle)).toEqual({vehicle,seat});
  await vi.waitFor(()=>expect(m.peds.settledFor(handle)).toBe(true),{interval:1});
  expect(w.pedExists!(handle)).toBe(true);
  expect(m.peds.entity(handle)).toMatchObject({seat});
 };
 return {m,w,car,vehicle,create,verifyRide,streetSeats,host};
}

async function traffic(random=false,capacity=3,playerSeat?:number){
 const f=await setup(random,capacity,playerSeat);
 const riders=new Map<number,Body>(),leaving=new Set<Body>();
 const install=(seat:number)=>{
  const ped={seat,position,health:71,gone:false};
  riders.set(seat,ped);f.streetSeats.add(seat);return ped;
 };
 const exit=vi.fn((ped:Body,immediate?:boolean)=>{
  if(ped.seat===undefined||riders.get(ped.seat)!==ped)return false;
  leaving.add(ped);
  if(immediate){riders.delete(ped.seat);f.streetSeats.delete(ped.seat);}
  return true;
 });
 Object.assign(f.host,{
  scriptVehiclePassengerPed:(car:unknown,seat:number)=>{
   const ped=car===f.car?riders.get(seat):undefined;
   return ped&&{ped,pedType:5,model:'BFYRI'};
  },
  streetPassengerExiting:(ped:Body)=>leaving.has(ped),
  requestStreetPassengerExit:exit,
 });
 return {...f,install,exit,leaving};
}

test('traffic passenger counts are passive and share extended seats with CJ and pending script riders',async()=>{
 const {m,w,vehicle,install,streetSeats,create,verifyRide}=await traffic(false,6,1);
 const front=install(0),back=install(5);
 streetSeats.add(2); // A reservation prevents entry without adding a real passenger.
 expect(w.vehiclePassengerSeatIsFree!(vehicle,0)).toBe(false);
 expect(w.vehiclePassengerSeatIsFree!(vehicle,2)).toBe(false);
 expect(w.vehiclePassengerSeatIsFree!(vehicle,3)).toBe(true);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(3);
 expect(m.peds.count).toBe(0);
 const passenger=w.pedInPassengerSeat!(vehicle,5)!;
 expect(m.peds.entity(passenger)).toBe(back);
 expect(m.peds.isMissionRider(passenger)).toBe(false);
 expect(m.peds.protectedOccupant(vehicle)).toBe(false);
 expect(m.peds.typeOf(passenger)).toBe(5);expect(m.peds.modelOf(passenger)).toBe('BFYRI');
 expect(w.pedInPassengerSeat!(vehicle,5)).toBe(passenger);
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(1);
 expect(w.pedInPassengerSeat!(vehicle,2)).toBe(-1);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(3);
 const first=create(-1),second=create(-1),full=create(-1);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(5);
 await verifyRide(first,3);await verifyRide(second,4);await verifyRide(full,-1);
 expect(m.peds.handleOf(front)).toBeUndefined();
 expect(w.vehiclePassengerCount!(vehicle)).toBe(5);
});

test.each([0,1,3,6])('0431 rejects the first unsupported passenger index with capacity %i',async capacity=>{
 const {w,vehicle}=await setup(false,capacity);
 if(capacity)expect(w.vehiclePassengerSeatIsFree!(vehicle,capacity-1)).toBe(true);
 expect(w.vehiclePassengerSeatIsFree!(vehicle,capacity)).toBe(false);
 expect(w.vehiclePassengerSeatIsFree!(vehicle,capacity+1)).toBe(false);
 expect(w.vehiclePassengerSeatIsFree!(vehicle,-2)).toBe(false);
 expect(w.pedInPassengerSeat!(vehicle,-2)).toBe(-1);
});

test('0432 reads the installed passenger directly without consulting the capacity or remapping the door',async()=>{
 const {w,vehicle,create,verifyRide,host}=await setup(false);
 const occupant=create(2);
 await verifyRide(occupant,2);
 host.scriptVehicleMaximumPassengers=()=>2;
 host.scriptPassengerIndex.mockReturnValue(0);
 expect(w.pedInPassengerSeat!(vehicle,2)).toBe(occupant);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(-1);
});

test('seat -1 reads the driver, with a passive 0431 and the same borrowed handle as GET_DRIVER_OF_CAR for 0432',async()=>{
 const {m,w,vehicle,host}=await setup(false,0);
 expect(w.vehiclePassengerSeatIsFree!(vehicle,-1)).toBe(true);
 expect(w.pedInPassengerSeat!(vehicle,-1)).toBe(-1);
 const driver={position,health:100,gone:false};
 Object.assign(host,{scriptVehicleDriverSeated:()=>true,scriptVehicleDriverPed:()=>({ped:driver,pedType:4,model:7})});
 expect(w.vehiclePassengerSeatIsFree!(vehicle,-1)).toBe(false);
 expect(m.peds.count).toBe(0);
 const handle=w.pedInPassengerSeat!(vehicle,-1)!;
 expect(m.peds.entity(handle)).toBe(driver);
 expect(w.vehicleDriver!(vehicle)).toBe(handle);
 expect(m.peds.count).toBe(1);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(0);
});

test.each(['create','random','warp'])('%s on a named traffic seat releases it immediately while the original actor streams out',async mode=>{
 const {m,w,vehicle,install,exit,create,verifyRide}=await traffic(mode==='random');
 const ped=install(0),other=install(2);
 const known=mode==='random'?w.pedInPassengerSeat!(vehicle,0):undefined;
 const replacement=mode==='warp'?create(1):create(0);
 if(mode==='warp'){
  await verifyRide(replacement,1);
  w.warpPedIntoCarAsPassenger!(replacement,vehicle,0);
 }
 expect(exit).toHaveBeenCalledExactlyOnceWith(ped,true);
 const old=m.peds.handleOf(ped)!;
 expect(old).toBeGreaterThan(1);
 if(known!==undefined)expect(old).toBe(known);
 expect(m.peds.rideOf(old)).toBeUndefined();
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(replacement);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(2);
 expect(m.peds.handleOf(other)).toBeUndefined();
 const walker={position:door,health:ped.health,gone:false};
 expect(m.peds.leavePopulationSeat(old,door,async()=>walker)).toBe(true);
 await verifyRide(replacement,0);
 await vi.waitFor(()=>expect(m.peds.entity(old)).toBe(walker),{interval:1});
 expect(m.peds.handleOf(walker)).toBe(old);
 expect(m.peds.isMissionRider(old)).toBe(false);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(2);
});

test('an ambient passenger already leaving cannot be displaced by either creation or a warp',async()=>{
 const {w,vehicle,install,leaving,exit,create,verifyRide}=await traffic();
 const ped=install(0);leaving.add(ped);
 await verifyRide(create(0),-1);
 const original=w.pedInPassengerSeat!(vehicle,0),other=create(1);
 await verifyRide(other,1);
 w.warpPedIntoCarAsPassenger!(other,vehicle,0);
 expect(exit).not.toHaveBeenCalled();
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(original);
 // Indexed AddPassenger fails after the old seat has been released.
 await verifyRide(other,-1);
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(-1);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
});

test('CJ can displace an unqueried traffic passenger but cannot claim a reserved door',async()=>{
 const {m,w,car,vehicle,host,install,exit,streetSeats}=await traffic();
 const warp=vi.fn(()=>true);
 Object.assign(host,{warpPlayerIntoCarAsPassenger:warp});
 const ped=install(0);streetSeats.add(1);
 w.warpPedIntoCarAsPassenger!(1,vehicle,1);
 expect(warp).not.toHaveBeenCalled();expect(exit).not.toHaveBeenCalled();
 w.warpPedIntoCarAsPassenger!(1,vehicle,0);
 expect(exit).toHaveBeenCalledExactlyOnceWith(ped,true);
 expect(warp).toHaveBeenCalledExactlyOnceWith(car,0);
 expect(m.peds.rideOf(m.peds.handleOf(ped)!)).toBeUndefined();
});

test('a rear seat shuffle respects an unqueried traffic passenger on the opposite side',async()=>{
 const {m,w,vehicle,install,create,verifyRide}=await traffic();
 const other=install(2),rider=create(1);
 await verifyRide(rider,1);
 w.givePedScriptedTask!(rider,{kind:'shuffleToNextCarSeat',vehicle},0x0676);
 expect(m.peds.rideOf(rider)?.seat).toBe(1);
 expect(m.peds.handleOf(other)).toBeUndefined();
 expect(w.vehiclePassengerCount!(vehicle)).toBe(2);
});

test('everyone leaving a car addresses both borrowed and unqueried passenger slots once in seat order',async()=>{
 const {m,w,vehicle,install}=await traffic();
 const front=install(0),rear=install(2);
 const known=w.pedInPassengerSeat!(vehicle,2);
 const task=w.givePedScriptedTask!,dispatch=vi.fn();
 w.givePedScriptedTask=dispatch;
 task(-1,{kind:'everyoneLeaveCar',vehicle},0x0822);
 expect(dispatch.mock.calls.map(([handle])=>m.peds.entity(handle))).toEqual([front,rear]);
 expect(dispatch.mock.calls[1][0]).toBe(known);
 expect(dispatch.mock.calls[0][1]).toMatchObject({kind:'leaveCar',vehicle});
 expect(dispatch.mock.calls[0][1].delay).toBeLessThan(750);
 expect(dispatch.mock.calls[1][1].delay).toBeGreaterThanOrEqual(1250);
});

test('068B draws for CJ in actual seat order and ignores unassigned occupants',async()=>{
 const {w,m,vehicle,create,verifyRide}=await setup(false,3,1);
 const right=create(2),front=create(0),overflow=create(-1);
 await verifyRide(right,2);await verifyRide(front,0);await verifyRide(overflow,-1);
 const draw=vi.spyOn(m as any,'randomSample16').mockReturnValueOnce(0xffff).mockReturnValueOnce(0).mockReturnValueOnce(0x8000);
 const task=w.givePedScriptedTask!,dispatch=vi.fn();
 w.givePedScriptedTask=dispatch;
 const opcode=scmOpcode('TASK_EVERYONE_LEAVE_CAR');
 task(-1,{kind:'everyoneLeaveCar',vehicle},opcode);
 expect(dispatch.mock.calls).toEqual([
  [front,{kind:'leaveCar',vehicle,delay:749},opcode],
  [1,{kind:'leaveCar',vehicle,delay:750},opcode],
  [right,{kind:'leaveCar',vehicle,delay:1500},opcode],
 ]);
 expect(draw).toHaveBeenCalledTimes(3);
});

test('068B counts a passenger delay as active LeaveCar until cancelled, unlike a pause before a future exit',async()=>{
 const {w,m,vehicle,host,create,verifyRide}=await setup(false);
 const passenger=create(1);
 await verifyRide(passenger,1);
 const animate=vi.fn(()=>({running:()=>true,cancel:vi.fn()}));
 Object.assign(host,{scriptVehicleStill:()=>true,animateScriptOccupantExit:animate});
 w.givePedSequence!(passenger,[{kind:'pause',time:1000},{kind:'leaveCar',vehicle}],false,scmOpcode('PERFORM_SEQUENCE_TASK'));
 m['processRunners'](.25);
 expect(w.pedSequenceProgress!(passenger)).toBe(0);
 expect(m.occupantLeaving(passenger)).toBeFalsy();
 w.clearPedTasks!(passenger);
 // 0x63acbc–d0 creates task 704 with the delay already inside it.
 vi.spyOn(m as any,'randomSample16').mockReturnValue(0); // 750 ms for seat 1
 w.givePedScriptedTask!(-1,{kind:'everyoneLeaveCar',vehicle},scmOpcode('TASK_EVERYONE_LEAVE_CAR'));
 m['processRunners'](.5);
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(passenger);
 expect(animate).not.toHaveBeenCalled();
 expect(m.occupantLeaving(passenger)).toBe(true);
 w.clearPedTasks!(passenger);
 expect(m.occupantLeaving(passenger)).toBeFalsy();
 m['processRunners'](1);
 expect(animate).not.toHaveBeenCalled();
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(passenger);
});

test('068B leaves a seatless CJ in the vehicle and consumes no passenger draw',async()=>{
 const {w,m,vehicle}=await setup(false,1,-1);
 const draw=vi.spyOn(m as any,'randomSample16');
 const task=w.givePedScriptedTask!,dispatch=vi.fn();
 w.givePedScriptedTask=dispatch;
 task(-1,{kind:'everyoneLeaveCar',vehicle},scmOpcode('TASK_EVERYONE_LEAVE_CAR'));
 expect(dispatch).not.toHaveBeenCalled();
 expect(draw).not.toHaveBeenCalled();
 expect(w.pedVehicle!(1)).toBe(vehicle);
});

test('parking requests one ordinary exit for each ambient passenger without spawning a second actor',async()=>{
 const {m,w,car,vehicle,install,exit}=await traffic();
 const front=install(0),rear=install(1);
 w.pedInPassengerSeat!(vehicle,0);
 m.leaveParkedVehicle(car,()=>7);
 expect(exit.mock.calls).toEqual([[front],[rear]]);
 expect(w.vehiclePassengerCount!(vehicle)).toBe(2);
});

test('only the driver keeps cancelling cruise while a moving vehicle slows for exit',async()=>{
 const {m,w,vehicle,car,host,create,verifyRide}=await setup(false,8);
 const passenger=create(0);
 await verifyRide(passenger,0);
 const driver=m.peds.createInCar(4,7,vehicle,'driver');
 await vi.waitFor(()=>expect(m.peds.settledFor(driver)).toBe(true),{interval:1});
 const tick=()=>(m as any).processRunners(1/30);
 let still=false;
 const stop=vi.fn(),cruise=vi.fn(),cancel=vi.fn(),animate=vi.fn(()=>({running:()=>true,cancel}));
 Object.assign(host,{scriptVehicleStill:()=>still,stopScriptVehicle:stop,setScriptVehicleAutopilot:cruise,animateScriptOccupantExit:animate});
 w.givePedScriptedTask!(passenger,{kind:'leaveCar',vehicle},0x05cd);
 tick();tick();
 expect(stop).not.toHaveBeenCalled();
 expect(cruise).not.toHaveBeenCalled();
 expect(m.isScriptDriverSlowing(car)).toBe(false);
 w.givePedScriptedTask!(driver,{kind:'leaveAnyCar'},0x0633);
 tick();tick();
 expect(m.isScriptDriverSlowing(car)).toBe(true);
 expect(m.isScriptDriverSlowing({})).toBe(false);
 expect(stop.mock.calls).toEqual([[car,true],[car],[car],[car]]);
 expect(cruise.mock.calls).toEqual(Array(3).fill([car,'cruiseSpeed',0]));
 expect(animate).not.toHaveBeenCalled();
 expect(w.vehicleDriver!(vehicle)).toBe(driver);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(passenger);
 expect(w.pedIsSittingInCar!(driver,vehicle)).toBe(false);
 expect(w.pedIsSittingInAnyCar!(passenger)).toBe(false);
 w.clearPedTasks!(driver);tick();
 expect(m.isScriptDriverSlowing(car)).toBe(false);
 expect(w.pedIsSittingInCar!(driver,vehicle)).toBe(true);
 expect(w.pedIsSittingInAnyCar!(driver)).toBe(true);
 expect(w.pedIsSittingInAnyCar!(passenger)).toBe(false);
 expect(cruise).toHaveBeenCalledTimes(3);
 still=true;tick();
 expect(animate).toHaveBeenCalledExactlyOnceWith(car,m.peds.entity(passenger),0,expect.any(Function),false);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(passenger);
 expect(w.pedIsSittingInCar!(passenger,vehicle)).toBe(false);
 expect(w.pedIsSittingInAnyCar!(passenger)).toBe(false);
 expect(w.vehicleDriver!(vehicle)).toBe(driver);
 expect(m.isScriptDriverSlowing(car)).toBe(false);
 w.givePedScriptedTask!(driver,{kind:'leaveAnyCar'},0x0633);
 expect(animate).toHaveBeenLastCalledWith(car,m.peds.entity(driver),'driver',expect.any(Function),false);
 expect(m.isScriptDriverSlowing(car)).toBe(true);
 w.clearPedTasks!(driver);
 expect(m.isScriptDriverSlowing(car)).toBe(true);
 expect(cancel).not.toHaveBeenCalled();
 expect(w.vehicleDriver!(vehicle)).toBe(driver);
 expect(w.pedIsSittingInCar!(driver,vehicle)).toBe(false);
 expect(w.pedIsSittingInAnyCar!(driver)).toBe(false);
 w.clearPedTasksImmediately!(driver);
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(m.isScriptDriverSlowing(car)).toBe(false);
 expect(m.peds.rideOf(driver)).toBeUndefined();
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(passenger);
});

test('a moving immediate passenger respects a shared exit and rolls out through the real door',async()=>{
 const {m,w,vehicle,car,host,create,verifyRide}=await setup(false,8);
 create(-1);
 const h=create(-1);await verifyRide(h,1);
 const door={busy:true,entering:true,left:false};
 const tick=()=>{(m as any).processRunners(1/30);(m as any).processTaskRecords();};
 const jump=()=>w.givePedScriptedTask!(h,{kind:'leaveCarImmediately',vehicle},0x0622);
 const roll=vi.fn(),stop=vi.fn(),cancel=vi.fn();
 let seconds=0,still=false;
 const beginScriptJump=vi.fn(()=>({running:()=>true,ready:()=>seconds>.07,elapsed:()=>seconds,cancel}));
 Object.assign(host,{scriptVehicleStill:()=>still,scriptVehicleExitDoor:()=>door,stopScriptVehicle:stop,beginScriptJump,
  scriptVehicleVelocity:()=>({x:4,y:12,z:0}),rollOutScriptPed:roll});
 // A new request during entry fails. During exit it stays current and
 // remains cancelable without pulling the actor out.
 jump();expect(m.hasActiveScriptTask(h)).toBe(false);
 door.entering=false;
 jump();tick();expect(m.hasActiveScriptTask(h)).toBe(true);
 expect(w.pedIsSittingInCar!(h,vehicle)).toBe(false);
 expect(w.pedIsSittingInAnyCar!(h)).toBe(false);
 w.clearPedTasks!(h);door.busy=false;tick();
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(h);
 expect(w.pedIsSittingInCar!(h,vehicle)).toBe(true);
 expect(roll).not.toHaveBeenCalled();
 door.busy=true;jump();tick();
 door.entering=true;tick();
 expect(m.hasActiveScriptTask(h)).toBe(true);
 expect(beginScriptJump).not.toHaveBeenCalled();
 door.busy=door.entering=false;tick();
 expect(beginScriptJump).toHaveBeenCalledExactlyOnceWith(car,m.peds.entity(h),1);
 seconds=.07;tick();
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(h);
 expect(w.pedIsSittingInCar!(h,vehicle)).toBe(false);
 expect(w.pedIsSittingInAnyCar!(h)).toBe(false);
 expect(roll).not.toHaveBeenCalled();
 w.clearPedTasks!(h);tick();
 expect(cancel).not.toHaveBeenCalled();
 expect(m.hasActiveScriptTask(h)).toBe(true);
 expect(w.pedInPassengerSeat!(vehicle,1)).toBe(h);
 // Once the clip starts the door is reserved by this task. Stopping
 // before the marker must not switch to a standard get-out.
 still=true;door.busy=true;door.left=true;
 seconds=.1;tick();
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(m.peds.rideOf(h)).toBeUndefined();
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 expect(roll).toHaveBeenCalledExactlyOnceWith(m.peds.entity(h),{x:4,y:0,z:-12},'car_rollout_rhs',.1,Math.hypot(4,12));
 expect(stop).not.toHaveBeenCalled();
});

test('an immediate clear releases a moving jump exactly once before its rollout marker',async()=>{
 const {m,w,vehicle,host,car,create,verifyRide}=await setup(false);
 const h=create(0);await verifyRide(h,0);
 const cancel=vi.fn(),roll=vi.fn(),close=vi.fn();
 Object.assign(host,{scriptVehicleStill:()=>false,scriptVehicleVelocity:()=>({x:6,y:0,z:0}),rollOutScriptPed:roll,abortScriptExitDoor:close,
  beginScriptJump:()=>({running:()=>true,ready:()=>false,elapsed:()=>.05,cancel})});
 w.givePedScriptedTask!(h,{kind:'leaveCarImmediately',vehicle},0x0622);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(h);
 w.clearPedTasksImmediately!(h);
 expect(w.scriptTaskStatus!(h,0x0622)).toBe(7);
 expect(m.peds.rideOf(h)).toBeUndefined();
 expect(w.vehiclePassengerSeatIsFree!(vehicle,0)).toBe(true);
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 (m as any).processRunners(.2);
 expect(close).toHaveBeenCalledExactlyOnceWith(car,0);
 expect(close).toHaveBeenCalledBefore(cancel);
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(roll).not.toHaveBeenCalled();
 expect(m.peds.entity(h)).toMatchObject({position:door});
});

test('an ordinary clear keeps the jump but discards a queued look and the repeating sequence tail',async()=>{
 const {m,w,vehicle,host,create,verifyRide}=await setup(false);
 const h=create(0);await verifyRide(h,0);
 const order=vi.fn(),roll=vi.fn(),close=vi.fn();
 Object.assign(host,{scriptVehicleStill:()=>false,scriptVehicleVelocity:()=>({x:6,y:0,z:0}),giveScriptPedOrder:order,
  rollOutScriptPed:roll,abortScriptExitDoor:close,beginScriptJump:()=>({running:()=>true,ready:()=>true,elapsed:()=>.08,cancel(){}})});
 const perform=scmOpcode('PERFORM_SEQUENCE_TASK');
 w.givePedSequence!(h,[{kind:'leaveCarImmediately',vehicle},{kind:'standStill',time:500}],true,perform);
 w.givePedScriptedTask!(h,{kind:'lookAtCoord',...position,time:500},scmOpcode('TASK_LOOK_AT_COORD'));
 w.clearPedTasks!(h);
 expect(w.pedSequenceProgress!(h)).toBe(0);
 m['processRunners'](.08);
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 m['processRunners'](.1);
 expect(roll).toHaveBeenCalledTimes(1);
 expect(close).not.toHaveBeenCalled();
 expect(order).not.toHaveBeenCalled();
 expect(w.scriptTaskStatus!(h,perform)).toBe(7);
});

test('clearing a pending get-out before its animation starts keeps the passenger seated',async()=>{
 const {m,w,vehicle,host,create,verifyRide}=await setup(false);
 const h=create(0);await verifyRide(h,0);
 const cancel=vi.fn(),exit=vi.fn(()=>({running:()=>true,cancel}));
 Object.assign(host,{animateScriptOccupantExit:exit,scriptOccupantExitStarted:()=>false});
 w.givePedScriptedTask!(h,{kind:'leaveCar',vehicle},0x05cd);
 w.clearPedTasks!(h);
 expect(cancel).toHaveBeenCalledTimes(1);
 expect(w.scriptTaskStatus!(h,0x05cd)).toBe(7);
 expect(w.pedInPassengerSeat!(vehicle,0)).toBe(h);
 expect(w.pedIsSittingInCar!(h,vehicle)).toBe(true);
 expect(w.pedIsSittingInAnyCar!(h)).toBe(true);
});

test('a forced jump takes the velocity after collision correction and before model loading',async()=>{
 const {m,w,vehicle,host,create,verifyRide}=await setup(false,3);
 const h=create(0);await verifyRide(h,0);
 const roll=vi.fn();let x=18,z=1;
 const beginScriptJump=()=>({running:()=>true,ready:()=>true,elapsed:()=>.08,cancel(){}});
 Object.assign(host,{scriptVehicleStill:()=>false,scriptVehicleVelocity:()=>({x,y:0,z}),rollOutScriptPed:roll,
  beginScriptJump,
  scriptVehicleSeatDoor:(_car:unknown,seat:number,jump:boolean)=>{
   expect([seat,jump]).toEqual([0,true]);
   x=0;z=7;return door;
  }});
 w.givePedScriptedTask!(h,{kind:'leaveCarImmediately',vehicle},0x0622);
 expect(x).toBe(18);
 (m as any).processRunners(1/30);
 x=9;z=-3;
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 expect(roll).toHaveBeenCalledExactlyOnceWith(m.peds.entity(h),{x:0,y:7,z:-0},'car_rollout_rhs',.08,Math.hypot(18,1));
});

test('a moving traffic passenger hands the jump to its own population exit exactly once',async()=>{
 const {m,w,vehicle,host,install}=await traffic(false,8);
 const rider=install(1),h=w.pedInPassengerSeat!(vehicle,1)!;
 const roll=vi.fn();
 const request=vi.fn((_ped:unknown,_immediate:boolean,onFoot:(ped:unknown)=>void)=>{
  const walker={position:door,health:rider.health,gone:false};
  onFoot(walker);
  return m.peds.leavePopulationSeat(h,door,async()=>walker);
 });
 const beginScriptJump=()=>({running:()=>true,ready:()=>true,elapsed:()=>.09,cancel(){}});
 Object.assign(host,{scriptVehicleStill:()=>false,scriptVehicleExitDoor:()=>({left:false,busy:false,entering:false}),beginScriptJump,
  scriptVehicleVelocity:()=>({x:3,y:-10,z:0}),rollOutScriptPed:roll,requestStreetPassengerExit:request});
 w.givePedScriptedTask!(h,{kind:'leaveCarImmediately',vehicle},0x0622);
 expect(request).not.toHaveBeenCalled();
 expect(m.peds.entity(h)).toBe(rider);
 (m as any).processRunners(1/30);
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 (m as any).processRunners(1/30);
 expect(request).toHaveBeenCalledExactlyOnceWith(rider,true,expect.any(Function),.09,undefined,Math.hypot(3,10));
 expect(roll).toHaveBeenCalledExactlyOnceWith(m.peds.entity(h),{x:3,y:0,z:10},'car_rollout_rhs',.09,Math.hypot(3,10));
 expect(m.peds.rideOf(h)).toBeUndefined();
});

test('only a coordinate warp asks the player exit host to reinsert CJ',async()=>{
 const warp=await setup(false,3,0);
 warp.w.warpPedFromCarToCoord!(1,door.x,door.y,door.z);
 expect(warp.host.warpPlayerFromCarToCoord.mock.calls).toEqual([[door,true]]);
 const exit=await setup(false,3,0);
 exit.w.removePedFromCarMaintainPosition!(1,exit.vehicle);
 expect(exit.host.warpPlayerFromCarToCoord.mock.calls).toEqual([[position]]);
});

test('a coordinate warp reinserts the replacement walker once, and an on-foot warp places him only once',async()=>{
 const {m,w,vehicle,host,create,verifyRide}=await setup(false);
 const h=create(0);
 await verifyRide(h,0);
 w.warpPedFromCarToCoord!(h,door.x,door.y,door.z);
 expect(host.notifyScriptPedTeleport).not.toHaveBeenCalled();
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 const walker=m.peds.entity(h);
 expect(walker).toMatchObject({position:door});
 expect(host.notifyScriptPedTeleport.mock.calls).toEqual([[walker]]);
 expect(()=>w.warpPedFromCarToCoord!(h,NaN,position.y,position.z)).toThrow('Invalid script ped position');
 w.warpPedFromCarToCoord!(h,position.x,position.y,position.z);
 expect(host.warpScriptPedToCoord.mock.calls).toEqual([[walker,position]]);
 expect(host.placeScriptPed).not.toHaveBeenCalled();
 expect(host.notifyScriptPedTeleport).toHaveBeenCalledTimes(1);
 expect(w.pedPosition!(h)).toEqual(position);
 w.warpPedIntoCarAsPassenger!(h,vehicle,1);
 // While the rider loads, the recorded script origin is a metre above the warped feet.
 expect(m.peds.positionOf(h)).toEqual({...position,z:position.z+1});
 await verifyRide(h,1);
 expect(host.notifyScriptPedTeleport).toHaveBeenCalledTimes(1);
});

test('maintaining seat position leaves the replacement walker in the existing moving list order',async()=>{
 const {m,w,vehicle,host,create,verifyRide}=await setup(false);
 const h=create(0);
 await verifyRide(h,0);
 w.removePedFromCarMaintainPosition!(h,vehicle);
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 expect(w.pedVehicle!(h)).toBeUndefined();
 expect(host.notifyScriptPedTeleport).not.toHaveBeenCalled();
});

describe('WARP_CHAR_INTO_CAR_AS_PASSENGER',()=>{
 test('an automatic request scans earlier vacancies before reusing the same seat',async()=>{
  const {w,vehicle,create,verifyRide,streetSeats}=await setup(false);
  const h=create(2);
  await verifyRide(h,2);
  streetSeats.add(0);
  w.warpPedIntoCarAsPassenger!(h,vehicle,-1);
  await verifyRide(h,1);
  expect(w.vehiclePassengerSeatIsFree!(vehicle,2)).toBe(true);
  streetSeats.delete(0);
  w.warpPedIntoCarAsPassenger!(h,vehicle,7);
  await verifyRide(h,0);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
 });
 test('a request beyond capacity clears the old slot and leaves a valid unassigned handle',async()=>{
  const {w,vehicle,create,verifyRide}=await setup(false,1);
  const h=create(0);
  await verifyRide(h,0);
  w.warpPedIntoCarAsPassenger!(h,vehicle,1);
  await verifyRide(h,-1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(0);
  expect(w.vehiclePassengerSeatIsFree!(vehicle,0)).toBe(true);
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(-1);
 });
 test('a full bus cannot steal an existing seat on an explicit request',async()=>{
  const {host,m,w,vehicle,create,verifyRide,streetSeats}=await setup(false,8);
  host.scriptPassengerIndex.mockReturnValue(-1);
  const rider=create(0);
  await verifyRide(rider,0);
  for(let i=1;i<8;i++)streetSeats.add(i);
  const h=m.peds.create(4,7,position);
  await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
  w.warpPedIntoCarAsPassenger!(h,vehicle,0);
  await verifyRide(h,-1);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(rider);
  streetSeats.delete(7);
  w.warpPedIntoCarAsPassenger!(h,vehicle,0);
  await verifyRide(h,7);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(rider);
 });
});

for(const random of [false,true])describe(random?'CREATE_RANDOM_CHAR_AS_PASSENGER':'CREATE_CHAR_AS_PASSENGER',()=>{
 test('automatic requests scan in order, respecting street seats and pending script passengers',async()=>{
  const {w,vehicle,streetSeats,create,verifyRide}=await setup(random);
  streetSeats.add(0);
  const first=create(-1),second=create(3),full=create(8);
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(first);
  expect(w.pedInPassengerSeat!(vehicle,2)).toBe(second);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(2);
  await verifyRide(first,1);
  await verifyRide(second,2);
  await verifyRide(full,-1);
  await verifyRide(create(0),-1);
  streetSeats.clear();
  await verifyRide(create(3),0);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(3);
  await verifyRide(create(-1),-1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(3);
 });
 test.each([[0,0],[1,1],[1,2],[2,2]])('with %i available places a request for seat %i stays unassigned',async(capacity,seat)=>{
  const {w,vehicle,create,verifyRide}=await setup(random,capacity);
  await verifyRide(create(seat),-1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(0);
  expect(w.pedInPassengerSeat!(vehicle,seat)).toBe(-1);
 });
 test('a tandem maps a rear door to the sole passenger seat before checking capacity',async()=>{
  const {host,w,vehicle,create,verifyRide}=await setup(random,1);
  host.scriptPassengerIndex.mockReturnValue(0);
  const rider=create(2);
  await verifyRide(rider,0);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(rider);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
 });
 test('bus door requests scan past occupied seats, including the first three',async()=>{
  const {host,w,vehicle,create,verifyRide}=await setup(random,4);
  host.scriptPassengerIndex.mockReturnValue(-1);
  const riders=[create(2),create(2),create(2),create(2)];
  for(const [seat,handle] of riders.entries()){
   await verifyRide(handle,seat);
   expect(w.pedInPassengerSeat!(vehicle,seat)).toBe(handle);
  }
  await verifyRide(create(2),-1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(4);
 });
 test('naming an occupied seat moves its previous mission passenger onto the street',async()=>{
  const {m,w,vehicle,create,verifyRide,host}=await setup(random);
  const first=create(1);
  await verifyRide(first,1);
  w.setPedHealth!(first,71);
  const replacement=create(1);
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(replacement);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
  expect(w.pedVehicle!(first)).toBeUndefined();
  await verifyRide(replacement,1);
  expect(w.pedExists!(first)).toBe(true);
  expect(m.peds.entity(first)).toMatchObject({position:door,health:71});
  expect(host.notifyScriptPedTeleport).not.toHaveBeenCalled();
 });
 test('automatic selection leaves CJ in the passenger seat',async()=>{
  const {w,vehicle,create,verifyRide}=await setup(random,2,0);
  await verifyRide(create(-1),1);
  await verifyRide(create(3),-1);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(2);
 });
 test('an exit already under way protects CJ’s seat and leaves his task intact',async()=>{
  const {host,w,vehicle,create,verifyRide}=await setup(random,3,1);
  host.playerPassengerExiting.mockReturnValue(true);
  await verifyRide(create(1),-1);
  expect(host.clearPlayerTasks).not.toHaveBeenCalled();
  expect(host.warpPlayerFromCarToCoord).not.toHaveBeenCalled();
  expect(w.pedVehicle!(1)).toBe(vehicle);
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
 });
 test('a named seat occupied by CJ is assigned only if the host can put him outside',async()=>{
  const {w,vehicle,create,verifyRide,host}=await setup(random,3,1);
  host.warpPlayerFromCarToCoord.mockReturnValueOnce(false);
  await verifyRide(create(1),-1);
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(1);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
  const replacement=create(1);
  await verifyRide(replacement,1);
  expect(host.warpPlayerFromCarToCoord).toHaveBeenLastCalledWith(door);
  expect(w.pedVehicle!(1)).toBeUndefined();
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(replacement);
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
 });
});

test.each(['sequence','direct','clear'] as const)('05CF keeps leaving and fleeing together (%s)',async mode=>{
 const {m,w,vehicle,host,create,verifyRide}=await setup(false);
 const h=create(0);await verifyRide(h,0);
 const give=vi.fn(),begin=vi.fn(()=>({running:()=>true,ready:()=>true,elapsed:()=>.08,cancel(){}}));
 let active=true;
 Object.assign(host,{scriptVehicleStill:()=>false,scriptVehicleVelocity:()=>({x:6,y:0,z:0}),beginScriptJump:begin,
  giveScriptPedOrder:give,scriptPedHasOrder:()=>active});
 const task={kind:'leaveCarAndFlee',vehicle,x:7,y:34,z:-2} as const;
 const opcode=scmOpcode(mode==='direct'?'TASK_LEAVE_CAR_AND_FLEE':'PERFORM_SEQUENCE_TASK');
 if(mode==='direct')w.givePedScriptedTask!(h,task,opcode);
 else w.givePedSequence!(h,[task,{kind:'standStill',time:500}],false,opcode);
 expect(begin).toHaveBeenCalledOnce();
 expect(give).not.toHaveBeenCalled();
 const progress=mode==='direct'?-1:0;
 expect(w.pedSequenceProgress!(h)).toBe(progress);
 if(mode==='clear')w.clearPedTasks!(h);
 m['processRunners'](.08);
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 m['processRunners'](.1);
 expect(w.pedVehicle!(h)).toBeUndefined();
 if(mode==='clear'){
  expect(give).not.toHaveBeenCalled();
  expect(w.scriptTaskStatus!(h,opcode)).toBe(7);
  return;
 }
 expect(give).toHaveBeenCalledExactlyOnceWith(m.peds.entity(h),{kind:'smartFlee',from:{x:7,y:34,z:-2},seconds:1000,safe:60});
 expect(w.pedSequenceProgress!(h)).toBe(progress);
 active=false;m['processRunners'](.1);
 if(mode==='sequence'){
  expect(w.pedSequenceProgress!(h)).toBe(1);
  expect(give).toHaveBeenLastCalledWith(m.peds.entity(h),{kind:'standStill',seconds:.5});
 }else expect(w.scriptTaskStatus!(h,opcode)).toBe(7);
});

describe('072A and 072B script command events',()=>{
 test('a queued warp can interrupt the early CarDriveTimed delay inside LeaveCar',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(1);await verifyRide(ped,1);
  vi.spyOn(m as any,'randomSample16').mockReturnValue(0);
  w.givePedScriptedTask!(-1,{kind:'everyoneLeaveCar',vehicle},scmOpcode('TASK_EVERYONE_LEAVE_CAR'));
  m['processRunners'](.1);
  expect(m.occupantLeaving(ped)).toBe(true);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
  expect(m.occupantLeaving(ped)).toBeFalsy();
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
  m['processRunners'](1);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
 });

 test('an ordinary clear processes the queued warp, an immediate clear drops it',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(1);await verifyRide(ped,1);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  expect(w.scriptTaskStatus!(ped,-1)).toBe(0);
  w.clearPedTasks!(ped);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(7);
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
  m['processTaskRecords']();
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(7);
  w.taskWarpCharIntoCarAsPassenger!(ped,vehicle,0);
  w.clearPedTasksImmediately!(ped);
  expect(w.scriptTaskStatus!(ped,0x72b)).toBe(7);
  m['processRunners'](1/60);
  expect(w.pedVehicle!(ped)).toBeUndefined();
 });

 test('equal-priority events run in issue order and wait while a rider is streaming',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(2);await verifyRide(ped,2);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  w.taskWarpCharIntoCarAsPassenger!(ped,vehicle,0);
  for(const opcode of [0x72a,0x72b])expect(w.scriptTaskStatus!(ped,opcode)).toBe(0);
  expect(w.pedInPassengerSeat!(vehicle,2)).toBe(ped);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
  expect(w.scriptTaskStatus!(ped,0x72b)).toBe(0);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
  m['processRunners'](1/60);
  await verifyRide(ped,0);
  expect(w.vehicleDriver!(vehicle)).toBe(-1);
  expect(m.peds.occupantsOf(vehicle)).toEqual([ped]);
 });

 test('unindexed requests scan free seats when processed, including earlier events on other peds',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const first=m.peds.create(4,7,door),second=m.peds.create(4,7,door);
  await vi.waitFor(()=>expect(m.peds.settledFor(first)&&m.peds.settledFor(second)).toBe(true),{interval:1});
  for(const ped of [first,second])w.taskWarpCharIntoCarAsPassenger!(ped,vehicle,-1);
  const front=create(0);
  m['processRunners'](1/60);
  await verifyRide(front,0);await verifyRide(first,1);await verifyRide(second,2);
 });

 test('a direct warp flushes pending commands for the same ped',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(2);await verifyRide(ped,2);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  w.warpPedIntoCarAsPassenger!(ped,vehicle,0);
  await verifyRide(ped,0);
  m['processRunners'](1/60);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(ped);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(7);
 });

 test.each(['ped','target','death'] as const)('losing the %s before processing releases the task without displacing anyone',async reason=>{
  const {m,w,vehicle,host}=await setup(false);
  const ped=m.peds.create(4,7,door),driver=m.peds.createInCar(4,7,vehicle,'driver');
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)&&m.peds.settledFor(driver)).toBe(true),{interval:1});
  const old=m.peds.entity(driver);
  Object.assign(host,{killScriptPed:(p:Body)=>{p.health=0;},removeScriptVehicle:()=>{}});
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  if(reason==='target')m.vehicles.delete(vehicle);
  else if(reason==='ped')w.deletePed!(ped);
  else w.killPed!(ped);
  m['processRunners'](1/60);
  expect(m.peds.entity(driver)).toBe(old);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(7);
  expect(m.peds.rideOf(ped)).toBeUndefined();
 });

 test('a warp issued through a group keeps its group association until it runs',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(0),group=w.createGroup!(0);await verifyRide(ped,0);
  w.setGroupMember!(group,ped);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(4);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(ped);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
  expect(w.pedIsInGroup!(ped,group)).toBe(true);
 });

 test('the latest group command replaces the earlier one without touching the driver',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(0),driver=m.peds.createInCar(4,7,vehicle,'driver'),group=w.createGroup!(0);
  await verifyRide(ped,0);
  w.setGroupMember!(group,ped);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  w.taskWarpCharIntoCarAsPassenger!(ped,vehicle,1);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(7);
  expect(w.scriptTaskStatus!(ped,0x72b)).toBe(4);
  m['processRunners'](1/60);
  await verifyRide(ped,1);
  expect(w.vehicleDriver!(vehicle)).toBe(driver);
  expect(w.scriptTaskStatus!(ped,0x72b)).toBe(7);
 });

 test.each(['driver',0] as const)('displacing seat %s preserves the outgoing actor’s own queued order',async seat=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const second=m.vehicles.create(492,position);
  await m.vehicles.whenSettled(second);
  const old=m.peds.createInCar(4,7,vehicle,seat),next=create(2);
  await verifyRide(next,2);
  if(seat==='driver')w.taskWarpCharIntoCarAsDriver!(next,vehicle);
  else w.taskWarpCharIntoCarAsPassenger!(next,vehicle,seat);
  w.taskWarpCharIntoCarAsDriver!(old,second);
  m['processRunners'](1/60);
  expect(m.peds.occupantOf(vehicle,seat)).toBe(next);
  expect(w.scriptTaskStatus!(old,0x72a)).toBe(0);
  await vi.waitFor(()=>expect(m.peds.settledFor(old)&&m.peds.settledFor(next)).toBe(true),{interval:1});
  m['processRunners'](1/60);
  expect(m.peds.occupantOf(vehicle,seat)).toBe(next);
  expect(m.peds.driverOf(second)).toBe(old);
  expect(w.scriptTaskStatus!(old,0x72a)).toBe(7);
 });

 test('an active jetpack or exit delays CJ’s warp without clearing his current task',async()=>{
  const {m,w,vehicle,car,host}=await setup(false);
  const warp=vi.fn(()=>true);
  let jetpack=true,leaving=false;
  Object.assign(host,{playerUsingJetpack:()=>jetpack,playerLeavingVehicle:()=>leaving,warpPlayerIntoCar:warp});
  w.taskWarpCharIntoCarAsDriver!(1,vehicle);
  m['processRunners'](1/60);
  expect(w.scriptTaskStatus!(1,0x72a)).toBe(0);
  jetpack=false;leaving=true;
  m['processRunners'](1/60);
  expect(warp).not.toHaveBeenCalled();
  expect(host.clearPlayerTasks).not.toHaveBeenCalled();
  leaving=false;
  m['processRunners'](1/60);
  expect(warp).toHaveBeenCalledExactlyOnceWith(car);
  expect(w.scriptTaskStatus!(1,0x72a)).toBe(7);
 });

 test('a sequence holds its current warp step while CJ is being pulled out',async()=>{
  const {m,vehicle,car,host}=await setup(false);
  const warp=vi.fn(()=>true),order={kind:'warpIntoCar',vehicle,seat:'driver'} as const;
  let leaving=true;
  Object.assign(host,{playerLeavingVehicle:()=>leaving,warpPlayerIntoCar:warp});
  expect(m.processPlayerSeatWarp(order)).toBe(false);
  expect(warp).not.toHaveBeenCalled();
  leaving=false;
  expect(m.processPlayerSeatWarp(order)).toBe(true);
  expect(warp).toHaveBeenCalledExactlyOnceWith(car);
  expect(host.clearPlayerTasks).not.toHaveBeenCalled();
 });

 test('a rope descent defers the warp through 20 HP but accepts it below 20',async()=>{
  const {m,w,vehicle,host}=await setup(false);
  const ped=m.peds.create(4,7,door);
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
  Object.assign(host,{scriptPedAbseiling:()=>true});
  w.setPedHealth!(ped,20);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  m['processRunners'](1/60);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(0);
  expect(w.vehicleDriver!(vehicle)).toBe(-1);
  w.setPedHealth!(ped,19);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
 });

 test('an actor already dead receives no warp event',async()=>{
  const {m,w,vehicle,host}=await setup(false);
  Object.assign(host,{killScriptPed:(p:Body)=>{p.health=0;}});
  const ped=m.peds.create(4,7,door);
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
  w.killPed!(ped);
  w.taskWarpCharIntoCarAsDriver!(ped,vehicle);
  expect(w.scriptTaskStatus!(ped,0x72a)).toBe(7);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(-1);
 });

 test.each(['driver',0] as const)('a dead occupant in seat %s keeps its handle and stays dead on replacement',async seat=>{
  const {m,w,vehicle,host}=await setup(false);
  Object.assign(host,{killScriptPed:(p:Body)=>{p.health=0;}});
  const old=m.peds.createInCar(4,7,vehicle,seat),next=m.peds.create(4,7,door);
  await vi.waitFor(()=>expect(m.peds.settledFor(old)&&m.peds.settledFor(next)).toBe(true),{interval:1});
  w.killPed!(old);
  expect(m.peds.seatTaken(vehicle,seat)).toBe(true);
  if(seat==='driver')w.taskWarpCharIntoCarAsDriver!(next,vehicle);
  else{
   expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
   w.taskWarpCharIntoCarAsPassenger!(next,vehicle,seat);
  }
  m['processRunners'](1/60);
  expect(m.peds.occupantOf(vehicle,seat)).toBe(next);
  expect(w.pedVehicle!(old)).toBeUndefined();
  expect(m.peds.isDead(old)).toBe(true);
  await vi.waitFor(()=>expect(m.peds.settledFor(old)&&m.peds.settledFor(next)).toBe(true),{interval:1});
  expect(m.peds.entity(old)).toMatchObject({position:door,health:0});
  expect(m.peds.handleOf(m.peds.entity(old))).toBe(old);
  expect(m.peds.healthOf(next)).toBe(100);
 });

 test('a recorded seat change preserves the sequence and waits for each rebound body',async()=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const ped=create(0),opcode=scmOpcode('PERFORM_SEQUENCE_TASK');
  await verifyRide(ped,0);
  w.givePedSequence!(ped,[{kind:'warpIntoCar',vehicle,seat:'driver'},{kind:'warpIntoCar',vehicle,seat:2}],false,opcode);
  expect(w.pedSequenceProgress!(ped)).toBe(0);
  m['processRunners'](1/60);
  expect(w.vehicleDriver!(vehicle)).toBe(ped);
  expect(w.pedSequenceProgress!(ped)).toBe(1);
  await vi.waitFor(()=>expect(m.peds.settledFor(ped)).toBe(true),{interval:1});
  m['processRunners'](1/60);
  m['processRunners'](1/60);
  await verifyRide(ped,2);
  expect(w.pedSequenceProgress!(ped)).toBe(-1);
  expect(w.scriptTaskStatus!(ped,opcode)).toBe(7);
 });
});

describe('036A and 072A replace the driver',()=>{
 test.each(['warpPedIntoCar','taskWarpCharIntoCarAsDriver'] as const)('%s sets out a different driver and preserves the new driver on a repeat',async command=>{
  const {m,w,vehicle,create,verifyRide}=await setup(false);
  const old=m.peds.createInCar(4,7,vehicle,'driver'),next=create(0),other=create(1);
  await verifyRide(next,0);await verifyRide(other,1);
  w.setPedHealth!(old,64);
  w[command]!(next,vehicle);
  if(command==='taskWarpCharIntoCarAsDriver'){
   expect(w.vehicleDriver!(vehicle)).toBe(old);
   expect(w.scriptTaskStatus!(next,0x72a)).toBe(0);
   m['processRunners'](1/60);
  }
  expect(w.vehicleDriver!(vehicle)).toBe(next);
  expect(w.pedVehicle!(old)).toBeUndefined();
  expect(w.vehiclePassengerCount!(vehicle)).toBe(1);
  expect(w.pedInPassengerSeat!(vehicle,1)).toBe(other);
  await vi.waitFor(()=>expect(m.peds.settledFor(old)&&m.peds.settledFor(next)).toBe(true),{interval:1});
  expect(m.peds.entity(old)).toMatchObject({position:door,health:64});
  const driver=m.peds.entity(next);
  w[command]!(next,vehicle);
  m['processRunners'](1/60);
  expect(m.peds.entity(next)).toBe(driver);
  expect(m.peds.driverOf(vehicle)).toBe(next);
  expect(m.peds.occupantsOf(vehicle)).toEqual([next,other]);
 });

 test('a pending driver delays CJ’s warp before either task is cleared',async()=>{
  const {m,w,vehicle,host,car}=await setup(false);
  const warp=vi.fn(()=>true);Object.assign(host,{warpPlayerIntoCar:warp});
  const old=m.peds.createInCar(4,7,vehicle,'driver');
  expect(()=>w.warpPedIntoCar!(1,vehicle)).toThrow('AN_ENTITY_THE_BROWSER_IS_STILL_BUILDING');
  expect(host.clearPlayerTasks).not.toHaveBeenCalled();
  expect(warp).not.toHaveBeenCalled();
  await vi.waitFor(()=>expect(m.peds.settledFor(old)).toBe(true),{interval:1});
  w.warpPedIntoCar!(1,vehicle);
  expect(m.peds.driverOf(vehicle)).toBeUndefined();
  expect(w.pedVehicle!(old)).toBeUndefined();
  expect(warp).toHaveBeenCalledExactlyOnceWith(car);
 });

 test.each(['pool','player alias'])('the new driver can replace CJ without releasing another passenger (%s)',async target=>{
  const {m,w,vehicle,host,car,create,verifyRide}=await setup(false);
  const passenger=create(0);await verifyRide(passenger,0);
  let driving=true;
  const eject=vi.fn(()=>{expect(m.peds.driverOf(vehicle)).toBeUndefined();driving=false;});
  Object.assign(host,{playerVehicleEntity:()=>driving?car:undefined,playerPed:()=>({position,vehicle:driving?{model:492}:undefined}),ejectPlayerDriver:eject});
  const next=m.peds.create(4,7,door);
  expect(()=>w.warpPedIntoCar!(next,vehicle)).toThrow('AN_ENTITY_THE_BROWSER_IS_STILL_BUILDING');
  expect(eject).not.toHaveBeenCalled();
  await vi.waitFor(()=>expect(m.peds.settledFor(next)).toBe(true),{interval:1});
  w.warpPedIntoCar!(next,target==='pool'?vehicle:1);
  expect(eject).toHaveBeenCalledExactlyOnceWith(car);
  expect(w.vehicleDriver!(vehicle)).toBe(next);
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(passenger);
  expect(w.pedVehicle!(next)).toBe(vehicle);
 });

 test('a live coordinate move retains orientation while a pending vehicle takes its queued heading',async()=>{
  const {m,w,host}=await setup(false);
  const target={position:{...position}},place=vi.fn();
  Object.assign(host,{spawnScriptVehicle:async()=>target,placeScriptVehicle:place,scriptVehicleHeading:()=>135});
  const fresh=m.vehicles.create(473,position);
  w.setVehicleCoordinates!(fresh,44,20,7);
  w.setVehicleHeading!(fresh,135);
  await m.vehicles.whenSettled(fresh);
  expect(place.mock.calls[0][1].moveOnly).toBeUndefined();
  expect(place.mock.calls[0][2]).toBe(135);
  w.setCarCoordinatesNoOffset!(fresh,44,20,9);
  expect(place.mock.calls[1][1]).toMatchObject({moveOnly:true,z:9});
 });

 test('SET_CAR_COORDINATES and heading settle before a driver warp retries',async()=>{
  const {m,w,vehicle,host,create,verifyRide}=await setup(false);
  const person=create(0);await verifyRide(person,0);
  const target={position:{...position}},place=vi.fn();
  Object.assign(host,{spawnScriptVehicle:async()=>target,placeScriptVehicle:place,scriptVehicleBaseOffset:()=>.5});
  const fresh=m.vehicles.create(522,position);
  w.setVehicleCoordinates!(fresh,44,20,7);
  w.setVehicleHeading!(fresh,135);
  expect(()=>w.warpPedIntoCar!(person,fresh)).toThrow('AN_ENTITY_THE_BROWSER_IS_STILL_BUILDING');
  expect(w.pedInPassengerSeat!(vehicle,0)).toBe(person);
  expect(place).not.toHaveBeenCalled();
  await m.vehicles.whenSettled(fresh);
  expect(place.mock.calls[0].slice(0,3)).toEqual([target,expect.objectContaining({x:44,y:20,z:7.5}),135]);
  w.warpPedIntoCar!(person,fresh);
  expect(w.vehicleDriver!(fresh)).toBe(person);
  expect(w.vehiclePassengerSeatIsFree!(vehicle,0)).toBe(true);
 });

 test('an unqueried live traffic driver is set out on the original borrowed handle',async()=>{
  const {m,w,vehicle,host,create,verifyRide}=await setup(false);
  const next=create(0);await verifyRide(next,0);
  const old={position,health:71,gone:false};
  const lookup=vi.fn(()=>({ped:old,pedType:4,model:7}));
  Object.assign(host,{scriptVehicleDriverSeated:()=>true,scriptVehicleDriverPed:lookup});
  expect(m.peds.count).toBe(1);
  w.warpPedIntoCar!(next,vehicle);
  expect(w.vehicleDriver!(vehicle)).toBe(next);
  expect(lookup).toHaveBeenCalledOnce();
  expect(m.peds.count).toBe(2);
  const prior=m.peds.damageSourceHandle(old)!;
  expect(prior).toBeGreaterThan(1);
  expect(m.peds.isMissionRider(prior)).toBe(false);
  expect(m.peds.rideOf(prior)).toBeUndefined();
  await vi.waitFor(()=>expect(m.peds.entity(prior)).toMatchObject({position:door,health:71}),{interval:1});
 });

 test.each(['slowing','getOut','delete'])('an outgoing driver loses control without removing the new driver (%s)',async mode=>{
  const {m,w,vehicle,host,car,create,verifyRide}=await setup(false);
  const old=m.peds.createInCar(4,7,vehicle,'driver'),next=create(0);await verifyRide(next,0);
  const former=m.peds.entity(old),ride=m.peds.rideOf(old);
  const stop=vi.fn(),cruise=vi.fn(),abandon=vi.fn(),displace=vi.fn(),cancel=vi.fn(),presence=vi.fn();
  let still=mode!=='slowing',current:()=>boolean=()=>false;
  Object.assign(car,{setScriptDriverPresent:presence});
  Object.assign(host,{scriptVehicleStill:()=>still,stopScriptVehicle:stop,setScriptVehicleAutopilot:cruise,
   displaceExitingDriver:displace,abandonScriptVehicle:abandon,
   animateScriptOccupantExit:(_car:unknown,_ped:unknown,_seat:string,valid:()=>boolean)=>{
    current=valid;return {running:valid,cancel};
   }});
  w.givePedScriptedTask!(old,{kind:'leaveCar',vehicle},0x05cd);
  w.warpPedIntoCar!(next,vehicle);
  expect(displace).toHaveBeenCalledExactlyOnceWith(former);
  expect(m.peds.rideOf(old)).toBe(ride);
  expect(m.peds.occupantsOf(vehicle)).toEqual([next]);
  expect(w.vehicleDriver!(vehicle)).toBe(next);
  expect(m.isScriptDriverSlowing(car)).toBe(false);
  stop.mockClear();cruise.mockClear();presence.mockClear();
  m['processRunners'](1/30);
  still=true;m['processRunners'](1/30);
  expect(current()).toBe(true);
  expect(cancel).not.toHaveBeenCalled();
  if(mode==='delete')w.deletePed!(old);
  else{
   m.peds.detachFromCar(old,door);
   await vi.waitFor(()=>expect(m.peds.entity(old)).toMatchObject({position:door}),{interval:1});
   m['processRunners'](1/30);m['processRunners'](1/30);
  }
  expect(w.vehicleDriver!(vehicle)).toBe(next);
  expect(stop).not.toHaveBeenCalled();
  expect(cruise).not.toHaveBeenCalled();
  expect(abandon).not.toHaveBeenCalled();
  expect(presence).not.toHaveBeenCalled();
 });
});

describe('locomotive driver handoff',()=>{
 async function locomotive(model:537|538,ready?:Promise<void>){
  const {host,w,m}=await setup(false);
  const train={model},driver={position,health:73,gone:false},walker={...driver,position:door};
  const lookup=vi.fn((car:unknown)=>car===train&&!driver.gone?{ped:driver,pedType:4,model:7}:undefined);
  const exit=vi.fn((ped:Body,immediate:boolean)=>{
   if(ped!==driver||!immediate)return false;
   return m.peds.leavePopulationSeat(m.peds.handleOf(driver)!,door,async()=>walker);
  });
  Object.assign(host,{spawnMissionTrain:async()=>{await ready;return train;},scriptTrainModel:(car:unknown)=>car===train?model:-1,
   scriptVehicleDriverSeated:(car:unknown)=>car===train&&!driver.gone,scriptVehicleDriverPed:lookup,
   requestStreetPassengerExit:exit});
  const vehicle=w.createMissionTrain!(model===537?10:11,position.x,position.y,position.z,true);
  return {m,w,host,train,vehicle,driver,walker,lookup,exit};
 }
 test.each([537,538] as const)('046C and 0129 wait for the %i engine without reserving a duplicate seat',async model=>{
  let publish!:()=>void;
  const {m,w,vehicle,driver,lookup,exit}=await locomotive(model,new Promise<void>(resolve=>{publish=resolve;}));
  const create=()=>w.createCharInsideCar!(vehicle,4,13,'driver');
  expect(()=>w.vehicleDriver!(vehicle)).toThrow('AN_ENTITY_THE_BROWSER_IS_STILL_BUILDING');
  expect(create).toThrow('AN_ENTITY_THE_BROWSER_IS_STILL_BUILDING');
  expect(m.peds.count).toBe(0);expect(lookup).not.toHaveBeenCalled();
  publish();
  await m.vehicles.whenSettled(vehicle);
  const replacement=create();
  expect(exit).toHaveBeenCalledExactlyOnceWith(driver,true);
  expect(w.vehicleDriver!(vehicle)).toBe(replacement);
  expect(m.peds.occupantsOf(vehicle)).toEqual([replacement]);
 });
 test('0129 resolves the player vehicle alias before ejecting a replacement player driver',async()=>{
  const {m,w,host,train,vehicle,driver,exit}=await locomotive(537);
  await m.vehicles.whenSettled(vehicle);
  let driving=false;
  const eject=vi.fn(()=>{driving=false;});
  Object.assign(host,{playerVehicleEntity:()=>driving?train:undefined,
   playerPed:()=>({health:100,position,vehicle:driving?{model:537}:undefined}),
   warpPlayerIntoCar:()=>{driving=true;return true;},ejectPlayerDriver:eject});
  w.warpPedIntoCar!(1,vehicle);
  expect(w.vehicleDriver!(vehicle)).toBe(1);
  expect(exit).toHaveBeenCalledExactlyOnceWith(driver,true);
  const replacement=w.createCharInsideCar!(1,4,13,'driver');
  expect(eject).toHaveBeenCalledExactlyOnceWith(train);
  expect(w.vehicleDriver!(vehicle)).toBe(replacement);
  expect(m.peds.rideOf(replacement)).toEqual({vehicle,seat:'driver'});
  expect(exit).toHaveBeenCalledOnce();
 });
 test('ordinary cars can still reserve a driver while the vehicle is pending',async()=>{
  const {w,m}=await setup(false);
  const vehicle=m.vehicles.create(492,position);
  expect(w.vehicleDriver!(vehicle)).toBe(-1);
  const driver=w.createCharInsideCar!(vehicle,4,13,'driver');
  expect(w.vehicleDriver!(vehicle)).toBe(driver);
 });
 test.each(['create','random','warp','queued'])('%s replaces the original driver once, preserving his borrowed or claimed handle',async mode=>{
  const {m,w,vehicle,driver,walker,lookup,exit}=await locomotive(538);
  await m.vehicles.whenSettled(vehicle);
  const old=w.vehicleDriver!(vehicle)!;
  expect(m.peds.entity(old)).toBe(driver);
  expect(m.peds.isMissionRider(old)).toBe(false);
  if(mode==='create')m.peds.claimSeated(old,vehicle,'driver',true);
  const next=mode==='create'?w.createCharInsideCar!(vehicle,4,13,'driver'):
   mode==='random'?w.createRandomCharInCar!(vehicle,'driver'):m.peds.create(4,13,door);
  if(mode==='warp'||mode==='queued'){
   await vi.waitFor(()=>expect(m.peds.settledFor(next)).toBe(true),{interval:1});
   if(mode==='warp')w.warpPedIntoCar!(next,vehicle);
   else{
    w.taskWarpCharIntoCarAsDriver!(next,vehicle);
    expect(w.vehicleDriver!(vehicle)).toBe(old);
    m['processRunners'](1/60);
   }
  }
  expect(exit).toHaveBeenCalledExactlyOnceWith(driver,true);
  expect(lookup).toHaveBeenCalledOnce();
  expect(w.vehicleDriver!(vehicle)).toBe(next);
  expect(w.pedVehicle!(old)).toBeUndefined();
  await vi.waitFor(()=>expect(m.peds.entity(old)).toBe(walker),{interval:1});
  expect(m.peds.isMissionRider(old)).toBe(mode==='create');
  expect(m.peds.healthOf(old)).toBe(73);
  expect(m.peds.occupantsOf(vehicle)).toEqual([next]);
  expect(m.peds.count).toBe(2);
 });
});

test.each([-1,1500])('joining the player group can replace an inherited stand-still (%i ms), never a later one',async time=>{
 const {m,w,host}=await setup(false);
 const h=m.peds.create(5,195,door),group=w.getPlayerGroup!(0),opcode=scmOpcode('TASK_STAND_STILL');
 await vi.waitFor(()=>expect(m.peds.settledFor(h)).toBe(true),{interval:1});
 const crowd=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const ped=Object.assign(m.peds.entity(h) as object,{mission:true,view:{},down:0}) as Parameters<WorldPedestrians['giveOrder']>[0];
 const release=vi.fn(crowd.releaseIndefiniteStandStill.bind(crowd));
 Object.assign(host,{giveScriptPedOrder:crowd.giveOrder.bind(crowd),releaseIndefiniteStandStill:release});
 w.givePedScriptedTask!(h,{kind:'standStill',time},opcode);
 expect(w.scriptTaskStatus!(h,opcode)).not.toBe(7);
 w.setGroupMember!(group,h);
 expect(release).toHaveBeenCalledExactlyOnceWith(m.peds.entity(h));
 expect(w.scriptTaskStatus!(h,opcode)===7).toBe(time===-1);
 expect(crowd.hasScriptTask(ped)).toBe(time!==-1);
 w.givePedScriptedTask!(h,{kind:'standStill',time:-1},opcode);
 w.setGroupMember!(group,h);
 expect(release).toHaveBeenCalledOnce();
 expect(w.scriptTaskStatus!(h,opcode)).not.toBe(7);
});

test('a recorded sequence containing only a stand-still remains a sequence',()=>{
 const crowd=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const ped={mission:true,view:{},health:100,down:0} as Parameters<WorldPedestrians['giveOrder']>[0];
 crowd.giveSequence(ped,[{kind:'standStill',seconds:Infinity}],false);
 expect(crowd.releaseIndefiniteStandStill(ped)).toBe(false);
 expect(crowd.hasScriptTask(ped)).toBe(true);
 expect(crowd.sequenceProgress(ped)).toBe(0);
});

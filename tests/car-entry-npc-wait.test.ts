import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';
import {CarEntry} from '../src/simulation/CarEntry';
import {VehicleAnimationLibrary} from '../src/assets/vehicleAnimations';
import {pedEnteredVehicleLeaveDelay} from '../src/simulation/nativePedEnteredVehicle';

beforeAll(async()=>{await RAPIER.init();});

// ComputePedEnteredVehicleResponse (iOS 0x10029f874): a passenger left aboard waits (rand() & 0xffff) / 65536 × 300
// + 300 ms before his leave task, sitting on with the door shut.
test('an NPC get-out with a wait starts only once the wait has run',()=>{
 expect([pedEnteredVehicleLeaveDelay(0),pedEnteredVehicleLeaveDelay(0xffff)]).toEqual([.3,.599]);
 const entry=new CarEntry(new Simulation(),new VehicleAnimationLibrary('wait-test:')) as any;
 const npc={car:{disposed:false},clip:{clip:{duration:1}},time:0,kind:'getOut',done:false,door:1,occupantSeat:1,wait:.35};
 entry.npcs.push(npc);let steps=0;entry.stepOneNpc=()=>{steps++;};
 for(let i=0;i<4;i++)entry.stepNpc(.1);
 expect(steps).toBe(0);
 entry.stepNpc(.1);expect(steps).toBe(1);
 // No wait: the clip steps at once, as a dragged-out or evicted ped's does.
 entry.npcs.length=0;entry.npcs.push({...npc,wait:0});entry.stepNpc(.1);expect(steps).toBe(2);
});

test('a parked exit waiting for its clip leaves a reassigned rider alone',async()=>{
 let clipReady!:()=>void;
 const ready=new Promise<void>(resolve=>{clipReady=resolve;});
 const entry=new CarEntry(new Simulation(),{loaded:()=>false,load:()=>ready} as any) as any;
 entry.seatDoorPoint=()=>({x:0,y:0,z:0});
 const car={disposed:false,wrecked:false},transition={begin:vi.fn(),place:vi.fn()};
 let seated=true;
 const request={stillSeated:()=>seated,cancel:vi.fn()};
 const exit=entry.exitScriptOccupant(car,'driver',{model:'MALE01',scriptExit:transition},request);
 expect(exit.running()).toBe(true);
 seated=false;clipReady();await ready;
 expect(request.cancel).toHaveBeenCalledOnce();
 expect(transition.begin).not.toHaveBeenCalled();
 expect(transition.place).not.toHaveBeenCalled();
 expect(entry.npcPoses()).toEqual([]);
 expect(exit.running()).toBe(false);
});

test('canceling an animated parking exit releases the car without placing the old rider',()=>{
 const entry=new CarEntry(new Simulation(),{loaded:()=>true} as any) as any;
 entry.exitDoorFor=(_:unknown,door:number)=>door;
 entry.seatDoorPoint=()=>({x:0,y:0,z:0});
 entry.slotFor=()=>({key:'exit',clip:{duration:1}});
 const car={disposed:false,wrecked:false,upsideDownForCheck:()=>false,holdForEntry:false,driverLeaving:false};
 const transition={begin:vi.fn(),place:vi.fn()};
 let seated=true;
 const request={stillSeated:()=>seated,cancel:vi.fn()};
 const exit=entry.exitScriptOccupant(car,'driver',{model:'MALE01',scriptExit:transition},request);
 expect(exit.running()).toBe(true);
 expect(transition.begin).toHaveBeenCalledOnce();
 expect(car).toMatchObject({holdForEntry:true,driverLeaving:true});
 seated=false;entry.stepNpc(.1);
 expect(car).toMatchObject({holdForEntry:false,driverLeaving:false});
 expect(request.cancel).toHaveBeenCalledOnce();
 expect(transition.place).not.toHaveBeenCalled();
 expect(entry.npcPoses()).toEqual([]);
 expect(exit.running()).toBe(false);
});

test.each([15,16])('passengers on group %i wait at the shared front door and cancel stale requests',group=>{
 const entry=new CarEntry(new Simulation(),{loaded:()=>true} as any) as any;
 entry.exitDoorFor=(_:unknown,door:number)=>door;
 entry.physicalDoorPoint=entry.seatDoorPoint=()=>({x:1,y:1,z:1});
 const slot=entry.slotFor=vi.fn((_:unknown,id:number)=>({key:String(id),clip:{duration:1}}));
 const car={animGroup:{id:group},maximumPassengers:8,upsideDownForCheck:()=>false,animatePedDoor:vi.fn()};
 const leave=(seat:number)=>{
  const transition={begin:vi.fn(),place:vi.fn()},request={stillSeated:vi.fn(()=>true),cancel:vi.fn()};
  const task=entry.exitScriptOccupant(car,seat,{model:'MALE01',scriptExit:transition},request);
  return {task,request,transition};
 };
 const first=leave(6),cancelled=leave(2),next=leave(7),deleted=leave(0);
 expect(slot.mock.calls.map(pair=>pair[1])).toEqual([23]);
 expect(entry.npcPoses().map((p:any)=>p.pose.seat)).toEqual([7]);
 expect(entry.isSeatDoorInUse(car,7)).toBe(true);
 expect(next.task.running()).toBe(true);
 expect(next.transition.begin).not.toHaveBeenCalled();
 cancelled.task.cancel();
 deleted.request.stillSeated.mockReturnValue(false);
 entry.stepNpc(.01);
 expect(cancelled.request.cancel).toHaveBeenCalledOnce();
 expect(deleted.request.cancel).toHaveBeenCalledOnce();
 expect(next.transition.begin).not.toHaveBeenCalled();
 // A boarding pedestrian has the same door while the first exit releases it.
 entry.crowd={busDoorInUse:()=>true};
 first.task.cancel();
 entry.stepNpc(.01);
 expect(next.transition.begin).not.toHaveBeenCalled();
 entry.crowd=undefined;
 entry.stepNpc(.01);
 expect(next.transition.begin).toHaveBeenCalledOnce();
 expect(entry.npcPoses().map((p:any)=>p.pose.seat)).toEqual([8]);
 expect(slot.mock.calls.map(pair=>pair[1])).toEqual([23,23]);
 next.task.cancel();
 entry.stepNpc(.01);
 expect(entry.isSeatDoorInUse(car,6)).toBe(false);
 expect(entry.waitingForExitDoor.size).toBe(0);
});

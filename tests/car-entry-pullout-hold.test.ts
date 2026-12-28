import RAPIER from '@dimforge/rapier3d-compat';
import {expect,test,vi} from 'vitest';
import type {NpcCarJacker} from '../src/simulation/WorldPedestrians';
import {parkedCarEntry} from './carEntryFixture';

for(const outcome of ['completes','loses its driver'] as const)
test(`the driver hold ends when a pullout ${outcome} while CJ exits on the right`,async()=>{
 const {sim,entry,car}=await parkedCarEntry(492,.65);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(10,.5,10).setTranslation(0,-.525,0));
 car.setPlayerInAsPassenger(1);
 sim.world.step();
 let seated=true;
 const place=vi.fn(()=>false),release=vi.fn();
 entry.dragTarget=()=>({model:'MALE01',stillSeated:()=>seated,scriptExit:{begin:vi.fn(),place}});
 const pulling=entry.dragOccupant(car,'driver',{car} as NpcCarJacker);
 const tick=()=>entry.step(1/60,{moving:false,pedal:false});
 expect(pulling?.()).toBe(true);
 // CJ is a passenger. His exit overlaps the last quarter-second of
 // CAR_jackedLHS, without anyone climbing into the driver's seat.
 const [{clip}]=entry.npcPoses();
 expect(clip.key).toBe('car_jackedlhs');
 for(let i=0;i<Math.floor((clip.clip.duration-.25)*60);i++)tick();
 expect(car.holdForEntry).toBe(true);
 expect(entry.beginPassengerExit(car,0,false,release)).toBe(true);
 expect(entry.phase).toBe('getOut');
 if(outcome==='loses its driver')seated=false;
 for(let i=0;i<30&&pulling?.();i++)tick();
 expect(pulling?.()).toBe(false);
 expect(place).toHaveBeenCalledTimes(seated?1:0);
 expect(entry.isSeatDoorInUse(car,'driver')).toBe(false);
 expect(entry.isSeatDoorInUse(car,0)).toBe(true);
 const heldDuringExit=car.holdForEntry;
 for(let i=0;i<300&&entry.active;i++)tick();
 expect(release).toHaveBeenCalledOnce();
 expect(car.playerPassengerSeat).toBe(0);
 expect(entry.isSeatDoorInUse(car,0)).toBe(false);
 expect({heldDuringExit,heldAfterExit:car.holdForEntry}).toEqual({heldDuringExit:false,heldAfterExit:false});
});

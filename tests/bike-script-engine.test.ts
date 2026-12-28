import {expect,test} from 'vitest';
import {WorldBike} from '../src/simulation/WorldBike';

function bike(modelId:number):WorldBike{
 const ride=Object.assign(Object.create(WorldBike.prototype),{modelId}) as WorldBike;
 ride.engineRunning=false;
 return ride;
}

test.each([461,471])('assigning an NPC starts an intact motor on model %i',model=>{
 const ride=bike(model);
 ride.setScriptDriverPresent(true);
 expect(ride.engineOn).toBe(true);
 // A rider that failed to load relinquishes the provisional seat.
 ride.setScriptDriverPresent(false);
 expect(ride.engineRunning).toBe(false);
 ride.engineBroken=true;
 ride.setScriptDriverPresent(true);
 expect(ride.engineRunning).toBe(false);
});

test.each([481,509,510])('a scripted rider on pedal cycle %i does not start a motor',model=>{
 const ride=bike(model);
 ride.setScriptDriverPresent(true);
 expect(ride.engineRunning).toBe(false);
});

test('seat changes leave a wreck, a disposed motorcycle and a player driver alone',()=>{
 for(const flag of ['wrecked','disposed','occupied'] as const){
  const ride=bike(461);
  ride[flag]=true;
  ride.setScriptDriverPresent(true);
  expect(ride.engineRunning).toBe(false);
 }
});

test.each([false,true])('the exit path chooses whether to leave the engine running (%s)',keep=>{
 const ride=bike(461);
 ride.setScriptDriverPresent(true);
 ride.engineRunning=keep&&ride.engineRunning;
 ride.setScriptDriverPresent(false);
 expect(ride.engineRunning).toBe(keep);
});

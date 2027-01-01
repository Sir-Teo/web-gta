import {expect,test,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmMission} from '../src/simulation/ScmMission';
import type {ScmMissionWorld} from '../src/simulation/ScmMission';

test('switching stored cars releases only the borrowed car and cleanup releases the last loan',async()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const street={missionCar:false,locked:true},other={missionCar:false,locked:false},owned={missionCar:true,locked:true};
 const claim=vi.fn((car:typeof street)=>{car.missionCar=true;});
 const release=vi.fn((car:typeof street)=>{car.missionCar=false;});
 const remove=vi.fn();
 const host={
  spawnScriptVehicle:async()=>owned,scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>({x:0,y:0,z:0}),
  scriptVehicleHeading:()=>0,claimScriptVehicle:claim,releaseScriptVehicle:release,removeVehicleOfInterest:remove,
  playerCameraState:()=>({}),makePlayerSafe:vi.fn(),playerPed:()=>({position:{x:0,y:0,z:0}})
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as unknown as ScmMissionWorld);
 const w=m.runtime.world!,a=m.vehicles.handleFor(street,412),b=m.vehicles.handleFor(other,536);
 const own=m.vehicles.create(567,{x:20,y:20,z:2});
 await m.vehicles.whenSettled(own);
 w.storeMissionVehicle!(a);
 w.storeMissionVehicle!(a);
 expect(m.vehicles.scriptOwned(a)).toBe(true);
 expect(claim).toHaveBeenCalledExactlyOnceWith(street);
 expect(remove).not.toHaveBeenCalled();
 w.storeMissionVehicle!(own);
 expect(street).toEqual({missionCar:false,locked:false});
 expect(m.vehicles.scriptOwned(a)).toBe(false);
 expect(remove).toHaveBeenCalledExactlyOnceWith(street);
 w.storeMissionVehicle!(b);
 expect(owned).toEqual({missionCar:true,locked:true});
 expect(m.vehicles.scriptOwned(own)).toBe(true);
 expect(m.vehicles.scriptOwned(b)).toBe(true);
 expect(release).not.toHaveBeenCalled();
 w.missionCleanUp!();
 expect(release).toHaveBeenCalledExactlyOnceWith(other);
 expect(m.vehicles.scriptOwned(b)).toBe(false);
 w.storeMissionVehicle!(b);
 expect(other.missionCar).toBe(true);
});

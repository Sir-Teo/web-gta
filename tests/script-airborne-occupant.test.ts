import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

test.each([false,true])('a diving aircraft does not start PLCHUTE while seated (passenger %s)',passenger=>{
 let seated=true,inAir=true;
 const vehicle={model:513,passenger,inAirProper:()=>true};
 const host={playerPed:()=>({vehicle:seated?vehicle:undefined}),playerInAir:()=>inAir};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const world=m.runtime.world!;
 // A seated ped is not in free fall, even when the ride is airborne.
 expect(world.vehicleIsInAirProper!(world.pedVehicle!(1)!)).toBe(true);
 expect(world.pedIsInAir!(1)).toBe(false);
 seated=false;
 expect(world.pedIsInAir!(1)).toBe(true);
 inAir=false;
 expect(world.pedIsInAir!(1)).toBe(false);
});

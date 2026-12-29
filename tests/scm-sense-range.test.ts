import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmEntityPending,UnsupportedScmCommand} from '../src/engine/scmErrors';
import {PLAYER_PED_HANDLE,ScmMission} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const at={x:10,y:20,z:3};
function setup(missionPopulationPeds?:()=>Iterable<unknown>){
 const write=vi.fn(),gone=new Set<unknown>();
 const host={
  setScriptPedRange:write,scriptPedAlive:(ped:unknown)=>!gone.has(ped),missionPopulationPeds,
  scriptPedArea:()=>0,setScriptPedArea:()=>{},removeScriptPed:()=>{},
  randomStreetPeds:vi.fn(),
  scriptPedPosition:()=>at,scriptPedHeading:()=>0,scriptPedHealth:()=>100,
  spawnScriptPed:async()=>({name:'walker'}),releaseScriptPed:()=>{},
  spawnScriptVehicle:async()=>({}),scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>at,
  spawnScriptPedInCar:async()=>({name:'rider'}),
 };
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const peds=mission.peds,world=mission.runtime.world!;
 const adopt=(name:string)=>peds.adopt({name},4,7,at,0);
 return {mission,peds,write,gone,adopt,set:world.setPedSenseRange!,street:host.randomStreetPeds};
}

test('SET_SENSE_RANGE on CJ or a single ped changes only that actor',()=>{
 const {peds,set,write,adopt}=setup();
 const first=adopt('first');
 set(PLAYER_PED_HANDLE,19.5);
 set(first,54);
 adopt('later');
 expect(write.mock.calls).toEqual([[undefined,'sense',19.5],[peds.entity(first),'sense',54]]);
 expect(()=>set(-2,40)).toThrow(UnsupportedScmCommand);
});

test('SET_SENSE_RANGE -1 selects current mission peds including CJ, an adopted recruit and a seated rider',async()=>{
 const {mission,peds,set,write,gone,adopt}=setup();
 const street={name:'street'},recruit={name:'recruit'};
 peds.adoptPopulationReference(street,4,7,at,0);
 const ref=peds.adoptPopulationReference(recruit,7,102,at,0);
 expect(peds.adopt(recruit,7,102,at,0)).toBe(ref);
 peds.releaseToPopulation(adopt('released'));
 gone.add(peds.entity(adopt('removed')));
 const car=mission.vehicles.create(492,at);
 await mission.vehicles.whenSettled(car);
 peds.borrowDriver({name:'traffic'},4,7,car);
 const rider=peds.createInCar(4,7,car,0);
 await vi.waitFor(()=>expect(peds.settledFor(rider)).toBe(true),{interval:1});
 set(-1,45);
 adopt('later');
 expect(write).toHaveBeenCalledTimes(3);
 expect(write).toHaveBeenCalledWith(undefined,'sense',45);
 expect(write).toHaveBeenCalledWith(recruit,'sense',45);
 expect(write).toHaveBeenCalledWith({name:'rider'},'sense',45);
 set(peds.handleOf(street)!,12);
 expect(write).toHaveBeenLastCalledWith(street,'sense',12);
});

test('a pending actor pauses the whole operation so retry applies the range once per ped',async()=>{
 const {peds,set,write,adopt}=setup();
 adopt('ready');
 const loading=peds.create(4,7,at);
 expect(()=>set(-1,20)).toThrow(ScmEntityPending);
 expect(write).not.toHaveBeenCalled();
 await vi.waitFor(()=>expect(peds.settledFor(loading)).toBe(true),{interval:1});
 set(-1,20);
 expect(write).toHaveBeenCalledTimes(3);
 expect(write).toHaveBeenCalledWith({name:'walker'},'sense',20);
});

test('SET_SENSE_RANGE -1 includes mission-created interior and gang-war actors, once even with script references',()=>{
 const house={name:'resident'},office={name:'worker'},defender={name:'defender'};
 const actors=new Set([house,office,defender]);
 const {peds,set,write}=setup(()=>actors);
 peds.adoptPopulationReference(house,4,7,at,0);
 const scripted={name:'scripted'};
 peds.adopt(scripted,4,7,at,0);
 actors.add(scripted);
 set(-1,42);
 expect(write).toHaveBeenCalledTimes(5);
 for(const p of actors)expect(write).toHaveBeenCalledWith(p,'sense',42);
 actors.delete(defender);
 write.mockClear();
 set(-1,10);
 expect(write).not.toHaveBeenCalledWith(defender,'sense',10);
});

test('a borrowed driver stays outside -1 after exiting until the script adopts that walker',async()=>{
 const {mission,peds,set,write,street}=setup();
 const handle=peds.borrowDriver({name:'driver'},4,7,9),walker={name:'walker'};
 expect(peds.leavePopulationSeat(handle,at,async()=>walker)).toBe(true);
 await vi.waitFor(()=>expect(peds.entity(handle)).toBe(walker),{interval:1});
 set(-1,20);
 expect(write.mock.calls).toEqual([[undefined,'sense',20]]);
 street.mockReturnValue([{ped:walker,pedType:4,model:7,position:at,heading:0,health:100}]);
 expect(mission.runtime.world!.randomPedInSphere!(at.x,at.y,at.z,5,true,false,false)).toBe(handle);
 expect(peds.isMissionRider(handle)).toBe(true);
 set(-1,15);
 expect(write).toHaveBeenCalledWith(walker,'sense',15);
});

test('074E sets both the range and the maximum number of friends on the same ped',()=>{
 const {mission,adopt,write}=setup();
 const handle=adopt('guard');
 mission.runtime.world!.setPedInformRespectedFriends!(handle,30,8);
 expect(write.mock.calls).toEqual([[{name:'guard'},'informFriends',30],[{name:'guard'},'informFriendLimit',8]]);
});

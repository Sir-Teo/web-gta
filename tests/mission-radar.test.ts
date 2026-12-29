import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {BLIP_CAR,BLIP_CHAR,BLIP_OBJECT,BLIP_COORD,BLIP_CONTACT_POINT,BLIP_DISPLAY_BOTH} from '../src/engine/ScmRadar';
import {PLAYER_PED_HANDLE,ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';
import {EntryExitManager} from '../src/world/nativeEntryExits';

test('outdoor radar uses the entrance, retains indoor objectives and hides only mission contacts',()=>{
 const doors=new EntryExitManager([
  {position:[10,20,5],angle:0,size:[2,1],exit:[100,100,1000],exitAngle:90,area:3,flags:0,name:'A',skyColor:0,pedCount:0,timeOn:0,timeOff:24},
  {position:[0,0,0],angle:0,size:[2,1],exit:[0,0,0],exitAngle:0,area:0,flags:0,name:'B',skyColor:0,pedCount:0,timeOn:0,timeOff:24},
 ]);
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const player={x:0,y:0,z:5};
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  playerPed:()=>({position:player}),
  entryExitRadarPosition:doors.radarPosition.bind(doors),
 } as ScmMissionWorld);
 const r=m.runtime,game=r.game,radar=game.radar;
 const raw={x:101,y:102,z:1001};
 const objective=radar.setCoordBlip(BLIP_COORD,raw,BLIP_DISPLAY_BOTH);
 radar.setEntryExit(objective,0);
 radar.setCoordBlip(BLIP_CONTACT_POINT,{x:2,y:3,z:4},BLIP_DISPLAY_BOTH);
 game.onAMissionFlag=409*4;
 const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
 globals.setInt32(game.onAMissionFlag,0,true);
 expect(m.radarBlips()).toHaveLength(2);
 globals.setInt32(game.onAMissionFlag,1,true);
 expect(m.radarBlips()).toMatchObject([{x:11,z:-22,dz:1}]);
 game.currentArea=3;Object.assign(player,{x:100,y:100,z:1000});
 expect(m.radarBlips()).toMatchObject([{x:101,z:-102,dz:1}]);
 // The map converts the objective and the player, but the local radar stays indoors.
 expect(m.radarBlips({x:-90,y:-80,z:-995})).toMatchObject([
  {x:101,z:-102,dz:1,street:{x:11,z:-22,dz:1}},
 ]);
 expect(m.radarBlips()).toMatchObject([{x:101,z:-102,dz:1}]);
 game.currentArea=0;Object.assign(player,{x:0,y:0,z:5});
 expect(m.radarBlips()).toMatchObject([{x:11,z:-22,dz:1}]);
 expect(radar.traces[radar.index(objective)].position).toEqual(raw);
 expect(doors.radarPosition(1,raw)).toEqual(raw);
 expect(doors.radarPosition(99,raw)).toEqual(raw);
 doors.pool[1].link=doors.pool[0];
 expect(doors.radarPosition(1,raw)).toEqual({x:1,y:2,z:1});
 globals.setInt32(game.onAMissionFlag,0,true);
 expect(m.radarBlips()).toHaveLength(2);
});

test('only a friendly entity receives the companion radar treatment',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const position={x:20,y:10,z:5};
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  playerPed:()=>({position}),
 } as ScmMissionWorld);
 const radar=m.runtime.game.radar;
 const ped=radar.setEntityBlip(BLIP_CHAR,PLAYER_PED_HANDLE,BLIP_DISPLAY_BOTH);
 const point=radar.setCoordBlip(BLIP_COORD,position,BLIP_DISPLAY_BOTH);
 radar.setFriendly(ped,true);
 radar.setFriendly(point,true);
 expect(m.radarBlips().map(b=>b.friendly)).toEqual([true,false]);
 radar.setFriendly(ped,false);
 expect(m.radarBlips().map(b=>b.friendly)).toEqual([false,false]);
});

function radarPlayer(position:{x:number;y:number;z:number}):ReturnType<ScmMissionWorld['playerPed']>{
 return {position,health:100,dead:false,vehicle:undefined,stopped:true,areaCode:0,
  weapons:{carried:[],active:{type:0,melee:true}},shooting:false,onScreen:true,sittingInCar:false};
}

test('only losing an entity frees all of its radar slots',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const p={x:20,y:10,z:5},actor={alive:true},car={alive:true};
 const world:Partial<ScmMissionWorld>={
  playerPed:()=>radarPlayer(p),scriptVehiclePosition:()=>p,scriptVehicleHeading:()=>0,
  scriptPedAlive:()=>actor.alive,scriptVehicleAlive:()=>car.alive,releaseScriptPed:()=>{},
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},world as ScmMissionWorld);
 const r=m.runtime.game,radar=r.radar,object=r.objects.create(1337,p,{external:false,missionCleanup:false});
 const pedestrian=m.peds.adopt(actor,4,7,p,0,0),vehicle=m.vehicles.handleFor(car,400);
 expect(pedestrian).toBe(vehicle); // Independent pools can reuse a number.
 const entity=(type:number,h:number)=>radar.setEntityBlip(type,h,BLIP_DISPLAY_BOTH);
 const a=entity(BLIP_CHAR,pedestrian),b=entity(BLIP_CHAR,pedestrian);
 const c=entity(BLIP_CAR,vehicle),o=entity(BLIP_OBJECT,object.handle),player=entity(BLIP_CHAR,PLAYER_PED_HANDLE);
 const check=()=>[a,b,c,o,player].map(h=>radar.index(h)>=0);
 // Keep MAIN from staging the intro during this synthetic pool transition.
 Object.assign(m,{started:true});
 let now=0;
 const frame=()=>{m.step(now+=33,33);return check();};
 m.peds.releaseToPopulation(pedestrian);
 expect(frame()).toEqual([true,true,true,true,true]);
 actor.alive=false;
 expect(frame()).toEqual([false,false,true,true,true]);
 r.objects.remove(object.handle);
 expect(check()).toEqual([false,false,true,false,true]);
 car.alive=false;
 expect(frame()).toEqual([false,false,false,false,true]);
 const replacement=entity(BLIP_CHAR,PLAYER_PED_HANDLE);
 radar.clearBlip(a);
 expect(replacement).toBe(a+65536);
 expect(radar.tracked).toBe(2);
});

test('streaming vehicles keep their blips until their handles actually fail',async()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const position={x:4,y:0,z:9};
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  playerPed:()=>radarPlayer(position),
 } as ScmMissionWorld);
 Object.assign(m,{started:true});
 const vehicle=m.vehicles.create(420,position,0,async()=>undefined);
 const radar=m.runtime.game.radar,blip=radar.setEntityBlip(BLIP_CAR,vehicle,BLIP_DISPLAY_BOTH);
 m.step(33,33);
 expect(radar.index(blip)).toBeGreaterThanOrEqual(0);
 await m.vehicles.whenSettled(vehicle);
 m.step(66,33);
 expect(radar.index(blip)).toBe(-1);
});

test('the map skips an untracked blip when a patient reuses the original pedestrian handle',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const p={x:20,y:10,z:5};
 const world:Partial<ScmMissionWorld>={playerPed:()=>radarPlayer(p),scriptPedAlive:()=>true,scriptPedPosition:()=>p};
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},world as ScmMissionWorld);
 const radar=m.runtime.game.radar,h=m.peds.adopt({},4,7,p,0,100);
 // A regular save clears tracking while retaining the old entity and display type.
 const reserve=radar.setCoordBlip(BLIP_COORD,p,BLIP_DISPLAY_BOTH);
 const retired=radar.setEntityBlip(BLIP_CHAR,h,BLIP_DISPLAY_BOTH);
 radar.traces[radar.index(retired)].tracking=false;
 radar.clearBlip(reserve);
 const patient=radar.setEntityBlip(BLIP_CHAR,h,BLIP_DISPLAY_BOTH);
 radar.setFriendly(patient,true);
 expect(m.radarBlips().map(b=>b.friendly)).toEqual([true]);
 radar.clearBlip(patient);
 expect(m.radarBlips({x:0,y:0,z:0})).toEqual([]);
});

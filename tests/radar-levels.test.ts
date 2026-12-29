import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {BLIP_CAR,BLIP_CHAR,BLIP_CONTACT_POINT,BLIP_COORD,BLIP_DISPLAY_BOTH,BLIP_OBJECT} from '../src/engine/ScmRadar';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {PLAYER_PED_HANDLE,ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';
import {zoomedRadarHeight} from '../src/ui/nativeRadar';

test('09A6 tests nonzero while SET_RADAR_ZOOM stores only the low byte',()=>{
 const code=new Uint8Array(256);
 code.set([0xa6,9,4,2,0x5b,7,5,0x32,1,0x4e,0],128); // true, 306
 const runtime=new ScmRuntime(code);
 runtime.start(128);runtime.process(0,10);
 expect(runtime.game).toMatchObject({radarShowBlipOnAllLevels:true,radarZoom:50});
});

test('the exact +2 and −4 edges retain the heading arrow at either setting',()=>{
 for(const enabled of [false,true]){
  expect(zoomedRadarHeight(12,10,enabled)).toBe('level');
  expect(zoomedRadarHeight(6,10,enabled)).toBe('level');
  expect(zoomedRadarHeight(12.0000001,10,enabled)).toBe('level'); // rounds to 12 in the trace
  expect(zoomedRadarHeight(12.00001,10,enabled)).toBe(enabled?'up':'hidden');
  expect(zoomedRadarHeight(5.99999,10,enabled)).toBe(enabled?'down':'hidden');
 }
});

test('only the on-foot zoom path filters entities, preserving the trace table, coordinates, objects and 3D markers',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const target={x:12,y:13,z:4};
 const player:Pick<ReturnType<ScmMissionWorld['playerPed']>,'position'|'heading'|'vehicle'>={
  position:{x:2,y:1,z:10},heading:270,vehicle:undefined,
 };
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  playerPed:()=>player,scriptVehiclePosition:(_car:unknown)=>target,
  scriptVehicleHeading:(_car:unknown)=>90,scriptVehicleAlive:(_car:unknown):boolean=>true,
 } as ScmMissionWorld);
 const game=m.runtime.game,radar=game.radar;
 const car=m.vehicles.handleFor({},492);
 const blip=radar.setEntityBlip(BLIP_CAR,car,BLIP_DISPLAY_BOTH);
 radar.setSprite(blip,41);radar.setAlwaysDisplayInZoom(blip,true);
 radar.changeColour(blip,0x12345680);
 radar.setEntityBlip(BLIP_CHAR,PLAYER_PED_HANDLE,BLIP_DISPLAY_BOTH);
 const object=game.objects.create(1337,target,{external:false,missionCleanup:false});
 radar.setEntityBlip(BLIP_OBJECT,object.handle,BLIP_DISPLAY_BOTH);
 radar.setCoordBlip(BLIP_COORD,target,BLIP_DISPLAY_BOTH);
 const normal=m.radarBlips(),markers=m.radarMarkers(false);
 expect(normal).toHaveLength(4);
 expect(normal.every(b=>!b.zoom)).toBe(true);
 game.radarZoom=75;
 const filtered=m.radarBlips();
 expect(filtered).toHaveLength(3);
 expect(filtered[0].zoom).toEqual({height:'level',heading:Math.PI*1.5,remain:false});
 expect(filtered.slice(1)).toEqual(normal.slice(2));
 expect(m.radarMarkers(false)).toEqual(markers);
 expect(radar.tracked).toBe(4);
 game.radarShowBlipOnAllLevels=true;
 expect(m.radarBlips()[0]).toMatchObject({zoom:{height:'down',remain:true},colour:'rgba(18,52,86,0.502)'});
 game.radarShowBlipOnAllLevels=false;
 player.vehicle={appearance:1,train:false};
 expect(m.radarBlips()).toEqual(normal);
 player.vehicle=undefined;target.z=10;
 expect(m.radarBlips()[0]).toMatchObject({zoom:{height:'level',heading:Math.PI/2,remain:true},colour:'rgb(18,52,86)'});
});

test('the Nevada uses half the normal collision-top lift for its vehicle marker',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{
  scriptVehiclePosition:(_car:unknown)=>({x:1,y:2,z:100}),
  scriptVehicleHeading:(_car:unknown)=>0,scriptVehicleAlive:(_car:unknown)=>true,scriptVehicleBoxTop:(_car:unknown)=>5,
 } as ScmMissionWorld);
 for(const model of [553,519,492]){
  const handle=m.vehicles.handleFor({},model);
  m.runtime.game.radar.setEntityBlip(BLIP_CAR,handle,BLIP_DISPLAY_BOTH);
 }
 const markers=m.radarMarkers(false);
 expect(markers.map(marker=>marker.position)).toEqual([[1,2,105],[1,2,108],[1,2,108]]);
 expect(markers.every(marker=>marker.kind==='cone'&&marker.size===2)).toBe(true);
});

test('contact cylinders follow the player across an entry exit without changing the radar traces',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const m=new ScmMission(script,{infoLabels:['TEST'],navigation:[],map:[]},{} as ScmMissionWorld);
 const radar=m.runtime.game.radar;
 radar.setCoordBlip(BLIP_CONTACT_POINT,{x:1,y:2,z:15},BLIP_DISPLAY_BOTH);
 const interior=radar.setCoordBlip(BLIP_CONTACT_POINT,{x:3,y:4,z:1010},BLIP_DISPLAY_BOTH);
 radar.setEntryExit(interior,0);
 const positions=(inside:boolean)=>m.radarMarkers(inside).map(marker=>marker.position);
 expect(positions(false)).toEqual([[1,2,15]]);
 expect(positions(true)).toEqual([[3,4,1010]]);
 radar.setEntryExit(interior,null);
 expect(positions(false)).toEqual([[1,2,15],[3,4,1010]]);
 expect(positions(true)).toEqual([]);
 expect(radar.tracked).toBe(2);
});

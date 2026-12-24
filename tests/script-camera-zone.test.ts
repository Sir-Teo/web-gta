import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmMission} from '../src/simulation/ScmMission';
import {WorldFleet} from '../src/simulation/WorldFleet';

test('mission camera queries keep the third camera independent of the active view',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const host={cameraSource:()=>({x:10,y:20,z:30}),cameraFront:()=>({x:0,y:1,z:0})};
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const world=mission.runtime.world!;
 expect(world.debugCameraSource!()).toEqual({x:0,y:0,z:0});
 expect(world.debugCameraFront!()).toEqual({x:0,y:0,z:-1});
 mission.runtime.game.camera.debugSource.x=7;
 expect(world.debugCameraSource!().x).toBe(7);
 expect(world.activeCameraSource!()).toEqual(host.cameraSource());
 expect(world.activeCameraFront!()).toEqual(host.cameraFront());
});

test('zone command holds the sampled type across live changes at 950 without a roster catalog',()=>{
 const point={x:0,y:0,z:0},info={popType:4};
 const zone={infoLabel:'SAN_AND',zoneInfoIndex:0,min:[-10,-10,-10],max:[10,10,1000]};
 const fleet:WorldFleet=Object.assign(Object.create(WorldFleet.prototype),{
  sim:{worldFocus:point},zones:{navigation:[zone],map:[{infoLabel:'THEMAP',level:0}]},scriptZoneInfo:()=>info,
 });
 expect(fleet.populationZoneType()).toBe(0);
 fleet.updatePopulationZone();
 info.popType=8;point.y=950;fleet.updatePopulationZone();
 expect(fleet.populationZoneType()).toBe(4);
 point.y=949;fleet.updatePopulationZone();
 expect(fleet.populationZoneType()).toBe(8);
});

test('MANAGE_ALL_POPULATION refreshes distant SAM dummies immediately with a strict 3D radius',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const focus={x:10,y:0,z:0},calls:boolean[]=[];
 const host={populationCenter:()=>focus,worldObjectsNear:()=>[{model:'mil_samsite',key:'A',position:[10,0,750],heading:0}],
  takeWorldObject:(_key:string,take:boolean)=>{calls.push(take);return true;}};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const manage=m.runtime.world!.manageAllPopulation!;
 manage();expect(calls).toEqual([]);
 focus.z=1;manage();manage();expect(calls).toEqual([true]);
 const site=m.runtime.game.objects.all[0];
 site.heldBy={ped:1} as any;
 focus.z=-1;manage();expect(calls).toEqual([true]);
 site.heldBy=undefined;manage();expect(calls).toEqual([true,false]);
});

test('restoring mission objects drops streamed garage and SAM handles before they can move or remove saved props',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const player={position:{x:2,y:2,z:0}},taken=new Set<string>();
 const host={playerPed:()=>player,garageDoorModels:()=>new Set(['garage']),
  worldObjectsNear:(models:Set<string>)=>['mil_samsite','garage'].filter(m=>models.has(m)).map(model=>({model,key:model,position:[2,2,0],heading:0})),
  objectModelBounds:()=>({min:{z:0},max:{z:4}}),
  takeWorldObject:(key:string,take:boolean)=>{if(take)taken.add(key);else taken.delete(key);return true;}};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const {objects,garages}=m.runtime.game,manage=m.runtime.world!.manageAllPopulation!;
 garages.load([{name:'TEST',type:1,corner:[0,0,0],front:[4,0],far:[4,4,4]}]);
 garages.garages[0].doorPosition=1;
 const empty=objects.checkpoint();
 for(const model of ['TRDCSGRGDOOR_LVS','MD_POSTER'])objects.create(model,{x:100,y:100,z:11},{external:false,missionCleanup:false});
 const saved=objects.checkpoint();
 objects.prepareRestore(empty)();
 manage();
 expect(taken).toEqual(new Set(['garage','mil_samsite']));
 expect(objects.handles).toEqual([1,2]);
 const commit=objects.prepareRestore(saved);
 expect(taken.size).toBe(2);
 commit();
 expect(taken.size).toBe(0);
 expect(m.garageDoorsSnapshot()).toEqual([]);
 manage();
 expect(objects.count).toBe(4);
 player.position.x=2000;
 manage();
 expect(taken.size).toBe(0);
 expect(objects.checkpoint().rows).toEqual(saved.rows);
});

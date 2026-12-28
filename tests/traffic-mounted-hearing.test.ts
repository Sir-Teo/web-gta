import {readFileSync} from 'node:fs';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {readDecisionMaker} from '../src/ped/nativeDecisionMaker';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {WorldTraffic} from '../src/simulation/WorldTraffic';
import {GUN_SHOT_DRIVER_ROWS,GUN_SHOT_EVENT,RELATIONSHIP} from '../src/vehicle/nativeCollisionDecision';

beforeAll(async()=>{await RAPIER.init();});

test('traffic event 15 choices match the in-car rows of the shipped decision files',()=>{
 const rows=['GangMbr','Cop','R_Norm','R_Tough','R_Weak'].map(name=>{
  const file=readFileSync('public/play/world/files/data/decision/allowed/'+name+'.ped','utf8');
  return readDecisionMaker(file).get(GUN_SHOT_EVENT)!.filter(choice=>choice.inVehicle);
 });
 expect(GUN_SHOT_DRIVER_ROWS).toEqual(rows);
});

test.each([2,3,4])('mounted fire stays neutral to car and bike drivers using decision maker %i',maker=>{
 const sim=new Simulation(),base='traffic-hearing:';
 const fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,base),traffic=new WorldTraffic(sim,fleet,base);
 onTestFinished(()=>{traffic['drivers'].length=0;traffic['motorcycleDrivers'].length=0;traffic.dispose();fleet.dispose();sim.dispose();});
 const body=(x:number)=>sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,0,0));
 const source=body(0),carBody=body(45),bikeBody=body(-45);
 const driver={car:{autopilot:{},car:{body:carBody},seatPose:()=>({local:{}}),worldPoint:()=>carBody.translation(),heading:()=>0},
  cruiseSpeed:12,fleeScene:false};
 const rider={bike:{body:bikeBody,modelId:522,ambientRider:true,seat:()=>undefined,heading:()=>0},
  vitals:{health:100},cruiseSpeed:15,fleeScene:false};
 traffic['drivers'].push(driver as never);traffic['motorcycleDrivers'].push(rider as never);
 const observe=vi.fn(()=>maker),relationship=vi.fn(()=>RELATIONSHIP.threat),draw=vi.fn(()=>0);
 traffic.driverDecisionMaker=observe;traffic.driverGunshotRelationship=relationship;traffic.random=draw;
 traffic.driverStats=()=>({pedType:'CIVMALE',defend:1});
 const shot={origin:source.translation(),muzzle:{x:0,y:0,z:5},sourceBody:source,silent:false,byPlayer:false};
 // Both seats are exactly 45 m from the vehicle but farther from the muzzle.
 traffic.gunShot({...shot,sourceVehicle:true});
 expect(observe).toHaveBeenCalledTimes(2);expect(relationship).not.toHaveBeenCalled();
 // Only R_Tough can draw 1000. A vehicle cannot be the ped target of this task.
 expect(draw).toHaveBeenCalledTimes(maker===3?2:0);
 expect(driver).toMatchObject({cruiseSpeed:12,fleeScene:false});
 expect(rider).toMatchObject({cruiseSpeed:15,fleeScene:false});
 // A hostile pedestrian at the same point still provokes the ordinary response.
 traffic.gunShot({...shot,sourcePedType:'CIVFEMALE'});
 expect(relationship).toHaveBeenCalledTimes(2);
 expect(driver).toMatchObject({cruiseSpeed:40,fleeScene:true});
 expect(rider).toMatchObject({cruiseSpeed:40,fleeScene:true});
});

import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test} from 'vitest';
import {syncFrozenVehicle} from '../src/simulation/nativeFrozenVehicle';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import {readTrainTrack} from '../src/simulation/nativeTrainTracks';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {trainCarriageModel,WorldTrain} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';

const track=readTrainTrack(readFileSync('public/play/world/files/data/paths/tracks.dat','utf8'));
const point={x:1880.06,y:-1953.67,z:12.44}; // SMOKE3 +7066, both editions.
const at={x:Math.fround(point.x),y:Math.fround(point.z),z:Math.fround(-point.y)};
beforeAll(async()=>{await RAPIER.init();});

async function engine(derail:boolean){
 const scene=new Scene(),sim=new Simulation(),fleet=new WorldFleet(sim,scene,{} as never,undefined,'train-motion:');
 onTestFinished(()=>{fleet.dispose();sim.dispose();});
 const model=await aircraftAssets(537),c=new NativeTrainCarriage(trainCarriageModel(model));
 c.isFront=c.isLast=true;
 c.nodeIndex=119;c.railDistance=track.nodes[c.nodeIndex].distance;
 c.processControl([track],1,60000,3);
 const train=new WorldTrain(sim.world,scene,model,c,track);
 fleet.trains.add(train);fleet['trainOf'].set(c,train);fleet['loadedTracks']=[track];
 expect(fleet.boardTrain(train,true)).toBe(true);
 c.speed=.5;c.moveSpeed=[.125,.25,0];c.turnSpeed=.125;
 if(derail)train.derail();
 return {fleet,train,c,sim,body:train.body};
}

test.each([false,true])('generic train teleport clears body motion but retains rail progress, derailed %s',async derail=>{
 const {fleet,train,c,sim,body}=await engine(derail),distance=c.railDistance,rotation=body.rotation();
 const nearby=()=>fleet.vehicleSectors.scan(point,2).includes(train);
 expect(nearby()).toBe(false);
 fleet.setTrainPosition(train,point,'teleport');
 expect(nearby()).toBe(true);
 expect(body.translation()).toMatchObject(at);
 expect(body.rotation()).toEqual(rotation);
 expect(sim.player.position).toMatchObject(at);
 expect(sim.player.previous).toMatchObject(at);
 expect(c.railDistance).toBe(distance);expect(c.speed).toBe(.5);
 expect(c.moveSpeed).toEqual([0,0,0]);expect(c.turnSpeed).toBe(0);
 expect(body.linvel()).toMatchObject({x:0,y:0,z:0});
 expect(body.angvel()).toMatchObject({x:0,y:0,z:0});
 expect(c.notOnARailRoad).toBe(derail);
});

test.each([false,true])('mission train coordinates project without stopping, derailed %s',async derail=>{
 const {fleet,train,c,sim,body}=await engine(derail),linear=body.linvel(),turn=body.angvel();
 fleet.setTrainPosition(train,point);
 expect(body.translation()).toMatchObject(at);
 expect(sim.player.position).toMatchObject(at);
 expect(c.railDistance+c.model.boxLength/2).toBeCloseTo(5491.27,1);
 expect(c.moveSpeed).toEqual([.125,.25,0]);expect(c.turnSpeed).toBe(.125);
 expect(body.linvel()).toEqual(linear);expect(body.angvel()).toEqual(turn);
 expect(c.notOnARailRoad).toBe(derail);
});

test('unfreezing a derailed train cannot restore pre-teleport motion',async()=>{
 const {fleet,train,body}=await engine(true);
 syncFrozenVehicle(body,true,false,true);
 fleet.setTrainPosition(train,point,'teleport');
 syncFrozenVehicle(body,false);
 expect(body.isDynamic()).toBe(true);
 expect(body.translation()).toMatchObject(at);
 expect(body.linvel()).toMatchObject({x:0,y:0,z:0});
 expect(body.angvel()).toMatchObject({x:0,y:0,z:0});
});

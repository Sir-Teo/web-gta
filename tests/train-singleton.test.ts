import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {readCarColors} from '../src/assets/carColors';
import {Simulation} from '../src/simulation/Simulation';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {TRAIN_TRACK_FILES,readTrainTrack} from '../src/simulation/nativeTrainTracks';
import {aircraftAssets as load} from './impactAircraft';

beforeAll(async()=>{await RAPIER.init();});
const tracks=TRAIN_TRACK_FILES.map(file=>readTrainTrack(readFileSync('public/play/world/files/data/paths/'+file,'utf8')));
const colors=readCarColors(readFileSync('public/play/world/files/vehicles/carcols.dat','utf8'));
const unity={x:1725.55,y:-1953.278,z:12.5};

function fixture(){
 const sim=new Simulation(),fleet=new WorldFleet(sim,new Scene(),{} as never,undefined,'singleton-train-test:');
 onTestFinished(()=>{fleet.dispose();sim.dispose();});
 Object.assign(fleet,{catalogReady:Promise.resolve({load,colors,colourRotation:{choose:()=>0}}),loadedTracks:tracks,tracks:Promise.resolve(tracks)});
 const choose=vi.spyOn(fleet['trainPopulation'],'choose').mockReturnValue(undefined);
 let ms=0;
 function scan(point:readonly [number,number,number]){
  const last=ms;ms+=1000;
  fleet.stepAmbientTrains(last,ms,point,point,0,false,3,()=>0);
 }
 return {fleet,scan,choose};
}

test.each([false,true])('a resumed ambient Streak coach occupies the line until abandoned at a distance (last=%s)',async isLast=>{
 const {fleet,scan,choose}=fixture();
 const coach=(await fleet.spawnSavedTrain(570,{...unity,vehicleSlot:41,train:{
  trackId:0,railDistance:5636.584,clockwise:true,missionTrain:false,stopsAtStations:true,forceSlowDown:false,isFront:false,isLast,
 }},()=>true))!;
 const {carriage:c}=coach,[x,y,z]=c.position;
 expect(c.prev).toBeUndefined();
 expect(c.isFront).toBe(false);
 expect(fleet.boardTrain(coach)).toBe(true);
 scan([x+300,y,z]);
 expect(fleet.occupiedTrain===coach).toBe(true);
 expect(fleet.vehicleSlot(coach)).toBe(41);
 fleet.leaveTrain();
 scan([x+219,y,z]);
 expect(coach.disposed).toBe(false);
 expect.soft(choose).not.toHaveBeenCalled();
 scan([x+221,y,z]);
 expect(coach.disposed).toBe(true);
 expect(coach.body.isValid()).toBe(false);
 expect(fleet.vehicleSlot(coach)).toBeUndefined();
 expect(fleet.trainFor(c)).toBeUndefined();
 scan([x+221,y,z]);
 expect(choose).toHaveBeenCalledOnce();
});

test('distance culling preserves mission ownership and scans linked coaches as one train',async()=>{
 const {fleet,scan}=fixture();
 const engine=(await fleet.spawnMissionTrain(11,unity,true,60000))!;
 const tail=fleet.trainFor(engine.carriage.next!.next)!;
 const [x,y,z]=engine.carriage.position,[tx,ty]=tail.carriage.position;
 scan([x+350,y,z]);
 expect(fleet.trains.size).toBe(3);
 fleet.releaseMissionTrain(engine);
 const scale=219/Math.hypot(x-tx,y-ty);
 scan([x+(x-tx)*scale,y+(y-ty)*scale,z]);
 expect(fleet.trains.size).toBe(3);
 scan([x+350,y,z]);
 expect(fleet.trains.size).toBe(0);
});

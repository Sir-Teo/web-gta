import {expect,it,vi} from 'vitest';
import {WorldFleet} from '../src/simulation/WorldFleet';
import {AmbientAircraft,type AircraftConditions} from '../src/simulation/ambientAircraft';

const conditions:AircraftConditions={area:0,cutsceneRunning:false,cutsceneProcessing:false,dontCreateCivilians:false,
 camera:[0,0,0],region:4,oldWeather:1,newWeather:1,wanted:0,gangArea:false,onMission:false,riots:false};
function stubPlane(x=140){
 return {ambientRange:150,ambientFlight:true,missionCar:false,occupied:false,disposed:false,ambientFading:false,
  body:{translation:()=>({x,y:800,z:0})},alpha:255,planePilot:{mission:36},cancelEntry:vi.fn(),
  dispose(){this.disposed=true;},startAmbientFlight:vi.fn()};
}
function fixture(){
 const catalog={retainModel:vi.fn(async(_model:number,_owner:object)=>{}),load:vi.fn(async()=>({})),releaseModel:vi.fn(),
  retainedModelReady:()=>false};
 const manager=new AmbientAircraft(()=>0),planes=new Set<ReturnType<typeof stubPlane>>();
 const makePlane=vi.fn(()=>stubPlane()),failures=new Map(),slots={hasSpace:()=>true,releaseLoadHolds:vi.fn()};
 const fleet=Object.assign(Object.create(WorldFleet.prototype),{ambientAircraft:manager,catalog,planes,makePlane,failures,
  flightBlocked:()=>false,slots,sim:{worldFocus:{x:0,y:0,z:0}},generated:new Map(),setRemoteVehicle:vi.fn(),
  trains:new Set(),trainOf:new Map(),cars:new Set(),bikes:new Set(),boats:new Set()}) as WorldFleet;
 let n=0;
 const step=(enabled=true)=>fleet.stepAmbientAircraft(30+32*n,121000+1000*n++,enabled,conditions,[0,0,0],[0,1,0]);
 return {catalog,manager,planes,makePlane,slots,failures,fleet,step};
}
it('waits for streaming, an enabled generation tick and a free vehicle slot without repeating the request',async()=>{
 const {step,catalog,manager,makePlane,slots,planes}=fixture();
 step();
 expect(manager.pendingModel).toBe(476);
 expect(catalog.retainModel).not.toHaveBeenCalled();
 step();
 await vi.waitFor(()=>expect(catalog.load).toHaveBeenCalledOnce());
 step(false);
 slots.hasSpace=()=>false;
 step();
 expect(makePlane).not.toHaveBeenCalled();
 expect(manager.lastGeneration).toBe(0);
 slots.hasSpace=()=>true;
 step();
 expect(manager.lastGeneration).toBe(125000);
 expect(manager.pendingModel).toBeUndefined();
 expect(planes.size).toBe(1);
 expect(makePlane).toHaveBeenCalledOnce();
 expect(catalog.retainModel).toHaveBeenCalledOnce();
 expect(catalog.releaseModel.mock.calls).toEqual(catalog.retainModel.mock.calls);
});
it('abandons an in-flight read on fleet teardown without constructing a stale model',async()=>{
 const {fleet,catalog,step,makePlane}=fixture();
 step();step();fleet.dispose();
 await Promise.resolve();
 expect(catalog.releaseModel.mock.calls).toEqual(catalog.retainModel.mock.calls);
 expect(catalog.load).not.toHaveBeenCalled();
 expect(makePlane).not.toHaveBeenCalled();
});
it('retries the pending model after a read failure and clears its diagnostic on publication',async()=>{
 const {catalog,step,manager,failures}=fixture();
 catalog.retainModel.mockRejectedValueOnce(new Error('missing'));
 step();step();await Promise.resolve();
 expect(manager.pendingModel).toBe(476);
 expect(failures.get('ambient-aircraft')).toContain('missing');
 step();await Promise.resolve();await Promise.resolve();step();
 expect(manager.pendingModel).toBeUndefined();
 expect(failures.size).toBe(0);
 expect(catalog.releaseModel).toHaveBeenCalledTimes(2);
});
it('fades onscreen flyovers, immediately removes unseen ones and exempts active interceptors',()=>{
 const {fleet,planes}=fixture(),visible=stubPlane(150),hidden=stubPlane(151),close=stubPlane(),hydra=stubPlane(700);
 hydra.planePilot.mission=59;
 for(const plane of [visible,hidden,close,hydra])planes.add(plane);
 fleet.retireAmbientAircraft(0,70,p=>p.body.translation().x===150);
 expect(visible.ambientFading).toBe(true);
 expect(hidden.disposed).toBe(true);
 expect([...planes]).toEqual([visible,close,hydra]);
 visible.alpha=0;hydra.planePilot.mission=22;
 fleet.retireAmbientAircraft(0,70,()=>false);
 expect([...planes]).toEqual([close]);
});
it('counts a parked Vortex as a plane, removes only a traffic Vortex and allows a four-star interception',()=>{
 const {fleet,manager,step}=fixture();
 const parked={modelId:539,dispose:vi.fn()},traffic={...parked,trafficOrigin:true,dispose:vi.fn()};
 fleet.cars.add(parked as unknown as import('../src/simulation/WorldCar').WorldCar);
 fleet.cars.add(traffic as unknown as import('../src/simulation/WorldCar').WorldCar);
 fleet.removeAmbientAircraft();
 expect(traffic.dispose).toHaveBeenCalledOnce();
 expect(parked.dispose).not.toHaveBeenCalled();
 step();
 expect(manager.pendingModel).toBeUndefined();
 fleet.stepAmbientAircraft(62,122000,true,{...conditions,aircraftModel:539,wanted:4},[0,0,0],[0,1,0]);
 expect(manager.pendingModel).toBe(520);
});
it('removes random airframes without deleting parked, dispatch or claimed aircraft',()=>{
 const {fleet,planes}=fixture();
 const parked=stubPlane(),dispatch=stubPlane(),mission=stubPlane(),occupied=stubPlane(),traffic=stubPlane();
 parked.ambientFlight=dispatch.ambientFlight=false;mission.missionCar=true;occupied.occupied=true;
 for(const plane of [parked,dispatch,mission,occupied,traffic])planes.add(plane);
 fleet.removeAmbientAircraft();
 expect([...planes]).toEqual([parked,dispatch,mission,occupied]);
 expect(traffic.disposed).toBe(true);
});

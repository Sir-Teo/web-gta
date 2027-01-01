import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {readPedsIde} from '../src/assets/pedGroups';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {trafficPassengers,trafficWindows,type TrafficPassengerOptions} from '../src/simulation/nativeTrafficPassengers';
import {maximumPassengersFromDoors} from '../src/simulation/nativeVehiclePassengers';

const peds=readPedsIde(readFileSync('public/play/world/files/data/peds.ide','latin1'));
const vehicles=readVehicleIde(readFileSync('public/play/world/files/vehicles/vehicles.ide','latin1')).records;
function roll(options:Partial<TrafficPassengerOptions>={}){
 const modelId=options.modelId??400,animation=vehicles.find(v=>v.id===modelId)!.animation;
 return trafficPassengers({modelId,animation,maximumPassengers:3,random:()=>0,driver:'BMYRI',
  civilian:inside=>['bmyri','wfyri','wmyri','bmyst'].find(m=>!inside.has(m)),
  gangMember:()=>undefined,pedType:model=>peds.get(model)?.pedType,...options});
}

test('three independent draws at the strict 1/8 float boundary generate a count, not a seat mask',()=>{
 // The eighth integer below 2^28 rounds up to the threshold in SCVTF s0,w0,#31.
 const draws=[.125,.125-8/2**31,.125-9/2**31];
 const random=vi.fn(()=>draws.shift()!);
 expect(roll({random})).toEqual([{seat:0,model:'wfyri',pedType:'CIVFEMALE'}]);
 expect(random).toHaveBeenCalledTimes(3);
 expect(roll({random:()=>.125})).toEqual([]);
});

test('only places above the requested minimum and below the capacity limit draw',()=>{
 const random=vi.fn(()=>.5);
 expect(roll({minimum:1,maximum:2,random})).toHaveLength(1);
 expect(random).toHaveBeenCalledTimes(1);
 expect(roll({minimum:3,maximumPassengers:1,random})).toHaveLength(1);
 expect(roll({maximum:0,random})).toEqual([]);
 expect(random).toHaveBeenCalledTimes(1);
});

test('the van animation cap is applied after all draws, including a late successful draw',()=>{
 const random=vi.fn(()=>.5).mockReturnValueOnce(.5).mockReturnValueOnce(.5).mockReturnValueOnce(0);
 expect(roll({modelId:413,random})).toHaveLength(1);
 expect(random).toHaveBeenCalledTimes(3);
 expect(roll({modelId:428})).toEqual([{seat:0,model:'wfyri',pedType:'CIVFEMALE'}]);
 expect(roll()).toHaveLength(3);
});

test('Cabbie, Taxi and Stretch skip index zero without replacing the lost passenger',()=>{
 for(const modelId of [438,420,409]){
  expect(roll({modelId,maximum:1})).toEqual([]);
  expect(roll({modelId}).map(p=>p.seat)).toEqual([1,2]);
 }
});

test('civilian duplicates leave holes and only successful seats enter subsequent choices',()=>{
 const seen:string[][]=[],models=['bmyri','WFYRI','wfyri'];
 const passengers=roll({civilian:inside=>{seen.push([...inside]);return models.shift();}});
 expect(seen).toEqual([['bmyri'],['bmyri'],['bmyri','wfyri']]);
 expect(passengers).toEqual([{seat:1,model:'wfyri',pedType:'CIVFEMALE'}]);
 expect(roll({civilian:()=>undefined})).toEqual([{seat:0,model:'male01',pedType:'CIVMALE'}]);
 expect(roll({driver:'bmycr',civilian:()=> 'bmycr'})).toEqual([]);
});

test('gang picks can repeat and a missing streamed choice preserves gang type',()=>{
 const civilian=vi.fn(),gangMember=vi.fn(()=> 'fam1');
 expect(roll({gang:1,driver:'fam1',civilian,gangMember})).toEqual(
  [0,1,2].map(seat=>({seat,model:'fam1',pedType:'GANG2'})));
 expect(gangMember).toHaveBeenCalledWith(1);
 expect(civilian).not.toHaveBeenCalled();
 expect(roll({gang:9,maximum:1})).toEqual([{seat:0,model:'male01',pedType:'GANG10'}]);
 // An explicit fallback for a chosen model lacking its render object uses MALE01's type.
 expect(roll({gang:0,gangMember:()=> 'male01'})).toEqual([{seat:0,model:'male01',pedType:'CIVMALE'}]);
});

test('a regular motorcycle can take one pillion, with no driver-specific biker override',()=>{
 const maximumPassengers=(rearSeat:boolean)=>maximumPassengersFromDoors({modelId:463,type:'bike',doors:0,rearSeat,tandemSeats:false});
 expect(roll({modelId:463,driver:'bikera',maximumPassengers:maximumPassengers(true)}))
  .toEqual([{seat:0,model:'bmyri',pedType:'CIVMALE'}]);
 expect(roll({modelId:461,maximumPassengers:1,random:()=>.125})).toEqual([]);
 expect(roll({modelId:463,maximumPassengers:maximumPassengers(false)})).toEqual([]);
});

test('the cop bike and vehicles with dedicated crews never draw ordinary passengers',()=>{
 const random=vi.fn(()=>0);
 for(const modelId of [523,596,597,598,599,427,490,432,433,407,416,570])expect(roll({modelId,random})).toEqual([]);
 expect(random).not.toHaveBeenCalled();
});

test.each([431,437])('model %i fills a rejected first seat before selecting against the first three occupants',modelId=>{
 const models=['BMYRI','wfyri','wmyri','bmyst'];
 const civilian=vi.fn((inside:ReadonlySet<string>)=>models.shift()??(inside.has('bmyst')?'male01':'bmyst'));
 const passengers=roll({modelId,maximumPassengers:8,maximum:5,civilian});
 expect(civilian).toHaveBeenCalledTimes(5);
 expect(passengers.map(p=>[p.seat,p.model])).toEqual([[0,'wfyri'],[1,'wmyri'],[2,'bmyst'],[3,'male01']]);
});

test.each([431,437])('model %i still rejects duplicates beyond the first three seats and reuses the vacancy',modelId=>{
 const models=['wfyri','wmyri','bmyst','wfyst','wfyst','male01'];
 const passengers=roll({modelId,maximumPassengers:8,maximum:6,civilian:inside=>{
  expect(inside.has('wfyst')).toBe(false);
  return models.shift();
 }});
 expect(passengers.map(p=>[p.seat,p.model])).toEqual([[0,'wfyri'],[1,'wmyri'],[2,'bmyst'],[3,'wfyst'],[4,'male01']]);
});

test('traffic windows follow the occupied doors in dry weather and close together in rain',()=>{
 const setWindowOpen=vi.fn(),car={occupied:false,car:{setWindowOpen}};
 for(const seat of ['driver',0,1,2,3] as const)trafficWindows(car,seat,'CIVMALE',false,0);
 expect(setWindowOpen.mock.calls).toEqual([[2,true],[3,true],[4,true],[5,true]]);
 setWindowOpen.mockClear();
 trafficWindows(car,1,'GANG1',false,.01);
 expect(setWindowOpen.mock.calls).toEqual([[2,false],[3,false],[4,false],[5,false]]);
 setWindowOpen.mockClear();
 for(const rain of [0,.5]){
  trafficWindows(car,'driver','COP',false,rain);
  trafficWindows(car,2,'CIVFEMALE',true,rain);
  trafficWindows({...car,occupied:true},0,'CIVMALE',false,rain);
 }
 expect(setWindowOpen).not.toHaveBeenCalled();
});

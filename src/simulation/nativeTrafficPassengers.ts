import {nativePedType,NATIVE_PED_TYPES} from '../ped/nativeAcquaintance';
import {DOOR} from './nativeDoor';
import {specialVehicleOccupant} from './nativeCarDrivers';

export interface TrafficPassenger {
 /** Zero-based passenger index, independent of the driver's seat. */
 seat:number;
 model:string;
 pedType:string;
}

export interface TrafficPassengerOptions {
 modelId:number;
 maximumPassengers:number;
 /** vehicles.ide animation block */
 animation?:string;
 /** Zero-based gang index for classes 14..23 */
 gang?:number;
 driver?:string;
 minimum?:number;
 maximum?:number;
 /** Unit interval [0,1) for the passenger count. */
 random?:()=>number;
 civilian:(inside:ReadonlySet<string>)=>string|undefined;
 /** No streamed choice returns undefined. A selected model missing its render object returns male01. */
 gangMember:(gang:number)=>string|undefined;
 pedType:(model:string)=>string|undefined;
}

// Service, police and train crews have their own model selection and seating paths.
const noCrew={cityCop:()=>undefined,emergency:()=>undefined,trainCivilian:()=>undefined};

// SetupPassenger 0x6dc23c–0x6dc354 exempts officers, gang members, emergency
// workers and, for gang vehicles only, criminals from the duplicate model check.
function permitsDuplicate(pedType:string,gang:number|undefined){
 const type=nativePedType(pedType);
 return type!==undefined&&(type>=6&&type<=16||type===18||type===19||type===20&&gang!==undefined);
}

/** Android CCarCtrl::SetUpDriverAndPassengersForVehicle (0x3cc63c) for a fresh ordinary traffic vehicle.
 * Choose a count first, then attempt consecutive seats. A failed SetupPassenger never extends the loop. */
export function trafficPassengerCount(maximumPassengers:number,random:()=>number,minimum=0,maximum=99){
 const limit=Math.min(maximumPassengers,maximum);
 let count=Math.min(minimum,limit);
 // SCVTF s0,w0,#31 rounds to float before the strict comparison at 0x3cc68c.
 for(let i=count;i<limit;i++)if(Math.fround(Math.floor(random()*0x80000000)/0x80000000)<.125)count++;
 return count;
}

export function trafficPassengers(options:TrafficPassengerOptions):TrafficPassenger[]{
 const {modelId,maximumPassengers,animation,driver,minimum=0,maximum=99,random=Math.random}=options;
 if(maximumPassengers<=0||specialVehicleOccupant(modelId,noCrew))return [];
 const drawn=trafficPassengerCount(maximumPassengers,random,minimum,maximum);
 const count=animation?.toLowerCase()==='van'?Math.min(1,drawn):drawn;
 if(!count)return [];

 const gang=options.gang!==undefined&&options.gang>=0&&options.gang<10?options.gang:undefined;
 const passengers:TrafficPassenger[]=[],inside=new Set<string>();
 const bus=modelId===431||modelId===437;
 if(driver)inside.add(driver.toLowerCase());
 for(let attempt=0;attempt<count;attempt++){
  // Taxi, Cabbie and Stretch leave the front seat empty (0x6dc1fc and 0x6dc2a4).
  if(attempt===0&&(modelId===420||modelId===438||modelId===409))continue;
  const choice=gang===undefined?options.civilian(inside):options.gangMember(gang);
  let model=choice?.toLowerCase()??'male01';
  // AddPedInCar 0x5c444c–0x5c4474 preserves gang type on -1, whereas the unloaded
  // render object path at 0x5c454c reloads both model and type from MALE01.
  let pedType=gang!==undefined&&(choice===undefined||model!=='male01')
   ?NATIVE_PED_TYPES[7+gang]:options.pedType(model)?.toUpperCase();
  if(!pedType){model='male01';pedType='CIVMALE';}
  if(!permitsDuplicate(pedType,gang)&&(inside.has(model)||passengers.some(p=>p.model===model)))continue;
  // Buses use unindexed AddPassenger (0x646430–0x6465a4), so the next
  // accepted passenger fills the first vacancy left by a rejected model.
  const seat=bus?passengers.length:attempt;
  passengers.push({seat,model,pedType});
  // ChooseCivilianOccupationForVehicle 0x5c3a48–0x5c3aa4 checks the driver and only
  // the first three passengers, even though SetupPassenger checks every prior seat.
  if(seat<3)inside.add(model);
 }
 return passengers;
}

const sideDoors=[DOOR.leftFront,DOOR.rightFront,DOOR.leftRear,DOOR.rightRear] as const;
/** CTaskSimpleCarDrive::ProcessBopping and ProcessArmBopping (TaskCar.cpp
 * 3533–3554, 3657–3677). The window flags change even without an arm
 * animation. In rain one eligible occupant closes every side window. */
export function trafficWindows(car:{occupied:boolean;car:{setWindowOpen:(door:number,open:boolean)=>void}},
 seat:'driver'|number,pedType:string|undefined,mission:boolean,rain:number){
 if(car.occupied||mission||pedType==='COP')return;
 if(rain>0){
  for(const door of sideDoors)car.car.setWindowOpen(door,false);
 }else{
  const door=sideDoors[seat==='driver'?0:seat+1];
  if(door!==undefined)car.car.setWindowOpen(door,true);
 }
}

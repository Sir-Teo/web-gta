import {readFileSync} from 'node:fs';
import {readDff} from '../src/assets/dff';
import {indexFlyingHandling} from '../src/assets/flyingHandling';
import {handlingForWorldVehicle,readHandling} from '../src/assets/handling';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const vehicleFile=(name:string)=>readFileSync('public/play/world/files/vehicles/'+name,'utf8');
const definitions=readVehicleIde(vehicleFile('vehicles.ide')).records;
const handling=readHandling(vehicleFile('handling.cfg'));
const flights=indexFlyingHandling(handling.supplements);

export async function aircraftAssets(id:number){
 const vehicle=definitions.find(v=>v.id===id)!;
 // Like readModel, tolerate PETROTR's non-finite mesh coordinates.
 const model=readDff(await publishedArchiveEntry(vehicle.model.toLowerCase()+'.dff'),undefined,id===584);
 return {
  vehicle,model,collision:model.embeddedCollisions![0],collisionSource:undefined,
  handling:handlingForWorldVehicle(handling.records.find(h=>h.name===vehicle.handling)!),
  flyingHandling:flights.get(vehicle.handling),vtolFlyingHandling:undefined,
  animGroup:undefined,plate:undefined,supplements:[],textures:[],dictionaryNames:[],missingTextures:[],notices:[],repaired:[],
 };
}

// Place the standing capsule 20 cm ahead of the model's nose. The
// Rustler nose reaches native Y 4.225 and the Maverick reaches 3.58.
export const nose=(id:number)=>({x:0,y:-.9,z:id===476?-4.425:-3.78});

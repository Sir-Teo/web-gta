import {generatePlateText,plateDesignForRegion,plateTextTexture} from '../vehicle/nativeCarPlates';
import {decodeNamedTextures,type ModelTexture} from './modelTextures';
import type {DffModel} from './dff';
import {vehicleExtraFrames} from '../vehicle/nativeVehicleExtras';

type PlateAsset={plate?:{text:string;design:number};textures?:ModelTexture[]};
export type VehiclePlateSource={
 starter?:PlateAsset&{vehicle:{id:number}};
 region?:()=>number;
 live?:(id:number)=>boolean;
 reset?:(id:number)=>void;
};

/** CVehicleModelInfo::SetupCommonData and CCustomCarPlateMgr::Initialise.
 * The bundled car and streamed vehicles read the same vehicle.txd through separate loaders. */
export function vehicleCommonTextures(bytes:Uint8Array,{starter,region,live,reset}:VehiclePlateSource={}){
 const textures=decodeNamedTextures(['platecharset','plateback1','plateback2','plateback3','vehiclelightson128'],bytes,undefined,['vehicle']);
 const find=(name:string)=>textures.find(t=>t.name.toLowerCase()===name);
 const charset=find('platecharset'),lightsOnTexture=find('vehiclelightson128');
 // Keep the material name for replacement parts. The three backgrounds must retain distinct raster identities.
 const backs=[1,2,3].map(i=>find('plateback'+i)).map(back=>back&&{...back,name:'carpback',filter:2,addressU:3,addressV:3,sourceDictionary:undefined});
 const plateBackground=(region:number,design=0xff)=>backs[design]??backs[plateDesignForRegion(region)];
 const defaults=new Map<number,{text:string;texture:ModelTexture;design:number}>();
 // SetClump generates the model's default only once. Retain just its raster and text when the fleet opens.
 const first=starter?.textures?.find(t=>t.name==='carplate');
 if(starter?.plate&&first)defaults.set(starter.vehicle.id,{...starter.plate,texture:first});

 function modelPlate(modelId:number,asset:{textures:ModelTexture[];model:DffModel},plateRegion?:number,overlap=false){
  if(!charset||!asset.textures.some(t=>t.name.toLowerCase()==='carplate'))return;
  // PreprocessHierarchy detaches the extra atomics before SetupClump. On the Kart both plates are extras.
  const {frames,atomics,geometries}=asset.model,extras=vehicleExtraFrames(frames);
  if(!atomics.some(a=>!extras.includes(a.frame)&&geometries[a.geometry].materials.some(m=>m.texture?.toLowerCase()==='carplate')))return;
  let standard=defaults.get(modelId);
  // A fresh SetClump clears the model's pending custom text and design. Simultaneous reads share one plate.
  if(standard&&!overlap&&live&&!live(modelId)){
   reset?.(modelId);
   standard=undefined;
  }
  if(!standard){
   const text=generatePlateText(Math.random)!;
   standard={text,texture:plateTextTexture(text,charset),design:plateDesignForRegion(plateRegion??region?.()??0)};
   defaults.set(modelId,standard);
  }
  const {design,texture:foreground}=standard,back=backs[design];
  asset.textures=asset.textures.map(t=>t.name.toLowerCase()==='carplate'?foreground:t.name.toLowerCase()==='carpback'&&back?back:t);
  return {text:standard.text,design};
 }
 function setPlateText(asset:PlateAsset,text:string){
  if(!charset||!asset.plate||!asset.textures||asset.plate.text===text)return;
  const texture=plateTextTexture(text,charset);
  asset.textures=asset.textures.map(t=>t.name==='carplate'?texture:t);
  asset.plate={...asset.plate,text};
 }
 return {lightsOnTexture,plateBackground,modelPlate,setPlateText};
}

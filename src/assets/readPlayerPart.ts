import {readDff} from './dff';
import {requireAsset} from './binary';
import {blendPlayerGeometry,type PlayerBodyRatios} from './blendPlayerBody';
import type {PlayerBodyVariant} from './readPlayerBaseBody';

export function playerPartReader(variant:PlayerBodyVariant|PlayerBodyRatios){
 const ratios=typeof variant==='object'?variant:undefined;
 requireAsset(!ratios||[ratios.normal,ratios.fat,ratios.ripped].every(r=>Number.isFinite(r)&&r>=0&&r<=1),'Invalid player body ratios.');
 const clump=ratios?2:{normal:2,fat:1,ripped:0}[variant as PlayerBodyVariant];
 requireAsset(clump!==undefined,'Unknown player body variant.');
 // ConstructGeometryArray selects by frame name. Most files store ripped
 // first, but neck and cowboy put normal first. Blend on the normal mesh.
 return (name:string,data:Uint8Array)=>{
  const models=new Map<string,ReturnType<typeof readDff>>();
  const requested=ratios?'normal':variant;
  for(const index of clump===2?[2,1,0]:clump===0?[0,1,2]:[1,2,0]){
   const m=readDff(data,index);
   requireAsset(m.atomics.length===1,`Player ${name} requires one atomic per body.`);
   const label=m.frames[m.atomics[0].frame].name.toLowerCase();
   if(!ratios&&label===requested)return m;
   requireAsset(!models.has(label),`Duplicate player body in ${name}.`);
   models.set(label,m);
   if(models.size===3)break;
  }
  const normal=models.get('normal'),fat=models.get('fat'),ripped=models.get('ripped');
  requireAsset(ratios&&normal&&fat&&ripped,`Missing player body in ${name}.`);
  const body=(m:typeof normal)=>m.geometries[m.atomics[0].geometry];
  normal.geometries[normal.atomics[0].geometry]=blendPlayerGeometry(body(normal),body(fat),body(ripped),ratios);
  return normal;
 };
}

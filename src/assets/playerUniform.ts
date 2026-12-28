import {CLOTHES_MODEL,CLOTHES_TEXTURE,type ScmClothes} from '../engine/ScmClothes';
import {nativeUppercaseKey as key} from '../engine/nativeKeyGen';

// Slot 17 in shopping.dat selects the special texture and model. The
// replacements below follow clothes.dat SETC, HIDE and CUTS in that order.
const shoes=['shoe','shoedressblk.dxt1'] as const;
const boots=['bask1','timbergrey.dxt1'] as const;
const suit=['suit1tr','suit1trblk.dxt1'] as const;
const outfits={
 valet:{torso:['valet','valet.dxt1'],legs:suit,feet:shoes},
 croupier:{torso:['valet','croupier.dxt1'],legs:suit,feet:shoes},
 gimpleg:{torso:['gimptorso','gimp.dxt1'],legs:['gimpleg','gimpleg.dxt1'],feet:['gimpfeet','gimpshoe.dxt1']},
 policetr:{torso:['policeshirt','policeshirt.dxt5'],legs:['policetr','policetr.dxt1'],feet:shoes},
 medictr:{torso:['policeshirt','medic.dxt5'],legs:['medictr','medictr.dxt1'],feet:shoes},
 pimptr:{torso:['pimp','pimp.dxt1'],legs:['pimptr','pimptr.dxt1'],feet:['pimpshoe','pimpshoe.dxt1']},
 garageleg:{torso:['garagetop','garagetop.dxt1'],legs:['garagetr','garageleg.dxt1'],feet:boots},
 countrytr:{torso:['country','country.dxt5'],legs:['countrytr','countrytr.dxt1'],feet:boots},
} as const;
export type PlayerUniform=keyof typeof outfits|'balaclava';
const entries=(Object.keys(outfits) as (keyof typeof outfits)[]).map(name=>{
 const outfit=outfits[name],model=outfit.torso[0]==='valet'?'valet':outfit.legs[0];
 return {name,texture:key(name),model:key(model)};
});
export function playerUniform(clothes:ScmClothes){
 if(clothes.wearingBalaclava)return 'balaclava' as const;
 const texture=clothes.textureKeys[CLOTHES_TEXTURE.special],model=clothes.modelKeys[CLOTHES_MODEL.special];
 return texture?entries.find(e=>e.texture===texture&&e.model===model)?.name:undefined;
}
export function uniformParts(name:PlayerUniform,cutscene:boolean){
 const body=name==='balaclava'?undefined:outfits[name];
 const head=name==='balaclava'?'balaclava':name==='gimpleg'?(cutscene?'cs_gimpmask':'gimpmask'):undefined;
 const face=name==='balaclava'?'balaclava.dxt1':name==='gimpleg'?'gimpmask.dxt1':undefined;
 const hands=name==='gimpleg'?'gimphands':undefined;
 return {body,head,face,hands};
}
export function uniformFiles(name:PlayerUniform,cutscene=false){
 const {body,head,face,hands}=uniformParts(name,cutscene);
 const files=body?Object.values(body).flatMap(([model,raster])=>[model+'.dff',raster]):[];
 if(head&&face)files.push(head+'.dff',face);
 if(hands)files.push(hands+'.dff');
 return files;
}

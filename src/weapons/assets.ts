import {MELEE_COMBO_FLAGS,MELEE_MOVE_FLAG,MELEE_SWING_CLIPS,meleeBlockAnimation,meleeIdleClip,playerMeleeMoves} from '../simulation/nativeMelee';
import {openStaticWorld} from '../assets/staticWorldArchive';
import {readModel,ModelReadCache} from '../assets/readModel';
import {resolveTrackBones,type NativeAnimation} from '../assets/ifp';
import {loadWorldAnimationBlock,loadWorldPedAnimations} from '../assets/worldPedAnimations';
import {readTxd,decodeTexture} from '../assets/txd';
import {weaponById} from './catalog';
import {WEAPON_ANIM_GROUPS,readWeaponData} from './weaponData';
/** Android 2.11.311 differs from the bundled weapon.dat in these fields only.
 * Keep other datasets, the raw parser and melee.dat's separate combo ranges intact. */
export function readWorldWeaponData(text:string,sha256:string){
 const data=readWeaponData(text);
 if(sha256==='033b3db45a00464fd95cb28870c97b45b0712f0ac53f3e8c586c88aaa0a420f8'){
  for(const row of data.infos.values()){
   if(row.fire==='melee'&&row.type!==6)row.weaponRange=Math.fround(1.76); // SHOVEL stays at 1.6.
   if(row.type===42)row.radius=Math.fround(.55);
  }
 }
 return data;
}
export type WeaponAssets=Awaited<ReturnType<Awaited<ReturnType<typeof openWeaponAssets>>['load']>>;
export async function openWeaponAssets(base:string){
 const source=await openStaticWorld(base),cache=new ModelReadCache(source.file,source.entries);
 const entries=new Map(source.entries.map(e=>[e.name.toLowerCase(),e]));
 const pack=async(name:string)=>{
  const result=await loadWorldAnimationBlock(source,name);
  if(!result)throw new Error(`Missing ${name} animations.`);
  return result;
 };
 /** Name-only tracks resolve to native skeleton bone IDs through the canonical pedestrian pack. */
 const resolveBones=async(clip:NativeAnimation)=>{
  if(!clip.tracks.some(t=>t.boneId<0))return clip;
  return resolveTrackBones(clip,await loadWorldPedAnimations(source));
 };
 const clipFrom=async(file:string,name:string)=>{const found=(await pack(file)).animations.find(c=>c.name.toLowerCase()===name.toLowerCase());return found&&resolveBones(found);};
 const loadBlock=async(combo:string)=>{
  const {file,clip}=meleeBlockAnimation(combo);
  // Reduced archives can supply the weapon's own animations but omit its guard group.
  const available=file==='ped'?source.manifest.resources.some(r=>r.path==='animations/ped.ifp'):entries.has(file+'.ifp');
  return available?clipFrom(file,clip):undefined;
 };
 const loadMelee=async(combo:string,defaultFile='')=>{
  const swings=MELEE_SWING_CLIPS[combo];if(!swings)return undefined;
  const file=swings.file??defaultFile;
  // A reduced archive can include the cane's base swing but omit sword.ifp.
  if(swings.file&&!entries.has(file+'.ifp'))return undefined;
  const [attacks,hits,ground,moving,idle]=await Promise.all([
   Promise.all(swings.attacks.map(name=>clipFrom(file,name))),Promise.all(swings.hits.map(name=>clipFrom(file,name))),
   clipFrom(file,swings.ground),clipFrom(file,swings.moving),
   MELEE_COMBO_FLAGS[combo]&0x400?clipFrom(file,meleeIdleClip(combo)):undefined,
  ]);
  if(!attacks.every((clip):clip is NativeAnimation=>!!clip))return undefined;
  return {file,attacks,ground,moving,...(idle?{idle}:{}),hits:hits.every((clip):clip is NativeAnimation=>!!clip)?hits:undefined};
 };
 const specialMoves=MELEE_MOVE_FLAG.ground|MELEE_MOVE_FLAG.moving;
 return {
  async weaponData(){const r=source.manifest.resources.find(r=>r.path==='data/weapon.dat');if(!r)throw new Error('Missing native weapon data.');return readWorldWeaponData(new TextDecoder('windows-1252').decode(await (await source.resource(r)).arrayBuffer()),r.sha256);},
  /** Loads the held model and the native animation association group selected by the current weapon skill. */
  async load(id:number,animGroup?:string,baseCombo?:string){
  const w=weaponById(id);if(!w)throw new Error('Unknown weapon.');
  const group=animGroup?WEAPON_ANIM_GROUPS[animGroup]:undefined;
  let clip:NativeAnimation|undefined,crouchClip:NativeAnimation|undefined,reloadClip:NativeAnimation|undefined,crouchReloadClip:NativeAnimation|undefined,throwStart:NativeAnimation|undefined,throwUp:NativeAnimation|undefined;
  if(group){
   clip=await clipFrom(group.file,group.fire);if(!clip)throw new Error(`Missing ${w.name} animation: ${group.fire}.`);
   crouchClip=await clipFrom(group.file,group.crouchFire);
   if(group.reload){reloadClip=await clipFrom(group.file,group.reload);if(!reloadClip)throw new Error(`Missing ${w.name} reload animation.`);}
   if(group.crouchReload)crouchReloadClip=await clipFrom(group.file,group.crouchReload);
  }else{
   clip=await clipFrom(w.pack??'',w.clip??'');if(!clip)throw new Error(`Missing ${w.name} animation: ${w.clip}.`);
   // CTaskSimpleThrowProjectile's other two clips beside WEAPON_throw.
   if(w.clip?.toLowerCase()==='weapon_throw'){throwStart=await clipFrom(w.pack??'','WEAPON_start_throw');throwUp=await clipFrom(w.pack??'','WEAPON_throwu');}
   if(w.reloadClip){reloadClip=await clipFrom(w.reloadPack!,w.reloadClip);if(!reloadClip)throw new Error(`Missing ${w.name} reload animation.`);}
  }
  // Before WEAPON.DAT is installed, the pack names the same combo its baseCombo would.
  const combo=baseCombo??({'':'UNARMED',baseball:'BBALLBAT',knife:'KNIFE',sword:'SWORD',chainsaw:'CHAINSAW',dildo:'DILDO',flowers:'FLOWERS'} as Record<string,string>)[w.pack??''];
  const melee=w.kind==='melee'&&combo?await loadMelee(combo,w.pack):undefined;
  const block=w.kind==='melee'?await loadBlock(combo??'UNARMED'):undefined;
  // ChooseAttackPlayer switches to standard fists for a running or ground strike unavailable in the held combo.
  const mayUseStandard=combo&&combo!=='UNARMED'&&(playerMeleeMoves(combo,0)&specialMoves)!==specialMoves;
  const standardMelee=melee&&mayUseStandard?await loadMelee('UNARMED'):undefined;
  const clips={clip:clip!,crouchClip,reloadClip,crouchReloadClip,throwStart,throwUp,melee,standardMelee,block,animGroup:group?animGroup:undefined};
  if(!w.model)return {...clips,asset:undefined,icon:undefined,crosshair:undefined,projectileAsset:undefined};
  const entry=entries.get(w.model+'.dff'),textureEntry=entries.get(w.model+'.txd');if(!entry||!textureEntry)throw new Error(`Missing native ${w.name} model or textures.`);
  const asset=await readModel({file:source.file,entry,textureEntry},cache);
  const names=new Set(asset.textures.map(t=>t.name.toLowerCase()));
  const missing=asset.model.geometries.flatMap(g=>g.materials.filter(m=>m.texture&&!names.has(m.texture.toLowerCase())));if(missing.length)throw new Error(`Unresolved ${w.name} textures.`);
  const rasters=readTxd(await cache.dictionary(textureEntry)),raster=rasters.find(t=>/icon$/i.test(t.name));
  const icon=raster?{width:raster.width,height:raster.height,data:decodeTexture(raster,0)}:undefined;
  // CHud::DrawCrossHairs finds the first-person crosshair by the model's key with "CROSSHAIR" appended.
  const scope=rasters.find(t=>t.name.toLowerCase()===`${w.model!.toLowerCase()}crosshair`);
  const crosshair=scope?{width:scope.width,height:scope.height,data:decodeTexture(scope,0)}:undefined;
  const projectileAsset=w.kind==='rocket'||w.kind==='guided'?await readModel({file:source.file,entry:entries.get('missile.dff'),textureEntry:entries.get('missile.txd')},cache):undefined;
  return {...clips,asset,icon,crosshair,projectileAsset};
 },async canopy(){
  const entry=entries.get('parachute.dff'),textureEntry=entries.get('paracx.txd');if(!entry||!textureEntry)throw new Error('Missing parachute canopy.');
  const asset=await readModel({file:source.file,entry,textureEntry},cache);
  const parachute=await pack('parachute'),clip=parachute.animations.find(c=>c.name.toLowerCase()==='para_float_o')!,playerClip=parachute.animations.find(c=>c.name.toLowerCase()==='para_float')!;
  if(!clip||!playerClip)throw new Error('Missing native canopy animation.');
  const names=new Set(asset.textures.map(t=>t.name.toLowerCase()));if(asset.model.geometries.some(g=>g.materials.some(m=>m.texture&&!names.has(m.texture.toLowerCase()))))throw new Error('Unresolved canopy textures.');
  return {...asset,clip,playerClip};
 }};
}

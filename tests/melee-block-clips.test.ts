import {readFileSync} from 'node:fs';
import {Scene} from 'three';
import {expect,test,vi} from 'vitest';
import type {NativeAnimation} from '../src/assets/ifp';
import type {NativeCharacter} from '../src/render/NativeCharacter';
import {meleeBlockClip} from '../src/simulation/nativeMelee';
import {openWeaponAssets} from '../src/weapons/assets';
import {WeaponInventory} from '../src/weapons/Inventory';
import type {WeaponSystem} from '../src/weapons/WeaponSystem';
import {WeaponView} from '../src/weapons/WeaponView';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const open=vi.hoisted(()=>vi.fn());
vi.mock('../src/assets/staticWorldArchive',()=>({openStaticWorld:open}));
// Exercise equip and the shipped IFPs without constructing held meshes or drawing HUD icons.
vi.mock('../src/weapons/catalog',async importOriginal=>{
 const catalog=await importOriginal<typeof import('../src/weapons/catalog')>();
 return {...catalog,weaponById:(id:number)=>({...catalog.weaponById(id),model:undefined})};
});
function archive(blocks:string[],ped=true){
 const entries=blocks.map((block,offset)=>({name:block+'.ifp',offset,length:1,archivedSectors:0}));
 const resources=[{path:'data/weapon.dat'}];if(ped)resources.push({path:'animations/ped.ifp'});
 open.mockResolvedValue({
  entries,entry:(name:string)=>entries.find(e=>e.name===name),
  file:{size:entries.length,readRange:(i:number)=>publishedArchiveEntry(entries[i].name)},
  manifest:{resources},resource:async({path}:{path:string})=>new Blob([new Uint8Array(readFileSync('public/play/world/files/'+path))]),
 });
}

test('equip installs the exact ABLOCK for every melee weapon, gym style and fists fallback',async()=>{
 archive(['fight_b','fight_c','fight_d','baseball','knife','sword','chainsaw','dildo','flowers']);
 const inventory=new WeaponInventory();
 inventory.installNative(await (await openWeaponAssets('')).weaponData());
 const reactions=new Map<string,NativeAnimation>();
 const owner={clearMeleeReaction(){},setWeaponPose(){},setWeaponAim(){},setWeaponReload(){},
  installReactions(clips:Record<string,NativeAnimation>){for(const [key,clip] of Object.entries(clips))reactions.set(key,clip);},
 } as unknown as NativeCharacter;
 const view=new WeaponView(new Scene(),()=>owner,'',{inventory,installNative(){},clearGunFlash(){}} as unknown as WeaponSystem);
 const check=async(id:number,key:string)=>{
  reactions.clear();
  expect(meleeBlockClip(inventory.meleeCombo(id)!)).toBe(key);
  await view.equip(id);
  expect(view.error).toBeUndefined();
  const block=reactions.get(key)!;
  expect(block.name.toLowerCase()).toBe(key);
  expect(block.duration).toBeCloseTo(28/60,5);
  expect(block.tracks.length).toBeGreaterThan(0);
  expect(block.tracks.every(t=>t.boneId>=0)).toBe(true);
 };
 const expected=['fighta','fighta','bat','bat','knife','bat','bat','bat','sword','fighta','dildo','knife','dildo','knife','fighta','sword'];
 for(const [id,name] of expected.entries())await check(id,name+'_block');
 for(const style of [5,6,7]){
  inventory.fightingStyle=style;
  for(const id of [0,1])await check(id,['fightb_block','fightc_block','fightd_block'][style-5]);
 }
 expect(meleeBlockClip('GOLFCLUB')).toBe('fighta_block');
 expect(meleeBlockClip('UNKNOWN')).toBe('fighta_block');
 view.dispose();
});

test('a reduced archive without the optional guard IFP still loads the held weapon animations',async()=>{
 archive(['chainsaw','baseball'],false);
 const catalog=await openWeaponAssets('');
 const saw=await catalog.load(9,undefined,'CHAINSAW');
 expect(saw.block).toBeUndefined();
 expect(saw.melee?.attacks.map(a=>a.name.toLowerCase())).toEqual(['csaw_1','csaw_2','csaw_3']);
 const cane=await catalog.load(15,undefined,'SWORD');
 expect(cane.block).toBeUndefined();
 expect(cane.clip.name.toLowerCase()).toBe('bat_1');
});

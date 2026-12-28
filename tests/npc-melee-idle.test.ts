import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {meleeBlockClip,meleeIdleClip} from '../src/simulation/nativeMelee';
import {openWeaponAssets} from '../src/weapons/assets';
import {nativeWeaponInfo} from '../src/weapons/weaponData';
import {publishedArchiveEntry} from './publishedArchiveEntry';

const open=vi.hoisted(()=>vi.fn());
vi.mock('../src/assets/staticWorldArchive',()=>({openStaticWorld:open}));
// Exercise the shipped weapon.dat, ped.ifp and animation blocks without loading meshes or icons.
vi.mock('../src/weapons/catalog',async importOriginal=>{
 const catalog=await importOriginal<typeof import('../src/weapons/catalog')>();
 return {...catalog,weaponById:(id:number)=>({...catalog.weaponById(id),model:undefined})};
});

function archive(blocks:string[],ped=true){
 const entries=blocks.map((name,offset)=>({name:name+'.ifp',offset,length:1,archivedSectors:0}));
 const resources=[{path:'data/weapon.dat'}];
 if(ped)resources.push({path:'animations/ped.ifp'});
 open.mockResolvedValue({
  entries,entry:(name:string)=>entries.find(e=>e.name===name),
  file:{size:entries.length,readRange:(i:number)=>publishedArchiveEntry(entries[i].name)},
  manifest:{resources},resource:async({path}:{path:string})=>new Blob([new Uint8Array(readFileSync('public/play/world/files/'+path))]),
 });
 return openWeaponAssets('');
}

test('slot 9 uses the owning combo, including the chainsaw and weapons with a different base pack',async()=>{
 const assets=await archive(['baseball','knife','sword','chainsaw','dildo','flowers']);
 const data=await assets.weaponData();
 const expected=[
  'fightidle','fightidle','bat_idle','bat_idle','weapon_knifeidle','bat_idle','bat_idle','bat_idle',
  'sword_idle','idle_csaw','dildo_idle','weapon_knifeidle','dildo_idle','weapon_knifeidle',undefined,'sword_idle',
 ];
 for(const [id,name] of expected.entries()){
  const info=nativeWeaponInfo(data,id)!;
  const {melee}=await assets.load(id,info.animGroup,info.baseCombo);
  expect(melee?.attacks).toHaveLength(3);
  expect(meleeIdleClip(info.baseCombo!)).toBe(name??'fightidle');
  expect(melee?.idle?.name.toLowerCase()).toBe(name);
  if(name){
   expect(melee!.idle!.tracks).toHaveLength(32);
   expect(melee!.idle!.tracks.every(t=>t.boneId>=0)).toBe(true);
  }
 }
 expect(meleeBlockClip('CHAINSAW')).toBe('fighta_block');
 // A golf club actually selects BBALLBAT. The unused GOLFCLUB row lacks OWN_IDLE.
 expect(meleeIdleClip('GOLFCLUB')).toBe('fightidle');
 expect(meleeIdleClip('UNKNOWN')).toBe('fightidle');
});

test('the three gym styles resolve separate idle loops from their attack groups',async()=>{
 const assets=await archive(['fight_b','fight_c','fight_d']);
 for(const [i,style] of ['b','c','d'].entries()){
  const {melee}=await assets.load(0,undefined,'UNARMED_'+(2+i));
  expect(melee?.idle?.name.toLowerCase()).toBe('fight'+style+'_idle');
  expect(melee?.idle?.duration).toBeCloseTo([48,60,92][i]/60,5);
 }
});

test('a reduced archive can omit the guard or combo pack without breaking the base weapon',async()=>{
 const assets=await archive(['chainsaw','baseball'],false);
 const saw=await assets.load(9,undefined,'CHAINSAW');
 expect(saw.block).toBeUndefined();
 expect(saw.melee?.idle?.duration).toBeCloseTo(90/60,5);
 const cane=await assets.load(15,undefined,'SWORD');
 expect(cane.clip.name.toLowerCase()).toBe('bat_1');
 expect(cane.melee?.idle).toBeUndefined();
});

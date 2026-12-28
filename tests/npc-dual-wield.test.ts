import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {CHEATS} from '../src/simulation/nativeCheats';
import {stepMountedNpcGun,stepNpcCommandBurst,stepNpcGun,stepObstructedGun,type NpcGunState} from '../src/simulation/npcGun';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {nativeWeaponInfo,readWeaponData,WEAPON_FLAG} from '../src/weapons/weaponData';

const data=readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8'));
const pistol=nativeWeaponInfo(data,22,2)!;
const state=(rounds=pistol.clip):NpcGunState=>({time:0,rounds,reload:0,active:false});

test.each([
 [22,false,13,25,37,49],[22,true,13,24,35,46],
 [26,false,13,22,31,40],[26,true,13,22,31,40],
 [28,false,13,17,20,24],[28,true,13,17,20,24],
 [32,false,25,29,32,36],[32,true,15,20,25,30],
] as const)('type %i, duck=%s uses both hand markers even when the second crosses loop.end', (type,duck,a,b,c,d)=>{
 const info=nativeWeaponInfo(data,type,2)!;
 const gun=state(info.clip),shots:number[][]=[];
 for(let i=1;i<=d;i++){
  if(stepNpcGun(gun,info,2,1/60,true,{rate:100},duck))shots.push([i,gun.fireFlags!]);
  else expect(gun.fireFlags).toBe(0);
 }
 expect(shots).toEqual([[a,1],[b,2],[c,1],[d,2]]);
 expect(gun.rounds).toBe(info.clip-4);
 expect(gun.reload).toBe(type===26?2:0);
});

test('a one-count burst completes the left marker before drawing one pause',()=>{
 const gun=state(),random=vi.fn(()=>0),tick=(dt:number)=>stepNpcGun(gun,pistol,2,dt,true,{rate:1,random});
 gun.burstLeft=1;
 expect(tick(.22)).toBe(true);
 expect(gun).toMatchObject({rounds:33,active:true,burstLeft:0,fireFlags:1});
 expect(tick(.2)).toBe(true);
 expect(gun).toMatchObject({rounds:32,active:true,burstLeft:0,fireFlags:2});
 expect(random).not.toHaveBeenCalled();
 expect(tick(.2)).toBe(false);
 expect(random).toHaveBeenCalledOnce();
 expect(gun).toMatchObject({active:false,pause:37.5,fireFlags:0});
});

test('only a crossing of the left marker probes piece 5, blocked shots spend neither burst count nor ammo',()=>{
 const gun=state(),contact=vi.fn(()=>true);
 gun.burstLeft=3;
 const tick=(dt:number)=>stepNpcGun(gun,pistol,2,dt,true,{rate:40},false,'useGun',contact);
 expect(tick(.22)).toBe(true);
 expect(contact).not.toHaveBeenCalled();
 expect(tick(.2)).toBe(false);
 expect(contact).toHaveBeenCalledOnce();
 expect(gun).toMatchObject({rounds:33,active:true,burstLeft:2,fireFlags:0});
 expect(tick(.2)).toBe(false);
 expect(tick(.02)).toBe(true);
 contact.mockReturnValue(false);
 expect(tick(.2)).toBe(true);
 expect(contact).toHaveBeenCalledTimes(2);
 expect(gun).toMatchObject({rounds:31,active:true,burstLeft:0,fireFlags:2});
});

test('a full interruption between the final markers discards the offhand without drawing another burst',()=>{
 const gun=state(),random=vi.fn(()=>0);
 gun.burstLeft=1;
 stepNpcGun(gun,pistol,2,.22,true,{rate:40,random});
 stepObstructedGun(gun,pistol,.02,40,random);
 expect(random).not.toHaveBeenCalled();
 expect(stepNpcGun(gun,pistol,2,.2,true,{rate:40,random})).toBe(false);
 expect(gun).toMatchObject({rounds:33,fireFlags:0,active:false,pause:.937});
 expect(random).toHaveBeenCalledOnce();
});

test('both markers in one step spend right first and never borrow a round from the next magazine',()=>{
 const gun=state(1);
 expect(stepNpcGun(gun,pistol,2,.5,true)).toBe(true);
 expect(gun).toMatchObject({rounds:0,reload:2,fireFlags:1});
 expect(stepNpcGun(gun,pistol,2,2,true)).toBe(false);
 expect(gun).toMatchObject({rounds:34,reload:0,fireFlags:0});
 expect(stepNpcGun(gun,pistol,2,.5,true)).toBe(true);
 expect(gun).toMatchObject({rounds:32,fireFlags:3});
 const cheat=state(1);
 try{
  CHEATS.enable('infiniteAmmo');
  expect(stepNpcGun(cheat,pistol,2,.5,true)).toBe(true);
  expect(cheat).toMatchObject({rounds:1,reload:0,fireFlags:3});
 }finally{CHEATS.disable('infiniteAmmo');}
});

test('an unrenewed three-round command finishes its second pair, while drive-by fire stays single-handed',()=>{
 const gun=state(),command={shotsLeft:3},hands:number[]=[];
 for(let i=0;i<120;i++)if(stepNpcCommandBurst(gun,command,pistol,2,1/60,true,false))hands.push(gun.fireFlags!);
 expect(hands).toEqual([1,2,1,2]);
 expect(gun).toMatchObject({active:false,rounds:30});
 expect(command.shotsLeft).toBe(0);
 const mounted=state();
 expect(stepMountedNpcGun(mounted,pistol,2,.5,true)).toBe(true);
 expect(mounted).toMatchObject({rounds:33,fireFlags:1});
});

test.each([
 [6,22,3,17],[25,22,2,34],[6,28,2,100],[25,23,2,17],
])('script ped type %i with weapon %i selects skill %i and a %i-round clip',async(scriptPedType,type,skill,rounds)=>{
 const weaponInfo=(id:number,cop:boolean)=>nativeWeaponInfo(data,id,cop?3:2)!;
 const armedWith=vi.fn(async(id:number,cop:boolean)=>({info:weaponInfo(id,cop),reloadSeconds:2}));
 const ped={scriptPedType,pedType:'COP',weaponSkill:2,view:{installReactions:vi.fn()}};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{catalog:{armedWith,weaponInfo},people:[ped]});
 crowd.giveWeapon(ped,type,120);
 expect(crowd.aimingWeaponInfo(ped).skill).toBe(skill);
 expect(ped).toMatchObject({gunState:{rounds}});
 await Promise.resolve();
 expect(ped).toMatchObject({weapon:{info:{skill}}});
 expect(!!(crowd.aimingWeaponInfo(ped).flags&WEAPON_FLAG.twinPistol)).toBe(rounds>17);
});

// mainv1.scm CRASH3 797221–233 and SMOKE4 979928–935 issue the same
// grant and promotion in opposite orders. CPed::SetWeaponSkill 0x58e428
// changes the skill byte without filling the larger magazine.
test.each([
 ['CRASH3',99999,17],['SMOKE4',9999,34],
] as const)('%s preserves the rounds present when switching to expert pistols',async(mission,ammo,rounds)=>{
 const weaponInfo=(type:number,_cop:boolean,skill:1|2)=>nativeWeaponInfo(data,type,skill)!;
 const armedWith=async(type:number,cop:boolean,skill:1|2)=>({info:weaponInfo(type,cop,skill),reloadSeconds:skill});
 const ped={scriptPedType:24,view:{installReactions:vi.fn()}};
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{catalog:{armedWith,weaponInfo},people:[ped]});
 if(mission==='SMOKE4')crowd.setWeaponSkill(ped,2);
 crowd.giveWeapon(ped,22,ammo);
 if(mission==='CRASH3')crowd.setWeaponSkill(ped,2);
 expect(ped).toMatchObject({gunState:{rounds,reload:0},totalAmmo:ammo});
 await Promise.resolve();
 expect(ped).toMatchObject({weapon:{info:{skill:2,clip:34}},gunState:{rounds,reload:0},totalAmmo:ammo});
});

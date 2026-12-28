import {beforeAll,expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import {PerspectiveCamera,Scene} from 'three';
import {readIdeAssociations} from '../src/assets/ide';
import {pickupCategory} from '../src/assets/pickupTypes';
import {ScmPickups} from '../src/engine/ScmPickups';
import {Simulation} from '../src/simulation/Simulation';
import {STAT,WorldPickups} from '../src/simulation/WorldPickups';
import type {ScmPickup} from '../src/assets/scmPickups';

// CPickup::Update's weapon branch: a weapon whose slot holds another one (with ammo, or a shotgun, SMG or rifle slot)
// waits for the collect press (CollectPickupBuffer, six frames of CPad::CollectPickupJustDown), showing PU_CF1 once; an
// exchangeable slot's weapon takes the pickup's ammo at once (ExtractAmmoFromPickup) and the pickup is left empty.
const gun=(over:Partial<ScmPickup>):ScmPickup=>({id:`test:${over.model}`,command:'CREATE_PICKUP',section:'INITIAL',offset:0,modelId:346,
 model:'colt45',dictionary:'colt45',type:2,category:'weapon',ammo:0,position:[10,20,5],...over});
const at=(p:ScmPickup)=>({x:p.position[0],y:p.position[2],z:-p.position[1]});
beforeAll(async()=>{await RAPIER.init();});
const WEAPON:Record<string,{id:number;slot:number}>={colt45:{id:22,slot:2},sawnoff:{id:26,slot:3}};
function setup(held:{weapon:number;ammo:number}){
 const sim=new Simulation(),scene=new Scene(),given:[number,number][]=[],granted:[number,number][]=[],notices:string[]=[];let targeting=false;
 const pickups=new WorldPickups(sim,scene,'collect-test:',{
  weaponForModel:model=>WEAPON[model]?.id,giveWeapon:(w,a)=>{given.push([w,a]);return true;},wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  heldInSlot:w=>({...held,slot:w===26?3:2}),grantAmmo:(w,a)=>{granted.push([w,a]);},targeting:()=>targeting,onNotice:(_p,text)=>notices.push(text),
 });
 return {sim,pickups,given,granted,notices,aim:(on:boolean)=>{targeting=on;}};
}
test('unarmed, a weapon is taken at once',()=>{
 const pistol=gun({});const {sim,pickups,given}=setup({weapon:0,ammo:0});
 try{pickups.setPickups([pistol]);sim.player.position=at(pistol);sim.player.health=100;pickups.step(1/60);
  expect(given).toEqual([[22,AMMO(22)]]);}finally{pickups.dispose();sim.dispose();}
});
test('the jetpack model in the weapon IDE installs a pack and reports the script pickup',()=>{
 const ide=readIdeAssociations(readFileSync(new URL('../public/play/world/files/data/default.ide',import.meta.url),'utf8'));
 const jetpack=ide.find(model=>model.id===370)!;
 const pickup=gun({id:'script:144',modelId:jetpack.id,model:jetpack.model,dictionary:jetpack.dictionary,
  section:'script',type:3,category:pickupCategory(jetpack),position:[268.75,1884.125,-30.125]});
 const sim=new Simulation(),collected:string[]=[];
 const pickups=new WorldPickups(sim,new Scene(),'collect-test:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  onJetPack:()=>{sim.startJetPack();return true;},onCollect:taken=>collected.push(taken.id),
 });
 try{
  pickups.generate(pickup,Infinity);
  sim.player.position={x:pickup.position[0],y:pickup.position[2]-1,z:-pickup.position[1]};
  sim.player.health=100;
  pickups.step(1/60);
  expect(sim.jetPack).toBeDefined();
  expect(collected).toEqual([pickup.id]);
 }finally{pickups.dispose();sim.dispose();}
});
test('an older save owns the same property across its locked and script-generated pickups',()=>{
 const sim=new Simulation(),notices:string[]=[],owned=new Map<string,number>();
 const sale=gun({id:'original-sale',category:'propertyForSale',type:18,price:8000});
 const lock=gun({id:'original-lock',category:'propertyLocked',type:17});
 const pickups=new WorldPickups(sim,new Scene(),'property-test:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  onNotice:(_pickup,text)=>notices.push(text),
 },new Set([sale.id]),owned);
 try{
  pickups.setPickups([lock,sale]);
  pickups.generate({...sale,id:'script:42',section:'script'},Infinity);
  sim.money=20000;sim.player.position=at(sale);pickups.step(1/60);
  expect([...owned]).toEqual([['80,160',8000]]);
  expect(pickups.snapshot()).toMatchObject({active:0,scripted:[]});
  expect(sim.money).toBe(20000);expect(notices).toEqual([]);
 }finally{pickups.dispose();sim.dispose();}
});
test('an authored snapshot and its live script handle share one reward across reloads',()=>{
 const sim=new Simulation(),reported:{id:string;message:string|undefined}[]=[];
 const saved=new Set<string>();
 const pickup=gun({id:'original-photo',modelId:1253,model:'camerapickup',dictionary:'icons',type:20,category:'snapshot'});
 const other={...pickup,id:'other-photo',position:[40,20,5] as [number,number,number]};
 const live={...pickup,id:'script:42',section:'script'};
 const make=()=>new WorldPickups(sim,new Scene(),'snapshot-test:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  onCollect:(item,message)=>reported.push({id:item.id,message}),
 },saved);
 const camera=new PerspectiveCamera(60,1,.1,100);
 const look=(x:number)=>{camera.position.set(x,5,-15);camera.lookAt(x,5,-20);camera.updateMatrixWorld();};
 const first=make(),resumed=make();
 try{
  first.setPickups([pickup,other]);first.generate(live,Infinity);
  expect(first.snapshot()).toMatchObject({active:2,scripted:[{id:live.id,drawn:false}]});
  look(10);
  expect(first.pictureTaken(camera)).toBe(true);
  expect(sim.money).toBe(100);
  expect(reported).toEqual([{id:live.id,message:'SN_ONE 1/2'}]);
  expect([...saved]).toEqual([pickup.id]);
  first.removeGenerated(live.id);
  expect(first.pictureTaken(camera)).toBe(false);

  resumed.setPickups([pickup,other]);
  expect(resumed.generate({...live,id:'script:75'},Infinity)).toBe(false);
  expect(resumed.pictureTaken(camera)).toBe(false);
  look(40);
  expect(resumed.pictureTaken(camera)).toBe(true);
  expect(sim.money).toBe(100200);
  expect(reported.at(-1)).toEqual({id:other.id,message:'SN_ALL'});
 }finally{first.dispose();resumed.dispose();sim.dispose();}
});
test('over another loaded weapon of the slot the pickup waits for the collect press, which lasts six frames',()=>{
 const pistol=gun({});const {sim,pickups,given,notices}=setup({weapon:24,ammo:7});
 try{pickups.setPickups([pistol]);sim.player.position=at(pistol);sim.player.health=100;
  for(let i=0;i<5;i++)pickups.step(1/60);
  expect(given).toEqual([]);expect(notices).toEqual(['Press TAB to collect the weapon.']);
  expect(pickups.playerOnWeaponPickup).toBe(6);
  // The press taken while standing on it.
  pickups.collectJustDown();pickups.step(1/60);
  expect(given).toEqual([[22,AMMO(22)]]);
 }finally{pickups.dispose();sim.dispose();}
});
test('the collect press runs out after six frames, and aiming clears it and hides the help',()=>{
 const pistol=gun({position:[30,20,5]});const {sim,pickups,given,notices,aim}=setup({weapon:24,ammo:7});
 try{pickups.setPickups([pistol]);sim.player.health=100;sim.player.position={x:0,y:5,z:0};
  pickups.collectJustDown();for(let i=0;i<7;i++)pickups.step(1/60);
  // Aiming from here: no help (GetTarget), and the press is cleared before it can take the weapon.
  aim(true);sim.player.position=at(pistol);pickups.step(1/60);
  expect(given).toEqual([]);
  pickups.collectJustDown();pickups.step(1/60);
  expect(given).toEqual([]);expect(notices).toEqual([]);
 }finally{pickups.dispose();sim.dispose();}
});
test('an exchangeable slot takes the ammo out of the pickup at once and the weapon comes empty on the press',()=>{
 const sawnoff=gun({model:'sawnoff',dictionary:'sawnoff',modelId:350,ammo:10,type:3});const {sim,pickups,given,granted}=setup({weapon:25,ammo:0});
 try{pickups.setPickups([sawnoff]);sim.player.position=at(sawnoff);sim.player.health=100;
  pickups.step(1/60);pickups.step(1/60);
  expect(granted).toEqual([[26,10]]);expect(given).toEqual([]);
  pickups.collectJustDown();pickups.step(1/60);
  expect(given).toEqual([[26,0]]);
 }finally{pickups.dispose();sim.dispose();}
});
// CPickup::Update's PICKUP_ONCE_TIMEOUT and ON_STREET branches ask DoesPlayerWantNewWeapon(type, false).
test.each([2,3,4,5,15,22] as const)('a refused type %i pistol stays intact even over an empty Desert Eagle',type=>{
 const pistol=gun({ammo:5,type});const {sim,pickups,given,granted}=setup({weapon:24,ammo:0});
 (pickups as any).host.wantsNewWeapon=()=>false;
 try{pickups.setPickups([pistol]);sim.player.health=100;
  sim.player.position=at(pistol);pickups.collectJustDown();pickups.step(1/60);
  expect(given).toEqual([]);expect(granted).toEqual([]);
  (pickups as any).host.wantsNewWeapon=()=>true;
  pickups.step(1/60);expect(given).toEqual([[22,5]]);
 }finally{pickups.dispose();sim.dispose();}
});

test('a different weapon waits 1500 ms after the last firing frame, including at timer wrap',()=>{
 const {sim,pickups}=setup({weapon:0,ammo:0});
 try{
  for(const start of [0,43000,0xffffff00]){
   pickups.updateWeaponPickupTime(start,start!==0);
   pickups.updateWeaponPickupTime((start+1499)>>>0,false);
   expect(pickups.gateWeapon(22,{ammo:10})).toBe('wait');
   expect(pickups.playerOnWeaponPickup).toBe(6);
   pickups.updateWeaponPickupTime((start+1500)>>>0,false);
   expect(pickups.gateWeapon(22,{ammo:10})).toBe('take');
  }
 }finally{pickups.dispose();sim.dispose();}
});

test('an exchange transfers the ammo and shows the prompt before the firing delay expires',()=>{
 const {sim,pickups,granted}=setup({weapon:25,ammo:0});
 try{
  const drop={ammo:4},prompts:string[]=[];
  pickups.updateWeaponPickupTime(4800,true);
  pickups.updateWeaponPickupTime(5000,true);
  pickups.updateWeaponPickupTime(6300,false);
  pickups.collectJustDown();
  expect(pickups.gateWeapon(26,drop,m=>prompts.push(m))).toBe('wait');
  expect(granted).toEqual([[26,4]]);
  expect(prompts).toHaveLength(1);
  pickups.updateWeaponPickupTime(6500,false);
  pickups.collectJustDown();
  expect(pickups.gateWeapon(26,drop,m=>prompts.push(m))).toBe('take');
  expect(granted).toHaveLength(1);
  expect(prompts).toHaveLength(1);
 }finally{pickups.dispose();sim.dispose();}
});

test('slot 1 requires a swap at zero ammo, but an identical weapon bypasses the timer and jetpack check',()=>{
 const sim=new Simulation();
 const pickups=new WorldPickups(sim,new Scene(),'collect-test:',{
  weaponForModel:()=>undefined,giveWeapon:()=>true,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  heldInSlot:w=>w===31?{slot:5,weapon:31,ammo:20}:{slot:1,weapon:3,ammo:0},canPickUpWeapon:w=>w!==31,
 });
 try{
  const bat={ammo:0};
  expect(pickups.gateWeapon(5,bat)).toBe('wait');
  pickups.collectJustDown();
  expect(pickups.gateWeapon(5,bat)).toBe('take');
  pickups.updateWeaponPickupTime(5000,true);
  expect(pickups.gateWeapon(31,{ammo:10})).toBe('take');
 }finally{pickups.dispose();sim.dispose();}
});
function AMMO(weapon:number){return [0,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,8,8,8,8,4,4,30,10,10,15,10,10,60,60,80,80,60,20,10,4,3,100,500,5,1,500,500,36,0,0,1][weapon];}
// CPickups::PickedUpHorseShoe and GivePlayerGoodiesWithPickUpMI's bribe: the stats they count.
test('a horseshoe counts STAT_HORSESHOES_COLLECTED and 1000 over the total as luck; a bribe counts STAT_NUMBER_OF_POLICE_BRIBES',()=>{
 const sim=new Simulation(),scene=new Scene(),stats:[number,number][]=[];let wanted=2;
 const pickups=new WorldPickups(sim,scene,'stat-test:',{
  weaponForModel:()=>undefined,giveWeapon:()=>true,wantedLevel:()=>wanted,setWantedLevel(level){wanted=level;},armour:()=>0,setArmour(){},
  incrementStat:(stat,value)=>{stats.push([stat,+value.toFixed(4)]);},statValue:stat=>stat===STAT.totalHorseshoes?50:0,
 });
 const shoe=gun({id:'shoe',model:'horseshoe',dictionary:'horseshoe',modelId:954,category:'horseshoe',type:1,position:[10,20,5]});
 const bribe=gun({id:'bribe',model:'bribe',dictionary:'bribe',modelId:1240,category:'bribe',type:1,position:[40,20,5]});
 try{pickups.setPickups([shoe,bribe]);sim.player.health=100;
  sim.player.position=at(shoe);pickups.step(1/60);
  expect(stats).toEqual([[STAT.horseshoesCollected,1],[STAT.luck,20]]);expect(sim.money).toBe(100100);// the lone shoe is the whole set
  sim.player.position=at(bribe);pickups.step(1/60);
  expect(stats[2]).toEqual([STAT.policeBribes,1]);expect(wanted).toBe(1);
 }finally{pickups.dispose();sim.dispose();}
});
// CPickup::Update's weapon rules shared with a dead ped's dropped gun (PICKUP_ONCE_TIMEOUT kept by WeaponDrops).
test('a dropped gun waits for the collect press and only exchangeable slots take its ammo',()=>{
 const sim=new Simulation(),scene=new Scene(),granted:[number,number][]=[],notices:string[]=[];let held={weapon:24,ammo:7},wants=true;
 const pickups=new WorldPickups(sim,scene,'gate-test:',{
  weaponForModel:()=>undefined,giveWeapon:()=>true,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  heldInSlot:w=>({...held,slot:w===26?3:2}),grantAmmo:(w,a)=>{granted.push([w,a]);},targeting:()=>false,wantsNewWeapon:()=>wants,
 });
 try{
  const notice=(t:string)=>notices.push(t);
  // A loaded Desert Eagle in slot 2: the pistol lies there, PU_CF1 once, until the press.
  const pistol={ammo:9};
  expect(pickups.gateWeapon(22,pistol,notice)).toBe('wait');expect(pickups.gateWeapon(22,pistol,notice)).toBe('wait');
  expect(notices).toEqual(['Press TAB to collect the weapon.']);expect(pickups.playerOnWeaponPickup).toBe(6);expect(pistol).toEqual({ammo:9,helpShown:true});
  pickups.collectJustDown();expect(pickups.gateWeapon(22,pistol,notice)).toBe('take');expect(pistol.ammo).toBe(9);
  // Unarmed in the slot: taken at once, the street amount for a drop holding nothing.
  held={weapon:0,ammo:0};const empty={ammo:0};expect(pickups.gateWeapon(22,empty,notice)).toBe('take');expect(empty.ammo).toBe(AMMO(22));
  // The press ran out (six frames). A shotgun slot (exchangeable): the sawn-off's rounds go into the held shotgun
  // at once and the drop lies emptied.
  for(let i=0;i<7;i++)pickups.step(1/60);
  held={weapon:25,ammo:0};const sawnoff={ammo:10};
  expect(pickups.gateWeapon(26,sawnoff,notice)).toBe('wait');expect(granted).toEqual([[26,10]]);expect(sawnoff).toMatchObject({ammo:0,empty:true});
  expect(pickups.gateWeapon(26,sawnoff,notice)).toBe('wait');expect(granted).toHaveLength(1);
  // An empty pistol cannot extract ammunition from a refused Desert Eagle.
  held={weapon:22,ammo:0};wants=false;const other={ammo:5};
  expect(pickups.gateWeapon(24,other,notice)).toBe('wait');expect(granted).toHaveLength(1);expect(other).toEqual({ammo:5});
 }finally{pickups.dispose();sim.dispose();}
});

for(const category of ['horseshoe','oyster'] as const)
 test(category+' shares one saved location and reports the live handle only once',()=>{
  const sim=new Simulation(),saved=new Set<string>(),reports:string[]=[];
  const make=()=>new WorldPickups(sim,new Scene(),'collectibles:',{
   weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
   onCollect:item=>reports.push(item.id),
  },saved);
  const first=make(),loaded=make();
  const site=gun({id:'first',category,type:3}),other=gun({id:'second',category,type:3,position:[40,20,5]});
  const live={...site,section:'script',id:'script:12'};
  try{
   first.setPickups([site,other]);first.generate(live,Infinity);
   expect(first.snapshot()).toMatchObject({active:2,scripted:[{id:live.id,drawn:false}]});
   sim.player.position=at(site);first.step(1/60);first.step(1/60);
   expect(sim.money).toBe(100);
   expect(reports).toEqual([live.id]);expect([...saved]).toEqual(['first']);
   first.removeGenerated(live.id);
   loaded.setPickups([site,other]);
   expect(loaded.generate({...live,id:'script:74'},Infinity)).toBe(false);
   loaded.generate({...other,section:'script',id:'script:12'},Infinity);
   loaded.step(1/60);
   expect(sim.money).toBe(100);
   sim.player.position=at(other);loaded.step(1/60);loaded.step(1/60);
   expect(loaded.counts()[category]).toBe(2);expect(loaded.totals[category]).toBe(2);
   expect(sim.money).toBe(100200);expect([...saved]).toEqual(['first','second']);
   expect(reports).toEqual([live.id,'script:12']);
  }finally{first.dispose();loaded.dispose();sim.dispose();}
 });

test('a scripted street location and its initial placement share one cooldown',()=>{
 const sim=new Simulation(),reports:string[]=[];let armour=0;
 const pickups=new WorldPickups(sim,new Scene(),'cooldown:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>armour,setArmour(value){armour=value;},
  onCollect:item=>reports.push(item.id),
 });
 try{
  const site=gun({id:'street',modelId:1242,category:'armour',type:15});
  pickups.setPickups([site]);pickups.generate({...site,id:'script:8',section:'script'},Infinity);
  sim.player.position=at(site);pickups.step(1/60);expect(armour).toBe(100);
  armour=0;sim.player.position={x:50,y:5,z:-20};pickups.step(2);
  sim.player.position=at(site);pickups.step(1/60);
  expect(armour).toBe(0);expect(reports).toEqual(['script:8']);
  sim.player.position={x:50,y:5,z:-20};pickups.step(37);
  sim.player.position=at(site);pickups.step(1/60);
  expect(armour).toBe(0);expect(reports).toEqual(['script:8']);
  sim.player.position={x:50,y:5,z:-20};pickups.step(322);
  sim.player.position=at(site);pickups.step(1/60);
  expect(armour).toBe(100);expect(reports).toEqual(['script:8','script:8']);
  expect(pickups.collected.size).toBe(0);
 }finally{pickups.dispose();sim.dispose();}
});

test.each([2,4,22])('type %i cannot pay out ammo or repeat the exchange help after a checkpoint',type=>{
 const model={id:350,model:'sawnoff',dictionary:'sawnoff',section:'weap'};
 const source=setup({weapon:25,ammo:3}),target=setup({weapon:25,ammo:13});
 const before=new ScmPickups(),after=new ScmPickups();
 try{
  source.pickups.bindScripts(before,()=>model);
  target.pickups.bindScripts(after,()=>model);
  const h=before.createPickup(model.id,type,{x:10,y:20,z:5},10);
  source.sim.player.position=at(gun({}));source.pickups.step(1);
  expect(source.granted).toEqual([[26,10]]);
  expect(source.notices).toHaveLength(1);
  const saved=JSON.parse(JSON.stringify(before.checkpoint()));
  expect(saved.rows[0]).toMatchObject({handle:h,ammo:0,empty:true,helpShown:true});
  if(type===4)expect(saved.rows[0].secondsLeft).toBe(19);
  after.restoreCheckpoint(saved);
  target.sim.player.position=at(gun({}));target.pickups.step(1);
  expect(target.granted).toEqual([]);
  expect(target.notices).toEqual([]);
  expect(target.given).toEqual([]);
  target.pickups.collectJustDown();target.pickups.step(1/30);
  expect(target.given).toEqual([[26,0]]);
  expect(target.granted).toEqual([]);
 }finally{
  for(const {pickups,sim} of [source,target]){pickups.dispose();sim.dispose();}
 }
});

test('recreating a removed street gun restores its new ammo and exchange prompt exactly once',()=>{
 const model={id:350,model:'sawnoff',dictionary:'sawnoff',section:'weap'};
 const site=gun({modelId:model.id,model:model.model,dictionary:model.dictionary,ammo:10});
 const scripts=new ScmPickups(),{sim,pickups,granted,given,notices}=setup({weapon:25,ammo:3});
 const create=(ammo:number)=>scripts.createPickup(model.id,site.type,{x:10,y:20,z:5},ammo);
 try{
  pickups.setPickups([site]);pickups.bindScripts(scripts,()=>model);
  sim.player.position=at(site);
  // The authored pickup was already emptied when the first live reference arrived.
  pickups.step(1/60);
  const first=create(10);
  pickups.step(1/60);
  expect(granted).toEqual([[26,10]]);
  expect(notices).toHaveLength(1);
  scripts.remove(first);
  const second=create(17);
  expect(second).toBe(first+0x10000);
  pickups.step(1/60);pickups.step(1/60);
  expect(granted).toEqual([[26,10],[26,17]]);
  expect(notices).toHaveLength(2);
  expect(given).toEqual([]);
  expect(pickups.snapshot().active).toBe(1);
 }finally{pickups.dispose();sim.dispose();}
});

test.each([2,15])('the map and live script give one weapon per street cooldown (type %i)',type=>{
 const site=gun({id:'346:2538,-1630,14',position:[2538,-1630,14],type,ammo:35});
 const {sim,pickups,given}=setup({weapon:0,ammo:0});
 try{
  pickups.setPickups([site]);
  pickups.generate({...site,id:'script:231',section:'script'},Infinity);
  sim.player.position=at(site);
  for(let i=0;i<12;i++)pickups.step(1/30);
  expect(given).toEqual([[22,35]]);
  sim.player.position={x:2515,y:14,z:1630};pickups.step(type===2?31:361);
  sim.player.position=at(site);pickups.step(1/30);
  expect(given).toEqual([[22,35],[22,35]]);
  pickups.removeGenerated('script:231');
  sim.player.position={x:2515,y:14,z:1630};pickups.step(type===2?31:361);
  sim.player.position=at(site);pickups.step(1/30);
  expect(given).toHaveLength(2);
 }finally{pickups.dispose();sim.dispose();}
});


test.each([
 {type:2,category:'weapon',seconds:30},
 {type:2,category:'bribe',seconds:30},
 {type:15,category:'bribe',seconds:300},
 {type:15,category:'weapon',seconds:360},
] as const)('street $category (type $type) waits strictly past $seconds seconds and ten horizontal units',({type,category,seconds})=>{
 const sim=new Simulation();let wanted=2;
 const reports:string[]=[];
 const pickups=new WorldPickups(sim,new Scene(),'street:',{
  weaponForModel:()=>22,giveWeapon:()=>true,wantedLevel:()=>wanted,setWantedLevel(level){wanted=level;},
  armour:()=>0,setArmour(){},onCollect:item=>reports.push(item.id),
 });
 const site=gun({id:'street',type,category,...(category==='bribe'?{modelId:1247,model:'bribe'}:{})});
 try{
  pickups.setPickups([site]);
  sim.player.position=at(site);pickups.step(0);
  expect(reports).toEqual(['street']);
  sim.player.position={x:21,y:5,z:-20};
  pickups.step(seconds-1);expect(pickups.snapshot().active).toBe(0);
  pickups.step(1);expect(pickups.snapshot().active).toBe(0);
  // Another floor at the same coordinates, then exactly ten units away.
  sim.player.position={x:10,y:25,z:-20};pickups.step(1/30);
  expect(pickups.snapshot().active).toBe(0);
  sim.player.position={x:16,y:5,z:-28};pickups.step(1/30);
  expect(pickups.snapshot().active).toBe(0);
  sim.player.position={x:16,y:5,z:-28.01};pickups.step(1/30);
  expect(pickups.snapshot().active).toBe(1);
  sim.player.position=at(site);pickups.step(1/30);
  expect(reports).toEqual(['street','street']);
  expect(wanted).toBe(category==='bribe'?0:2);
 }finally{pickups.dispose();sim.dispose();}
});

test('a six-hour save advances a slow weapon timer but still requires leaving the area',()=>{
 const {sim,pickups,given}=setup({weapon:0,ammo:0});
 const site=gun({type:15,ammo:35});
 try{
  pickups.setPickups([site]);
  sim.player.position=at(site);pickups.step(1/30);
  pickups.passTime(6*60);pickups.step(1/30);
  expect(given).toEqual([[22,35]]);
  sim.player.position={x:21,y:5,z:-20};pickups.step(1/30);
  sim.player.position=at(site);pickups.step(1/30);
  expect(given).toEqual([[22,35],[22,35]]);
 }finally{pickups.dispose();sim.dispose();}
});

test('a late script handle inherits the street bribe timer without removing a second star',()=>{
 const sim=new Simulation(),reports:string[]=[];let wanted=2;
 const pickups=new WorldPickups(sim,new Scene(),'bribe:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>wanted,setWantedLevel(level){wanted=level;},
  armour:()=>0,setArmour(){},onCollect:item=>reports.push(item.id),
 });
 const site=gun({id:'bribe',type:15,category:'bribe',modelId:1247,model:'bribe'});
 try{
  pickups.setPickups([site]);sim.player.position=at(site);pickups.step(0);
  expect(wanted).toBe(1);
  pickups.generate({...site,id:'script:8',section:'script'},Infinity);
  pickups.step(1);
  expect(wanted).toBe(1);
  expect(pickups.snapshot()).toMatchObject({pickups:1,active:0});
  sim.player.position={x:33,y:5,z:-20};pickups.step(299);
  expect(pickups.snapshot().active).toBe(0);
  pickups.step(1/30);sim.player.position=at(site);pickups.step(1/30);
  expect(wanted).toBe(0);
  expect(reports).toEqual(['bribe','script:8']);
 }finally{pickups.dispose();sim.dispose();}
});

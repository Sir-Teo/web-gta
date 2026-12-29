import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {ScmGameState,STAT_CALORIES} from '../src/engine/ScmGameState';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPickups,PICKUP_SLOTS} from '../src/simulation/WorldPickups';
import type {ScmPickup} from '../src/assets/scmPickups';

beforeAll(async()=>{await RAPIER.init();});
const money=(slot:number,position:[number,number,number]):ScmPickup=>({id:`money:${slot}`,command:'CREATE_PICKUP',section:'INITIAL',offset:slot,modelId:1212,
 model:'money',dictionary:'money',type:3,category:'money',ammo:10,position});
const at=(pickup:ScmPickup)=>({x:pickup.position[0],y:pickup.position[2],z:-pickup.position[1]});
const pickupSlots=(pickups:WorldPickups)=>new Map((pickups as unknown as {states:{pickup:ScmPickup;slot:number}[]}).states.map(s=>[s.pickup.id,s.slot]));

test('CPickups::Update streams a thirty-second of the slots and collects a sixth of them each game frame, visible ones only',()=>{
 const sim=new Simulation(),pickups=new WorldPickups(sim,new Scene(),'slices-test:',{weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{}});
 try{
  // Slot 0 by the player, slot 300 far from the camera.
  const near=money(0,[5,5,0]),far=money(300,[500,0,0]);
  pickups.setPickups([near,...Array.from({length:299},(_,i)=>money(i+1,[2000+i,2000,0])),far]);
  sim.player.position=at(near);sim.player.health=100;sim.money=0;
  pickups.render({x:5,y:1,z:-5},0);
  // Frame 1 streams slots 19-37 and collects slots 103-205: slot 0 is neither seen nor reached.
  pickups.step(1/60,undefined,1);expect(sim.money).toBe(0);
  // Frames up to 31 never stream slot 0 again, so nothing is visible to collect there.
  for(let f=2;f<32;f++)pickups.step(1/60,undefined,f);expect(sim.money).toBe(0);
  // Frame 32 streams it (32 % 32 = 0) but collects the frame-2 sixth; frame 36 collects slot 0.
  pickups.step(1/60,undefined,32);expect(sim.money).toBe(0);
  for(let f=33;f<36;f++)pickups.step(1/60,undefined,f);expect(sim.money).toBe(0);
  pickups.step(1/60,undefined,36);expect(sim.money).toBe(10);
  // A pickup beyond 100 units of the camera is never collected, even with the player on it.
  sim.player.position=at(far);for(let f=37;f<37+64;f++)pickups.step(1/60,undefined,f);expect(sim.money).toBe(10);
  expect(PICKUP_SLOTS).toBe(620);
 }finally{pickups.dispose();sim.dispose();}
});

test('CPickups::GenerateNewOne takes the first free slot, a removed pickup\'s slot again, however many there are',()=>{
 const sim=new Simulation(),pickups=new WorldPickups(sim,new Scene(),'slices-generate:',{weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{}});
 const slots=()=>pickupSlots(pickups);
 const made=(n:number)=>({...money(0,[0,0,0]),id:`made:${n}`,command:'GENERATED'});
 try{
  pickups.setPickups([money(0,[0,0,0]),money(1,[1,0,0]),money(2,[2,0,0])]);
  for(let i=0;i<600;i++)pickups.generate(made(i));
  expect(slots().get('made:0')).toBe(3);expect(slots().get('made:599')).toBe(602);
  pickups.removeGenerated('made:10');pickups.removeGenerated('made:4');
  pickups.generate(made(600));pickups.generate(made(601));pickups.generate(made(602));
  expect([slots().get('made:600'),slots().get('made:601'),slots().get('made:602')]).toEqual([7,13,603]);
  // A new script's list starts the slots again.
  pickups.setPickups([money(0,[0,0,0])]);pickups.generate(made(700));expect(slots().get('made:700')).toBe(1);
 }finally{pickups.dispose();sim.dispose();}
});

const jetpack=(id:string):ScmPickup=>({id,command:'GENERATED',section:'jetpack',offset:0,modelId:370,
 model:'jetpack',dictionary:'jetpack',type:5,category:'jetpack',ammo:0,position:[10,0,1]});
const supplies=(id:string):ScmPickup=>({id,command:'GENERATED',section:'gangwar',offset:0,modelId:1240,
 model:'health',dictionary:'icons5',type:5,category:'health',ammo:0,position:[15,0,.75]});

// Android DropJetPack (0x681a08) passes the reverse-search flag. The two
// gang war callers (0x3f05c8, 0x3f1978) leave it clear for the same type.
test('type 5 pickups reuse high slots for dropped jetpacks and low slots for gang war supplies',()=>{
 const sim=new Simulation(),pickups=new WorldPickups(sim,new Scene(),'slices-order:',{weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{}});
 try{
  pickups.generate(jetpack('pack1'));
  pickups.generate(supplies('health1'));
  pickups.generate(jetpack('pack2'));
  pickups.generate(supplies('health2'));
  expect(Object.fromEntries(pickupSlots(pickups))).toEqual({pack1:619,pack2:618,health1:0,health2:1});
  pickups.removeGenerated('pack1');pickups.removeGenerated('health1');
  pickups.generate(supplies('health3'));pickups.generate(jetpack('pack3'));
  expect(Object.fromEntries(pickupSlots(pickups))).toEqual({pack3:619,pack2:618,health3:0,health2:1});
 }finally{pickups.dispose();sim.dispose();}
});

test('generated jetpack and gang war pickups expire strictly after 120000 ms',()=>{
 const sim=new Simulation(),pickups=new WorldPickups(sim,new Scene(),'slices-deadline:',{weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{}});
 try{
  sim.player.position={x:0,y:0,z:0};
  pickups.render(sim.player.position,0);
  pickups.generate(jetpack('pack'));
  pickups.generate(supplies('health'));
  pickups.step(120);
  expect(pickups.snapshot().active).toBe(2);
  pickups.step(.001);
  expect(pickups.snapshot().pickups).toBe(0);
 }finally{pickups.dispose();sim.dispose();}
});

test.each(['removed','replaced','streamed out'] as const)('a pickup %s during model loading leaves no orphaned view',async(reason)=>{
 const sim=new Simulation(),scene=new Scene(),pickups=new WorldPickups(sim,scene,'slices-load:',{weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel:()=>{},armour:()=>0,setArmour:()=>{}});
 const asset={model:{frames:[],geometries:[],atomics:[],warnings:[]},textures:[]};
 let finishLoad!:(value:typeof asset)=>void;
 const loading=new Promise<typeof asset>(resolve=>{finishLoad=resolve;});
 const load=vi.spyOn(pickups as unknown as {load:()=>Promise<typeof asset>},'load').mockReturnValue(loading);
 const pickup=money(0,[0,0,0]),near={x:0,y:1,z:0},far={x:200,y:1,z:0};
 try{
  pickups.generate(pickup);
  pickups.render(near,0);
  expect(load).toHaveBeenCalledOnce();
  if(reason==='removed')pickups.removeGenerated(pickup.id);
  if(reason==='replaced')pickups.setPickups([]);
  if(reason==='streamed out')pickups.render(far,1);
  finishLoad(asset);
  await loading;
  expect(scene.children).toHaveLength(0);
  if(reason==='streamed out'){
   pickups.render(near,2);
   await loading;
   expect(scene.children).toHaveLength(1);
   const dispose=vi.spyOn(scene.children[0].userData,'dispose');
   pickups.setPickups([]);
   expect(dispose).toHaveBeenCalledOnce();
   expect(scene.children).toHaveLength(0);
  }
 }finally{pickups.dispose();sim.dispose();}
});

test('a heart and a meal share whole health points without spending hunger or healing to the next cap',()=>{
 const sim=new Simulation(),game=new ScmGameState(),{stats,playerInfo}=game,hunger={hoursDidntEat:24};
 const messages:number[]=[],taken:string[]=[];
 stats.player={body:sim.player,hunger,info:playerInfo};
 stats.onUpdateMessage=(_increase,stat)=>messages.push(stat);
 playerInfo.updateMaxHealth(stats.get(24));
 const pickups=new WorldPickups(sim,new Scene(),'hearts:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  maxHealth:()=>playerInfo.maxHealth,onHealthRestored:amount=>stats.creditHealthRestored(amount),onCollect:item=>taken.push(item.id),
 });
 try{
  sim.player.position=at(supplies('heart'));
  sim.player.health=50;
  stats.foodHealthCredit=940;
  stats.increment(STAT_CALORIES,10);
  expect([sim.player.health,hunger.hoursDidntEat,stats.foodHealthCredit]).toEqual([60,19,950]);
  pickups.generate(supplies('first'));
  sim.player.health=74.75;
  pickups.step(1/60);
  expect([sim.player.health,stats.foodHealthCredit,stats.get(24)]).toEqual([125,1000,569]);
  expect(messages).toEqual([]);
  pickups.generate(supplies('second'));
  sim.player.health=124;
  pickups.step(1/60);
  pickups.step(1/60);
  expect(taken).toEqual(['first','second']);
  expect([hunger.hoursDidntEat,stats.foodHealthCredit,stats.get(24)]).toEqual([19,0,589]);
  expect(messages).toEqual([24]);
  playerInfo.updateMaxHealth(stats.get(24));
  expect([sim.player.health,playerInfo.maxHealth]).toEqual([125,129]);
 }finally{pickups.dispose();sim.dispose();}
});

test.each(['health','armour'] as const)('%s stays available until CJ reaches the inclusive float32 boundary',category=>{
 const sim=new Simulation(),taken:string[]=[],credits:number[]=[];
 const pickups=new WorldPickups(sim,new Scene(),'supply-limit:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},
  armour:()=>sim.player.armour,setArmour:value=>{sim.player.armour=value;},maxHealth:()=>125,
  onHealthRestored:amount=>credits.push(amount),onCollect:item=>taken.push(item.id),
 });
 try{
  const pickup=supplies(category),max=category==='health'?125:100;
  if(category==='armour')Object.assign(pickup,{category,modelId:1242,model:'bodyarmour'});
  sim.player.position=at(pickup);pickups.generate(pickup);
  sim.player[category]=Math.fround(max-.19999);pickups.step(1/60);
  expect(taken).toEqual([]);
  const boundary=Math.fround(max-.2);
  sim.player[category]=boundary;pickups.step(1/60);
  expect(taken).toEqual([category]);
  expect(sim.player[category]).toBe(max);
  expect(credits).toEqual(category==='health'?[max-boundary]:[]);
 }finally{pickups.dispose();sim.dispose();}
});

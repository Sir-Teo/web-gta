import {describe,expect,it} from 'vitest';
import {MAX_FIRE_GENERATIONS,MAX_NUM_FIRES,NativeFireManager,explosionFireCount,type FireWorld} from '../src/combat/nativeFire';

const clock=(nowMs:number,r=.5)=>({nowMs,random:()=>r});
const world=(nowMs:number,extra:Partial<FireWorld>={}):FireWorld=>({nowMs,timeStep:1,random:()=>.99,targetPosition:()=>undefined,cameraPosition:{x:0,y:0,z:0},...extra});

describe('CFireManager::StartFire',()=>{
 it('burns a world fire for 1 to 1.3 times its time and compares generations to the full manager limit',()=>{
  const m=new NativeFireManager();
  const f=m.startFire({x:1,y:2,z:3},7000,100,clock(1000,.5))!;
  expect(f.timeToBurn).toBe(9050);expect(f.generations).toBe(100);expect(MAX_FIRE_GENERATIONS).toBe(999999);
  expect(f.fxName).toBe('fire');
  expect(m.startFire({x:0,y:0,z:0},7000,1,{...clock(0),underwater:true})).toBeUndefined();
 });
 it('gives the player 2333 ms, vehicles 3 to 4 s and peds their lifetime plus up to a second',()=>{
  const m=new NativeFireManager();
  expect(m.startFireOn({kind:'player',key:'p'},{x:0,y:0,z:0},7000,100,clock(0))!.timeToBurn).toBe(2333);
  expect(m.startFireOn({kind:'vehicle',key:'car'},{x:0,y:0,z:0},7000,100,clock(0,.5))!.timeToBurn).toBe(3500);
  expect(m.startFireOn({kind:'vehicle',key:'last'},{x:0,y:0,z:0},7000,100,clock(0,65535/65536))!.timeToBurn).toBe(3999);
  // The random fraction is quantized to 16 bits before the duration is scaled.
  expect(m.startFireOn({kind:'ped',key:9},{x:0,y:0,z:0},7000,2,clock(0,.001))!.timeToBurn).toBe(7000);
  expect(m.startFireOn({kind:'ped',key:7},{x:0,y:0,z:0},7000,2,clock(0,0))!.timeToBurn).toBe(7000);
  // A target already burning, or fireproof, is not lit again.
  expect(m.startFireOn({kind:'ped',key:7},{x:0,y:0,z:0},7000,2,clock(0))).toBeUndefined();
  expect(m.startFireOn({kind:'ped',key:8},{x:0,y:0,z:0},7000,2,clock(0),undefined,{fireproof:true})).toBeUndefined();
 });
 it('holds at most 60 fires',()=>{
  const m=new NativeFireManager();for(let i=0;i<MAX_NUM_FIRES;i++)expect(m.startFire({x:i*10,y:0,z:0},7000,1,clock(0))).toBeDefined();
  expect(m.startFire({x:0,y:0,z:0},7000,1,clock(0))).toBeUndefined();
 });
});

describe('CFire::ProcessFire',()=>{
 it('holds each light until the next game frame, skipping a strength step and retiring expired fires',()=>{
  const m=new NativeFireManager(),pos={x:1,y:2,z:0};
  let draws=0;m.random=()=>draws++?15/16:0;
  const fire=m.startFire(pos,100,0,clock(0,0))!;fire.strength=2;
  m.update(world(99));
  expect(m.pointLights).toEqual([{position:[1,2,0],radius:8,castExtraShadows:false,color:[.125,.125,0]}]);
  expect(draws).toBe(1);
  m.update(world(100));
  expect(fire.active).toBe(true);expect(m.pointLights).toHaveLength(0);expect(draws).toBe(1);
  m.update(world(133));
  expect(m.pointLights[0].color).toEqual([79/512,79/512,0]);
  // Fractional growth leaves one last level below one after the second step.
  m.update(world(7100));expect(fire.active).toBe(true);expect(m.pointLights).toHaveLength(0);
  m.update(world(14100));
  expect(fire.active).toBe(false);expect(m.pointLights).toHaveLength(0);
 });
 it('script fires ignore burn deadlines and removal distance and lose both light requests on reset',()=>{
  const m=new NativeFireManager();m.random=()=>0;
  for(let x=0;x<3;x++){
   const fire=m.startFire({x,y:0,z:0},0,0,clock(0))!;
   fire.script=true;fire.strength=2;fire.removalDistance=0;
  }
  m.update(world(10));
  expect(m.pointLights).toHaveLength(3);expect(m.lightPools).toHaveLength(1);
  m.clear();expect(m.pointLights).toHaveLength(0);expect(m.lightPools).toHaveLength(0);
 });
 it.each([['vehicle',3500,10500],['ped',7500,14500],['player',2333,9333]] as const)('grows a %s flame within its level and loses one level at each deadline', (kind,first,end)=>{
  // Pool lifetime only. The player's task can put it out sooner.
  const m=new NativeFireManager(),pos={x:0,y:0,z:0};
  const target=kind==='player'?{kind,key:'player' as const}:{kind,key:1};
  const fire=m.startFireOn(target,pos,7000,0,clock(0))!;
  for(let i=1;i<=Math.round(end*30/1000);i++){
   const now=Math.trunc(i*1000/30);
   m.update(world(now,{timeStep:50/30,targetPosition:()=>pos}));
   if(now<first){
    expect(fire.fxSerial).toBe(1);expect(fire.fxName).toBe('fire');
    expect(fire.strength).toBeGreaterThan(1);
    expect(fire.fxTime).toBeCloseTo(Math.min(fire.strength-1,(first-now)/3500),6);
   }else if(now<end){
    expect(fire).toMatchObject({active:true,fxSerial:2,fxName:'fire',timeToBurn:end});
    expect(fire.strength).toBeLessThan(1);
    if(now===first)expect(fire.strength).toBeCloseTo(i/300,5);
   }
  }
  expect(fire.active).toBe(false);
 });
 it('extinguishes at exactly one, and keeps a second level for another seven seconds above it',()=>{
  const m=new NativeFireManager(),pos={x:0,y:0,z:0},f=m.startFire(pos,1000,0,clock(0,0))!;
  const g=m.startFire(pos,1000,0,clock(0,0))!;g.strength=2;g.fxSerial=5;
  m.update(world(1000,{timeStep:0}));
  expect(f.active).toBe(false);
  expect(g).toMatchObject({active:true,strength:1,timeToBurn:8000,fxSerial:6});
 });
 it('does not grow through a level or reset a watered script fire on sync',()=>{
  const m=new NativeFireManager(),position={x:0,y:0,z:0},row={key:4,position,strength:1,generations:0};
  m.syncScriptFires([row]);
  const f=m.active[0],serial=f.fxSerial;
  for(let i=1;i<=600;i++)m.update(world(i*20));
  expect(f.strength).toBeGreaterThan(1.996);expect(f.strength).toBeLessThan(2);
  expect(f.fxSerial).toBe(serial);expect(f.fxName).toBe('fire');
  expect(f.fxTime).toBeCloseTo(f.strength-1,6);
  m.extinguishPointWithWater(position,1,1,1.5);
  const weakened=f.strength;
  m.syncScriptFires([row]);m.update(world(12020));
  expect(f.strength).toBeCloseTo(weakened+.002,6);expect(f.fxSerial).toBe(serial+1);
  expect(f.fxTime).toBeCloseTo(f.strength,6);
 });
 it('loses one level per frame at the 60-unit boundary, unless it returns within range',()=>{
  const m=new NativeFireManager(),f=m.startFire({x:60,y:0,z:0},7000,0,clock(0,0))!;
  m.update(world(10));expect(f.active).toBe(true);expect(f.strength).toBeCloseTo(.002,6);
  m.update(world(20,{cameraPosition:{x:1,y:0,z:0}}));expect(f.strength).toBeCloseTo(.004,6);
  m.update(world(30));expect(f.active).toBe(false);
 });
 it('does not inherit a roadblock fire’s extended distance when its slot is reused',()=>{
  const m=new NativeFireManager(),position={x:80,y:0,z:0},target={kind:'object' as const,key:1};
  const roadblock=m.startFireOn(target,position,60000,2,clock(0,0))!;
  roadblock.removalDistance=92;
  m.update(world(10,{targetPosition:()=>position}));expect(roadblock.active).toBe(true);
  roadblock.extinguish();
  const regular=m.startFire(position,7000,0,clock(10,0))!;
  expect(regular).toBe(roadblock);
  m.update(world(20));expect(regular.strength).toBeLessThan(1);
  m.update(world(30));expect(regular.active).toBe(false);
 });
 it('applies iOS object fire damage within three units on the one-in-four draw',()=>{
  const manager=new NativeFireManager(),at={x:1,y:2,z:3};
  const damage:[typeof at,number,number][]=[];
  manager.startFire(at,7000,0,clock(0));
  const damageObjects:FireWorld['damageObjects']=(position,radius,amount)=>damage.push([position,radius,amount]);
  manager.update(world(10,{random:()=>1/32768,damageObjects}));
  expect(damage).toEqual([]);
  manager.update(world(20,{random:()=>4/32768,timeStep:50/30,damageObjects}));
  expect(damage).toEqual([[at,3,40]]);
 });
 it('sets the player alight within the square root of 1.2 units',()=>{
  const m=new NativeFireManager();m.startFire({x:0,y:0,z:0},7000,0,clock(0,0));
  const far=m.update(world(10,{ignitablePlayer:()=>({key:'cj',position:{x:1.2,y:0,z:0}})}));expect(far).toEqual([]);
  const near=m.update(world(20,{ignitablePlayer:()=>({key:'cj',position:{x:1,y:0,z:0}}),targetPosition:t=>t.kind==='player'?{x:1,y:0,z:0}:undefined}));
  expect(near).toEqual([{target:{kind:'player',key:'cj'},creator:undefined}]);expect(m.fireOn('cj')!.timeToBurn).toBe(20+2333);
 });
 it('spreads to vehicles within 2 units one frame in 32',()=>{
  const m=new NativeFireManager();m.startFire({x:0,y:0,z:0},7000,0,clock(0,0));
  const car={kind:'vehicle' as const,key:'car'},w={vehiclesNear:()=>[car],targetPosition:()=>({x:1,y:0,z:0})};
  expect(m.update(world(10,{...w,random:()=>.5}))).toEqual([]);
  expect(m.update(world(20,{...w,random:()=>0}))).toEqual([{target:car,creator:undefined}]);
  expect(m.fireOn(car.key)?.generations).toBe(0);
 });
 it('skips FIRETRUK but permits FIRELA during spread and keeps direct ignition separate',()=>{
  const m=new NativeFireManager(),pos={x:0,y:0,z:0};
  const vehicles=[407,544,400,401].map(key=>({kind:'vehicle' as const,key}));
  m.startFire(pos,7000,0,clock(0));
  const ignited=m.update(world(10,{random:()=>0,targetPosition:()=>pos,vehiclesNear:()=>vehicles,
   vehicleFireOptions:t=>({modelId:Number(t.key),fireproof:t.key===400,engineDamaged:t.key===401})}));
  expect(ignited.map(e=>e.target.key)).toEqual([544]);
  expect(m.startFireOn(vehicles[0],pos,7000,100,clock(10))?.generations).toBe(100);
 });
 it('an already burning BMX cannot relay its own fire to a remote player',()=>{
  const m=new NativeFireManager(),pos={x:0,y:0,z:0},bmx={kind:'vehicle' as const,key:481};
  m.startFireOn(bmx,pos,7000,0,clock(0));
  const lit=m.update(world(10,{random:()=>0,targetPosition:()=>pos,vehiclesNear:()=>[bmx],bmx:()=>true,
   playerInControl:()=>({key:'cj',position:{x:100,y:0,z:0}})}));
  expect(lit).toEqual([]);
 });
 // CFire::ProcessFire's spread: a BMX by the fire does not catch; the player does, wherever he is.
 it('a fire by a BMX sets the player alight instead of the bike',()=>{
  const m=new NativeFireManager();m.startFire({x:0,y:0,z:0},7000,0,clock(0,0));
  const bmx={kind:'vehicle' as const,key:'bmx'},cj={key:'cj',position:{x:30,y:0,z:0}};
  const lit=m.update(world(10,{vehiclesNear:()=>[bmx],bmx:t=>t===bmx,playerInControl:()=>cj,targetPosition:t=>t.kind==='player'?cj.position:{x:1,y:0,z:0},random:()=>0}));
  expect(lit).toEqual([{target:{kind:'player',key:'cj'},creator:undefined}]);
  expect(m.fireOn('bmx')).toBeUndefined();expect(m.fireOn('cj')!.position).toEqual(cj.position);
 });
 it('follows a burning target, damages burning vehicles 1.2 per frame and goes out with the target',()=>{
  const m=new NativeFireManager(),hurt:number[]=[];
  const f=m.startFireOn({kind:'vehicle',key:'car'},{x:0,y:0,z:0},7000,100,clock(0))!;
  m.update(world(10,{targetPosition:()=>({x:5,y:0,z:0}),damageVehicle:(_,a)=>hurt.push(a),cameraPosition:{x:5,y:0,z:0}}));
  expect(f.position.x).toBe(5);expect(hurt).toEqual([1.2]);
  m.update(world(20));expect(f.active).toBe(false);
 });
 it('an attached flame can merge towards the ground for a frame before following the player again',()=>{
  const m=new NativeFireManager(),position={x:0,y:0,z:1.025};
  const ground=m.startFire({x:.1,y:0,z:0},20000,0,clock(0))!;
  m.extinguishPointWithWater(ground.position,1,1,.5);
  const flame=m.startFireOn({kind:'player',key:'player'},position,7000,100,clock(0))!;
  const targetPosition=()=>position;
  m.update(world(33,{random:()=>0,targetPosition}));
  expect(ground.active).toBe(false);
  expect(flame.position.z).toBeCloseTo(.7175,6);
  m.update(world(66,{targetPosition}));
  expect(flame.position.z).toBeCloseTo(1.025,6);
 });
 it('merges a weak neighbour within 3.5 units into a stronger fire',()=>{
  const m=new NativeFireManager();
  const a=m.startFire({x:0,y:0,z:0},7000,2,clock(0,0))!,b=m.startFire({x:2,y:0,z:0},7000,5,clock(0,0))!;
  // Slot 0 has already grown above 1 when slot 1 tries to absorb it.
  m.update(world(5,{random:()=>0}));expect(a.active).toBe(true);
  m.extinguishPointWithWater(a.position,1,1,.5);
  m.update(world(10,{random:()=>0}));
  expect(a.active).toBe(false);expect(b.strength).toBeCloseTo(2.004,6);expect(b.fxName).toBe('fire_large');expect(b.timeToBurn).toBe(7010);
  expect(b.position.x).toBeCloseTo(1.4,9);expect(b.generations).toBe(2);
 });
});

describe('CFireManager extinguishing and counts',()=>{
 it('water only reaches fires strictly inside its sphere',()=>{
  const m=new NativeFireManager(),at={x:0,y:0,z:0},f=m.startFire(at,7000,0,clock(0))!;
  const radius=Math.fround(.55);
  expect(m.extinguishPointWithWater({...at,z:radius},radius,2,.25)).toBe(false);
  expect(f.strength).toBe(1);
  expect(m.extinguishPointWithWater({...at,z:.525},radius,2,.25)).toBe(true);
  expect(f.strength).toBeCloseTo(.5);
 });
 it('removes 2 strength per second of water and puts a fire out below zero',()=>{
  const m=new NativeFireManager(),f=m.startFire({x:0,y:0,z:0},7000,0,clock(0))!;
  expect(m.extinguishPointWithWater({x:.3,y:0,z:0},.5,2,.25)).toBe(true);expect(f.strength).toBeCloseTo(.5,9);expect(f.fxSerial).toBe(2);
  m.extinguishPointWithWater({x:0,y:0,z:0},.5,2,.3);expect(f.active).toBe(false);
  expect(m.extinguishPointWithWater({x:0,y:0,z:0},.5,2,.3)).toBe(false);
 });
 it('gives off two puffs of steam each time water hits a fire, rising at 0.8 and 1.4',()=>{
  const m=new NativeFireManager(),f=m.startFire({x:10,y:20,z:5},7000,0,clock(0))!,puffs:{x:number;y:number;z:number;rise:number}[]=[];
  m.random=()=>1;m.onSteam=(p,rise)=>puffs.push({...p,rise});
  m.extinguishPointWithWater(f.position,1,2,.02);
  expect(puffs.map(p=>p.rise)).toEqual([.8,1.4]);
  expect(puffs[0].x).toBeCloseTo(11.28,6);expect(puffs[0].y).toBeCloseTo(21.28,6);expect(puffs[0].z).toBeCloseTo(f.position.z+.64,6);
 });
 it('on iOS steams, and marks the fire being put out, only on every fourth game frame',()=>{
  const m=new NativeFireManager(),f=m.startFire({x:10,y:20,z:5},7000,0,clock(0))!;let puffs=0,frame=1;
  m.onSteam=()=>{puffs++;};m.frameCounter=()=>frame;
  for(;frame<4;frame++)m.extinguishPointWithWater(f.position,1,2,.02);
  expect(puffs).toBe(0);expect(f.beingExtinguished).toBe(false);expect(f.strength).toBeCloseTo(1-3*.04,9);
  m.extinguishPointWithWater(f.position,1,2,.02);expect(puffs).toBe(2);expect(f.beingExtinguished).toBe(true);
 });
 it('counts non-script fires within a 2D radius',()=>{
  const m=new NativeFireManager();m.startFire({x:0,y:0,z:10},7000,0,clock(0));m.startFire({x:3,y:0,z:0},7000,0,clock(0));
  expect(m.numFiresInRange({x:0,y:0,z:0},2)).toBe(1);
 });
 it('lights 0 to 3 fires around a blast',()=>{
  expect([0,1,2,3,4,5,6,7].map(n=>explosionFireCount('molotov',n))).toEqual([2,3,0,1,2,3,0,1]);
  expect(explosionFireCount('other',3)).toBe(0);expect(explosionFireCount('other',2)).toBe(3);
 });
});
describe('a burning vehicle\'s effect',()=>{
 // CFire::ProcessFire: an automobile's fire sits at DUMMY_LIGHT_FRONT_MAIN + 0.15 up, and the FX system is offset by
 // 2 × timeStep × the entity's move speed.
 it('sits at the front light and leads a moving vehicle by two steps of its move speed',()=>{
  const m=new NativeFireManager(),car={kind:'vehicle' as const,key:'car'};
  const fire=m.startFireOn(car,{x:0,y:0,z:0},7000,100,clock(0,0))!;
  m.update(world(10,{targetPosition:()=>({x:5,y:5,z:0}),vehicleFirePosition:()=>({x:7,y:5,z:.15}),targetMoveSpeed:()=>({x:.5,y:0,z:0}),timeStep:1.5}));
  expect(fire.position).toEqual({x:7,y:5,z:.15});
  expect(fire.fxPosition).toEqual({x:8.5,y:5,z:.15});
  expect(m.pointLights[0].position).toEqual([7,5,.15]);
  // Nothing moving: the effect sits on the fire.
  m.update(world(20,{targetPosition:()=>({x:5,y:5,z:0})}));
  expect(fire.position).toEqual({x:5,y:5,z:0});expect(fire.fxPosition).toBeUndefined();
 });
});

it('the fixed player burn duration leaves the next random draw for a vehicle',()=>{
 const pool=new NativeFireManager(),at={x:0,y:0,z:0};
 let draws=0;
 const clock={nowMs:0,random:()=>++draws*.25};
 pool.startFireOn({kind:'player',key:1},at,1000,1,clock);
 const car=pool.startFireOn({kind:'vehicle',key:2},at,1000,1,clock);
 expect([draws,car?.timeToBurn]).toEqual([1,3250]);
});

it('the player task cuts off the ordinary second burn level exactly five seconds after it starts',async()=>{
 const {WeaponSystem}=await import('../src/weapons/WeaponSystem');
 const fires=new NativeFireManager(),position={x:0,y:0,z:0};
 const host=Object.assign(Object.create(WeaponSystem.prototype),{fires,nowMs:0,fireFrameClock:0,
  fireClock(){return clock(this.nowMs);},toNative:(v:typeof position)=>v,
  sim:{playerBody:{isEnabled:()=>true},playerCollider:{isEnabled:()=>true},player:{position,health:1000,grounded:true},damagePlayer(){}},
  pedestrians:()=>undefined,fleet:()=>undefined});
 const fire=fires.startFireOn({kind:'player',key:'player'},position,7000,0,clock(0))!;
 for(let i=0;i<150;i++){host.nowMs=Math.trunc(i*1000/30);host.updateFires(1/30);}
 expect(fire).toMatchObject({active:true,timeToBurn:9333});
 host.nowMs=5000;host.updateFires(1/30);
 expect(fire.active).toBe(false);
});

describe('CCreepingFire',()=>{
 it('tests the floor and water, wraps negative coordinates and cools one cell every 1024 frames',()=>{
  const m=new NativeFireManager(),point={x:-1.8,y:34.9,z:12};
  const dry={...clock(10,0),groundBelow:()=>10,waterLevel:()=>9};
  const ignite=()=>m.tryCreepingFire(point,10,1,false,dry);
  expect(m.tryCreepingFire(point,10,1,false,clock(10))).toBeUndefined();
  expect(m.tryCreepingFire(point,10,1,false,{...dry,waterLevel:()=>11})).toBeUndefined();
  expect(ignite()).toBeUndefined();
  const cell=31+32*2;
  for(const frame of [cell-1,cell,cell+1024]){
   m.frameCounter=()=>frame;m.update(world(10));expect(ignite()).toBeUndefined();
  }
  m.frameCounter=()=>cell+2048;m.update(world(10));
  expect(ignite()).toMatchObject({position:{...point,z:10},timeToBurn:20010,firstGeneration:false,script:false});
  expect(m.tryCreepingFire({x:31,y:2,z:2},10,1,false,dry)).toBeUndefined();
  m.clear();expect(ignite()).toBeDefined();
 });
 it('spreads from a script fire on a floor, with one fewer generation and inherited ownership',()=>{
  const m=new NativeFireManager(),record={key:1,position:{x:10,y:20,z:30},strength:1,generations:1};
  m.syncScriptFires([record]);
  const rolls=[.5,0,.75,.5,.5,0],casts:unknown[]=[];
  m.update(world(50,{random:()=>rolls.shift()??.5,groundBelow:(p,d)=>{casts.push([p,d]);return 29;}}));
  expect(casts).toEqual([[{x:12.5,y:20,z:32},10]]);
  expect(m.active[1]).toMatchObject({script:true,firstGeneration:false,generations:0,position:{x:12.5,y:20,z:29}});
  m.syncScriptFires([]);
  expect(m.active).toHaveLength(1);
  expect(m.numFiresInRange(record.position,5)).toBe(0);
  m.releaseScriptFires([]);expect(m.numFiresInRange(record.position,5)).toBe(1);
  m.tryCreepingFire({x:3,y:0,z:1},10,0,true,{...clock(50),groundBelow:()=>0});
  m.removeAllScriptFires();
  expect(m.active).toHaveLength(1);expect(m.active[0].script).toBe(false);
 });
 it('stops spreading at 25 fires, reserves six inactive slots, and honors a zero mission limit',()=>{
  const m=new NativeFireManager(),p={x:0,y:0,z:0};
  let casts=0;
  const w=world(10,{random:()=>0,groundBelow:()=>{casts++;return 0;}});
  m.maxGenerations=0;
  m.startFire(p,5000,10,w);m.update(w);expect(casts).toBe(0);
  m.maxGenerations=5;
  for(let i=1;i<25;i++)m.startFire({...p,x:i+4},5000,3,w);
  m.update(w);expect(casts).toBe(0);
  m.clear();
  for(let i=0;i<54;i++)m.startFire(p,5000,0,w);
  expect(m.tryCreepingFire(p,10,0,false,w)).toBeDefined();
  expect(m.tryCreepingFire({...p,x:1},10,0,false,w)).toBeUndefined();
  expect(casts).toBe(1);
 });
 it('uses horizontal removal distance and keeps merged positions and generation counts across SCM sync',()=>{
  const m=new NativeFireManager(),point={x:0,y:0,z:100};
  m.startFire(point,5000,1,clock(0));
  m.extinguishPointWithWater(point,1,1,.5);
  const record={key:7,position:{...point,x:2},strength:1,generations:3};
  m.syncScriptFires([record]);
  m.update(world(10,{random:()=>0}));
  m.syncScriptFires([record]);
  expect(m.active).toHaveLength(1);
  expect(m.active[0]).toMatchObject({strength:expect.closeTo(2.002,6),generations:1,position:{x:1.4,y:0,z:100}});
 });
});

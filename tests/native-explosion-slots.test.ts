import {expect,test} from 'vitest';
import {EXPLOSION,EXPLOSION_UNDEFINED,NativeExplosionSlots} from '../src/combat/nativeExplosion';
import {ScmGameState} from '../src/engine/ScmGameState';
import {ScmThread,type ScmThreadHost,type ScmWorldCommands} from '../src/engine/ScmThread';
import {scmOpcode} from '../src/engine/scmOpcodes';

test('an explosion holds its slot for its type’s time, and a seventeenth at once is not made',()=>{
 const slots=new NativeExplosionSlots();
 expect(slots.add(EXPLOSION.car,{x:10,y:0,z:0},0)).toBe(true);
 // A car blast stays 4250 ms, a grenade 750.
 expect(slots.inArea(EXPLOSION.car,{x:9,y:-1,z:-1},{x:11,y:1,z:1})).toBe(true);
 expect(slots.inArea(EXPLOSION.grenade,{x:9,y:-1,z:-1},{x:11,y:1,z:1})).toBe(false);
 expect(slots.inArea(EXPLOSION_UNDEFINED,{x:9,y:-1,z:-1},{x:11,y:1,z:1})).toBe(true);
 // Faces count; outside does not.
 expect(slots.inArea(EXPLOSION.car,{x:10,y:0,z:0},{x:12,y:1,z:1})).toBe(true);
 expect(slots.inArea(EXPLOSION.car,{x:10.1,y:0,z:0},{x:12,y:1,z:1})).toBe(false);
 slots.expire(4249);expect(slots.count).toBe(1);
 slots.expire(4250);expect(slots.count).toBe(0);
 for(let i=0;i<16;i++)expect(slots.add(EXPLOSION.grenade,{x:i,y:0,z:0},5000)).toBe(true);
 expect(slots.add(EXPLOSION.grenade,{x:0,y:0,z:0},5000)).toBe(false);
 // Once the grenades have gone, there is room again.
 expect(slots.add(EXPLOSION.grenade,{x:0,y:0,z:0},5750)).toBe(true);
});

test('the camera and music settings are the engine’s own',()=>{
 const game=new ScmGameState(),out:number[]=[];
 const ins=(opcode:number,values:[number,boolean][])=>{const o=[opcode&0xff,opcode>>8&0xff];for(const [v,f] of values){const b=new Uint8Array(4),d=new DataView(b.buffer);if(f){d.setFloat32(0,v,true);o.push(6,...b);}else {d.setInt32(0,v,true);o.push(1,...b);}}return o;};
 out.push(...ins(scmOpcode('SET_INTERPOLATION_PARAMETERS'),[[30,true],[2000,false]]),...ins(scmOpcode('SET_MUSIC_DOES_FADE'),[[0,false]]));
 const space=new Uint8Array(128);space.set(out,0);
 const host:ScmThreadHost={startScript(){},game,world:{fade(){}} as unknown as ScmWorldCommands};
 const thread=new ScmThread(space,0,0,undefined,host);
 try{thread.run(0,2);}catch(error){if(!String(error).includes('watchdog'))throw error;}
 expect(game.camera.scriptParametersSetForInterp).toBe(true);
 expect(game.camera.scriptPercentageInterToStopMoving).toBeCloseTo(.3,6);
 expect(game.camera.scriptPercentageInterToCatchUp).toBeCloseTo(.7,6);
 expect(game.camera.scriptTimeForInterpolation).toBe(2000);
 expect(game.camera.ignoreFadingStuffForMusic).toBe(true);
});

test('area cleanup removes only slots strictly inside the 3D sphere and cancels their effects',()=>{
 const slots=new NativeExplosionSlots(),calls:number[]=[];
 for(const z of [3.99,4,4.01]){
  slots.add(EXPLOSION.molotov,{x:3,y:0,z},0,0,()=>calls.push(z));
 }
 slots.removeInArea({x:0,y:0,z:0},5);
 expect(slots.count).toBe(2);
 slots.update(2999,1/30);
 expect(calls).toEqual([4,4.01]);
 // CExplosion::Update performs its last Molotov sweep before releasing the slot.
 slots.update(3000,1/30);
 expect(calls).toEqual([4,4.01,4,4.01]);expect(slots.count).toBe(0);
});

test('Molotov ignition sweeps once per game frame through the 3000 ms boundary',()=>{
 const slots=new NativeExplosionSlots(),position={x:0,y:0,z:0};
 let clock=0,sweeps=0,ordinary=0;
 slots.add(EXPLOSION.molotov,position,clock,0,()=>sweeps++);
 slots.add(EXPLOSION.aircraft,position,clock,0,()=>ordinary++);
 for(let tick=1;tick<=180;tick++){
  clock+=1000/60;
  slots.update(clock,1/60,tick%2===0);
  expect(sweeps).toBe(Math.floor(tick/2));
  if(tick===2)expect(ordinary).toBe(2);
 }
 expect(slots.inArea(EXPLOSION.molotov,position,position)).toBe(false);
 slots.update(3050,1/60);
 expect(sweeps).toBe(90);
});

test('capacity checks cannot discard a pending last Molotov sweep on an intermediate physics step',()=>{
 const slots=new NativeExplosionSlots(),position={x:0,y:0,z:0};
 let calls=0;
 for(let i=0;i<NativeExplosionSlots.SIZE;i++)slots.add(EXPLOSION.molotov,position,0,0,()=>calls++);
 slots.update(3001,1/60,false);
 expect(slots.hasCapacity(3001)).toBe(false);
 expect(slots.add(EXPLOSION.grenade,position,3001)).toBe(false);
 expect(calls).toBe(0);
 slots.update(3018,1/60,true);
 expect(calls).toBe(NativeExplosionSlots.SIZE);
 expect(slots.hasCapacity(3018)).toBe(true);
});

test('a delayed Molotov spends the first frame past its delay arming, with 3000 ms added to its deadline',()=>{
 const slots=new NativeExplosionSlots(),position={x:0,y:0,z:0};
 let calls=0;
 slots.add(EXPLOSION.molotov,position,25,100,()=>calls++);
 for(const now of [75,125,158])slots.update(now,1/30);
 expect(calls).toBe(0);
 slots.update(191,1/30);
 expect(calls).toBe(1);
 slots.update(3124,1/30);
 expect(slots.count).toBe(1);
 slots.update(3125,1/30);
 expect(calls).toBe(3);
 expect(slots.count).toBe(0);
});

test('a secondary explosion starts updating on the next tick and clearing releases every slot',()=>{
 const slots=new NativeExplosionSlots(),position={x:0,y:0,z:0};
 let childTicks=0;
 slots.add(EXPLOSION.aircraft,position,0,0,()=>slots.add(EXPLOSION.rocket,position,1,0,()=>childTicks++));
 slots.update(1,.001);expect(childTicks).toBe(0);
 slots.update(2,.001);expect(childTicks).toBe(1);
 slots.clear();slots.update(3,.001);expect(slots.count).toBe(0);expect(childTicks).toBe(1);
});

test('only odd game frames light the two Android blast groups at the original coordinates',()=>{
 const slots=new NativeExplosionSlots();
 const position={x:0,y:-20,z:8};
 for(const type of Object.values(EXPLOSION)){
  position.x=type;slots.add(type,position,0);
 }
 slots.update(33,1/60,true,1);
 const white=[0,2,3,7,8,9],orange=[4,5,6];
 const expected=[...white,...orange].sort((a,b)=>a-b).map(x=>({
  position:[x,-20,8],radius:white.includes(x)?20:15,color:white.includes(x)?[1,1,.5]:[1,Math.fround(.7),.5],
 }));
 expect(slots.pointLights).toEqual(expected);
 slots.update(50,1/60,false,2);
 expect(slots.pointLights).toEqual(expected);
 slots.update(66,1/60,true,2);
 expect(slots.pointLights).toEqual([]);
 slots.update(100,1/60,true,3);
 expect(slots.pointLights).toEqual(expected);
 slots.clear();expect(slots.pointLights).toEqual([]);
});

test('a delayed rocket lights only after its strict arming frame, through its final game frame',()=>{
 const slots=new NativeExplosionSlots(),point={x:0,y:1,z:2};
 slots.add(EXPLOSION.rocket,point,25,100);
 slots.update(125,1/30,true,1);
 slots.update(141,1/60,false,1);
 slots.update(158,1/60,true,3);
 expect(slots.pointLights).toHaveLength(0);
 slots.update(225,1/30,true,5);
 expect(slots.pointLights).toHaveLength(1);
 slots.update(874,1/30,true,24);
 expect(slots.count).toBe(1);expect(slots.pointLights).toHaveLength(0);
 slots.update(875,1/30,true,25);
 expect(slots.count).toBe(0);expect(slots.pointLights).toHaveLength(1);
 slots.update(940,1/30,true,27);
 expect(slots.pointLights).toHaveLength(0);
});

test('expiry between game frames holds just the uncancelled flash, without another effect tick',()=>{
 const slots=new NativeExplosionSlots(),calls:number[]=[];
 for(const x of [1,2])slots.add(EXPLOSION.grenade,{x,y:0,z:0},0,0,()=>calls.push(x));
 slots.update(733,1/60,true,22);
 slots.update(750,1/60,false,22);
 expect(slots.count).toBe(0);expect(slots.pointLights).toHaveLength(0);
 slots.removeInArea({x:1,y:0,z:0},.5);
 slots.update(766,1/60,true,23);
 expect(slots.pointLights.map(light=>light.position)).toEqual([[2,0,0]]);
 expect(calls).toEqual([1,2]);
 slots.update(800,1/60,true,24);
 expect(slots.pointLights).toHaveLength(0);
});

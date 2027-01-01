import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {EXPLOSION,NativeExplosionSlots} from '../src/combat/nativeExplosion';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});
type Fleet=NonNullable<ReturnType<ConstructorParameters<typeof WeaponSystem>[2]>>;
const point={x:8,y:12,z:-4};
function scene(fleet?:Fleet){
 const sim=new Simulation();
 const ground=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(100,1,100).setTranslation(0,-1,0));
 // A prop between the burst and the road must not supply the building height.
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1).setTranslation(8,10,-4));
 sim.isScriptGround=c=>c.handle===ground.handle;
 sim.world.step();
 const weapons=new WeaponSystem(sim,()=>undefined,()=>fleet);
 const fx=vi.fn(()=>true),sound=vi.fn(),shake=vi.fn(),pad=vi.fn(),scorch=vi.fn();
 weapons.fx={explosion:fx} as unknown as NonNullable<WeaponSystem['fx']>;
 weapons.onSound=sound;weapons.onCamShake=shake;weapons.onPadShake=pad;weapons.onScorch=scorch;
 const random=vi.spyOn(Math,'random').mockReturnValue(.5);
 onTestFinished(()=>{random.mockRestore();sim.dispose();});
 return {sim,weapons,fx,sound,shake,pad,scorch,random};
}

test('a submerged building surface cancels a Molotov before shake, sound, slot and future ignition',()=>{
 const {weapons,fx,sound,shake,pad,scorch}=scene();
 const water=vi.fn(()=>.5);
 weapons.waterLevelNoWaves=water;
 weapons.waterLevel=()=>-1;
 weapons.debugExplosion(point,EXPLOSION.molotov);
 expect(water).toHaveBeenCalledWith(8,4,0);
 expect(weapons.explosionSlots.count).toBe(0);
 expect(weapons.explosions).toBe(0);
 for(const callback of [fx,sound,shake,pad,scorch])expect(callback).not.toHaveBeenCalled();
 weapons.explosionSlots.update(100,1/30);
 expect(weapons.fires.active).toHaveLength(0);
});

test('a dry Molotov projects its visual effect while the slot and audio keep the original impact point',()=>{
 const {weapons,fx,sound,shake,pad,scorch}=scene();
 weapons.waterLevelNoWaves=()=>0; // equality is dry
 weapons.debugExplosion(point,EXPLOSION.molotov);
 const origin={...point,y:0},at={x:8,y:4,z:12};
 expect(fx).toHaveBeenCalledWith(EXPLOSION.molotov,origin);
 expect(shake).toHaveBeenCalledWith(.2,origin);
 expect(pad).not.toHaveBeenCalled();
 expect(scorch).toHaveBeenCalledWith({...origin,y:5});
 expect(sound).toHaveBeenCalledWith('explosion',-36,point);
 expect(weapons.explosionSlots.inArea(EXPLOSION.molotov,at,at)).toBe(true);
 expect(weapons.fires.active).toHaveLength(0); // ground is more than ten metres below the slot
 fx.mockReturnValue(false);
 weapons.debugExplosion(point,EXPLOSION.molotov);
 expect(sound).toHaveBeenCalledTimes(1);
});

test('a full explosion pool prevents even the ground and water checks',()=>{
 const {weapons,shake}=scene();
 const water=vi.fn(()=>0);weapons.waterLevelNoWaves=water;
 for(let i=0;i<NativeExplosionSlots.SIZE;i++)weapons.explosionSlots.add(EXPLOSION.grenade,point,0);
 weapons.debugExplosion(point,EXPLOSION.molotov);
 expect(water).not.toHaveBeenCalled();expect(shake).not.toHaveBeenCalled();
});

test('the first ground fire is directly under the burst even with nonzero scatter',()=>{
 const {weapons,random}=scene();
 random.mockReturnValue(.75);
 weapons.debugExplosion({...point,y:9},EXPLOSION.molotov);
 const first=weapons.fires.active[0];
 expect(first.position).toEqual({x:8,y:4,z:0});
 expect(first.timeToBurn).toBe(Math.trunc(7700*1.225));
});

test('a dry bank can scatter across the shore without lighting submerged ground',()=>{
 const {weapons,random}=scene();
 random.mockReturnValue(.75); // two attempts, second at native (+2, +2)
 const water=vi.fn((x:number)=>x>9?.1:0);
 weapons.waterLevelNoWaves=water;
 weapons.waterLevel=()=>-1;
 weapons.debugExplosion({...point,y:1},EXPLOSION.molotov);
 expect(water).toHaveBeenCalledWith(10,6,0);
 expect(weapons.fires.active.map(f=>f.position)).toEqual([{x:8,y:4,z:0}]);
});

test('each contact sweep rechecks water at the impact, even after an accepted burst',()=>{
 const {weapons,random}=scene();
 random.mockReturnValue(.50006103515625); // zero scatter attempts
 const water=vi.fn(()=>.1).mockReturnValueOnce(-.5);
 weapons.waterLevelNoWaves=water;
 weapons.debugExplosion({...point,y:.05},EXPLOSION.molotov);
 expect(weapons.explosionSlots.count).toBe(1);
 weapons.explosionSlots.update(33,1/30);
 expect(water).toHaveBeenLastCalledWith(8,4,.05);
 expect(weapons.fires.active).toHaveLength(0);
 water.mockReturnValue(.05);
 weapons.explosionSlots.update(66,1/30);
 expect(weapons.fires.active).toHaveLength(1);
});

test.each([EXPLOSION.rocket,EXPLOSION.weakRocket,EXPLOSION.object])('blast %i starts its first fire at the impact and uses the same ground lifetime',type=>{
 const {weapons,random}=scene();
 random.mockReturnValue(.75); // one fire, 7700 ms before StartFire applies its multiplier
 weapons.debugExplosion({...point,y:9},type);
 expect(weapons.fires.active.map(f=>f.position)).toEqual([{x:8,y:4,z:0}]);
 expect(weapons.fires.active[0].timeToBurn).toBe(Math.trunc(7700*1.225));
});

test.each(['object','other body','sensor'])('contact checks include moving objects but skip characters and sensors (%s)',kind=>{
 const {weapons,sim,random}=scene();
 const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(point.x,point.y,point.z));
 const prop=sim.world.createCollider(RAPIER.ColliderDesc.ball(.2).setSensor(kind==='sensor'),body);
 sim.isObjectCollider=handle=>kind!=='other body'&&handle===prop.handle;
 sim.world.step();
 random.mockReturnValue(.50006103515625);
 weapons.debugExplosion(point,EXPLOSION.molotov);
 weapons.explosionSlots.update(33,1/30);
 expect(weapons.fires.active).toHaveLength(kind==='object'?1:0);
});

test('a detached camera keeps nearby ground fires alive and lets distant ones die even beside CJ',()=>{
 const {weapons,sim}=scene();
 const player=sim.player.position;
 const camera={x:player.x,y:player.y+200,z:player.z-100};
 weapons.cameraPosition=()=>camera;
 const fireAt=(z:number)=>weapons.fires.startFire({x:player.x+4,y:-z,z:player.y},7000,0,{nowMs:0,random:()=>0})!;
 const nearCJ=fireAt(player.z),nearCamera=fireAt(camera.z);
 weapons.tick(1/30);weapons.tick(1/30);
 expect(nearCJ.active).toBe(false);
 expect(nearCamera.active).toBe(true);
 camera.z=player.z;
 weapons.tick(1/30);weapons.tick(1/30);
 expect(nearCamera.active).toBe(false);
});

test('burning engines block separate fires on automobiles and quads only, with strict vertical limits',()=>{
 const make=(modelId:number,y=12)=>{
  const body={handle:modelId,translation:()=>({...point,y})};
  return {modelId,body,car:{body},onFire:modelId!==492,engineStatus:modelId===400?0:225,quad:modelId===471,wrecked:false};
 };
 const car=make(492),lowHealth=make(400),quad=make(471),bike=make(522),boat=make(452),above=make(461,17),below=make(462,7);
 const {weapons}=scene({cars:[car,lowHealth],bikes:[bike,quad,above,below],boats:[boat]} as unknown as Fleet);
 weapons.debugExplosion(point,EXPLOSION.molotov);
 weapons.explosionSlots.update(17,1/60,false);
 expect(weapons.fires.active).toHaveLength(0);
 weapons.explosionSlots.update(33,1/60,true);
 for(const v of [car,quad,above,below])expect(weapons.fires.fireOn(v)).toBeUndefined();
 for(const v of [bike,boat,lowHealth])expect(weapons.fires.fireOn(v)).toBeDefined();
});

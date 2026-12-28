import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {PerspectiveCamera,Scene} from 'three';
import {readFxProject} from '../src/assets/fxProject';
import {FX_KILL,FX_PLAY,NativeFxManager,fxTranslation,type FxVec} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import {WorldFx} from '../src/simulation/fx/WorldFx';
import {fxQuality,setFxQuality} from '../src/simulation/fx/fxQuality';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8')).filter(p=>['water_hydrant','water_fountain','water_fnt_tme'].includes(p.name));
function setup(camera:FxVec=[0,0,0]){
 const sphereVisible=vi.fn(()=>true),manager=new NativeFxManager(project,{random:()=>.5,sphereVisible});
 const effects=new NativeFxEffects(manager,()=>camera);
 const host=new WorldFx(new Scene(),null!,new PerspectiveCamera());
 host.manager=manager;host.effects=effects;
 return {effects,manager,host,sphereVisible};
}

test('the 25 m hydrant test precedes the authored sphere check and uses all three camera axes',()=>{
 const {effects,sphereVisible,manager}=setup([3,-4,15]);
 expect(effects.waterHydrant([23,-4,-.001])).toBeUndefined();
 expect(effects.waterHydrant([3,21.01,15])).toBeUndefined();
 expect(sphereVisible).not.toHaveBeenCalled();
 sphereVisible.mockReturnValueOnce(false);
 expect(effects.waterHydrant([23,-4,0])).toBeUndefined();
 expect(sphereVisible).toHaveBeenCalledWith(23,-4,2.5,3.5);
 expect(manager.systems).toHaveLength(0);
 const edge=effects.waterHydrant([23,-4,0])!;
 expect(edge.composite()).toEqual(fxTranslation(23,-4,0));
 expect(edge.killStatus).toBe(FX_KILL.playAndKill);
 expect(edge.bp.length).toBe(10);
});

test('both streams rise in world Z and retain fractional emission at 30 and 60 Hz',()=>{
 for(const hz of [30,60]){
  const {effects,manager}=setup();
  const jet=effects.waterHydrant([1,2,3])!;
  for(let frame=0;frame<hz;frame++)manager.update([1,2,3],1/hz);
  const particles=jet.emitters.map(({prim})=>prim.particles);
  expect(particles.map(ps=>ps.length)).toEqual([10,20]);
  for(const ps of particles){
   expect(ps.at(-1)!.vel[2]).toBeGreaterThan(13);
   expect(Math.max(...ps.map(p=>p.pos[2]))).toBeGreaterThan(5);
  }
 }
});

test('distance and the live Visual Effects setting scale both streams without resetting their phase',()=>{
 const quality=fxQuality();
 try{
  const {effects,manager,sphereVisible}=setup();
  const jet=effects.waterHydrant([0,0,0])!;
  sphereVisible.mockReturnValue(false);
  const tick=(distance:number,frames:number)=>{
   for(let frame=0;frame<frames;frame++)manager.update([distance,0,0],1/30);
   return jet.emitters.map(e=>e.prim.particles.length);
  };
  setFxQuality('low');
  expect(tick(0,3)).toEqual([0,1]);
  setFxQuality('medium');
  expect(tick(0,6)).toEqual([2,4]);
  setFxQuality('high');
  expect(tick(20,6)).toEqual([3,6]);
  jet.setRateMult(.5);
  setFxQuality('veryHigh');
  expect(tick(0,6)).toEqual([4,8]);
  expect(tick(30,3)).toEqual([4,8]);
  expect(sphereVisible).toHaveBeenCalledTimes(1);
 }finally{setFxQuality(quality);}
});

test('both looping fountain variants own event 137 at their respective water sources',()=>{
 const {manager,host}=setup();
 const fixed=manager.create('water_fountain',[1,2,3])!.play();
 const timed=manager.create('water_fnt_tme',[4,5,6])!.play();
 timed.pause();
 expect([...host.hydrantAudio()]).toEqual([[fixed,{x:1,y:2,z:3},'playing'],[timed,{x:4,y:5,z:6},'paused']]);
});

test('a moving FX owner keeps one audio identity through pause, stop and particle drain',()=>{
 const {host,manager}=setup(),parent=fxTranslation(4,5,6);
 const jet=manager.create('water_hydrant',[1,2,3],parent)!.playAndKill();
 const read=()=>[...host.hydrantAudio()];
 expect(read()).toEqual([[jet,{x:5,y:7,z:9},'playing']]);
 manager.update([5,7,9],.1);
 parent[10]=6;jet.pause();
 expect(read()).toEqual([[jet,{x:5,y:8,z:9},'paused']]);
 jet.pause();
 jet.currentTime=10;
 manager.update([5,8,9],1/30);
 expect(jet.playStatus).toBe(FX_PLAY.stopped);
 expect(read()).toEqual([[jet,{x:5,y:8,z:9},'stopped']]);
 for(let i=0;i<90;i++)manager.update([5,8,9],1/30);
 expect(jet.destroyed).toBe(true);
 expect(read()).toEqual([]);
});

test('PlayAndKill checks the final emission interval before waiting for live particles',()=>{
 const {effects,manager}=setup();
 const jet=effects.waterHydrant([0,0,0])!;
 jet.currentTime=10;
 manager.update([0,0,0],.05);
 expect(jet.currentTime).toBe(0);
 expect(jet.playStatus).toBe(FX_PLAY.stopped);
 expect(jet.killStatus).toBe(FX_KILL.killed);
 expect(jet.emitters.map(e=>e.prim.particles.length)).toEqual([0,1]);
 manager.update([0,0,0],.05);
 expect(jet.killStatus).toBe(FX_KILL.waiting);
});

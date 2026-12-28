import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {readFxProject} from '../src/assets/fxProject';
import {SLOT,type NativeBankLoader} from '../src/audio/native/NativeBankLoader';
import {NativeCollisionAudio} from '../src/audio/native/NativeCollisionAudio';
import {NativeAudioEnvironment} from '../src/audio/native/NativeSound';
import {NativeSoundManager} from '../src/audio/native/NativeSoundManager';
import {NativeFxManager} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import type {RotorContact} from '../src/simulation/nativeRotorContacts';
import {NativeRotorEffects} from '../src/simulation/nativeRotorEffects';
import type {WorldPlane} from '../src/simulation/WorldPlane';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8'));
const velocity={x:10,y:0,z:0},target={handle:4};
const hit:RotorContact={
 collider:{parent:()=>target} as RotorContact['collider'],normal:{x:1,y:0,z:0},depth:.02,
 point:{x:4,y:5.06,z:-3},projected:{x:4,y:5,z:-3},tangent:{x:0,y:0,z:-.6},
};
const plane=(remoteControlled=false)=>({remoteControlled,body:{angvel:()=>({x:0,y:1,z:0})} as WorldPlane['body']});
const frame={camera:{x:1,y:1,z:-3},frame:1,nowMs:5000};

test('the packed prt_spark gets 16 staggered particles per hit, including during the sound cooldown',()=>{
 const fx=new NativeFxManager(project,{random:()=>.5}),effects=new NativeFxEffects(fx,()=>[0,0,0]);
 const spark=vi.spyOn(effects.statics.prt_spark!,'addParticle'),other=vi.spyOn(effects.statics.prt_spark_2!,'addParticle');
 const rotor=new NativeRotorEffects(),heli=plane();
 for(let i=0;i<2;i++)rotor.contact(heli,hit,velocity,{...frame,effects});
 expect(spark).toHaveBeenCalledTimes(32);
 expect(other).not.toHaveBeenCalled();
 const [p,v,t,m]=spark.mock.calls[0];
 expect(p).toEqual([4,3,5]);
 expect(v[0]).toBeCloseTo(3);
 expect(v[1]).toBeCloseTo(9);
 expect(v[2]).toBeCloseTo(0);
 expect(t).toBe(.05);
 expect(m).toMatchObject({rot:0,life:.8});
 expect(spark.mock.calls[15][2]).toBe(.05/16);
 expect(fx.snapshot().particles).toBe(32);
});

test('sparks respect the camera thresholds and frame parity independently of the audio report',()=>{
 const fx=new NativeFxManager(project,{random:()=>0}),effects=new NativeFxEffects(fx,()=>[0,0,0]);
 const rotor=new NativeRotorEffects(),heli=plane(),reportCollision=vi.fn();
 const burst=(distance:number,index:number)=>rotor.contact(heli,hit,velocity,{...frame,frame:index,
  camera:{...hit.projected,x:hit.projected.x+distance},effects,collisions:{reportCollision}});
 burst(150.1,2);burst(15.1,3);
 expect(reportCollision).toHaveBeenCalledTimes(1);
 expect(fx.snapshot().particles).toBe(0);
 burst(15,3);burst(150,4);
 expect(fx.snapshot().particles).toBe(32);
});

test('player contact is heard four metres from the camera, RC at contact, sharing one strict cooldown',()=>{
 const rotor=new NativeRotorEffects(vi.fn().mockReturnValueOnce(0).mockReturnValue(65535/65536));
 const reportCollision=vi.fn(),heli=plane(),rc=plane(true);
 const emit=(nowMs:number,p=heli)=>rotor.contact(p,hit,velocity,{...frame,nowMs,collisions:{reportCollision}});
 emit(5000);emit(5150,rc);
 expect(reportCollision).toHaveBeenCalledTimes(1);
 expect(reportCollision).toHaveBeenCalledWith(expect.objectContaining({key:heli,surface:64}),{key:target,surface:63},
  {x:3.4,y:3,z:4.2},undefined,.15,1);
 emit(5151,rc);emit(5400);
 expect(reportCollision).toHaveBeenCalledTimes(2);
 expect(reportCollision.mock.calls[1][2]).toEqual({x:4,y:3,z:5});
 emit(5401);
 expect(reportCollision).toHaveBeenCalledTimes(3);
 // Clock recovery uses a separate unsigned comparison against deadline - 2000.
 emit(3650);expect(reportCollision).toHaveBeenCalledTimes(3);
 emit(3649);expect(reportCollision).toHaveBeenCalledTimes(4);
});

test('real collision backend resolves both sides through the existing car impact bank',()=>{
 const slots={isSoundBankLoaded:()=>true,sound:()=>({samples:new Float32Array(8000),sampleRate:8000,headroom:0,loopStart:-1})};
 const manager=new NativeSoundManager(new NativeAudioEnvironment(),slots,()=>.25);
 const collisions=new NativeCollisionAudio(manager,slots as unknown as NativeBankLoader,()=>.25,()=>-10,()=>undefined);
 new NativeRotorEffects().contact(plane(true),hit,velocity,{...frame,collisions});
 const sounds=manager.sounds.filter(s=>s.inUse&&s.slot===SLOT.collisions);
 expect(sounds).toHaveLength(2);
 for(const s of sounds){
  expect(s.sound).toBeGreaterThanOrEqual(20);expect(s.sound).toBeLessThanOrEqual(28);
  expect(s.currPos).toEqual({x:4,y:3,z:5});
 }
});

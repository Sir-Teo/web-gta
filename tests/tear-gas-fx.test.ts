import {readFileSync} from 'node:fs';
import {PerspectiveCamera,Scene} from 'three';
import {expect,onTestFinished,test,vi} from 'vitest';
import {readFxProject} from '../src/assets/fxProject';
import type {Simulation} from '../src/simulation/Simulation';
import {FX_KILL,FX_PLAY,NativeFxManager} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import {WorldFx} from '../src/simulation/fx/WorldFx';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8'));
function fixture(){
 const manager=new NativeFxManager(project,{random:()=>.5});
 const host=new WorldFx(new Scene(),{} as Simulation,new PerspectiveCamera());
 host.manager=manager;host.effects=new NativeFxEffects(manager,()=>[0,0,0]);
 onTestFinished(()=>host.dispose());
 const canister={weapon:17,position:{x:1,y:2,z:-3}};
 return {host,manager,canister};
}

test('teargasAD plays from launch and follows the same canister through its delayed emission',()=>{
 const {host,manager,canister}=fixture();
 host.syncHazards([canister]);
 const gas=manager.systems.find(s=>s.name==='teargasAD')!;
 expect(gas?.playStatus).toBe(FX_PLAY.playing);
 expect(Array.from(gas.composite().slice(9))).toEqual([1,3,2]);
 const smoke=()=>manager.prims.flatMap(p=>p.particles.filter(q=>q.system===gas));
 const tick=()=>manager.update([0,0,0],.1);
 for(let i=0;i<19;i++)tick();
 expect(smoke()).toHaveLength(0);
 canister.position={x:8,y:4,z:5};
 host.syncHazards([canister]);
 expect(manager.systems.filter(s=>s.name==='teargasAD')).toHaveLength(1);
 expect(Array.from(gas.composite().slice(9))).toEqual([8,-5,4]);
 for(let i=0;i<4;i++)tick();
 expect(smoke().length).toBeGreaterThan(0);
 const existing=new Set(smoke());
 host.syncHazards([]);
 expect(gas.killStatus).toBe(FX_KILL.killed);
 for(let i=0;i<4;i++)tick();
 expect(smoke().length).toBeGreaterThan(0);
 expect(smoke().every(p=>existing.has(p))).toBe(true);
 // Kill stops emission immediately. The manager retains the system until its three-second particles die.
 for(let i=0;i<30;i++)tick();
 expect(manager.systems).not.toContain(gas);
});

test('AddProjectile tests the effect bounds once, even if the canister later comes into view',()=>{
 const {host,manager,canister}=fixture();
 const visible=vi.fn(()=>false);
 manager.world.sphereVisible=visible;
 host.syncHazards([canister]);
 expect(visible).toHaveBeenCalledWith(1,3,7,15);
 visible.mockReturnValue(true);
 host.syncHazards([canister]);
 expect(visible).toHaveBeenCalledTimes(1);
 expect(manager.systems.some(s=>s.name==='teargasAD')).toBe(false);
});

import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Mesh,Scene} from 'three';
import {GlassPanesView} from '../src/render/GlassPanesView';
import {meleeGlassContacts,meleeStrikeProbes} from '../src/combat/meleeContact';
import {GlassPanes,newGlassState,wasGlassHitByBullet,windowRespondsToCollision} from '../src/simulation/nativeGlass';
import {NATIVE_MELEE_COMBOS,NATIVE_PISTOL_WHIP_STAGE} from '../src/simulation/nativeMelee';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});

test.each([0,1,5,9,22])('weapon %i uses only the original sphere for physical glass, before the ped pass',weapon=>{
 const sim=new Simulation(),order:string[]=[];
 const weapons=new WeaponSystem(sim,()=>({
  targets:()=>[],damageCollider:()=>false,frighten(){},meleePedContacts(){order.push('ped');return [];},
 }),()=>undefined);
 onTestFinished(()=>{weapons.dispose();sim.dispose();});
 sim.player.position={x:10,y:5,z:-5};sim.player.heading=.4;
 const combo=weapon===5?'BBALLBAT':weapon===9?'CHAINSAW':'UNARMED';
 const stage=weapon===22?NATIVE_PISTOL_WHIP_STAGE:NATIVE_MELEE_COMBOS[combo].stages[0];
 const strike={remaining:0,weapon,damage:stage.damage,move:0,stage};
 const glass=vi.fn(()=>{order.push('glass');});
 weapons.onMeleeGlass=glass;
 weapons['resolveStrike'](weapon===22?{...strike,whip:true}:{...strike,combo,target:100});
 const [probe]=meleeStrikeProbes(sim.player.position,sim.player.heading,stage);
 expect(glass.mock.calls).toEqual(weapon===0?[]:[[probe,stage.radius]]);
 expect(order).toEqual(weapon===0?['ped']:['glass','ped']);
});

test('one clock gates all windows, skips the initial second and lets every contact in a swing respond',()=>{
 const panes=new GlassPanes(),a={state:newGlassState()},b={state:newGlassState()},c={state:newGlassState()};
 const respond=vi.fn();
 panes.breakPhysically(999,[a,b],respond);
 expect(respond).not.toHaveBeenCalled();
 panes.breakPhysically(1000,[],respond);
 panes.breakPhysically(1001,[a,b],respond);
 expect(respond.mock.calls).toEqual([[a,'hit'],[b,'hit']]);
 expect(a.state.hasBrokenGlass&&b.state.hasBrokenGlass).toBe(true);
 function* blocked(){throw new Error('queried glass before the cooldown expired');}
 panes.breakPhysically(2000,blocked(),respond);
 panes.breakPhysically(2001,[a,c],respond);
 expect(respond.mock.calls.slice(2)).toEqual([[a,'break'],[c,'hit']]);
 panes.breakPhysically(10,[c],respond);
 expect(respond).toHaveBeenLastCalledWith(c,'break');
});

test('an overlapping sphere shatters bullet-cracked glass at the far edge and leaves disabled panes alone',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0}),panes=new GlassPanes(()=>.5);
 onTestFinished(()=>world.free());
 const panel=()=>world.createCollider(RAPIER.ColliderDesc.trimesh(
  new Float32Array([-7,0,0,7,0,0,7,3,0,-7,3,0]),new Uint32Array([0,1,2,0,2,3])));
 const glass=panel(),off=panel(),sensor=panel(),other=panel();
 off.setEnabled(false);sensor.setSensor(true);
 world.createCollider(RAPIER.ColliderDesc.cuboid(7,2,.1));
 world.step();
 const state=newGlassState(),probe={x:6,y:1,z:.25};
 expect(wasGlassHitByBullet(state)).toBe('crack');
 const scanned:number[]=[];
 const windows=()=>meleeGlassContacts(world,probe,.5,handle=>{
  scanned.push(handle);
  if(handle===glass.handle)return {state};
 });
 const frame={vert0:[-7,0,0],fwd:[0,0,3],right:[14,0,0]} satisfies NonNullable<Parameters<typeof windowRespondsToCollision>[2]>;
 const respond=vi.fn(()=>{
  windowRespondsToCollision(state,panes,frame,0,[0,0,0],[probe.x,-probe.z,probe.y],false,2000,0);
  world.removeCollider(glass,false);
 });
 panes.breakPhysically(2000,windows(),respond);
 expect(respond).toHaveBeenCalledExactlyOnceWith({state},'break');
 expect(scanned).toEqual([other.handle,glass.handle]);
 expect(state.brokenAltogether).toBe(true);
 expect(panes.panes).toHaveLength(45);
 expect(panes.panes.every(p=>p.renderShatter&&p.createdTime>2000)).toBe(true);
 // The cracked surface remains in place until each delayed triangle starts moving.
 // Both buffers must already hold the last triangle of the ninth section.
 const scene=new Scene(),view=new GlassPanesView(scene);
 onTestFinished(()=>view.dispose());
 const draw=(time:number)=>view.update(panes,time,[0,1,0],[6,-1,1]);
 draw(2000);
 const [glint,cracks]=scene.children as Mesh[];
 expect(glint.geometry.getAttribute('color').getW(134)).toBe(0);
 expect(cracks.geometry.getAttribute('color').getW(134)).toBeCloseTo(140/255,6);
 expect(scene.children).toHaveLength(2);
 for(const mesh of scene.children){
  expect(mesh.visible).toBe(true);
  const geometry=(mesh as Mesh).geometry;
  expect(geometry.drawRange.count).toBe(135);
  const positions=geometry.getAttribute('position');
  expect(positions.count).toBeGreaterThanOrEqual(135);
  expect([positions.getX(134),positions.getY(134)]).toEqual([7,2]);
  expect(positions.getZ(134)).toBeCloseTo(0,6);
 }
 draw(Math.max(...panes.panes.map(p=>p.createdTime))+500);
 expect(glint.geometry.getAttribute('color').getW(134)).toBeGreaterThan(0);
});

test('the pane accepts a tangent sphere from either side but rejects a gap',()=>{
 const world=new RAPIER.World({x:0,y:0,z:0});
 onTestFinished(()=>world.free());
 const panel=world.createCollider(RAPIER.ColliderDesc.trimesh(
  new Float32Array([-3,0,0,3,0,0,3,3,0,-3,3,0]),new Uint32Array([0,1,2,0,2,3])));
 world.step();
 for(const side of [-1,1]){
  const contacts=(distance:number)=>Array.from(meleeGlassContacts(world,{x:.5,y:1,z:distance*side},.5,h=>h));
  expect(contacts(.5)).toEqual([panel.handle]);
  expect(contacts(.5001)).toEqual([]);
 }
});

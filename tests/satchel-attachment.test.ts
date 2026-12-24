import {beforeAll,expect,test,vi} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Quaternion,Vector3} from 'three';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem,type Projectile} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});

function fixture(){
 const sim=new Simulation(),weapons=new WeaponSystem(sim,()=>undefined,()=>undefined);
 const surface=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,100,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1),surface);
 sim.world.step();
 const launch=(id:number,x:number):Projectile=>({
  id,weapon:39,position:{x,y:100,z:1.3},velocity:{x:0,y:0,z:-4},byPlayer:true,fuse:Infinity,stuck:false
 });
 const left=launch(1,-.5),right=launch(2,.5);
 weapons.projectiles.push(left,right);
 weapons.tick(.1);
 return {sim,weapons,surface,left,right};
}

test('charges turn with the hit body and both use its pose at the instant of detonation',()=>{
 const {sim,weapons,surface,left,right}=fixture();
 try{
  expect(left.stuck&&right.stuck).toBe(true);
  const a={...left.position},b={...right.position};
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
  surface.setRotation(turn,true);
  surface.setTranslation({x:4,y:105,z:8},true);
  weapons.tick(.01);
  expect(left.position.x).toBeCloseTo(4-(a.y-100));
  expect(left.position.y).toBeCloseTo(105+a.x);
  expect(left.position.z).toBeCloseTo(8+a.z);
  expect(left.rotation!.angleTo(turn)).toBeLessThan(.001);
  // Neither charge gets another update before the button is pressed.
  surface.setTranslation({x:17,y:115,z:21},true);
  const explosion=vi.fn();weapons.onExplosion=explosion;
  weapons.useDetonator();
  expect(weapons.projectiles).toHaveLength(0);
  expect(explosion).toHaveBeenCalledTimes(2);
  for(const [i,p] of [a,b].entries()){
   const [at,,byPlayer]=explosion.mock.calls[i];
   expect(at.x).toBeCloseTo(17-(p.y-100));expect(at.y).toBeCloseTo(115+p.x);expect(at.z).toBeCloseTo(21+p.z);
   expect(byPlayer).toBe(true);
  }
 }finally{weapons.dispose();sim.dispose();}
});

for(const removal of ['removed','disabled'])test('a charge keeps its last position when the surface is '+removal,()=>{
 const {sim,weapons,surface,left}=fixture();
 try{
  surface.setTranslation({x:9,y:102,z:1},true);weapons.tick(.02);
  const last={...left.position};expect(last.x).toBeCloseTo(8.5);
  if(removal==='removed'){
   sim.world.removeRigidBody(surface);
   sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(40,50,60));
  }else{
   surface.setEnabled(false);surface.setTranslation({x:40,y:50,z:60},true);
  }
  weapons.tick(.02);
  expect(left.position).toEqual(last);expect(left.attachment).toBeUndefined();
  const explosion=vi.fn();weapons.onExplosion=explosion;
  weapons.useDetonator();expect(explosion.mock.calls[0][0]).toEqual(last);
 }finally{weapons.dispose();sim.dispose();}
});

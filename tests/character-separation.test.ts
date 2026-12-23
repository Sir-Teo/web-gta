import {beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {characterMovement} from '../src/simulation/characterMovement';
beforeAll(async()=>{await RAPIER.init();});
/** Two people touching, and one of them stepping away from the other. A sweep that starts in the gap the controller
 * keeps reports a contact at once whichever way it is going, which held a shoved ped against the player. */
function pair(angle:number,gap:number,at:{x:number;z:number},toward=false){
 const world=new RAPIER.World({x:0,y:0,z:0});
 world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(at.x,-.5,at.z));
 const person=(x:number,z:number)=>{const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x,.925,z));
  return world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),body);};
 person(at.x,at.z);const away=person(at.x+Math.sin(angle)*(.6+gap),at.z+Math.cos(angle)*(.6+gap));
 const controller=world.createCharacterController(.025);controller.enableAutostep(.3,.2,false);controller.enableSnapToGround(.25);world.step();
 const step=.03*(toward?-1:1),{movement}=characterMovement(controller,away,{x:Math.sin(angle)*step,y:-.083,z:Math.cos(angle)*step});
 const along=(movement.x*Math.sin(angle)+movement.z*Math.cos(angle))/step;world.free();return along;
}
const cases:[number,number,{x:number;z:number}][]=[];
for(let i=0;i<24;i++)for(const gap of [.002,.012,.02,.0245,.025,.0251])cases.push([i*Math.PI/12+.1,gap,i%2?{x:2490,z:1680}:{x:-1800,z:-900}]);
test('a person steps away from one he is touching',()=>{
 const held=cases.map(c=>[pair(...c),...c]).filter(c=>(c[0] as number)<.5);
 expect(held).toEqual([]);
});
test('and still cannot walk into him',()=>{
 const through=cases.map(c=>pair(...c,true));
 expect(Math.max(...through)).toBeLessThan(.2);
});
/** Someone running up to another person, both a few millimetres inside the gap kept above the floor, as a placed ped
 * can be: the floor stopped the runner short, for as long as he pressed on. */
test('a runner closes the last centimetres to a person ahead',()=>{
 const run=(at:{x:number;y:number;z:number},from:{x:number;y:number;z:number})=>{
  const world=new RAPIER.World({x:0,y:0,z:0});
  world.createCollider(RAPIER.ColliderDesc.cuboid(200,.5,200).setTranslation(2490,12,1680));
  const person=(p:{x:number;y:number;z:number})=>world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3),world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x,p.y,p.z)));
  person(at);const runner=person(from),body=runner.parent()!,length=Math.hypot(at.x-from.x,at.z-from.z),x=(at.x-from.x)/length,z=(at.z-from.z)/length;
  const controller=world.createCharacterController(.025);controller.enableAutostep(.32,.2,false);controller.enableSnapToGround(.2);world.step();
  for(let n=0;n<4;n++){
   const {movement:m}=characterMovement(controller,runner,{x:x*.06,y:-.083,z:z*.06}),p=body.translation();
   body.setNextKinematicTranslation({x:p.x+m.x,y:p.y+m.y,z:p.z+m.z});world.step();
  }
  const p=body.translation(),left=Math.hypot(p.x-at.x,p.z-at.z)-.6;world.free();return left;
 };
 // Poses a sprint at a dealer came to rest in.
 expect(run({x:2466.375,y:13.417159080505371,z:1667.75},{x:2466.008544921875,y:13.417608261108398,z:1667.214111328125})).toBeLessThan(.03);
 for(const low of [0,.0005,.001,.002,.004,.006,.0078,.01,.015])for(const gap of [.03,.04,.05,.06,.08])for(let i=0;i<12;i++){
  const a=i*Math.PI/6+.1,left=run({x:2466.375,y:13.425-low,z:1667.75},{x:2466.375-Math.sin(a)*(.6+gap),y:13.425-low+.0004,z:1667.75-Math.cos(a)*(.6+gap)});
  expect(left,`${low} ${gap} ${i}`).toBeLessThan(.032);expect(left).toBeGreaterThan(.01);
 }
});

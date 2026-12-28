import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('DSKOOL pulls the fixed camera in from a wall only while 09EC is enabled',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const shots=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,world=g.sim.world,R=g.RAPIER;
  const file=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const run=(start:number,end:number)=>{
   const base=1809870,space=new Uint8Array(end-start+2);
   space.set(file.subarray(base+start,base+end));
   space[end-start]=0x4e;
   const t=r.start(0,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.run(g.gameTimeMs(),100,0);
  };
  const shot=async()=>{
   // The Rapier query pipeline must see the new wall before sampling the camera.
   const until=g.gameTimeMs()+100;
   while(g.gameTimeMs()<until)await new Promise(requestAnimationFrame);
   const camera=g.render().camera;
   return {position:camera.position.toArray() as number[],front:camera.getWorldDirection(camera.position.clone()).toArray() as number[],
    enabled:r.game.camera.allowFixedCameraCollision as boolean};
  };
  // Isolate the driving-school shot from buildings. CJ drives the school car,
  // so its own hull is excluded at the start of the ray.
  const id=m.vehicles.create(492,{x:2501,y:-1680,z:150},0);
  await m.vehicles.whenSettled(id);
  r.world.freezeVehiclePosition(id,true);
  r.world.warpPedIntoCar(1,id);
  if(r.world.pedVehicle(1)!==id)throw Error('CJ is not in the driving-school car');
  const p=m.vehicles.positionOf(id),target=[Number(p.x),Number(p.z),-p.y];
  r.globals.setInt32(792,id,true);
  r.globals.setFloat32(1328,p.z+5,true);
  run(32563,32618); // Compute the point 15 m to the right, 5 m up and set the fixed source.
  run(32671,32680); // POINT_CAMERA_AT_CAR mode 15, jump cut.
  run(32690,32694); // ALLOW_FIXED_CAMERA_COLLISION 1.
  const clear=await shot();
  const wall=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.x+8.5,p.z+2.5,-p.y));
  world.createCollider(R.ColliderDesc.cuboid(.5,6,6),wall);
  const blocked=await shot();
  run(35229,35233); // ALLOW_FIXED_CAMERA_COLLISION 0. Keep the wall and active camera.
  const restored=await shot();
  return {target,clear,blocked,restored};
 });
 console.log('DSKOOL',shots);
 const {target,clear,blocked,restored}=shots;
 expect([clear.enabled,blocked.enabled,restored.enabled]).toEqual([true,true,false]);
 const offset=[15,5,0];
 for(let i=0;i<3;i++){
  expect(clear.position[i]).toBeCloseTo(target[i]+offset[i],2);
  expect(restored.position[i]).toBeCloseTo(clear.position[i],3);
  expect(blocked.front[i]).toBeCloseTo(clear.front[i],3);
  // The sphere touches the wall when 15f + 2f = 8. Binary search resolves f to .001.
  expect(Math.abs(blocked.position[i]-target[i]-offset[i]*8/17)).toBeLessThan(.02);
 }
});

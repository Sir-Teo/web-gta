import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('RESTORE_CAMERA stops at the wall and shortens the near plane only during the obstructed return',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const shots=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,script=r.game.camera,render=g.render();
  const {x,y,z}=g.sim.player.position,R=g.RAPIER,world=g.sim.world;
  // The wall's near face is exactly six metres west of CJ. Keep the normal
  // follow camera on the other axis and let its boom settle after teleport.
  render.yaw=0;
  const wall=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x-6.5,y+3,z));
  world.createCollider(R.ColliderDesc.cuboid(.5,4,6),wall);
  const wait=async(ms:number)=>{
   const until=g.gameTimeMs()+ms;
   do{await new Promise(requestAnimationFrame);}while(g.gameTimeMs()<=until);
   const camera=render.camera;
   return {dx:camera.position.x-x,dz:camera.position.z-z,near:Number(camera.near)};
  };
  const place=()=>{
   script.setCamPositionForFixedMode({x:x-18,y:-z,z:y+5},{x:0,y:0,z:0});
   script.takeControlNoEntity({x,y:-z,z:y+1},2,1);
  };
  const normal=await wait(1200);
  place();
  const fixed=await wait(180);
  script.restore(r.world.playerCameraState());
  const early=await wait(250),middle=await wait(380),follow=await wait(900);
  place();
  const again=await wait(180);
  script.restoreWithJumpCut(r.world.playerCameraState());
  const jumped=await wait(0);
  return {normal,fixed,early,middle,follow,again,jumped};
 });
 console.log('Restore at wall',shots);
 expect(shots.normal.near).toBeCloseTo(.08,4);
 for(const still of [shots.fixed,shots.again]){
  expect(still.dx).toBeCloseTo(-18,2);
  expect(still.near).toBe(shots.normal.near);
 }
 for(const clipped of [shots.early,shots.middle]){
  expect(clipped.dx).toBeCloseTo(-6,2);
  expect(Math.abs(clipped.dz)).toBeLessThan(6);
  expect(clipped.near).toBeCloseTo(.05,4);
 }
 for(const clear of [shots.follow,shots.jumped]){
  expect(clear.near).toBe(shots.normal.near);
  expect(Math.hypot(clear.dx-shots.normal.dx,clear.dz-shots.normal.dz)).toBeLessThan(.25);
 }
});

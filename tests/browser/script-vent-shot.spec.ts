import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('DRUGS4 vent can turn after 0550 thaw and a shot without falling',async({page})=>{
 test.setTimeout(90000);
 const main=readFileSync('public/play/world/files/scripts/main.scm');
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 // DRUGS4 l85. Use its CREATE_OBJECT_NO_OFFSET, heading and freeze;
 // leave out the second vent and wait until the first bullet has struck.
 const pause=[1,0,1,0x60,0xea,0,0];
 const h=await page.evaluate(code=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.turnPlayer(Math.PI);
  r.world.givePedWeapon(1,22,8);r.world.setPedCurrentWeapon(1,22);
  const t=r.start(0,[],{space:Uint8Array.from(code),mission:true}).thread;
  t.usesMissionCleanup=false;t.thisMustBeTheOnlyMissionRunning=false;
  t.run(g.gameTimeMs(),100,1);
  (window as any).ventThread=t;
  const h=t.locals.getInt32(85*4,true);
  // Suspend the model over the empty street to isolate gravity.
  r.game.objects.setPosition(h,{x:2510,y:-1675,z:17});
  return h;
 },[...main.subarray(1114022,1114055),...main.subarray(1114088,1114095),...pause,
    ...main.subarray(1121546,1121573),...pause]);
 await page.waitForFunction(h=>{
  const g=(window as any).__game,w=g.weapons(),b=g.scriptObjectViews().bodyOf(h);
  return w.ready&&w.inventory.selected===22&&b?.collider(0).translation().x>2508;
 },h);
 const result=await page.evaluate(async h=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,objects=r.game.objects,o=objects.at(h),b=g.scriptObjectViews().bodyOf(h);
  const shoot=()=>{
   const p=b.collider(0).translation(),fired=g.fireAt(p.x,p.y,p.z);
   return {fired,health:o.health,blocked:o.collisionForceDisabled,dynamic:b.isDynamic(),gravity:b.gravityScale(),
    speed:objects.getVelocity(h).z,turn:objects.getTurnSpeed(h).y};
  };
  const wait=async(ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  const held=shoot();
  await wait(1000);
  const t=(window as any).ventThread;
  t.wakeTime=0;t.run(g.gameTimeMs(),100,1);
  const pending=objects.getTurnSpeed(h).y,local=r.world.getObjectRotationVelocity(h).y,thawed=shoot();
  await wait(600);
  return {model:o.model.toLowerCase(),held,thawed,pending,local,height:o.position.z,bodyHeight:b.translation().y,tilt:o.matrix?.up.x};
 },h);
 console.log(JSON.stringify(result));
 expect(result.model).toBe('lxr_motelvent');
 expect(result.held).toMatchObject({fired:true,health:950,blocked:true,dynamic:false,speed:0,turn:0});
 // l85 faces 180 degrees. Its positive local forward points south.
 expect(result.local).toBeCloseTo(.6,6);
 expect(result.pending).toBeCloseTo(-.6,6);
 expect(result.thawed).toMatchObject({fired:true,health:900,blocked:false,dynamic:true,gravity:0});
 expect(result.thawed.speed).toBeCloseTo(100/99999,6);
 // A hit near the panel centre adds a small torque about the offset origin.
 expect(Math.abs(result.thawed.turn-result.pending)).toBeLessThan(.001);
 expect(result.height).toBeCloseTo(17,2);
 expect(result.bodyHeight).toBeCloseTo(result.height,4);
 expect(result.tilt).toBeLessThan(-.2);
});

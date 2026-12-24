import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true});
test('touch aim sees a mission object but releases it behind another solid object',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:30000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded,undefined,{timeout:30000});
 await endStoryMission(page);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,s=g.state(),inv=g.weapons().inventory;
  inv.give(22,34);inv.select(22);
  const p=s.player.position,a=s.camera.yaw+.08;
  const obj=r.game.objects.create('portakabin',{x:p.x-16*Math.sin(a),y:-p.z+16*Math.cos(a),z:p.y+1.5},{external:false,missionCleanup:false});
  r.game.objects.freezePosition(obj.handle,true);
  r.world.makeObjectTargettable(obj.handle,true);
  return obj.handle;
 });
 const read=()=>page.evaluate(handle=>{
  const g=(window as any).__game,body=g.scriptObjectViews()?.bodyOf(handle);
  if(!body?.numColliders())return;
  const candidate=g.weapons().automaticAimTargets().find((o:any)=>o.handle===body.collider(0).handle);
  const aim=g.render().aimAssist,p=candidate?.position;
  return {candidate:!!candidate,fixed:body.isFixed(),aimed:!!aim&&!!p&&Math.hypot(aim.x-p.x,aim.y-p.y,aim.z-p.z)<.01,
   locked:!!aim,faults:g.state().subsystemFaults};
 },handle);
 await expect.poll(read,{timeout:20000}).toMatchObject({candidate:true,fixed:false});
 await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch'});
 await expect.poll(read,{timeout:5000}).toMatchObject({aimed:true,faults:[]});
 const cover=await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,from=g.render().camera.position,to=g.render().aimAssist;
  const obj=r.game.objects.create('portakabin',{x:(from.x+to.x)/2,y:-(from.z+to.z)/2,z:(from.y+to.y)/2},{external:false,missionCleanup:false});
  r.game.objects.freezePosition(obj.handle,true);
  return obj.handle;
 });
 await expect.poll(()=>page.evaluate(({handle,cover})=>{
  const g=(window as any).__game,collider=g.scriptObjectViews()?.bodyOf(handle)?.collider(0).handle;
  const target=g.weapons().automaticAimTargets().find((t:any)=>t.handle===collider);
  return !!target&&g.rayBetween(g.render().camera.position,target.position)?.scriptObject===cover;
 },{handle,cover}),{timeout:10000}).toBe(true);
 await expect.poll(read).toMatchObject({candidate:true,locked:false});
 await page.evaluate(cover=>(window as any).__game.missionForProfiling().runtime.game.objects.at(cover).usesCollision=false,cover);
 await expect.poll(read).toMatchObject({aimed:true});
 await page.evaluate(handle=>(window as any).__game.missionForProfiling().runtime.world.makeObjectTargettable(handle,false),handle);
 await expect.poll(read).toMatchObject({candidate:false,locked:false,faults:[]});
 await page.locator('.touch-button.aim').dispatchEvent('pointerup',{pointerType:'touch'});
});

import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('held weapons use their owner’s lighting on CJ and on a mission pedestrian',async({page},info)=>{
 test.setTimeout(110000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,2494,-1667,12.5));
 await page.waitForFunction(()=>{const g=(window as any).__game;return g.state().player.grounded&&Math.abs(g.sim.player.position.z-1667)<1;});
 const id=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=w.pedPosition(1);
  w.givePedWeapon(1,28,200);w.setPedCurrentWeapon(1,28);
  return m.peds.create(4,'MALE01',{x:p.x+1.65,y:p.y,z:p.z-1});
 });
 await page.waitForFunction(id=>!!(window as any).__game.missionForProfiling().peds.entity(id),id);
 await page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,c=m.runtime.game.camera,p=w.pedPosition(1);
  w.givePedWeapon(id,32,200);w.setPedCurrentWeapon(id,32);
  m.peds.setHeading(id,180);w.setCharHeading(1,180);
  c.setCamPositionForFixedMode({x:p.x-.9,y:p.y-2.25,z:p.z+.13},{x:0,y:0,z:0});
  c.takeControlNoEntity({x:p.x+.5,y:p.y,z:p.z},2,1);
 },id);
 const inspect=()=>page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return [g.render().nativeCharacter,m.peds.entity(id).view].map(view=>{
   const result:any[]=[];
   view.hand().traverse((node:any)=>{
    if(!node.isMesh)return;
    for(const mat of [node.material].flat()){
     const shader:any={uniforms:{},vertexShader:'',fragmentShader:''};
     mat.onBeforeCompile(shader);
     const u=shader.uniforms;
     result.push({type:mat.type,visible:mat.visible,texture:!!mat.map,
      lit:u.nativeAmbientColor===view.ambient.color&&u.nativeContactMultiplier===view.ambient.directMultiplier&&
       u.nativeExtraLightCount===view.ambient.extraLights.count});
    }
   });
   return result;
  });
 },id);
 await expect.poll(async()=>(await inspect()).every(row=>row.length>=2),{timeout:14000}).toBe(true);
 await page.waitForFunction(h=>(window as any).__game.missionForProfiling().peds.entity(h)?.alpha===255,id,{timeout:5000});
 await page.screenshot({path:info.outputPath('held.png')});
 const result=await inspect();
 console.log('held lights',JSON.stringify(result));
 for(const gun of result){
  expect(gun.some((m:any)=>m.visible&&m.texture)).toBe(true);
  expect(gun.every((m:any)=>m.lit)).toBe(true);
 }
 // A weapon equipped mid-fade and an existing one must both follow the ped.
 const changes=await page.evaluate(h=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(h),view=p.view,gun=p.gun;
  const body=(weapon:any)=>weapon.materialBindings.find((b:any)=>!b.source.texture.toLowerCase().startsWith('muzzle')).material;
  const held=body(gun),opaque=held.opacity,base=held.transparent;
  view.setAlpha(.25);view.setScorched(true);
  const copy=view.createHeldWeapon(p.weapon.asset.model,p.weapon.asset.textures);
  const extra=body(copy);
  const faded=[held,extra].map(m=>[m.opacity/opaque,m.transparent,m.userData.nativeRenderScorched?.value]);
  copy.dispose();view.setScorched(false);view.setAlpha(1);
  return {faded,released:!view.heldWeapons?.has(copy),
   restored:held.opacity===opaque&&held.transparent===base&&!held.userData.nativeRenderScorched?.value};
 },id);
 expect(changes).toEqual({faded:[[.25,true,true],[.25,true,true]],released:true,restored:true});
 expect(errors).toEqual([]);
});

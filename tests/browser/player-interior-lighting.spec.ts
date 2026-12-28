import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('09D7 changes CJ’s radar arrow and visibility to a nearby observer on dark ground',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const fixture=await page.evaluateHandle(async()=>{
  const path='/tests/fixtures/native-render-dependencies.ts',{RAPIER,THREE}=await import(/* @vite-ignore */ path);
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const command=(offset:number)=>{
   const space=Uint8Array.of(...bytes.subarray(offset,offset+7),0x4e,0);
   r.start(0,[],{space}).thread.run(g.gameTimeMs(),100,0);
  };
  // Weather 17 at noon has zero ambient and a positive second post-FX pass.
  // Keep actual street support within the terrain streamer's 20 cm tolerance.
  g.setTime(720);r.game.forceWeatherNow(17);
  const {x,z}=g.sim.player.position,y=g.sim.player.position.y+.1;
  const floor=g.sim.world.createCollider(RAPIER.ColliderDesc.cuboid(4,.04,4).setTranslation(x,y-.04,z));
  const source={modelName:'test-floor',entityKind:'building',procedural:true,
   matrix:new THREE.Matrix4().makeTranslation(x,y-.04,z),source:{kind:'box',index:0,surface:{material:0,flags:0,brightness:0,light:0}}};
  // A streamed terrain replacement rebuilds the table of contact materials.
  const registerFloor=()=>{
   const sources=g.terrainForProfiling()?.sources;
   if(sources&&!sources.has(floor.handle))sources.set(floor.handle,source);
   requestAnimationFrame(registerFloor);
  };
  registerFloor();
  g.placePlayer(x,y+.03,z);
  const handle=m.peds.create(4,'MALE01',{x,y:-z+2,z:y+.03});
  while(!m.peds.settledFor(handle))await new Promise(requestAnimationFrame);
  r.world.freezePedPosition(handle,true);
  const observer=m.peds.entity(handle);
  const sample=async(offset?:number)=>{
   if(offset)command(offset);
   for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);
   const radar=document.querySelector<HTMLCanvasElement>('.minimap-button canvas')!;
   const rgba=radar.getContext('2d')!.getImageData(radar.width/2-12,radar.height/2-12,24,24).data;
   let shadow=0,white=0;
   for(let i=0;i<rgba.length;i+=4){
    const rgb=rgba[i]<<16|rgba[i+1]<<8|rgba[i+2];
    if(rgb===0x323250)shadow++;
    if(rgb===0xffffff)white++;
   }
   const p=observer.actor.player.position,t=g.sim.player.position;
   const seen=g.pedestrians().seesForAcquaintance(observer,Math.atan2(t.x-p.x,t.z-p.z),Math.hypot(t.x-p.x,t.z-p.z));
   return {forced:r.game.playerForceInteriorLighting,seen,shadow,white,area:r.game.currentArea,
    ambient:g.render().lighting.nativeWorldAmbient,contact:g.render().contactSurfaceBrightness};
  };
  return {sample,command};
 });
 await expect.poll(()=>page.evaluate(()=>{const g=(window as any).__game,r=g.render();return {
  grounded:g.sim.player.grounded,light:r.contactLighting,settled:r.contactSurfaceBrightness<.005};
 }),{timeout:12000}).toEqual({grounded:true,light:0,settled:true});
 const samples=await fixture.evaluate(async({sample})=>[
  await sample(),await sample(2006017),await sample(2034524), // MAF4
  await sample(2480339),await sample(2524835), // MANSIO2
 ]);
 console.log('Player light',JSON.stringify(samples));
 for(const [i,s] of samples.entries()){
  const forced=i%2===1;
  expect(s).toMatchObject({forced,seen:!forced,area:0,ambient:[0,0,0]});
  expect(s.contact).toBeLessThan(.005);
  expect(forced?s.shadow:s.white).toBeGreaterThan(0);
  if(!forced)expect(s.shadow).toBe(0);
 }
 expect(await fixture.evaluate(({command})=>{
  const m=(window as any).__game.missionForProfiling();
  command(2006017);
  m.world.resetPlayerUponResurrection();
  return m.runtime.game.playerForceInteriorLighting;
 })).toBe(false);
});

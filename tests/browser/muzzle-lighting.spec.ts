import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a pistol shot lights CJ at the real muzzle for two physics steps',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,game=g.missionForProfiling().runtime.game,c=game.camera;
  const x=2480,z=1668,y=g.groundAt(x,z,25);
  g.setTime(23*60);game.forceWeatherNow(0);g.placePlayer(x,y+.025,z);g.turnPlayer(Math.PI);
  c.setCamPositionForFixedMode({x:x+.78,y:-z-2,z:y+1.65},{x:0,y:0,z:0});
  c.takeControlNoEntity({x:x+.25,y:-z+.3,z:y+1.3},2,1);
  const inv=g.weapons().inventory;inv.give(22,24);inv.select(22);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return g.sim.player.grounded&&g.render().nativeCharacter?.root.visible&&w.muzzle?.()&&w.ready&&w.fx?.gunshot;
 });
 await page.mouse.down({button:'right'});
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter.pointArm?.chains.every((c:any)=>c.blend>.97));
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.render(),w=g.weapons(),fx=w.fx;
  // Even the 100 ms wall-clock cap advances less than one 60 Hz physics step.
  // A shot and its next step may fall on opposite sides of the game-frame boundary.
  g.missionForProfiling().runtime.world.setTimeScale(.15);
  const after=r.afterRender,gunshot=fx.gunshot;
  const state=g.__pistolLight={samples:[] as any[],shots:[] as any[],done:false};
  const native=(p:{x:number;y:number;z:number})=>[p.x,-p.z,p.y];
  fx.gunshot=(p:any,d:any,id:number,...args:any[])=>{
   if(id===22&&Math.hypot(p.x-2480,p.z-1668)<2)state.shots.push({ms:g.gameTimeMs(),at:native(p),view:native(w.muzzle())});
   return gunshot.call(fx,p,d,id,...args);
  };
  r.afterRender=()=>{
   const ms=g.gameTimeMs(),p=g.sim.player.position,extra=r.nativeCharacter.ambient.extraLights;
   if(ms!==state.samples.at(-1)?.ms){
    const lights=(list:any[])=>list.filter(l=>l.radius===3&&Math.hypot(l.position[0]-p.x,l.position[1]+p.z)<2)
     .map(l=>({position:[...l.position],color:[...l.color],shadow:l.castExtraShadows}));
    state.samples.push({ms,clip:w.inventory.ammo.get(22).clip,emitted:lights(w.pointLights??[]),drawn:lights(r.pointLights.lights),
     player:r.pointLights.playerLightAt({x:p.x,y:-p.z,z:p.y+1}),
     warm:extra.colors.value.slice(0,extra.count.value).some((c:any)=>c.x>c.y&&c.y>.01&&c.z===0)});
    if(!state.shots.length&&state.samples.length>2)state.samples.shift();
    if(state.shots.length&&ms>=state.shots[0].ms+50){fx.gunshot=gunshot;r.afterRender=after;state.done=true;}
   }
   after?.();
  };
 });
 await page.waitForFunction(()=>(window as any).__game.__pistolLight.samples.length===2);
 await page.keyboard.down('ControlLeft');
 await page.waitForFunction(()=>(window as any).__game.__pistolLight.done);
 await page.keyboard.up('ControlLeft');await page.mouse.up({button:'right'});
 const {shots,samples}=await page.evaluate(()=>{
  const g=(window as any).__game;g.missionForProfiling().runtime.world.setTimeScale(1);
  return g.__pistolLight;
 });
 expect(shots).toHaveLength(1);
 const [shot]=shots;
 expect(shot.at).toEqual(shot.view);
 const [before,fire,next,out]=samples.slice(1);
 expect(fire.ms).toBe(shot.ms);
 expect([33,34]).toContain(out.ms-fire.ms);
 expect(fire.clip).toBe(before.clip-1);
 const expected=[{position:shot.at.map((v:number)=>expect.closeTo(v,3)),color:[.25,expect.closeTo(.22,6),0],shadow:false}];
 for(const s of [fire,next]){
  expect(s.emitted).toEqual(expected);expect(s.drawn).toEqual(expected);
  expect(s.player).toBeGreaterThan(before.player+.05);expect(s.warm).toBe(true);
 }
 for(const s of [before,out]){
  expect(s.emitted).toEqual([]);expect(s.drawn).toEqual([]);expect(s.warm).toBe(false);
 }
 expect(out.player).toBeCloseTo(before.player,3);
});

import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('a Grove Street fire lights CJ until extinguished and a grenade flashes on odd frames',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,game=g.missionForProfiling().runtime.game,camera=game.camera;
  const x=2480,z=1668,y=g.groundAt(x,z,25);
  g.setTime(23*60);game.forceWeatherNow(0);g.placePlayer(x,y+.025,z);g.turnPlayer(.84);
  camera.setCamPositionForFixedMode({x:x+.7,y:-z-4,z:y+1.7},{x:0,y:0,z:0});
  camera.takeControlNoEntity({x:x+.7,y:-z-.3,z:y+.8},2,1);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&g.render().nativeCharacter?.root.visible&&Math.abs(g.render().camera.position.z-1672)<.01;
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.render(),w=g.weapons(),lights=r.pointLights;
  const p=g.sim.player.position,cj={x:p.x,y:-p.z,z:p.y+1};
  const at={x:2481.35,y:-1668.7,z:g.groundAt(2481.35,1668.7,25)+.15};
  const sources=(pos:typeof cj)=>lights.lights.filter((l:any)=>
   Math.hypot(l.position[0]-pos.x,l.position[1]-pos.y,l.position[2]-pos.z)<.001)
   .map((l:any)=>({radius:l.radius,color:[...l.color]}));
  const next=()=>new Promise(requestAnimationFrame);
  const sample=async()=>{
   const frame=g.gameFrame();
   while(g.gameFrame()<frame+3)await next();
   const extra=r.nativeCharacter.ambient.extraLights;
   const yellow=extra.colors.value.slice(0,extra.count.value).find((c:any)=>c.x>0&&c.x===c.y&&c.z===0);
   return {lights:sources(at),player:lights.playerLightAt(cj),actorLight:yellow?.x??0};
  };
  const before=await sample();
  if(!w.fires.startFire(at,30000,0,{nowMs:w.nowMs,random:()=>.5}))throw Error('No fire slot');
  const burning=await sample();
  w.fires.extinguishPoint(at,1);
  const out=await sample();

  // Keep even a capped 100 ms render step below one 30 Hz game frame, so neither parity is skipped.
  const world=g.missionForProfiling().runtime.world;
  world.setTimeScale(.3);
  // Outside the 9 m blast but within its 20 m light.
  const added=g.gameFrame(),blast={...cj,z:cj.z+11};
  w.debugExplosion({x:blast.x,y:blast.z,z:-blast.y},0);
  const flash=[];
  while(w.explosionSlots.count&&g.gameFrame()-added<30){
   await next();
   if(!w.explosionSlots.count)break;
   const frame=g.gameFrame();
   if(frame===added||flash.at(-1)?.frame===frame)continue;
   flash.push({frame,lights:sources(blast),player:lights.playerLightAt(cj)});
  }
  world.setTimeScale(1);
  return {before,burning,out,flash};
 });
 const {before,burning,out,flash}=result;
 console.log('Fire lights',JSON.stringify({before,burning,out,flashFrames:flash.length}));
 expect(before.lights).toEqual([]);expect(before.actorLight).toBe(0);
 expect(burning.lights).toHaveLength(1);
 const [{radius,color}]=burning.lights;
 expect(radius).toBe(8);
 expect(color).toEqual([color[0],color[0],0]);
 expect(color[0]*512).toBeGreaterThanOrEqual(64);
 expect(color[0]*512).toBeLessThanOrEqual(79);
 expect(Number.isInteger(color[0]*512)).toBe(true);
 expect(burning.player-before.player).toBeGreaterThan(.06);
 expect(burning.actorLight).toBeGreaterThan(.06);
 expect(out.lights).toEqual([]);expect(out.actorLight).toBe(0);
 expect(out.player).toBeCloseTo(before.player,3);
 expect(new Set(flash.map(s=>s.frame&1))).toEqual(new Set([0,1]));
 for(const s of flash){
  if(s.frame&1){
   expect(s.lights).toEqual([{radius:20,color:[1,1,.5]}]);
   expect(s.player).toBeGreaterThan(.35);
  }else expect(s.lights).toEqual([]);
 }
});

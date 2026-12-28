import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const masked of [false,true])test(`walking against the Grove Street wall ${masked?'in a balaclava emits cooldown-limited quiet sounds':'without a mask is silent'}`,async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>{
  const pad={id:'Walk',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(masked=>{
  const g=(window as any).__game,{world,game}=g.missionForProfiling().runtime;
  if(masked){
   game.clothes.setTextureAndModel('balaclava','balaclava',17);
   world.buildPlayerModel(0);
  }
  // The fixed wall west of the Johnson house door faces slightly off axis.
  const x=2492,z=1685.82;
  g.placePlayer(x,g.groundAt(x,z,15)+.02,z);g.turnPlayer(.07);
 },masked);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,s=g.sim,c=s.character,crowd=g.pedestrians(),start=g.gameTimeMs();
  const step=s.step.bind(s),hear=crowd.hearSoundQuiet.bind(crowd),axes=navigator.getGamepads()[0]!.axes;
  const queue=crowd.soundEvents,post=queue.postQuiet.bind(queue);
  const posted:{at:number;atPlayer:boolean}[]=[],sounds:{at:number;level:number;z:number}[]=[];
  let walking=false,floor=0,first=Infinity,last=0,peak=0,blend=0;
  // The timer is checked at posting. Delivery can be one world sweep later.
  queue.postQuiet=(event:any)=>{
   if(event.source==='player'){
    const {x,y,z}=s.player.position,p=event.position;
    posted.push({at:g.gameTimeMs(),atPlayer:p.x===x&&p.y===-z&&p.z===y+1});
   }
   return post(event);
  };
  crowd.hearSoundQuiet=(event:any,...rest:any[])=>{
   if(event.source==='player')sounds.push({at:g.gameTimeMs(),level:event.level,z:-event.position.y});
   return hear(event,...rest);
  };
  s.step=(...args:any[])=>{
   const result=step(...args),v=s.lastMove.velocity,now=g.gameTimeMs();
   blend=Math.max(blend,s.player.moveBlend);
   for(let i=0;i<c.numComputedCollisions();i++){
    const hit=c.computedCollision(i),n=hit.normal1,body=hit.collider?.parent();
    if(!hit.collider||hit.collider.isSensor()||body&&!body.isFixed())continue;
    if(!walking&&n.y>.99)floor++;
    if(n.z>-.95)continue;
    const closing=-v.x*n.x-v.z*n.z;
    if(closing>.7143){first=Math.min(first,now);last=now;peak=Math.max(peak,closing);}
   }
   return result;
  };
  // Keep the same light stick pressure into the wall for a second eligible
  // impact. A walk avoids the separate RUN and SPRINT sound markers.
  while(g.gameTimeMs()-start<350)await new Promise(requestAnimationFrame);
  walking=true;Object.assign(axes,{1:-.48});
  while(g.gameTimeMs()-start<5000&&g.gameTimeMs()-first<1500)await new Promise(requestAnimationFrame);
  Object.assign(axes,{1:0});
  return {masked:s.playerWearsBalaclava(),floor,first,last,peak,blend,z:s.player.position.z,posted,sounds};
 });
 console.log('Grove Street impact',JSON.stringify(result));
 expect(result.masked).toBe(masked);
 expect(result.floor).toBeGreaterThan(0);
 expect(result.blend).toBeLessThanOrEqual(1);
 expect(result.z).toBeCloseTo(1687.68,1);
 expect(result.last-result.first).toBeGreaterThan(1350);
 expect(result.peak).toBeGreaterThan(.715);expect(result.peak).toBeLessThan(2.143);
 expect(result.sounds.map(s=>s.level)).toEqual(masked?[30,30]:[]);
 if(masked){
  expect(result.posted).toHaveLength(2);
  const [a,b]=result.posted;
  expect(a.atPlayer&&b.atPlayer).toBe(true);
  expect(a.at-result.first).toBeGreaterThanOrEqual(0);
  expect(a.at-result.first).toBeLessThan(70);
  expect(b.at-a.at).toBeGreaterThan(1000);
  for(const {z} of result.sounds)expect(z).toBeCloseTo(1687.68,1);
 }
});

import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

async function guards(page:Page,offsets:[number,number][]){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.state().pedestrians?.ready);
 await stageGroveStreet(page);
 const handles=await page.evaluate(offsets=>{
  const w=(window as any).__game.missionForProfiling().runtime.world,p=w.pedPosition(1);
  return offsets.map(([x,y])=>w.createChar(4,7,p.x+x,p.y+y,-100) as number);
 },offsets);
 await page.waitForFunction(handles=>{
  const m=(window as any).__game.missionForProfiling();
  return handles.every(h=>{
   const p=m.peds.entity(h);
   return p?.alpha>240&&!p.collisionWait&&p.actor.player.grounded;
  });
 },handles,{timeout:20000});
 await page.evaluate(handles=>{
  const r=(window as any).__game.missionForProfiling().runtime,w=r.world;
  const stealth=r.game.decisionMakers.load(4,false); // m_steal.ped, as in MUSIC2
  for(const h of handles){
   w.setPedDecisionMaker(h,stealth);
   w.setPedRelationship(h,4,0); // hate PLAYER1
   w.setCharHeading(h,0);
  }
 },handles);
 return handles;
}

test('stealth guards duck at a close landing ahead and look at the same noise off to the side',async({page})=>{
 test.setTimeout(120000);
 // Keep CJ and the forward listener just outside capsule contact.
 const handles=await guards(page,[[-.5,-.63],[-6,-1]]);
 const result=await page.evaluate(async handles=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,crowd=g.pedestrians();
  const flush=crowd.flushSoundEvents.bind(crowd),q=g.sim.player.position;
  const listeners=handles.map(h=>m.peds.entity(h));
  type Point={x:number;y:number;z:number};
  const sounds:{level:number;origin:Point;listeners:{forward:number;range:number;event?:number;target?:Point;look?:Point}[]}[]=[];
  crowd.flushSoundEvents=()=>{
   const batch=crowd.soundEvents.events;
   const value=flush();
   for(const event of batch)if(event.kind==='quiet'&&event.source==='player'){
    const {x,y,z}=event.position;
    sounds.push({level:event.level,origin:{x,y:z,z:-y},listeners:listeners.map(p=>{
     const s=p.actor.player,dx=x-s.position.x,dz=-y-s.position.z;
     return {forward:dx*Math.sin(s.heading)+dz*Math.cos(s.heading),range:Math.hypot(dx,dz,z-s.position.y-1),
      event:p.highestEvent?.type,target:p.disturbance?.target,look:p.trackedLook?.position()};
    })});
   }
   return value;
  };
  // A short vertical drop produces the real 55 dB quiet sound without
  // advancing horizontally through the guard who stands behind CJ.
  g.placePlayer(q.x,q.y+1.7,q.z);
  const end=g.gameTimeMs()+2000;
  while(!sounds.length&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  const after=g.gameTimeMs()+100;
  while(g.gameTimeMs()<after)await new Promise(requestAnimationFrame);
  return {sounds,duck:handles.map(h=>w.pedIsDucking(h))};
 },handles);
 console.log('guard landing',JSON.stringify(result));
 expect(result.sounds).toHaveLength(1);
 const {level,listeners:[near,side],origin}=result.sounds[0];
 expect(level).toBe(55);
 expect(near.forward).toBeCloseTo(.63,1);
 expect(near.forward/near.range).toBeGreaterThan(.75);
 expect(side.forward).toBeCloseTo(1,1);expect(side.range).toBeGreaterThan(6);
 expect(near).toMatchObject({event:62,target:origin});
 expect(side).toMatchObject({event:62,target:origin});
 expect(result.duck).toEqual([true,false]);
 expect(side.look).toEqual(origin);
});

test('a running quiet investigation can retarget to a louder sample from the same player',async({page})=>{
 test.setTimeout(120000);
 const [guard]=await guards(page,[[0,-4]]);
 const targets=await page.evaluate(async h=>{
  const g=(window as any).__game,m=g.missionForProfiling(),crowd=g.pedestrians(),p=m.peds.entity(h);
  const q=m.runtime.world.pedPosition(h),flush=crowd.flushSoundEvents.bind(crowd),trace:{before:string;target:number}[]=[];
  crowd.flushSoundEvents=()=>{
   const batch=crowd.soundEvents.events;
   const before=p.disturbance?.phase??'idle',value=flush();
   for(const event of batch)if(event.kind==='quiet'&&event.source==='player')trace.push({before,target:-p.disturbance?.target.z-q.y});
   return value;
  };
  // A turn-to-face task can refuse interruption. Wait until the guard
  // actually starts seeking, then post a second sample over 3 dB louder.
  const post=(d:number)=>crowd.soundEvents.postQuiet({source:'player',level:55,position:{...q,y:q.y+d}});
  const end=g.gameTimeMs()+1500;
  post(4);
  while(p.disturbance?.phase!=='seek'&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  post(2);
  while(trace.length<2&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  return trace;
 },guard);
 expect(targets).toEqual([{before:'idle',target:4},{before:'seek',target:2}]);
});

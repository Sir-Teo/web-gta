import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('CJ falls without damage in a responding engine’s jet and gets back up when it drains',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);await stageGroveStreet(page);
 await page.waitForFunction(()=>(window as any).__game.state().emergency?.ready);
 const fire=await page.evaluate(()=>{
  const g=(window as any).__game,e=g.emergency(),w=g.weapons();
  const x=2480,z=1668,y=g.groundAt(x,z,50)+.65;
  g.placePlayer(x+8,g.groundAt(x+8,z+5,50)+.025,z+5);
  // A diagonal line keeps both horizontal axes inside the live jet's strict bounds.
  const fire={x:x+21,y:-z+4,z:g.groundAt(x+21,z-4,50)+.25};
  w.fires.startFire(fire,120000,0,{nowMs:w.nowMs,random:Math.random});
  const placement=e.emergencyPlacement;
  e.emergencyPlacement=()=>{e.emergencyPlacement=placement;return {position:{x,y,z},heading:Math.atan2(-21,4)};};
  e.scriptGenerate(407,fire);
  return fire;
 });
 const setup=await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player,truck=g.emergency().cannons()[0]?.car;
  if(!truck||!p.grounded||g.sim.knockdown)return;
  const s=g.state().waterCannon.slots.find((slot:any)=>slot.sections===31);
  if(!s)return;
  const nozzle=truck.car.frameWorldPosition('misc_a'),points:number[][]=s.points;
  for(const [x,y,z] of points){
   const range=Math.hypot(x-nozzle.x,y+nozzle.z);
   if(range<9||range>11)continue;
   const ground=g.groundAt(x,-y,18);
   if(ground==null||Math.abs(z-ground-1)>1.3)continue;
   if(![x,y,ground+1].every((v,i)=>points.some(q=>q[i]<v-.25)&&points.some(q=>q[i]>v+.25)))continue;
   g.placePlayer(x,ground+.025,-y);
   return {x,y,health:p.health,armour:p.armour,range};
  }
 },undefined,{timeout:15000});
 const before=(await setup.jsonValue())!;
 console.log('Standing in jet',JSON.stringify(before));
 const hit=await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player,clip=g.render().nativeCharacter?.reactionName;
  if(g.sim.knockdown>0&&clip)return {clip,health:p.health,armour:p.armour};
 },undefined,{timeout:6000});
 const fall=await hit.jsonValue();
 expect(fall).toMatchObject({clip:expect.stringMatching(/^ko_(skid_front|skid_back|spin_l|spin_r)$/),health:before.health,armour:before.armour});
 await page.evaluate(at=>(window as any).__game.weapons().fires.extinguishPoint(at,3),fire);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.sim.knockdown&&g.sim.player.grounded&&g.state().waterCannon.slots.every((slot:any)=>!slot.sections);
 },undefined,{timeout:15000});
 const after=await page.evaluate(()=>{
  const p=(window as any).__game.sim.player;
  return {health:p.health,armour:p.armour,x:p.position.x};
 });
 console.log('Fall and recovery',JSON.stringify({fall,after}));
 expect(after).toMatchObject({health:before.health,armour:before.armour});
 expect(after.x).toBeGreaterThan(before.x+1);
});

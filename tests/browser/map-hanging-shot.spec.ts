import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a pistol shot swings the Ganton gym punching bag around its map pivot',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.game.currentArea=5;
  r.world.setPedAreaVisible(1,5);
  r.world.setPedCoordinates(1,769.46,.6,1000);
  r.world.setCharHeading(1,180);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g.sceneForProfiling();
  return s.area===5&&!s.installingScene&&!s.terrainPause&&!s.scriptAreaHold&&g.sim.player.grounded;
 },undefined,{timeout:45000});
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.world.givePedWeapon(1,22,8);r.world.setPedCurrentWeapon(1,22);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.weapons().ready&&g.weapons().inventory.selected===22;
 });
 const shot=await page.evaluate(async()=>{
  const g=(window as any).__game,w=g.weapons(),scene=g.terrainForProfiling();
  // gen_int3_stream0.ipl, model 1985, native (769.46094, -3.21094, 1002.45313).
  const entry=[...scene.sources].find(([,src])=>src.modelName==='punchbagnu'&&Math.abs(src.placement.position[0]-769.46)<.01);
  if(!entry)throw Error('Missing gym bag placement');
  const body=g.sim.world.getCollider(entry[0]).parent(),hook=body.translation();
  const low=Array.from({length:body.numColliders()},(_,i)=>body.collider(i)).sort((a,b)=>a.translation().y-b.translation().y)[0];
  const start=low.translation(),impact=w.onObjectShot;
  // OBJECT.DAT gives the bag mass 50 and turn mass 100. Response 8
  // adds half the mass times the squared height of its centre of mass.
  const height=.8*scene.placementInfo(entry[0]).part.collision.bounds.min[2];
  const inertia=100+25*height*height;
  let contacts=0,fired=false,expectedSpin=0;
  try{
   w.onObjectShot=function(...args:any[]){
    const [hit,point]=args;
    if(hit.collider.parent()?.handle===body.handle){
     contacts++;
     // ApplyForce at the contact, with -2 native units along the surface normal.
     expectedSpin=-100*((point.y-hook.y)*hit.normal.z-(point.z-hook.z)*hit.normal.y)/inertia;
    }
    return impact.apply(this,args);
   };
   fired=g.fireAt(start.x,start.y,start.z);
  }finally{w.onObjectShot=impact;}
  const spin=body.angvel().x,dynamic=body.isDynamic();
  let peak=0,returnPeak=0,drift=0;
  const until=g.gameTimeMs()+5000;
  while(spin&&g.gameTimeMs()<until){
   await new Promise(requestAnimationFrame);
   const p=body.translation(),q=low.translation();
   drift=Math.max(drift,Math.hypot(p.x-hook.x,p.y-hook.y,p.z-hook.z));
   const travel=q.z-start.z;
   peak=Math.max(peak,travel);
   returnPeak=Math.max(returnPeak,-travel);
   if(returnPeak>.08&&travel>0)break;
  }
  return {fired,contacts,spin,expectedSpin,dynamic,peak,returnPeak,drift,faults:g.state().subsystemFaults};
 });
 console.log(JSON.stringify(shot));
 expect(shot).toMatchObject({fired:true,contacts:1,dynamic:true,faults:[]});
 expect(shot.spin).toBeLessThan(0);
 expect(shot.spin).toBeCloseTo(shot.expectedSpin,3);
 expect(shot.drift).toBeLessThan(.001);
 expect(shot.peak).toBeGreaterThan(.2);
 expect(shot.returnPeak).toBeGreaterThan(.08);
 expect(shot.returnPeak).toBeLessThan(shot.peak);
});

import {expect,test} from '@playwright/test';
import {scmOpcode} from '../../src/engine/scmOpcodes';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const mode of ['06E4','patrol'])test(mode+' officers share the bike driver slot and the first elbow finishes through the arrest',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 const result=await page.evaluate(async({arrest,mode})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,mount=g.bikeMount(),crowd=g.pedestrians();
  const id=m.vehicles.create(522,{x:2501,y:-1680,z:g.groundAt(2501,1680,30)},0);
  await m.vehicles.whenSettled(id);
  const bike=m.vehicles.entity(id),p=bike.body.translation();
  await mount.clips.load(bike.assets.animGroup);
  w.warpPedIntoCar(1,id);
  const positions=[-1,1].map(side=>{
   const x=p.x+side*1.6;
   return {x,y:-p.z,z:g.groundAt(x,p.z,p.y+5)};
  });
  const prior=new Set(crowd.people);
  g.setWantedLevel(0);
  const officers=mode==='06E4'?positions.map(pos=>m.peds.create(6,'LAPD1',pos)):[];
  if(mode==='patrol')await Promise.all(positions.map(({x,y,z})=>g.placeCop(x,z+.05,-y)));
  const end=g.gameTimeMs()+6000;
  while(!officers.every(id=>m.peds.entity(id))||!bike.canStepOut()||!bike.audio.contactWheels){
   if(g.gameTimeMs()>end)throw Error('Expected both officers and a settled bike');
   await new Promise(requestAnimationFrame);
  }
  const cops:any[]=mode==='06E4'?officers.map(id=>m.peds.entity(id)):crowd.people.filter((c:any)=>!prior.has(c)&&c.officer&&!c.crew);
  if(cops.length!==2)throw Error('Both officers must be present');
  const phase=(cop:any)=>(mode==='06E4'?cop.order:crowd.pursuitDoors.get(cop))?.bike?.phase;
  if(mode==='patrol')g.setWantedLevel(2);
  for(const actor of officers)w.givePedScriptedTask(actor,{kind:'arrestPed',target:1},arrest);
  // 810 waits on the opposite side. The first officer's 820 cannot be
  // interrupted by the second officer arresting the fallen rider.
  let seconds=0,start=-1,released=-1,busted=-1,last=-1,waiting=false,falls=0;
  const openers=new Set<number>(),step=mount.step;
  mount.step=function(dt:number,...args:any[]){
   seconds+=dt;
   const seated=bike.occupied;
   const motion=step.call(this,dt,...args);
   if(seated&&!bike.occupied){falls++;released=seconds;}
   for(const [i,cop] of cops.entries()){
    if(phase(cop)==='waitForDoor')waiting=true;
    if(/^bike_elbow/.test(cop.view.reactionName)){
     openers.add(i);
     if(start<0)start=seconds;
     last=seconds;
    }
   }
   if(g.police().law.arrested&&busted<0)busted=seconds;
   return motion;
  };
  try{
   while(seconds<6&&(start<0||seconds-start<1.2||busted<0))await new Promise(requestAnimationFrame);
  }finally{mount.step=step;}
  return {waiting,openers:[...openers],falls,release:released-start,arrest:busted-start,
   elbow:last-start,arresting:cops.findIndex(c=>c.view.reactionName==='arrestgun'),busy:cops.some(phase)};
 },{arrest:scmOpcode('TASK_CHAR_ARREST_CHAR'),mode});
 console.log('paired pursuit',JSON.stringify(result));
 expect(result.openers).toHaveLength(1);
 expect(result.waiting).toBe(true);
 expect(result.falls).toBe(1);
 expect(result.release).toBeGreaterThan(.3);
 expect(result.arrest).toBeGreaterThan(result.release);
 expect(result.arrest).toBeLessThan(result.elbow);
 expect(result.arresting).toBe(1-result.openers[0]);
 expect(result.busy).toBe(false);
 expect(result.elbow).toBeCloseTo(57/60,1);
});

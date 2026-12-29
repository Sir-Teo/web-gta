import {expect,type Page} from '@playwright/test';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';

export function captureSubsystemFaults(page:Page,errors:string[]){
 page.on('console',message=>{
  if(message.type()==='error'&&message.text().includes('Subsystem fault'))errors.push(message.text().slice(0,500));
 });
}

// MAIN launches these two one-frame setup blocks at 56361 and 56369. Relaunching
// them from free roam duplicates the restart points and pickups.
export async function observeStartup(page:Page,id:number,dir:string){
 const errors:string[]=[];
 captureSubsystemFaults(page,errors);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.evaluate(async()=>{
  const game='/src/simulation/ScmMission.ts',observer='/tests/missionBehavior.ts';
  const {ScmMission}=await import(/* @vite-ignore */ game);
  const {observeBehavior}=await import(/* @vite-ignore */ observer);
  const step=ScmMission.prototype.step;
  ScmMission.prototype.step=function(now:number,delta:number){
   ScmMission.prototype.step=step;
   const m=this,r=m.runtime,load=r.loadAndLaunchMission,launches:number[]=[];
   r.loadAndLaunchMission=function(block:number){launches.push(block);return load.call(this,block);};
   const stop=observeBehavior(m);
   (window as any).__startup=()=>{
    r.loadAndLaunchMission=load;
    return {launches,trace:stop(),gaveUp:m.gaveUp,skipped:[...m.skipped.keys()],
     pending:r.active.some((s:any)=>/^INITI/.test(s.thread.name))};
   };
   return m.step(now,delta);
  };
 });
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.missionForProfiling()?.runtime.active.some((s:any)=>s.thread.name==='INTRO'),undefined,{timeout:90000});
 const {launches,trace,gaveUp,skipped,pending}=await page.evaluate(()=>(window as any).__startup());
 const name=id===0?'INITIAL':'INITIL2',started=launches.includes(id),ended=started&&!pending;
 const runtime=[...gaveUp,...skipped,...errors];
 const alignment={issues:runtime.length?['runtime']:[]};
 const file=join(dir,id+'.json'),{events,...summary}=trace;
 const result={id,name,setup:'startup',started,ended,launches,gaveUp,skipped,pageErrors:errors,alignment};
 mkdirSync(dir,{recursive:true});
 writeFileSync(file,JSON.stringify({...result,...trace})+'\n');
 writeFileSync(join(dir,id+'.report.json'),JSON.stringify({results:[{...result,behavior:{...summary,file,events:events.length}}]})+'\n');
 expect(launches.slice(0,2)).toEqual([0,1]);
 expect(ended).toBe(true);
 expect([...runtime,...trace.issues]).toEqual([]);
}

// MAIN 64653–64735 requires a lowrider. The two cycle challenges check
// the model and cycling skill at 82353–82453 and 82635–82707.
// The four service missions check the current vehicle on entry.
const entryVehicles:Record<number,[number,string]>={
 36:[567,'lowrider'],121:[420,'taxi'],122:[416,'ambulance'],123:[407,'fire truck'],124:[596,'police car'],
 132:[510,'mountain bike, noon, skill ≥400'],133:[481,'BMX, skill ≥200']
};
export async function stageBehaviorVehicle(page:Page,id:number,assistTravel=false){
 const entry=assistTravel&&id===48?[411,'race entry car'] as const:entryVehicles[id];if(!entry)return;
 const [model,description]=entry;
 const vehicle=await page.evaluate(async model=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,world:w}=m.runtime;
  const car=m.vehicles.create(model,{x:2495,y:-1687,z:-100},0);
  await m.vehicles.whenSettled(car);
  if(model===510)game.clock.setGameClock(12,0,0,g.gameTimeMs());
  if(model===510||model===481)game.stats.set(230,Math.max(game.stats.get(230),model===510?400:200));
  w.warpPedIntoCar(1,car);
  return {eligible:model===567?w.isCarLowRider(car):w.vehicleModel(car)===model,driver:w.pedVehicle(1)===car};
 },model);
 expect(vehicle).toEqual({eligible:true,driver:true});
 return description;
}

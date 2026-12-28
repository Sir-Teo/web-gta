import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

async function transition(page:Page,mission:'DRUGS1'|'DOC2'|'DSKOOL'){
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 return page.evaluate(async mission=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,camera=g.render().camera;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const base={DRUGS1:916824,DOC2:2264703,DSKOOL:1809870}[mission];
  const run=(start:number,end:number)=>{
   // Keep the mission-relative jump destinations intact, including DOC2's WAIT loop.
   const space=new Uint8Array(end+2);
   space.set(bytes.subarray(base+start,base+end),start);
   space[end]=0x4e;
   const t=r.start(start,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   t.run(g.gameTimeMs(),1000,0);
  };
  const sample=()=>{
   const view=camera.getWorldDirection(camera.position.clone());
   return {ms:g.gameTimeMs() as number,pitch:Math.asin(view.y),x:Number(camera.position.x),y:Number(camera.position.y),z:Number(camera.position.z)};
  };
  if(mission==='DSKOOL'){
   const id=m.vehicles.create(492,{x:2501,y:-1680,z:-100},0);
   await m.vehicles.whenSettled(id);
   r.world.freezeVehiclePosition(id,true);
   r.globals.setInt32(792,id,true);
   r.globals.setFloat32(1328,m.vehicles.positionOf(id).z+5,true);
   run(32563,32618); // 15 m to the side.
   run(32671,32690); // Camera mode 15, jump cut, then 50/2000.
  }else if(mission==='DRUGS1')run(15881,15932);
  else run(5830,5881);
  // Let the fixed shot settle over actual updates, including its incoming speed.
  for(let i=0;i<4;i++){
   const now=g.gameTimeMs();
   do{await new Promise(requestAnimationFrame);}while(g.gameTimeMs()===now);
  }
  const before=sample();
  if(mission==='DRUGS1'){
   run(16224,16234);
   run(16332,16383);
  }else if(mission==='DOC2')run(6405,6595);
  else run(32757,32831); // 15 m in front.
  const dispatched=g.gameTimeMs();
  do{await new Promise(requestAnimationFrame);}while(g.gameTimeMs()===dispatched);
  const start=g.gameTimeMs(),samples=[{...sample(),ms:0}];
  const duration={DRUGS1:3000,DOC2:4000,DSKOOL:2000}[mission];
  while(samples.at(-1)!.ms<duration+150){
   await new Promise(requestAnimationFrame);
   samples.push({...sample(),ms:g.gameTimeMs()-start});
  }
  return {before,samples};
 },mission);
}
type Sample=Awaited<ReturnType<typeof transition>>['samples'][number];
function at(rows:Sample[],ms:number){
 const sample=rows.reduce((a,b)=>Math.abs(b.ms-ms)<Math.abs(a.ms-ms)?b:a);
 expect(Math.abs(sample.ms-ms)).toBeLessThan(150);
 return sample;
}
const ease=(t:number)=>(1-Math.cos(Math.PI*t))/2;

test('DRUGS1 requests a three-second turn down toward the bike',async({page})=>{
 const {before,samples}=await transition(page,'DRUGS1');
 // From the two vectors in the packaged script. Only the target's Z changes.
 const pitch=(f:number)=>Math.atan2(.6012-.6016*f,Math.hypot(.2511,.7585));
 expect(before.pitch).toBeCloseTo(pitch(0),3);
 for(const tick of [0,750,1500,2250,3100]){
  const row=at(samples,tick);
  expect(row.pitch,JSON.stringify(row)).toBeCloseTo(pitch(ease(Math.min(1,row.ms/3000))),1);
 }
});

test('DOC2 starts its second two-second move when the script timer expires',async({page})=>{
 const {before,samples}=await transition(page,'DOC2');
 expect(before.y).toBeCloseTo(25.1198,3);
 expect(before.pitch).toBeCloseTo(Math.atan2(-.1784,.9839),3);
 const turn=at(samples,1000),progress=ease(turn.ms/2000);
 const pitch=Math.atan2(-.1784-.7783*progress,.9839-.6929*progress);
 expect(Math.abs(turn.pitch-pitch),JSON.stringify(turn)).toBeLessThan(.01);
 expect(at(samples,1850).y).toBeCloseTo(before.y,3);
 for(const tick of [2500,3000,3500,4100]){
  const row=at(samples,tick),f=ease(Math.min(1,(row.ms-2000)/2000));
  expect(Math.abs(row.y-(25.1198-11.4462*f)),JSON.stringify(row)).toBeLessThan(.7);
 }
});

test('DSKOOL holds the side camera for half of 2000 ms before swinging in front',async({page})=>{
 const {before,samples}=await transition(page,'DSKOOL');
 const last=samples.at(-1)!;
 expect(Math.hypot(last.x-before.x,last.z-before.z)).toBeCloseTo(Math.hypot(15,15),1);
 for(const tick of [250,900,1250,1500,1750,2100]){
  const row=at(samples,tick),f=ease(Math.max(0,Math.min(1,(row.ms-1000)/1000)));
  const dx=row.x-before.x-(last.x-before.x)*f,dz=row.z-before.z-(last.z-before.z)*f;
  expect(Math.hypot(dx,dz),JSON.stringify(row)).toBeLessThan(f===0 ? .01 : 1.3);
 }
});
